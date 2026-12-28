"""MedMove end-to-end test suite.

Run the server first (node server.mjs), then:
    python3 scripts/ui_test.py            # offline-safe: /api/ai is aborted, scripted fallbacks only
    python3 scripts/ui_test.py --live-ai  # slow pass against the real AI proxy
    MEDMOVE_URL=https://... python3 scripts/ui_test.py

Exit code 0 only when every check passes and no console or page errors occurred.
Screenshots are written to /tmp/medmove/ (not part of the repo).
"""
import os, sys, time, re, json, threading
from playwright.sync_api import sync_playwright

BASE = os.environ.get("MEDMOVE_URL", "http://localhost:4173").rstrip("/")
LIVE = "--live-ai" in sys.argv
OUT = "/tmp/medmove"
os.makedirs(OUT, exist_ok=True)

RESULTS = []
CONSOLE = []


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok), str(detail)[:160]))
    print(("PASS " if ok else "FAIL ") + name + ((" | " + str(detail)[:160]) if detail and not ok else ""))


def shot(page, name):
    page.wait_for_timeout(200)
    page.screenshot(path=f"{OUT}/{name}.png")


def watch(page, tag="desktop", allow_offline=False, allow_abort=False):
    # In no-AI mode the suite aborts /api/ai on purpose and goes offline on purpose; the browser
    # logs those deliberate failures as console errors. The offline block disconnects the network
    # on purpose in live-AI mode too, and the sweep block aborts content routes on purpose to test
    # the error states. Anything else is a real error.
    ignore = []
    if allow_offline or not LIVE:
        ignore.append("net::ERR_INTERNET_DISCONNECTED")
    if not LIVE or allow_abort:
        ignore.append("net::ERR_FAILED")
    def on_console(m):
        if m.type != "error":
            return
        loc = ""
        try:
            loc = (m.location or {}).get("url", "") if m.location else ""
        except Exception:
            loc = ""
        if any(x in m.text for x in ignore):
            return
        # In live-AI mode the client aborts its own /api/ai call after the 26 s timeout and falls back to a
        # labelled scripted reply. The browser logs that deliberate abort as ERR_FAILED; it is not an app error.
        if LIVE and "net::ERR_FAILED" in m.text and loc.endswith("/api/ai"):
            return
        CONSOLE.append(f"{tag} console: {m.text}" + (f" [{loc}]" if loc else ""))
    page.on("console", on_console)
    page.on("pageerror", lambda e: CONSOLE.append(f"{tag} pageerror: {e}"))


def no_ai(page):
    if not LIVE:
        page.route("**/api/ai", lambda r: r.abort())


def advance(page, n=1):
    for _ in range(n):
        page.locator("#advanceBtn").click()
        page.wait_for_timeout(90)
        if page.locator("#harmContinue").count():
            page.click("#harmContinue")
            page.wait_for_timeout(90)


def scroll_pair(page):
    return page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")


# --------------------------------------------------------------------------------------
def block_dka(browser):
    print("\n== 1. DKA loop (no-AI deterministic path) ==")
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)

    page.goto(BASE, wait_until="networkidle")
    page.wait_for_selector(".hero-title")
    shot(page, "01_home")
    check("home hero renders", page.locator(".hero-title").count() == 1)

    page.goto(BASE + "/#/room/dka", wait_until="networkidle")
    page.wait_for_selector(".vitals-grid .vital")
    clock0 = page.locator("#clock").inner_text()
    check("room opens at 0 min", "0" in clock0, clock0)

    # --- Ask: chip question -> scripted reply (or live)
    page.click("text=How long have you felt thirsty?")
    page.wait_for_selector(f".msg.patient .msg-name:has-text('{'Live AI' if LIVE else 'scripted'}')", timeout=40000)
    check("chip question answered", True)
    shot(page, "02_chip_answer")

    # --- Examine & test: live findings appear after ordering one test
    page.click(".tab[data-tab=tests]")
    page.locator("[data-exam=dehydration]").click()
    page.wait_for_timeout(80)
    page.locator("[data-test=glucose]").click()
    page.wait_for_timeout(120)
    finding = page.locator(".ai-finding").all_inner_texts()
    check("exam/test findings render", any(re.search(r"\d", f) for f in finding), finding[:2])
    shot(page, "03_tests")

    # --- Inside-the-body overlay: dialog, keyboard, chips, Escape restores focus
    page.click("#bodyBtn")
    page.wait_for_selector(".body-overlay")
    in_dialog = page.evaluate("!!document.activeElement.closest('.body-overlay')")
    check("body overlay takes focus", in_dialog)
    chips = page.locator(".body-overlay [data-organ-chip]")
    check("organ chips carry metrics", page.locator(".body-overlay .chip-metric").count() >= 1)
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    check("Escape closes body overlay", page.locator(".body-overlay").count() == 0)
    check("focus returns to body button", page.evaluate("document.activeElement && document.activeElement.id") == "bodyBtn")
    shot(page, "04_body_overlay")

    # --- Harm: bicarbonate early -> consequence card -> rewind
    page.click(".tab[data-tab=treat]")
    page.locator("[data-treat=iv_access]").click()
    page.wait_for_timeout(80)
    page.locator("[data-treat=bicarbonate]").click()
    page.wait_for_selector(".harm-card", timeout=4000)
    rows = page.locator(".harm-card .harm-table tr").count()
    check("harm card explains the consequence", rows >= 2, f"{rows} table rows")
    shot(page, "05_harm_card")
    page.click("#harmRewind")
    page.wait_for_timeout(150)
    check("rewind closes harm card", page.locator(".harm-card").count() == 0)
    check("rewind undoes the action", "active" not in (page.get_attribute("[data-treat=bicarbonate]", "class") or ""))

    # --- Correct sequence + delta panel + Why? -> tutor
    for label in ["0.9% saline bolus", "IV fluids: deficit + maintenance", "Insulin infusion", "Potassium chloride"]:
        page.locator(f"[data-treat] >> text={label}").first.click()
        page.wait_for_timeout(80)
    advance(page, 1)
    check("delta panel appears after time passes", page.locator("#deltaPanel .delta-row, #deltaPanel [data-why]").count() >= 1 or page.locator("#deltaPanel").inner_text().strip() != "")
    shot(page, "06_delta")
    if page.locator("#deltaPanel [data-why]").count():
        page.locator("#deltaPanel [data-why]").first.click()
        page.wait_for_selector("#tutorForm", timeout=4000)
        page.wait_for_selector(f".msg.tutor .msg-name:has-text('{'Live AI' if LIVE else 'scripted'}')", timeout=40000)
        check("Why? opens the tutor with an answer", True)
        page.click(".tab[data-tab=treat]")

    # --- Finish the case
    advance(page, 3)
    page.locator("[data-treat] >> text=Dextrose 5%").first.click()
    advance(page, 8)
    status = page.locator("#statusPill").inner_text()
    check("DKA stabilizes on the correct sequence", "STABILIZED" in status.upper(), status)
    shot(page, "07_stabilized")

    # --- Decision modal: focus trap, Escape, submit
    page.click("#decideBtn")
    page.wait_for_selector(".modal-card")
    check("decision modal takes focus", page.evaluate("!!document.activeElement.closest('.modal-card')"))
    page.keyboard.press("Escape")
    page.wait_for_timeout(120)
    check("Escape closes decision modal", page.locator(".modal-card").count() == 0)
    check("focus returns to Lock in decision", page.evaluate("document.activeElement && document.activeElement.id") == "decideBtn")
    page.click("#decideBtn")
    page.wait_for_selector(".modal-card")
    page.click("text=Diabetic ketoacidosis")
    page.click("#dxSubmit")
    page.wait_for_selector(".ring-wrap")
    page.wait_for_function("() => { const n = document.getElementById('debriefNote'); return n && n.textContent.length > 0; }", timeout=45000)
    score_txt = page.locator(".score-num").inner_text().strip()
    check("DKA score is numeric and strong", score_txt.isdigit() and int(score_txt) >= 70, score_txt)
    note = page.locator("#debriefNote").inner_text()
    check("debrief source is labelled honestly", ("Live AI" if LIVE else "Scripted") in note, note)
    check("debrief text is not empty", len(page.locator("#debriefText").inner_text().strip()) > 40)
    shot(page, "08_score")

    # --- Viva
    check("viva asks about the weakest line", page.locator(".viva-card .viva-q").count() == 1 and "lost the most points" in page.locator(".viva-card").inner_text())
    page.fill("#vivaAnswer", "Glucose, ketones, electrolytes, and a venous blood gas. Check GCS and hydration, Kussmaul breathing and acetone breath, capillary refill and mucous membranes, potassium before insulin, and watch for cerebral oedema and hypokalaemia.")
    page.click("#vivaSubmit")
    page.wait_for_selector("#vivaResult:not([hidden])", timeout=45000)
    vres = page.locator("#vivaResult").inner_text()
    check("viva returns a grade of 0-2", bool(re.search(r"\d\s*/\s*2", vres)), vres[:80])
    check("viva shows key points and model answer", page.locator(".viva-points li").count() >= 2 and page.locator(".viva-model").count() == 1)
    shot(page, "09_viva")

    # --- Learn: metrics chips, shuffled quiz, answer feedback
    page.goto(BASE + "/#/learn/dka", wait_until="networkidle")
    page.wait_for_selector(".learn-steps .learn-step")
    check("learn steps show metric chips", page.locator(".metric-chip").count() >= 1)
    firsts = page.evaluate("""() => {
      const opts = [...document.querySelectorAll('.quiz-opt')];
      return opts.length;
    }""")
    check("quiz has options", firsts >= 3, firsts)
    if firsts:
        page.locator(".quiz-opt").first.click()
        page.wait_for_timeout(150)
        check("quiz marks the chosen option", page.locator(".quiz-opt.correct, .quiz-opt.wrong").count() >= 1)
    shot(page, "10_learn")

    # --- Persistence: same context, new tab -> score card still there
    print("\n== 2. Persistence ==")
    tab = ctx.new_page()
    tab.goto(BASE + "/#/score/dka", wait_until="networkidle")
    tab.wait_for_selector(".ring-wrap")
    check("new tab shows saved score card", tab.locator(".score-num").inner_text().strip() == score_txt, tab.locator(".score-num").inner_text())
    ctx.close()

    fresh = browser.new_context(viewport={"width": 1366, "height": 900})
    fp = fresh.new_page()
    fp.goto(BASE + "/#/score/dka", wait_until="networkidle")
    fp.wait_for_selector(".intro-card")
    check("fresh device shows empty score state", "No score card yet" in fp.locator(".intro-card").inner_text() and fp.locator(".ring-wrap").count() == 0)
    fresh.close()
    return score_txt


# --------------------------------------------------------------------------------------
def block_ana(browser):
    print("\n== 3. Anaphylaxis: wrong push vs correct path ==")
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})

    # (a) Wrong route: 1 mg IV push -> harm card -> continue -> capped score, critical outcome
    p = ctx.new_page()
    watch(p, "ana-wrong")
    no_ai(p)
    p.goto(BASE + "/#/room/ana", wait_until="networkidle")
    p.wait_for_selector(".vitals-grid .vital")
    p.click(".tab[data-tab=treat]")
    p.locator("[data-treat=epiWrong]").click()
    p.wait_for_selector(".harm-card", timeout=4000)
    check("wrong IV adrenaline raises a harm card", "Wrong route" in p.locator(".harm-card").inner_text() or "arrhythmia" in p.locator(".harm-card").inner_text().lower())
    shot(p, "11_ana_harm")
    p.click("#harmContinue")
    p.wait_for_timeout(150)
    advance(p, 2)
    p.click("#decideBtn")
    p.wait_for_selector(".modal-card")
    p.click(".dx-option:has(input[value=anaphylaxis])")
    p.click("#dxSubmit")
    p.wait_for_selector(".ring-wrap")
    p.wait_for_function("() => { const n = document.getElementById('debriefNote'); return n && n.textContent.length > 0; }", timeout=45000)
    bad_score = int(p.locator(".score-num").inner_text().strip())
    outcome = p.locator(".score-outcome").inner_text()
    check("wrong route caps the score at 49", bad_score <= 49, bad_score)
    check("wrong route outcome names the mistake", "undiluted" in outcome.lower() or "arrhythmia" in outcome.lower(), outcome[:100])
    shot(p, "12_ana_wrong_score")
    p.close()

    # (b) Correct path: IM adrenaline first, O2, fluids, help -> stabilized -> strong score
    q = ctx.new_page()
    watch(q, "ana-good")
    no_ai(q)
    q.goto(BASE + "/#/room/ana", wait_until="networkidle")
    q.wait_for_selector(".vitals-grid .vital")
    q.click(".tab[data-tab=treat]")
    for tid in ["epiIM", "oxygen", "fluids", "callHelp"]:
        q.locator(f"[data-treat={tid}]").click()
        q.wait_for_timeout(80)
    stabilized = False
    for _ in range(10):
        advance(q, 1)
        if "STABILIZED" in q.locator("#statusPill").inner_text().upper():
            stabilized = True
            break
    check("anaphylaxis stabilizes after IM adrenaline", stabilized, q.locator("#statusPill").inner_text())
    shot(q, "13_ana_stabilized")
    q.click("#decideBtn")
    q.wait_for_selector(".modal-card")
    q.click(".dx-option:has(input[value=anaphylaxis])")
    q.click("#dxSubmit")
    q.wait_for_selector(".ring-wrap")
    q.wait_for_function("() => { const n = document.getElementById('debriefNote'); return n && n.textContent.length > 0; }", timeout=45000)
    good_score = int(q.locator(".score-num").inner_text().strip())
    good_outcome = q.locator(".score-outcome").inner_text().lower()
    check("correct ANA path scores strongly", good_score >= 70, good_score)
    check("correct ANA outcome is stabilized", ("stable" in good_outcome or "stabil" in good_outcome) and "arrest" not in good_outcome, good_outcome[:100])
    shot(q, "14_ana_good_score")
    ctx.close()


# --------------------------------------------------------------------------------------
def block_heart(browser):
    print("\n== 4. Heart Lab: counters, predict, challenge, reduced motion ==")
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page, "heart")
    no_ai(page)
    page.goto(BASE + "/#/heart", wait_until="networkidle")
    page.wait_for_selector("#ecgCanvas")
    page.wait_for_timeout(300)
    uses = lambda: page.evaluate("JSON.parse(localStorage.getItem('medmove.v1') || '{}').heartUses || 0")
    u0 = uses()
    page.wait_for_timeout(400)
    check("opening Heart Lab does not count as an action", uses() == u0, f"{u0} -> {uses()}")

    # Drug click counts +1. Predict-first is on by default, so the action applies when the
    # prediction is answered.
    page.locator("[data-preset=fluids]").click()
    page.wait_for_selector("#predictBar:not([hidden])", timeout=3000)
    page.locator("[data-pred=up]").click()
    page.wait_for_timeout(150)
    u1 = uses()
    check("drug click increments the action counter", u1 == u0 + 1, f"{u0} -> {u1}")
    pred = page.evaluate("JSON.parse(localStorage.getItem('medmove.v1') || '{}').predict || {}")
    check("MAP prediction was recorded", pred.get("total", 0) >= 1, pred)
    shot(page, "15_heart")

    # Slider release counts +1 (keyboard change event)
    page.locator("#in-hr").focus()
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(100)
    page.keyboard.press("Tab")
    page.wait_for_timeout(100)
    u2 = uses()
    check("slider release increments the action counter", u2 == u1 + 1, f"{u1} -> {u2}")

    # Challenge: shock solved by two fluid boluses
    page.click("#hReset")
    page.wait_for_timeout(120)
    page.click(".challenge[data-ch=shock]")
    for _ in range(2):
        page.locator("[data-preset=fluids]").click()
        page.wait_for_timeout(120)
        if page.locator("[data-pred=up]").count():
            page.locator("[data-pred=up]").click()
            page.wait_for_timeout(120)
    cls = page.get_attribute(".challenge[data-ch=shock]", "class") or ""
    check("shock challenge is solved by refilling the tank", "done" in cls, cls)
    acc = page.locator("#hPredictAcc").inner_text()
    check("prediction accuracy line rendered", "correct" in acc.lower() or "right" in acc.lower(), acc)

    # Explain off-line: scripted note
    page.click("#hExplain")
    page.wait_for_selector(f"#hTutor .msg.tutor .msg-name:has-text('{'Live AI' if LIVE else 'scripted'}')", timeout=40000)
    check("Heart Lab explainer answers", True)
    shot(page, "16_heart_explain")
    ctx.close()

    # Reduced motion: page still draws a non-blank ECG without animation errors
    rctx = browser.new_context(viewport={"width": 1366, "height": 900}, reduced_motion="reduce")
    rp = rctx.new_page()
    watch(rp, "reduced")
    no_ai(rp)
    rp.goto(BASE + "/#/heart", wait_until="networkidle")
    rp.wait_for_selector("#ecgCanvas")
    rp.wait_for_timeout(400)
    check("reduced-motion preference is honoured", rp.evaluate("window.matchMedia('(prefers-reduced-motion: reduce)').matches"))
    nonblank = rp.evaluate("""() => {
      const c = document.getElementById('ecgCanvas');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let lit = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0 && (d[i - 1] + d[i - 2] + d[i - 3]) > 60) lit++;
      return lit;
    }""")
    check("reduced-motion ECG still draws", nonblank > 50, nonblank)
    rctx.close()


# --------------------------------------------------------------------------------------
def block_mobile(browser):
    print("\n== 5. Mobile layout metrics ==")
    for w, h in [(390, 844), (360, 800)]:
        ctx = browser.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=True)
        page = ctx.new_page()
        watch(page, f"m{w}")
        no_ai(page)
        tag = f"{w}x{h}"

        page.goto(BASE, wait_until="networkidle")
        page.wait_for_selector(".hero-title")
        page.wait_for_timeout(250)
        h1 = page.locator(".hero-title").bounding_box()
        ctas = page.locator(".hero-actions .btn, .hero-cta .btn, a.btn:has-text('Start with Aster')").all()
        cta_boxes = [ctas[0].bounding_box()] if ctas else []
        open_heart = page.locator("a.btn:has-text('Open Heart Lab')").first.bounding_box()
        check(f"{tag} home headline in first screen", h1 and h1["y"] + h1["height"] <= h, h1)
        check(f"{tag} primary CTA above the fold", cta_boxes and cta_boxes[0] and cta_boxes[0]["y"] + cta_boxes[0]["height"] <= h, cta_boxes)
        check(f"{tag} second CTA above the fold", open_heart and open_heart["y"] + open_heart["height"] <= h, open_heart)
        sw = scroll_pair(page)
        check(f"{tag} home has no horizontal scroll", sw[0] <= sw[1], sw)
        shot(page, f"17_home_{w}")

        page.goto(BASE + "/#/room/dka", wait_until="networkidle")
        page.wait_for_selector(".vitals-grid .vital")
        page.wait_for_timeout(250)
        tabs = page.locator(".tab")
        boxes = [tabs.nth(i).bounding_box() for i in range(tabs.count())]
        in_row = all(b and b["x"] >= 0 and b["x"] + b["width"] <= w and b["y"] + b["height"] <= h for b in boxes)
        tall = all(b and b["height"] >= 40 for b in boxes)
        check(f"{tag} four room tabs visible on first screen", tabs.count() == 4 and in_row, boxes)
        check(f"{tag} room tab targets are large enough (>= 40 px)", tall, [round(b["height"]) for b in boxes if b])
        strip = page.locator("#vitalsStrip")
        check(f"{tag} vitals strip shown", strip.is_visible())
        page.evaluate("window.scrollTo(0, 700)")
        page.wait_for_timeout(200)
        sb = strip.bounding_box()
        check(f"{tag} vitals strip stays stuck on scroll", sb and -1 <= sb["y"] <= 80, sb)
        sw = scroll_pair(page)
        check(f"{tag} room has no horizontal scroll", sw[0] <= sw[1], sw)
        page.click("#stripBody")
        page.wait_for_selector(".body-overlay")
        page.wait_for_timeout(200)
        check(f"{tag} strip opens the inside-body view", page.locator(".body-overlay").is_visible())
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        shot(page, f"18_room_{w}")

        for route in ["/#/learn/dka", "/#/heart", "/#/progress", "/#/score/dka"]:
            page.goto(BASE + route, wait_until="networkidle")
            page.wait_for_timeout(300)
            sw = scroll_pair(page)
            check(f"{tag} {route} has no horizontal scroll", sw[0] <= sw[1], sw)

        page.goto(BASE + "/#/heart", wait_until="networkidle")
        page.wait_for_selector("#ecgCanvas")
        page.wait_for_timeout(300)
        collapsed = "collapsed" in (page.get_attribute(".ctrl-panel", "class") or "")
        check(f"{tag} Heart Lab controls start collapsed", collapsed and page.locator("#ctrlToggle").is_visible())
        stage = page.locator(".stage-panel").bounding_box()
        mini = page.locator("#hMiniNums").bounding_box()
        check(f"{tag} Heart Lab shows stage and key numbers before controls", stage and mini and stage["y"] < mini["y"])
        page.click("#ctrlToggle")
        page.wait_for_timeout(150)
        check(f"{tag} controls expand on tap", "collapsed" not in (page.get_attribute(".ctrl-panel", "class") or ""))
        shot(page, f"19_heart_{w}")
        ctx.close()


# --------------------------------------------------------------------------------------
def block_offline(browser):
    print("\n== 6. Offline (service worker, no network) ==")
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page, "offline", allow_offline=True)
    page.goto(BASE, wait_until="networkidle")
    page.wait_for_selector(".hero-title")
    if not BASE.startswith("http://localhost") and not BASE.startswith("http://127."):
        check("offline block requires a secure origin (localhost or https)", BASE.startswith("https://"), BASE)
    page.evaluate("navigator.serviceWorker.ready")
    try:
        page.wait_for_function("() => !!navigator.serviceWorker.controller", timeout=8000)
    except Exception:
        page.reload(wait_until="networkidle")
        page.wait_for_function("() => !!navigator.serviceWorker.controller", timeout=8000)
    cached = page.evaluate("""async () => {
        const names = (await caches.keys()).filter((n) => /^medmove-v\\d+$/.test(n));
        if (!names.length) return 0;
        const c = await caches.open(names.sort().pop());
        return (await c.keys()).length;
    }""")
    check("service worker controls the page and cache is filled", page.evaluate("!!navigator.serviceWorker.controller") and cached >= 20, f"{cached} cached entries")
    shot(page, "20_online")

    ctx.set_offline(True)
    page.goto(BASE + "/#/room/dka", wait_until="domcontentloaded")
    page.wait_for_selector(".vitals-grid .vital", timeout=10000)
    check("room loads with no network", page.locator(".vitals-grid .vital").count() >= 1)
    pill = page.locator("#offlinePill")
    check("offline pill is shown", pill.is_visible() and "Offline" in pill.inner_text(), pill.inner_text() if pill.is_visible() else "hidden")

    page.click("text=How long have you felt thirsty?")
    page.wait_for_selector(".msg.patient .msg-name:has-text('scripted')", timeout=15000)
    check("AI falls back to scripted reply offline", True)
    before = page.locator("#clock").inner_text()
    advance(page, 1)
    after = page.locator("#clock").inner_text()
    check("time advances offline", before != after, f"{before} -> {after}")
    shot(page, "21_offline_room")
    page.evaluate("location.hash = '#/lab/resp'")
    page.wait_for_selector("#labMetrics", timeout=8000)
    page.evaluate("() => { const i = document.getElementById('in-vt'); i.value = '300'; i.dispatchEvent(new Event('input', { bubbles: true })); }")
    page.wait_for_timeout(120)
    check("respiratory lab runs offline", "2.1" in page.locator(".lab-metric").first.inner_text(), page.locator(".lab-metric").first.inner_text())
    page.evaluate("location.hash = '#/labs'")
    page.wait_for_selector(".lab-card", timeout=8000)
    check("lab library loads offline", page.locator(".lab-card").count() == 6, page.locator(".lab-card").count())
    page.evaluate("location.hash = '#/lounge'")
    page.wait_for_selector(".lo-card", timeout=8000)
    check("learning lounge hub loads offline", page.locator(".lo-card").count() == 7, page.locator(".lo-card").count())
    page.click("[data-tab=visuals]")
    page.wait_for_selector(".lo-fig")
    page.wait_for_function("() => { const i = document.querySelector('.lo-fig img'); return i && i.complete && i.naturalWidth > 0; }", timeout=6000)
    check("diagram images load offline", True)
    page.evaluate("location.hash = '#/lounge/lesson/resp-alveolar-ventilation'")
    page.wait_for_selector(".lesson-article h1", timeout=8000)
    check("lesson opens offline with content", "Alveolar Ventilation" in page.locator(".lesson-article h1").inner_text() and page.locator(".lesson-sec").count() >= 4)
    page.evaluate("location.hash = '#/diagnostics'")
    page.wait_for_selector(".dx-card", timeout=8000)
    check("diagnostic studio loads offline", page.locator(".dx-card").count() == 15, page.locator(".dx-card").count())
    page.evaluate("location.hash = '#/osce'")
    page.wait_for_selector(".dx-card", timeout=8000)
    check("osce studio loads offline", page.locator(".dx-card").count() == 6, page.locator(".dx-card").count())
    page.evaluate("location.hash = '#/exams'")
    page.wait_for_selector(".ex-config", timeout=8000)
    check("assessment centre loads offline", page.locator("#exStart").count() == 1 and page.locator(".ex-bank-row").count() == 7, page.locator(".ex-bank-row").count())
    page.evaluate("location.hash = '#/plan'")
    page.wait_for_selector(".pl-mrow", timeout=8000)
    check("study planner loads offline with all concepts", page.locator(".pl-mrow").count() == 26 and page.locator(".pl-section").count() == 3, page.locator(".pl-mrow").count())
    page.evaluate("location.hash = '#/cases'")
    page.wait_for_selector(".cs-card", timeout=8000)
    check("case library loads offline", page.locator(".cs-card").count() == 2 and page.locator("#csSearch").count() == 1, page.locator(".cs-card").count())

    ctx.set_offline(False)
    page.wait_for_selector("#offlinePill", state="hidden", timeout=3000)
    check("offline pill hides when back online", not pill.is_visible())
    ctx.close()



def block_labs(browser):
    print("\n== 7. Lab Library and Respiratory Lab ==")
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/labs", wait_until="networkidle")
    page.wait_for_selector(".lab-card")
    check("lab hub lists every lab", page.locator(".lab-card").count() == 6, page.locator(".lab-card").count())
    page.click("[data-system=resp]")
    check("lab hub system filter works", page.locator(".lab-card").count() == 1 and "Respiratory Lab" in page.locator(".lab-card").inner_text())
    page.click("[data-system=all]")
    page.fill("#labSearch", "alveolar")
    check("lab hub search matches concepts", page.locator(".lab-card").count() == 1)
    page.fill("#labSearch", "zzzz")
    check("lab hub empty state", page.locator(".labs-empty").count() == 1)
    page.fill("#labSearch", "")
    page.select_option("#labStatus", "planned")
    check("planned labs are labelled, not linked", page.locator(".lab-card").count() == 3 and page.locator(".lab-card a.btn").count() == 0)
    page.select_option("#labStatus", "all")
    shot(page, "22_labs_hub")

    page.locator(".lab-card", has_text="Respiratory Lab").locator("a.btn").click()
    page.wait_for_selector("#labMetrics")
    check("respiratory lab opens with ten live metrics", page.locator(".lab-metric").count() == 10 and page.locator(".lab-flag.good").count() == 1)
    page.evaluate("() => { const i = document.getElementById('in-vt'); i.value = '300'; i.dispatchEvent(new Event('input', { bubbles: true })); }")
    page.wait_for_timeout(100)
    check("tidal volume slider drives alveolar ventilation", "2.1" in page.locator(".lab-metric").first.inner_text(), page.locator(".lab-metric").first.inner_text())
    check("model flags hypercapnia from the numbers", page.locator(".lab-flag.warn, .lab-flag.danger").count() >= 1)
    lit = page.evaluate("() => { const c = document.getElementById('labCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i+1] + d[i+2] > 250) n++; return n; }")
    check("oxygen dissociation curve renders", lit > 2000, lit)
    page.click("#labReset")
    shot(page, "23_resp_explore")

    page.click("[data-mode=guided]")
    page.wait_for_selector(".gexp-item")
    check("guided experiments listed", page.locator(".gexp-item").count() == 6)
    page.click("[data-guided=deadspace]")
    page.wait_for_selector("#gRun")
    check("prediction is required before running", page.locator("#gRun").is_disabled())
    page.locator("input[name=gpred]").nth(0).check()
    page.click("#gRun")
    page.wait_for_selector(".gexp-table")
    check("guided experiment shows verdict, table and explanation", "Your prediction was right." in page.locator(".gexp-result").inner_text() and page.locator(".gexp-table tbody tr").count() >= 5 and "Alveolar ventilation falls" in page.locator(".gexp-explain").inner_text())
    page.locator(".gexp-kc .quiz-opt", has_text="4.2 L/min").click()
    page.wait_for_timeout(80)
    check("guided knowledge check gives feedback", "Correct." in page.locator(".gexp-kc .quiz-explain").inner_text())
    shot(page, "24_resp_guided")

    page.click("[data-mode=challenge]")
    page.wait_for_selector("[data-challenge]")
    page.click("[data-challenge=shunt_oxygen]")
    page.wait_for_selector("#cHint")
    page.click("#cHint")
    check("challenge hint reveals one step at a time", page.locator(".gexp-hints p").count() == 1 and "Hint 1." in page.locator(".gexp-hints").inner_text())
    page.evaluate("() => { const i = document.getElementById('in-fio2'); i.value = '40'; i.dispatchEvent(new Event('input', { bubbles: true })); }")
    page.wait_for_timeout(120)
    check("challenge solves when the goal is reached", "Solved." in page.locator(".gexp-result").inner_text(), page.locator(".gexp-result").inner_text())

    page.click("[data-mode=mastery]")
    page.click("#mStart")
    answers = ["4.2 L/min", "Increasing dead space", "Oxygenation: shunt or V/Q mismatch", "The pressure needed to inflate the lungs", "Alveolar ventilation", "PaO2 rises somewhat but does not reach the level expected without a shunt"]
    okc = 0
    for ans in answers:
        page.wait_for_selector(".lab-mode .quiz-opt:not([disabled])")
        page.locator(".lab-mode .quiz-opt", has_text=ans).first.click()
        page.wait_for_timeout(60)
        if "Correct." in page.locator(".quiz-explain").inner_text():
            okc += 1
        page.click("#mNext")
        page.wait_for_timeout(40)
    res_txt = page.locator(".gexp-result").inner_text()
    check("mastery test scores and explains every question", okc == 6 and "6 of 6 correct" in res_txt and "Passed" in res_txt, f"{okc} correct; {res_txt[:60]}")

    store = page.evaluate("JSON.parse(localStorage.getItem('medmove.v2') || '{}')")
    labs = store.get("labs", {}).get("resp", {})
    types = [e.get("type") for e in store.get("events", [])]
    check("lab progress is saved to the v2 store", "deadspace" in labs.get("guided", []) and "shunt_oxygen" in labs.get("challenges", []) and labs.get("mastery") == 6, labs)
    check("lab work logs learning events", all(t in types for t in ["lab_experiment_completed", "lab_challenge_completed", "lab_mastery_completed", "question_answered"]), types)
    page.goto(BASE + "/#/labs", wait_until="networkidle")
    page.wait_for_selector(".lab-card")
    card = page.locator(".lab-card", has_text="Respiratory Lab").inner_text().lower()
    check("hub shows lab progress after return", "1/6 guided" in card and "mastery 6" in card, card[:120])

    page.goto(BASE + "/#/lab/endocrine", wait_until="networkidle")
    check("planned lab route is honest about not being built", "not built yet" in page.locator("#view").inner_text())

    # --- Renal & Fluid Lab on the shared shell
    page.goto(BASE + "/#/lab/renal", wait_until="networkidle")
    page.wait_for_selector("#labMetrics")
    check("renal lab opens with ten live metrics", page.locator(".lab-metric").count() == 10 and page.locator(".lab-flag.good").count() == 1)
    page.evaluate("() => { const i = document.getElementById('in-adh'); i.value = '0.9'; i.dispatchEvent(new Event('input', { bubbles: true })); }")
    page.wait_for_timeout(100)
    check("renal ADH slider concentrates urine and lowers volume", "1085" in page.locator(".lab-metric", has_text="Urine osmolality").inner_text() and "0.55" in page.locator(".lab-metric", has_text="Urine volume").inner_text())
    page.click("[data-mode=challenge]")
    page.wait_for_selector("[data-challenge]")
    check("renal challenges listed", page.locator("[data-challenge]").count() == 3)
    page.click("[data-challenge=diabetes_insipidus]")
    page.wait_for_selector("#cHint")
    page.evaluate("() => { const i = document.getElementById('in-adh'); i.value = '0.3'; i.dispatchEvent(new Event('input', { bubbles: true })); }")
    page.wait_for_timeout(120)
    check("renal challenge solves when ADH reaches the goal", "Solved." in page.locator(".gexp-result").inner_text(), page.locator(".gexp-result").inner_text())
    shot(page, "25_renal_challenge")

    m = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    mp = m.new_page()
    watch(mp, "mobile-labs")
    no_ai(mp)
    for route in ["/#/labs", "/#/lab/resp"]:
        mp.goto(BASE + route, wait_until="networkidle")
        mp.wait_for_timeout(150)
        sw, iw = scroll_pair(mp)
        check(f"390x844 {route} has no horizontal scroll", sw <= iw + 1, f"{sw} > {iw}")
    m.close()
    ctx.close()



def block_lounge(browser):
    print("\n== 8. Learning Lounge ==")
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/lounge", wait_until="networkidle")
    page.wait_for_selector(".lo-card")
    check("lounge lists seven lessons", page.locator(".lo-card").count() == 7, page.locator(".lo-card").count())
    page.fill("#loSearch", "ventilation")
    page.wait_for_timeout(120)
    check("lounge search narrows lessons", 1 <= page.locator(".lo-card").count() <= 3, page.locator(".lo-card").count())
    page.fill("#loSearch", "zzzz")
    page.wait_for_timeout(100)
    check("lounge shows an honest empty state", "No lessons match" in page.locator("#loBody").inner_text())
    page.fill("#loSearch", "")
    page.wait_for_timeout(80)
    page.click("[data-system=renal]")
    check("lounge system filter works", page.locator(".lo-card").count() == 2, page.locator(".lo-card").count())
    page.click("[data-system=all]")
    shot(page, "26_lounge_hub")

    page.click("[data-tab=visuals]")
    page.wait_for_selector(".lo-fig")
    check("visual library shows 26 diagrams", page.locator(".lo-fig").count() == 26, page.locator(".lo-fig").count())
    page.wait_for_function("() => { const i = document.querySelector('.lo-fig img'); return i && i.complete && i.naturalWidth > 0; }", timeout=6000)
    check("diagram images load", True)
    page.click("[data-tab=glossary]")
    page.wait_for_selector(".lo-term")
    check("glossary lists 20 terms", page.locator(".lo-term").count() == 20, page.locator(".lo-term").count())
    page.click("[data-tab=references]")
    page.wait_for_selector(".lo-refs-big li")
    check("reference shelf lists linked sources", page.locator(".lo-refs-big li a").count() >= 5 and "OpenStax" in page.locator("#loBody").inner_text())
    page.click("[data-tab=pathway]")
    page.wait_for_selector(".lo-step")
    check("pathway lists seven ordered steps", page.locator(".lo-step").count() == 7, page.locator(".lo-step").count())

    page.click("[data-tab=lessons]")
    page.wait_for_selector(".lo-card")
    page.locator(".lo-card", has_text="Alveolar Ventilation").click()
    page.wait_for_selector(".lesson-article h1")
    check("lesson renders objectives and sections", page.locator(".lesson-article h1").inner_text().strip() == "Alveolar Ventilation" and page.locator(".lesson-objs li").count() >= 2 and page.locator(".lesson-sec").count() >= 4)
    check("lesson is labelled draft and lists references", "not clinically reviewed" in page.locator(".intro-top").inner_text().lower() and page.locator(".lo-refs a").count() >= 1)
    check("lesson links to a related lab", page.locator(".lo-related[href='#/lab/resp']").count() == 1)
    shot(page, "27_lesson")
    checks = page.evaluate("Array.from(document.querySelectorAll('.lo-check')).map(n => n.dataset.check)")
    for cid in checks:
        page.locator(f".lo-check[data-check='{cid}'] .quiz-opt").first.click()
        page.wait_for_timeout(110)
    check("every knowledge check gives an explanation", page.locator(".lo-check .quiz-explain").count() == len(checks), page.locator(".lo-check .quiz-explain").count())
    check("lesson completes after all checks", "Lesson complete" in page.locator("#lessonFoot").inner_text(), page.locator("#lessonFoot").inner_text()[:80])
    store = page.evaluate("JSON.parse(localStorage.getItem('medmove.v2') || '{}')")
    types = [e.get("type") for e in store.get("events", [])]
    check("lesson progress and events are saved", store.get("lessons", {}).get("resp-alveolar-ventilation", {}).get("done") is True and "lesson_started" in types and "lesson_completed" in types and types.count("question_answered") == len(checks), types)
    page.goto(BASE + "/#/lounge", wait_until="networkidle")
    page.wait_for_selector(".lo-card")
    check("hub shows the lesson as completed", "completed" in page.locator(".lo-card", has_text="Alveolar Ventilation").inner_text().lower())

    m = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    mp = m.new_page()
    watch(mp, "mobile-lounge")
    no_ai(mp)
    for route in ["/#/lounge", "/#/lounge/lesson/resp-gas-exchange"]:
        mp.goto(BASE + route, wait_until="networkidle")
        mp.wait_for_timeout(250)
        sw, iw = scroll_pair(mp)
        check(f"390x844 {route} has no horizontal scroll", sw <= iw + 1, f"{sw} > {iw}")
    m.close()
    ctx.close()



def block_diagnostics(browser):
    print("\n== 9. Diagnostic Interpretation Studio ==")
    abg = json.loads(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "content", "diagnostics", "abg.json"), encoding="utf-8").read())["items"]
    ex = abg[0]
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/diagnostics", wait_until="networkidle")
    page.wait_for_selector(".dx-card")
    check("diagnostic studio lists 15 exercises", page.locator(".dx-card").count() == 15, page.locator(".dx-card").count())
    page.click("[data-mod=abg]")
    check("modality filter narrows to ABG exercises", page.locator(".dx-card").count() == len(abg), page.locator(".dx-card").count())
    page.click("[data-mod=all]")
    page.fill("#dxSearch", "zzzz")
    page.wait_for_timeout(100)
    check("diagnostic search shows an empty state", "No exercises match" in page.locator("#dxList").inner_text())
    page.fill("#dxSearch", "")
    page.wait_for_timeout(80)
    shot(page, "28_diagnostic_hub")

    page.goto(BASE + "/#/diagnostics/" + ex["id"], wait_until="networkidle")
    page.wait_for_selector(".dx-report .data-table")
    report = page.locator(".dx-report").inner_text()
    check("report renders the structured values", str(ex["data"]["ph"]) in report and str(ex["data"]["paCO2_mmHg"]) in report and "pH" in report)
    check("exercise is labelled draft", "not clinically reviewed" in page.locator(".intro-top").inner_text().lower())

    # answer step 1 wrong on purpose: pick one wrong option only
    s1 = ex["steps"][0]
    if s1["kind"] == "multi_select" and len(s1["answer"]) >= 2:
        wrong = next(o["id"] for o in s1["options"] if o["id"] not in s1["answer"])
        page.locator(f"[data-opt='{wrong}']").click()
        page.click("#dxCheck")
        page.wait_for_selector(".dx-fb")
        check("wrong first answer is marked and explained", page.locator(".dx-fb.wrong").count() >= 1 and page.locator(".dx-fb.missed").count() >= 1)
        page.click("#dxRetry") if page.locator("#dxRetry").count() else None
        # restart the exercise cleanly
        page.goto(BASE + "/#/diagnostics/" + ex["id"], wait_until="networkidle")
        page.wait_for_selector(".dx-report .data-table")
        page.reload(wait_until="networkidle")
        page.wait_for_selector(".dx-report .data-table")

    # full correct run
    for st in ex["steps"]:
        if st["kind"] == "multi_select":
            for oid in st["answer"]:
                page.locator(f"[data-opt='{oid}']").click()
            page.click("#dxCheck")
            page.wait_for_selector(".dx-fb")
        elif st["kind"] == "single_select":
            page.locator(f"[data-opt='{st['answer']}']").click()
            page.click("#dxCheck")
            page.wait_for_selector(".dx-fb")
        elif st["kind"] == "numeric":
            page.fill("#dxNum", str(st["answer"]["value"]))
            page.click("#dxCheck")
            page.wait_for_selector(".quiz-explain")
        page.click("#dxNext")
        page.wait_for_timeout(100)
    total = len(ex["steps"])
    res_txt = page.locator("#dxResult").inner_text()
    check("finishing reveals the interpretation with pattern and next step", ex["interpretation"]["summary"][:40].lower() in res_txt.lower() and "pattern" in res_txt.lower() and "next step" in res_txt.lower())
    check("final score reports every step correct", f"{total} of {total} steps correct" in page.locator("#dxStepBox").inner_text(), page.locator("#dxStepBox").inner_text()[:80])
    shot(page, "29_diagnostic_done")
    store = page.evaluate("JSON.parse(localStorage.getItem('medmove.v2') || '{}')")
    dxrec = store.get("dx", {}).get(ex["id"], {})
    types = [e.get("type") for e in store.get("events", [])]
    check("exercise progress saved to the v2 store", dxrec.get("solved") is True and dxrec.get("best") == total, dxrec)
    check("step answers and completion are logged as events", types.count("question_answered") >= total and "dx_completed" in types, types)
    page.click("#dxRetry")
    page.wait_for_selector("[data-opt]")
    check("retry resets the exercise", "step 1 of" in page.locator("#dxStepBox").inner_text().lower() and page.locator("#dxResult").inner_text().strip() == "")
    page.goto(BASE + "/#/diagnostics", wait_until="networkidle")
    page.wait_for_selector(".dx-card")
    check("hub shows the exercise as solved", "solved" in page.locator(".dx-card", has_text=ex["title"]).inner_text().lower())

    m = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    mp = m.new_page()
    watch(mp, "mobile-dx")
    no_ai(mp)
    for route in ["/#/diagnostics", "/#/diagnostics/" + ex["id"]]:
        mp.goto(BASE + route, wait_until="networkidle")
        mp.wait_for_timeout(250)
        sw, iw = scroll_pair(mp)
        check(f"390x844 {route} has no horizontal scroll", sw <= iw + 1, f"{sw} > {iw}")
    m.close()
    ctx.close()



def block_osce(browser):
    print("\n== 10. OSCE and Clinical Skills Studio ==")
    hist = json.loads(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "content", "osce", "history.json"), encoding="utf-8").read())["items"]
    st = next(x for x in hist if x["id"] == "osce.history.001")
    f1, f2 = st["patientFacts"][0], st["patientFacts"][1]
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/osce", wait_until="networkidle")
    page.wait_for_selector(".dx-card")
    check("osce hub lists six stations", page.locator(".dx-card").count() == 6, page.locator(".dx-card").count())
    page.click("[data-type=history_taking]")
    check("station type filter narrows to history stations", page.locator(".dx-card").count() == 2, page.locator(".dx-card").count())
    page.click("[data-type=all]")
    page.fill("#osSearch", "zzzz")
    page.wait_for_timeout(100)
    check("station search shows an empty state", "No stations match" in page.locator("#osList").inner_text())
    page.fill("#osSearch", "")
    page.wait_for_timeout(80)
    shot(page, "30_osce_hub")

    page.goto(BASE + "/#/osce/" + st["id"], wait_until="networkidle")
    page.wait_for_selector("#osStart")
    brief = page.locator("#osBody").inner_text()
    check("station brief shows instructions, context and pass mark", st["instructions"][:40].lower() in brief.lower() and st["patientContext"][:30].lower() in brief.lower() and f"{st['rubric']['passPercent']}%" in brief)
    page.click("#osStart")
    page.wait_for_selector(".os-chat .msg.patient")
    check("starting the station shows the patient opening line", st["openingLine"][:25].lower() in page.locator(".os-chat").inner_text().lower())

    page.locator(f"[data-fact='{f1['id']}']").click()
    page.wait_for_timeout(120)
    chat_txt = page.locator(".os-chat").inner_text()
    check("a suggested question gets the matching scripted fact", f1["fact"][:30].lower() in chat_txt.lower())
    auto_item = next(c for c in st["checklist"] if c["auto"] == "fact" and f1["id"] in c["factIds"])
    check("asking the fact auto-ticks its checklist item", page.locator(".os-check.os-auto.done").count() >= 1)
    page.fill("#osAsk", "Can you tell me about " + f2["topic"] + "?")
    page.click("#osSend")
    page.wait_for_timeout(120)
    check("free-text question by topic gets its fact", f2["fact"][:30].lower() in page.locator(".os-chat").inner_text().lower())
    page.fill("#osAsk", "What is your favourite colour?")
    page.click("#osSend")
    page.wait_for_timeout(120)
    check("an unknown question gets a gentle scripted fallback", "don" in page.locator(".os-chat .msg.patient").last.inner_text().lower() and "understand" in page.locator(".os-chat .msg.patient").last.inner_text().lower())
    manual_item = next(c for c in st["checklist"] if c["auto"] == "manual")
    task1 = st["requiredTasks"][0]
    page.locator(f"[data-cl='{manual_item['id']}']").check()
    page.locator(f"[data-task='{task1['id']}']").check()
    page.click("#osFinish")
    page.wait_for_selector(".os-feedback")
    fb = page.locator(".os-feedback").inner_text()
    check("feedback shows a weighted percentage and pass state", "%" in fb and ("passed" in fb.lower()) and "weighted points" in fb.lower())
    check("feedback breaks down by domain and lists missed critical steps", page.locator(".os-domain-row").count() >= 2 and ("Critical steps missed" in fb or "No critical steps missed" in fb))
    check("feedback shows model approach and indicative band", page.locator(".os-feedback ol.lo-list li").count() >= 5 and "Indicative rating band" in fb)
    check("feedback lists station sources and draft label", page.locator(".lo-refs li").count() >= 1 and "not clinically reviewed" in page.locator("#osBody").inner_text().lower())
    store = page.evaluate("JSON.parse(localStorage.getItem('medmove.v2') || '{}')")
    rec = store.get("osce", {}).get(st["id"], {})
    types = [e.get("type") for e in store.get("events", [])]
    check("station attempt saved and logged", rec.get("attempts") == 1 and isinstance(rec.get("best"), int) and "osce_attempted" in types, rec)
    shot(page, "31_osce_feedback")
    page.click("#osRetry")
    page.wait_for_selector(".os-chat .msg.patient")
    check("retry restarts the station cleanly", page.locator(".os-chat .msg").count() == 1 and page.locator("[data-fact]").count() == len(st["patientFacts"]))
    page.goto(BASE + "/#/osce", wait_until="networkidle")
    page.wait_for_selector(".dx-card")
    check("hub shows the station as attempted", "attempted" in page.locator(".dx-card", has_text=st["title"][:25]).first.inner_text().lower())

    m = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    mp = m.new_page()
    watch(mp, "mobile-osce")
    no_ai(mp)
    for route in ["/#/osce", "/#/osce/" + st["id"]]:
        mp.goto(BASE + route, wait_until="networkidle")
        mp.wait_for_timeout(250)
        if mp.locator("#osStart").count():
            mp.click("#osStart")
            mp.wait_for_timeout(200)
        sw, iw = scroll_pair(mp)
        check(f"390x844 {route} has no horizontal scroll", sw <= iw + 1, f"{sw} > {iw}")
    m.close()
    ctx.close()


def block_exams(browser):
    print("\n== 11. Examination and Assessment Centre ==")
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "content", "questions")
    items = []
    for f in sorted(os.listdir(root)):
        if f.endswith(".json"):
            items += json.loads(open(os.path.join(root, f), encoding="utf-8").read())["items"]
    by_id = {i["id"]: i for i in items}

    def answer_current(page, item, correct=True):
        t = item["type"]
        if t in ("single_best_answer", "multiple_select"):
            opts = [o["id"] for o in item["options"]]
            want = item["answer"] if t == "multiple_select" else [item["answer"]]
            if correct:
                pick = want
            else:
                wrong = [o for o in opts if o not in want]
                pick = wrong[:1] if t == "multiple_select" else wrong[:1]
            for oid in pick:
                page.locator(f"#exAnswer [data-opt='{oid}']").click()
                page.wait_for_timeout(40)
        elif t == "calculation":
            val = item["answer"]["value"] if correct else str(item["answer"]["value"] + 50)
            page.fill("#exNum", str(val))
        else:
            val = item["answer"]["accepted"][0] if correct else "zzzz"
            page.fill("#exText", val)

    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/exams", wait_until="networkidle")
    page.wait_for_selector(".ex-config")
    hub = page.locator("#view").inner_text()
    check("assessment hub shows the bank size and seven systems", "40 original questions" in hub and page.locator(".ex-bank-row").count() == 7, page.locator(".ex-bank-row").count())
    check("hub lists the four question types", page.locator("#exBank").locator("..").locator(".pill").count() >= 4 and "Single best answer: 26" in hub.replace("\n", " ").replace("SINGLE BEST ANSWER", "Single best answer").replace("MULTIPLE SELECT", "Multiple select").replace("CALCULATION", "Calculation").replace("SHORT ANSWER", "Short answer"))
    check("hub labels content as draft and not clinically reviewed", "not clinically reviewed" in hub.lower())
    page.click(".ex-mode[data-mode=timed]")
    check("choosing timed mode updates the start button", "timed exam (10 min)" in page.locator("#exStartLabel").inner_text().lower(), page.locator("#exStartLabel").inner_text())
    page.click(".ex-mode[data-mode=practice]")
    page.select_option("#exSystem", "resp")
    check("choosing a system caps the paper at its pool", "start practice (6 questions)" in page.locator("#exStartLabel").inner_text().lower(), page.locator("#exStartLabel").inner_text())
    page.select_option("#exSystem", "all")
    page.select_option("#exCount", "10")
    shot(page, "32_exams_hub")
    page.click("#exStart")
    page.wait_for_selector(".ex-q[data-qid]")
    check("practice runner shows question one of ten with no feedback yet", "question 1 of 10" in page.locator(".ex-q .dx-card-head").inner_text().lower() and page.locator(".ex-explain").count() == 0)
    check("practice shows options or an input matching the question type", page.locator("#exAnswer .quiz-opt, #exAnswer #exNum, #exAnswer #exText").count() >= 1)

    practice_correct = 0
    for i in range(10):
        page.wait_for_selector(".ex-q[data-qid]")
        qid = page.locator(".ex-q").get_attribute("data-qid")
        item = by_id[qid]
        if i == 2:
            page.click("#exHint")
            page.wait_for_selector(".gexp-hints")
            check("hint button reveals the question hint", item["hints"][0][:25].lower() in page.locator(".gexp-hints").inner_text().lower())
            page.select_option("#exConf", "4")
        want_correct = i < 3
        if i == 0 and page.locator("#exAnswer .quiz-opt").count():
            check("disabling check until an answer is chosen", page.locator("#exCheck").is_disabled())
        answer_current(page, item, want_correct)
        page.click("#exCheck")
        page.wait_for_selector(".ex-explain")
        res = page.locator(".ex-explain .gexp-result").inner_text().lower()
        if want_correct:
            practice_correct += 1
            check(f"practice Q{i + 1} correct feedback shows the explanation", "correct" in res and len(page.locator(".ex-explain").inner_text()) > 80, res)
        else:
            check(f"practice Q{i + 1} wrong feedback reveals the correct answer", "not quite" in res and len(item["explanation"]["correct"].split(".")[0]) > 5, res)
        if i == 1 and item.get("options"):
            check("practice feedback explains every option", page.locator(".dx-fb-list .dx-fb").count() >= 2, page.locator(".dx-fb-list .dx-fb").count())
        if i == 2:
            st = page.evaluate("JSON.parse(localStorage.getItem('medmove.v2') || '{}')")
            ev = [e for e in st.get("events", []) if e.get("objectId") == "q:" + qid and e.get("type") == "question_answered"]
            check("confidence rating is logged with the answer", len(ev) == 1 and ev[0].get("confidence") == 4 and ev[0].get("correct") is True, ev)
        page.click("#exNext")
        page.wait_for_timeout(60)

    page.wait_for_selector("#exReport")
    rep = page.locator("#exReport").inner_text()
    score_txt = page.locator("#exReport .os-score b").inner_text()
    check("practice report shows the score", score_txt.strip() == f"{practice_correct * 10}%" and f"{practice_correct} of 10 correct" in rep.lower(), score_txt)
    check("report breaks the score down by system", page.locator(".ex-report-grid .os-domain-row").count() >= 1)
    check("report lists every question for review", page.locator(".ex-review").count() == 10, page.locator(".ex-review").count())
    check("report flags topics to revisit and avoids claiming competence", "not a measure of clinical competence" in rep.lower())
    page.locator(".ex-review summary").first.click()
    page.wait_for_timeout(80)
    rev = page.locator(".ex-review").first.inner_text().lower()
    check("opening a review item shows your answer, the correct answer and why", "your answer" in rev and "correct answer" in rev and "why" in rev)
    st = page.evaluate("JSON.parse(localStorage.getItem('medmove.v2') || '{}')")
    sess = st.get("exams", {}).get("sessions", [])
    qa = [e for e in st.get("events", []) if e.get("type") == "question_answered" and (e.get("meta") or {}).get("exam") == "practice"]
    qc = [e for e in st.get("events", []) if e.get("type") == "quiz_completed" and str(e.get("objectId", "")).startswith("exam:")]
    check("practice session is saved with its score", len(sess) == 1 and sess[0]["mode"] == "practice" and sess[0]["total"] == 10 and sess[0]["correct"] == practice_correct and isinstance(sess[0]["seconds"], int), sess)
    check("every practice answer and the session completion are logged", len(qa) == 10 and len(qc) == 1 and qc[0]["meta"]["percent"] == practice_correct * 10, f"{len(qa)} answers, {len(qc)} completions")
    shot(page, "33_exams_report")
    page.click("#exHome")
    page.wait_for_selector(".ex-config")
    check("hub lists the finished session", page.locator(".ex-history-row").count() == 1 and str(practice_correct * 10) + "%" in page.locator(".ex-history-row").inner_text())

    # ---- timed examination
    page.click(".ex-mode[data-mode=timed]")
    page.select_option("#exCount", "10")
    page.wait_for_timeout(60)
    page.click("#exStart")
    page.wait_for_selector("#exTimer")
    check("timed exam shows a countdown and ten navigation buttons", bool(re.search(r"\d\d:\d\d left", page.locator("#exTimer").inner_text(), re.I)) and page.locator("#exNav .ex-nav-btn").count() == 10, page.locator("#exTimer").inner_text())
    check("timed exam has no feedback or hint controls", page.locator("#exCheck").count() == 0 and page.locator("#exHint").count() == 0 and page.locator(".ex-explain").count() == 0)
    page.once("dialog", lambda d: d.dismiss())
    page.click("#exSubmit")
    page.wait_for_timeout(120)
    check("submitting with unanswered questions asks for confirmation first", page.locator("#exTimer").count() == 1 and page.locator("#exReport").count() == 0)
    qids = []
    expected = 0
    for i in range(10):
        page.locator(f"#exNav [data-nav-q='{i}']").click()
        page.wait_for_timeout(60)
        qid = page.locator(".ex-q").get_attribute("data-qid")
        item = by_id[qid]
        ok_ans = (i != 1)
        if i == 1:
            answer_current(page, item, False)
        else:
            answer_current(page, item, True)
            expected += 1
        page.wait_for_timeout(50)
        cls = page.locator(f"#exNav [data-nav-q='{i}']").get_attribute("class") or ""
        # calc/short answers typed as numbers/words count as answered
        check(f"timed Q{i + 1} nav button marks it answered", "done" in cls, cls)
        if i == 0:
            page.click("#exFlag")
            page.wait_for_timeout(60)
            check("flagging a question marks it in the navigation", "flag" in (page.locator("#exNav [data-nav-q='0']").get_attribute("class") or "") and "flagged" in page.locator("#exFlag").inner_text().lower())
            page.locator("#exNav [data-nav-q='1']").click()
            page.wait_for_timeout(60)
            page.click("#exPrev")
            page.wait_for_timeout(60)
            check("returning to a question keeps the chosen answer", page.locator("#exAnswer .quiz-opt.sel, #exAnswer #exNum, #exAnswer #exText").count() >= 1)
    page.click("#exSubmit")
    page.wait_for_selector("#exReport")
    tscore = page.locator("#exReport .os-score b").inner_text().strip()
    check("timed report shows the exam score and pass styling", tscore == f"{expected * 10}%" and "pass" in (page.locator("#exReport .os-score").get_attribute("class") or ""), tscore)
    check("timed report lists correct and missed marks", page.locator(".ex-review-mark.ok").count() == expected and page.locator(".ex-review-mark.no").count() == 1)
    st = page.evaluate("JSON.parse(localStorage.getItem('medmove.v2') || '{}')")
    sess = st.get("exams", {}).get("sessions", [])
    qc = [e for e in st.get("events", []) if e.get("type") == "quiz_completed" and (e.get("meta") or {}).get("mode") == "timed"]
    check("timed session is saved separately", len(sess) == 2 and sess[1]["mode"] == "timed" and sess[1]["correct"] == expected and len(qc) == 1 and qc[0]["meta"]["percent"] == expected * 10, sess)
    shot(page, "34_exams_timed_report")

    m = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    mp = m.new_page()
    watch(mp, "mobile-exams")
    no_ai(mp)
    mp.goto(BASE + "/#/exams", wait_until="networkidle")
    mp.wait_for_selector(".ex-config")
    sw, iw = scroll_pair(mp)
    check("390x844 exams hub has no horizontal scroll", sw <= iw + 1, f"{sw} > {iw}")
    mp.click("#exStart")
    mp.wait_for_selector(".ex-q[data-qid]")
    sw, iw = scroll_pair(mp)
    check("390x844 practice runner has no horizontal scroll", sw <= iw + 1, f"{sw} > {iw}")
    mp.click("#exQuit")
    mp.wait_for_selector(".ex-config")
    mp.click(".ex-mode[data-mode=timed]")
    mp.click("#exStart")
    mp.wait_for_selector("#exTimer")
    sw, iw = scroll_pair(mp)
    check("390x844 timed runner has no horizontal scroll", sw <= iw + 1, f"{sw} > {iw}")
    m.close()
    ctx.close()


def block_plan(browser):
    print("\n== 12. Study Planner and Mastery Coach ==")
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "content", "questions")
    items = []
    for f in sorted(os.listdir(root)):
        if f.endswith(".json"):
            items += json.loads(open(os.path.join(root, f), encoding="utf-8").read())["items"]
    by_id = {i["id"]: i for i in items}

    def correct_text(item):
        t = item["type"]
        if t == "single_best_answer":
            return next(o["text"] for o in item["options"] if o["id"] == item["answer"])
        if t == "multiple_select":
            return " + ".join(o["text"] for o in item["options"] if o["id"] in item["answer"])
        if t == "calculation":
            return f"{item['answer']['value']} {item['answer']['unit']}"
        return item["answer"]["accepted"][0]

    def answer_wrong(page, item):
        t = item["type"]
        if t in ("single_best_answer", "multiple_select"):
            opts = [o["id"] for o in item["options"]]
            want = item["answer"] if t == "multiple_select" else [item["answer"]]
            wrong = [o for o in opts if o not in want][:1]
            for oid in wrong:
                page.locator(f"#exAnswer [data-opt='{oid}']").click()
                page.wait_for_timeout(40)
        elif t == "calculation":
            page.fill("#exNum", str(item["answer"]["value"] + 50))
        else:
            page.fill("#exText", "zzzz")

    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/plan", wait_until="networkidle")
    page.wait_for_selector(".pl-mrow")
    empty = page.locator("#view").inner_text().lower()
    check("planner starts empty with honest states", page.locator(".pl-rec").count() == 0 and "nothing to recommend yet" in empty and "review queue is empty" in empty)
    check("planner lists all 26 concepts as not started", page.locator(".pl-mrow").count() == 26 and page.locator('.pl-mrow[data-level="not_started"]').count() == 26)
    stats0 = page.locator("#plStats").inner_text()
    check("planner stats show no activity yet", "0/26" in stats0 and "0 of 0 answers" in stats0.lower() and "\u2014" in stats0, stats0)
    shot(page, "35_plan_empty")

    # Miss ten questions in a practice paper to create review cards and weak-topic evidence.
    page.goto(BASE + "/#/exams", wait_until="networkidle")
    page.wait_for_selector(".ex-config")
    page.select_option("#exCount", "10")
    page.click("#exStart")
    page.wait_for_selector(".ex-q[data-qid]")
    missed_concepts = set()
    for i in range(10):
        page.wait_for_selector(".ex-q[data-qid]")
        item = by_id[page.locator(".ex-q").get_attribute("data-qid")]
        missed_concepts.update(item.get("concepts") or [])
        answer_wrong(page, item)
        page.click("#exCheck")
        page.wait_for_selector(".ex-explain")
        page.click("#exNext")
        page.wait_for_timeout(50)
    page.wait_for_selector("#exReport")
    check("exam report links missed questions to the study planner", "open the study planner" in page.locator("#exReport").inner_text().lower() and page.locator('#exReport a[href="#/plan"]').count() >= 1)
    page.click('#exReport a[href="#/plan"]')
    page.wait_for_selector(".pl-mrow")
    stats = page.locator("#plStats").inner_text()
    check("planner stats now count the review cards due", page.locator(".pl-stat-big").nth(2).inner_text().strip() == "10", page.locator(".pl-stat-big").nth(2).inner_text())
    check("planner shows recommendations citing the missed answers", page.locator(".pl-rec").count() >= 3)
    crecs = page.locator('.pl-rec[data-type="concept"]')
    check("concept recommendations carry a reason built from real events", crecs.count() >= 1 and any(w in crecs.first.locator(".pl-rec-reason").inner_text().lower() for w in ["missed", "confidently"]), crecs.first.locator(".pl-rec-reason").inner_text() if crecs.count() else "")
    crecs.first.locator(".pl-rec-why summary").click()
    why = crecs.first.locator(".pl-rec-why").inner_text().lower()
    check("recommendation explains its priority arithmetic", "0.30 x weakness" in why and "0.25 x overdue" in why)
    rrec = page.locator('.pl-rec[data-type="review"]')
    prios = [float(re.search(r"\d+\.\d+", t).group(0)) for t in page.locator(".pl-rec .pl-rec-top .pill:last-child").all_inner_texts()]
    check("recommendations are ranked by priority and review cards link to the review runner", prios == sorted(prios, reverse=True) and page.locator('.pl-rec[data-type="review"] a[href="#/plan/review"]').count() == rrec.count() and page.locator('.pl-rec[data-type="review"]').evaluate_all("els => els.every(e => e.innerText.toLowerCase().includes('due now'))"), prios)
    check("review queue lists the ten due cards", page.locator("#plQueue .pl-qrow").count() == 10 and page.locator("#plQueue .pl-qrow .pill-amber").count() == 10)
    check("mastery tracks touched concepts as in progress", page.locator('.pl-mrow[data-level="in_progress"]').count() == len(missed_concepts) and page.locator('.pl-mrow[data-level="not_started"]').count() == 26 - len(missed_concepts), f"{len(missed_concepts)} concepts")
    check("mastery rows show evidence from real answers", "answers correct" in page.locator('.pl-mrow[data-level="in_progress"]').first.inner_text().lower())
    page.click('#plFilters [data-level="not_started"]')
    check("mastery level filter narrows the list", page.locator(".pl-mrow").count() == 26 - len(missed_concepts))
    page.click('#plFilters [data-level="all"]')
    page.select_option("#plSystem", "resp")
    systems = set(page.locator(".pl-mrow").evaluate_all("els => els.map(e => e.dataset.system)"))
    check("mastery system filter narrows the list", systems == {"resp"} and 0 < page.locator(".pl-mrow").count() < 26, systems)
    page.select_option("#plSystem", "all")
    shot(page, "36_plan_dashboard")

    # Review session: reveal, self-rate and reschedule every card.
    page.click('#plQueue a[href="#/plan/review"]')
    page.wait_for_selector(".pl-card")
    ratings = [2, 1, 0, 3, 2, 2, 0, 1, 2, 3]
    for i in range(10):
        page.wait_for_selector(".pl-card")
        card_id = page.locator(".pl-card").get_attribute("data-card")
        item = by_id.get(card_id[2:]) if card_id.startswith("q:") else None
        check(f"review card {i + 1} starts without the answer", page.locator("#plAnswer").count() == 0 and page.locator("#plReveal").count() == 1)
        if i == 0 and item:
            check("review card front shows the question and its options", item["question"][:30].lower() in page.locator(".pl-card").inner_text().lower())
        page.click("#plReveal")
        page.wait_for_selector("#plAnswer")
        ans = page.locator("#plAnswer").inner_text().lower()
        if i == 0 and item:
            check("revealing shows the correct answer and why", correct_text(item)[:25].lower() in ans and item["explanation"]["correct"][:25].lower() in ans)
            check("all four rating buttons are offered", page.locator("#plRate [data-q]").count() == 4)
        page.locator(f"#plRate [data-q='{ratings[i]}']").click()
        page.wait_for_timeout(50)
    page.wait_for_selector("#plDone")
    done_txt = page.locator("#plDone").inner_text().lower()
    check("review session ends with a summary and the next due labels", "review session complete" in done_txt and page.locator("#plDone .pl-uprow").count() == 10)
    st = page.evaluate("JSON.parse(localStorage.getItem('medmove.v2') || '{}')")
    reviews = st.get("reviews", {})
    rc = [e for e in st.get("events", []) if e.get("type") == "review_completed"]
    rs = [e for e in st.get("events", []) if e.get("type") == "review_scheduled"]
    check("all ten cards are saved with future due dates", len(reviews) == 10 and all(r["due"] > r["created"] - 1 and r["due"] > 0 for r in reviews.values()))
    check("review ratings drive the schedule (again in 10 min, good for a day)", sum(1 for r in reviews.values() if r["interval"] == 0 and r["lapses"] == 1) == 2 and sum(1 for r in reviews.values() if r["interval"] >= 1) == 8, [(r["interval"], r["lapses"]) for r in reviews.values()])
    check("every review is logged with its quality and correctness", len(rc) == 10 and len(rs) == 10 and sorted(e["meta"]["quality"] for e in rc) == sorted(ratings) and all(e["correct"] == (e["meta"]["quality"] > 0) for e in rc))
    shot(page, "37_plan_review_done")
    page.click('#plDone a[href="#/plan"]')
    page.wait_for_selector(".pl-mrow")
    qtxt = page.locator("#plQueue").inner_text().lower()
    check("planner shows nothing due and ten scheduled later", page.locator("#plQueue .pill-amber").count() == 0 and page.locator("#plQueue .pl-uprow").count() == 8 and "scheduled later (10)" in qtxt and "and 2 more" in qtxt and page.locator('.pl-rec[data-type="review"]').count() == 0, qtxt[:120])
    check("planner stat counts scheduled cards", page.locator(".pl-stat-big").nth(2).inner_text().strip() == "0" and "10 scheduled later" in page.locator("#plStats").inner_text())
    check("concept recommendations remain after review", page.locator('.pl-rec[data-type="concept"]').count() >= 1)

    # Progress page links to the planner.
    page.goto(BASE + "/#/progress", wait_until="networkidle")
    page.wait_for_selector(".progress-grid")
    check("progress page links to the study planner", page.locator('a[href="#/plan"]').count() >= 1)

    m = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    mp = m.new_page()
    watch(mp, "mobile-plan")
    no_ai(mp)
    for route in ["/#/plan", "/#/plan/review"]:
        mp.goto(BASE + route, wait_until="networkidle")
        mp.wait_for_timeout(300)
        sw, iw = scroll_pair(mp)
        check(f"390x844 {route} has no horizontal scroll", sw <= iw + 1, f"{sw} > {iw}")
    scrolled = mp.evaluate("() => { window.scrollTo(500, 0); return window.scrollX; }")
    mp.wait_for_timeout(100)
    check("390x844 top bar fits with the planner route active", scrolled == 0)
    m.close()
    ctx.close()


def block_cases(browser):
    print("\n== 13. Clinical Case Library ==")
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/cases", wait_until="networkidle")
    page.wait_for_selector(".cs-card")
    hub = page.locator("#view").inner_text().lower()
    check("case library lists both live cases", page.locator(".cs-card").count() == 2 and "clinical case library" in hub and "2 live patient cases" in hub)
    dka = page.locator('.cs-card[data-case="dka"]')
    ana = page.locator('.cs-card[data-case="ana"]')
    dtxt = dka.inner_text().lower()
    check("case card shows title, subtitle, patient and setting", "the thirsty teen" in dtxt and "diabetic ketoacidosis" in dtxt and "aster bekele" in dtxt and "emergency department" in dtxt)
    check("case card shows difficulty, duration and attempt status", "intermediate" in dtxt and "10 min" in dtxt and "not attempted yet" in dtxt and "advanced" in ana.inner_text().lower())
    check("case card lists objectives, skills and concepts", dka.locator(".cs-objs li").count() == 4 and dka.locator(".cs-skills li").count() >= 5 and dka.locator(".lab-concept-row .pill").count() >= 4)
    check("case cards link to the existing case room routes", dka.locator('a.btn-primary[href="#/case/dka"]').count() == 1 and ana.locator('a.btn-primary[href="#/case/ana"]').count() == 1 and dka.locator('a[href="#/learn/dka"]').count() >= 1)
    check("case cards label content as draft and not clinically reviewed", "not clinically reviewed" in hub and "draft educational content" in hub)
    check("system chips cover the systems the cases belong to", page.locator("#csSystems [data-system]").count() == 5, page.locator("#csSystems [data-system]").count())
    page.click('#csSystems [data-system="endocrine"]')
    check("system filter narrows to the matching case", page.locator(".cs-card").count() == 1 and page.locator('.cs-card[data-case="dka"]').count() == 1)
    page.click('#csSystems [data-system="immune"]')
    check("another system shows the other case", page.locator(".cs-card").count() == 1 and page.locator('.cs-card[data-case="ana"]').count() == 1)
    page.click('#csSystems [data-system="all"]')
    page.fill("#csSearch", "adrenaline")
    page.wait_for_timeout(100)
    check("search finds the case by a management keyword", page.locator(".cs-card").count() == 1 and page.locator('.cs-card[data-case="ana"]').count() == 1 and "1 of 2 cases" in page.locator("#csCount").inner_text())
    page.fill("#csSearch", "zzzz")
    page.wait_for_timeout(100)
    check("search shows an empty state when nothing matches", "No cases match" in page.locator("#csList").inner_text() and page.locator(".cs-card").count() == 0)
    page.fill("#csSearch", "")
    page.wait_for_timeout(100)
    dka.locator(".cs-sources summary").click()
    page.wait_for_timeout(80)
    src = dka.locator(".cs-sources").inner_text().lower()
    check("sources panel lists cited references and review status", dka.locator(".lo-refs li").count() >= 2 and dka.locator('.lo-refs a[target="_blank"]').count() >= 2 and "review status: draft" in src and "not clinically reviewed" in src)
    shot(page, "38_cases_hub")
    dka.locator('a.btn-primary[href="#/case/dka"]').click()
    page.wait_for_selector(".intro-card")
    check("starting a case opens the existing intro page", "The Thirsty Teen" in page.locator(".intro-card h1").inner_text() and page.locator('.intro-top a[href="#/cases"]').count() == 1)
    page.click('a[href="#/room/dka"]')
    page.wait_for_selector(".vitals-grid .vital")
    check("entering the room from the library still runs the simulation", page.locator(".vitals-grid .vital").count() >= 1 and "The Thirsty Teen" in page.locator("#view").inner_text())
    page.goto(BASE + "/#/progress", wait_until="networkidle")
    page.wait_for_selector(".progress-grid")
    page.goto(BASE + "/#/cases", wait_until="networkidle")
    page.wait_for_selector(".cs-card")

    m = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    mp = m.new_page()
    watch(mp, "mobile-cases")
    no_ai(mp)
    mp.goto(BASE + "/#/cases", wait_until="networkidle")
    mp.wait_for_selector(".cs-card")
    sw, iw = scroll_pair(mp)
    check("390x844 case library has no horizontal scroll", sw <= iw + 1, f"{sw} > {iw}")
    check("390x844 case library shows both cases", mp.locator(".cs-card").count() == 2)
    mp.locator(".cs-sources summary").first.click()
    mp.wait_for_timeout(80)
    sw, iw = scroll_pair(mp)
    check("390x844 case library stays within the screen with sources open", sw <= iw + 1, f"{sw} > {iw}")
    m.close()
    ctx.close()


def block_sweep(browser):
    print("\n== 14. Bug sweep regressions ==")
    here = os.path.dirname(os.path.abspath(__file__))
    hist = json.loads(open(os.path.join(here, "..", "content", "osce", "history.json"), encoding="utf-8").read())["items"]
    st = next(x for x in hist if x["id"] == "osce.history.001")
    lesson = json.loads(open(os.path.join(here, "..", "content", "lounge", "lessons", "resp-alveolar-ventilation.json"), encoding="utf-8").read())

    # ---- install button hidden, header fits phones, active nav
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/", wait_until="networkidle")
    page.wait_for_selector(".hero-title")
    check("install button stays hidden until the app is installable", not page.locator("#installBtn").is_visible() and page.locator("#installBtn").evaluate("el => getComputedStyle(el).display") == "none")
    check("home highlights the Home nav item with aria-current", page.locator('.nav-link[data-nav="home"]').get_attribute("aria-current") == "page" and page.locator(".nav-link.active").count() == 1)
    home_txt = page.locator("#view").inner_text()
    check("home no longer claims an outdated first-load size", "85 KB" not in home_txt and "Heart Lab has four challenges" in home_txt)

    page.goto(BASE + "/#/exams", wait_until="networkidle")
    page.wait_for_selector(".ex-config")
    check("routes without a nav tab highlight no wrong nav item", page.locator(".nav-link.active").count() == 0 and page.locator(".nav-link[aria-current]").count() == 0)
    page.goto(BASE + "/#/plan", wait_until="networkidle")
    page.wait_for_selector(".pl-mrow")
    check("the Plan nav item is marked current on the planner", page.locator('.nav-link[data-nav="plan"]').get_attribute("aria-current") == "page")

    # ---- heart draft pill, labs draft note, room send label
    page.goto(BASE + "/#/heart", wait_until="networkidle")
    page.wait_for_selector("#ecgCanvas")
    check("Heart Lab carries a draft label", "draft" in page.locator(".heart-head").inner_text().lower() and "not clinically reviewed" in page.locator("#view").inner_text().lower() or "draft teaching model" in page.locator(".heart-head").inner_text().lower())
    page.goto(BASE + "/#/labs", wait_until="networkidle")
    page.wait_for_selector(".lab-card")
    check("Lab Library carries a draft disclaimer", "not clinically reviewed" in page.locator("#view").inner_text().lower())
    page.goto(BASE + "/#/room/dka", wait_until="networkidle")
    page.wait_for_selector("#chatForm")
    check("room send button has an accessible name", page.locator('#chatForm button[type="submit"]').get_attribute("aria-label") == "Send question")

    # ---- async route change is not overwritten by a slow view load
    ctx.close()
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, service_workers="block")
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    gate = threading.Event()
    def slow(route):
        gate.wait(6)
        route.continue_()
    page.route("**/content/manifest.json", slow)
    page.goto(BASE + "/#/exams", wait_until="domcontentloaded")
    page.wait_for_timeout(200)
    page.evaluate("location.hash = '#/'")
    page.wait_for_timeout(200)
    gate.set()
    page.wait_for_timeout(900)
    check("a slow exams load does not overwrite the route the user moved to", page.locator(".hero-title").count() == 1 and page.locator("#exStart").count() == 0 and page.evaluate("location.hash") == "#/")
    page.unroute("**/content/manifest.json")
    ctx.close()

    # ---- Try again on failed content loads actually retries
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, service_workers="block")
    page = ctx.new_page()
    watch(page, "sweep-retry", allow_abort=True)
    no_ai(page)
    for route, sel, want in [("/#/exams", ".ex-config", None), ("/#/diagnostics", ".dx-card", 15), ("/#/osce", ".dx-card", 6)]:
        page.route("**/content/manifest.json", lambda r: r.abort())
        page.goto(BASE + route, wait_until="domcontentloaded")
        page.wait_for_selector("#retryLoad", timeout=8000)
        err = page.locator("#view").inner_text().lower()
        page.unroute("**/content/manifest.json")
        page.click("#retryLoad")
        page.wait_for_selector(sel, timeout=8000)
        ok = page.locator(sel).count() >= 1 if want is None else page.locator(sel).count() == want
        check(f"Try again reloads {route} after a failed content load", "could not load" in err and ok)
    ctx.close()

    # ---- mastery is not polluted by non-answer events; clear progress clears v2
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/osce/osce.history.001", wait_until="networkidle")
    page.wait_for_selector("#osStart")
    page.click("#osStart")
    page.wait_for_selector(".os-chat .msg.patient")
    page.click("#osFinish")
    page.wait_for_selector(".os-feedback")
    page.goto(BASE + "/#/plan", wait_until="networkidle")
    page.wait_for_selector(".pl-mrow")
    stats = page.locator("#plStats").inner_text().lower()
    cid = st["concepts"][0]
    row = page.locator(f'.pl-mrow[data-concept="{cid}"]')
    check("a failed OSCE station never counts as a wrong answer", "0 of 0 answers" in stats and row.locator(".pl-evidence").inner_text().lower().startswith("1 osce station attempted"), row.locator(".pl-evidence").inner_text())
    check("no recommendation claims the student missed an answer", "missed" not in page.locator("#plRecs").inner_text().lower())

    page.goto(BASE + "/#/lounge/lesson/resp-alveolar-ventilation", wait_until="networkidle")
    page.wait_for_selector(".lesson-article h1")
    page.goto(BASE + "/#/progress", wait_until="networkidle")
    page.wait_for_selector(".progress-grid")
    page.click("#clearData")
    page.wait_for_timeout(120)
    page.click("#clearData")
    page.wait_for_timeout(200)
    leftover = page.evaluate("localStorage.getItem('medmove.v2')")
    v1 = page.evaluate("JSON.parse(localStorage.getItem('medmove.v1') || '{}')")
    check("Clear saved progress removes the learning store as well as v1", leftover is None and not (v1.get("cases") or ""), leftover)
    page.goto(BASE + "/#/plan", wait_until="networkidle")
    page.wait_for_selector(".pl-mrow")
    check("planner is empty again after clearing progress", "0/26" in page.locator("#plStats").inner_text() and page.locator('.pl-mrow[data-level="not_started"]').count() == 26)
    ctx.close()

    # ---- corrupt v2 session entries do not break the exams hub
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/", wait_until="networkidle")
    page.evaluate("localStorage.setItem('medmove.v2', JSON.stringify({version:2, events:[], exams:{sessions:[null, 'x', {id:'ok', at: 1, mode:'practice', total: 10, correct: 5, percent: 50}]}}))")
    page.goto(BASE + "/#/exams", wait_until="networkidle")
    page.wait_for_selector(".ex-config", timeout=8000)
    check("malformed saved sessions are ignored instead of crashing the hub", page.locator(".ex-history-row").count() == 1)
    ctx.close()

    # ---- double-click End practice stays on the hub
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/exams", wait_until="networkidle")
    page.wait_for_selector("#exStart")
    page.click("#exStart")
    page.wait_for_selector(".ex-q[data-qid]")
    page.dblclick("#exQuit")
    page.wait_for_timeout(500)
    check("double-clicking End practice lands on the hub, not Home", page.locator(".ex-config").count() == 1 and page.locator(".hero-title").count() == 0 and page.evaluate("location.hash") == "#/exams")
    ctx.close()

    # ---- lounge filters match their tabs
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/lounge", wait_until="networkidle")
    page.wait_for_selector(".lo-card")
    check("lounge system chips include systems present only in diagrams and glossary", page.locator('#loSystems [data-system="heme"]').count() == 1)
    page.click("[data-tab=glossary]")
    page.wait_for_selector(".lo-term")
    check("glossary hides the lesson-only level filter", not page.locator("#loLevel").is_visible() and page.locator("#loLevel").evaluate("el => getComputedStyle(el.parentElement).display") == "none")
    page.click('#loSystems [data-system="heme"]')
    page.wait_for_timeout(100)
    heme_terms = page.locator(".lo-term").count()
    check("glossary system filter returns haematology terms", heme_terms >= 1 and "0 of" not in page.locator("#loCount").inner_text(), page.locator("#loCount").inner_text())
    page.click("[data-tab=references]")
    page.wait_for_selector(".lo-refs-big li")
    check("reference shelf hides the system filter it does not apply", not page.locator("#loSystems").is_visible())
    page.click("[data-tab=pathway]")
    page.wait_for_selector(".lo-step")
    check("pathway hides the filter controls", not page.locator("#loSystems").is_visible() and not page.locator("#loLevel").is_visible())
    page.click("[data-tab=lessons]")
    page.wait_for_timeout(100)
    check("lessons bring the level and system filters back", page.locator("#loLevel").is_visible() and page.locator("#loSystems").is_visible())
    page.click('#loSystems [data-system="all"]')
    page.wait_for_selector(".lo-card")
    check("clearing the system filter restores all lessons", page.locator(".lo-card").count() == 7)
    ctx.close()

    # ---- lesson completion records the real check result
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/lounge/lesson/resp-alveolar-ventilation", wait_until="networkidle")
    page.wait_for_selector(".lo-check .quiz-opt")
    for chk in lesson["knowledgeChecks"]:
        wrong = next(o["id"] for o in chk["options"] if o["id"] != chk["correctOptionId"])
        page.locator(f".lo-check[data-check='{chk['id']}'] [data-opt='{wrong}']").click()
        page.wait_for_timeout(80)
    page.wait_for_selector("#lessonFoot")
    sv = page.evaluate("JSON.parse(localStorage.getItem('medmove.v2') || '{}')")
    lc = [e for e in sv.get("events", []) if e.get("type") == "lesson_completed"]
    check("lesson completion is logged as incorrect when every check was wrong", len(lc) == 1 and lc[0].get("correct") is False and lc[0].get("meta", {}).get("checksCorrect") == 0, lc)
    ctx.close()

    # ---- narrow screens
    for w in (390, 360, 320):
        m = browser.new_context(viewport={"width": w, "height": 800}, has_touch=True, is_mobile=True)
        mp = m.new_page()
        watch(mp, f"sweep-{w}")
        no_ai(mp)
        for route in ["/#/", "/#/exams", "/#/plan", "/#/lab/renal", "/#/lab/resp"]:
            mp.goto(BASE + route, wait_until="networkidle")
            mp.wait_for_timeout(300)
            sw, iw = scroll_pair(mp)
            brand = mp.locator(".brand-mark").bounding_box() if mp.locator(".brand-mark").count() else None
            good_brand = brand is not None and brand["width"] >= 20
            check(f"{w}px {route} has no horizontal scroll and keeps the brand visible", sw <= iw + 1 and good_brand, f"scroll {sw}>{iw}, brand {brand}")
        m.close()


def block_polish1(browser):
    print("\n== 15. Polish round 1: clarity, keyboard focus, headings, ARIA ==")
    def active(page):
        return page.evaluate("() => { const a = document.activeElement; return { id: a.id, tag: a.tagName, cls: String(a.className || ''), txt: (a.innerText || '').slice(0, 40), dl: a.dataset ? (a.dataset.level || a.dataset.opt || a.dataset.navQ || a.dataset.system || '') : '', dc: a.dataset ? (a.dataset.check || '') : '' }; }")
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/", wait_until="networkidle")
    page.wait_for_selector(".hero-title")
    check("home keeps its full document title", page.title().startswith("MedMove — Treat the patient"))
    page.keyboard.press("Tab")
    sk = active(page)
    check("first Tab reaches the skip link", sk["cls"] == "skip-link" and page.locator(".skip-link").is_visible())
    page.keyboard.press("Enter")
    page.wait_for_timeout(100)
    check("skip link moves focus to main content without changing the route", page.evaluate("document.activeElement.id") == "view" and page.evaluate("location.hash") == "#/")
    check("home has no skipped heading levels (h4 gone)", page.locator("#view h4").count() == 0 and page.locator("#view h3").count() >= 10)

    page.evaluate("location.hash = '#/exams'")
    page.wait_for_selector(".ex-config")
    page.wait_for_timeout(150)
    check("route change sets the document title", page.title() == "Assessment Centre · MedMove", page.title())
    a = active(page)
    check("route change moves focus to the new page heading", a["tag"] == "H1" and "Assessment Centre" in a["txt"], a)

    # headings on hubs
    page.evaluate("location.hash = '#/lounge'")
    page.wait_for_selector(".lo-card")
    check("lounge cards use h2 under the page h1", page.locator("#view h1").count() == 1 and page.locator("#view h2.lo-card-title").count() == 7 and page.locator("#view h3").count() == 0)
    check("lounge tabs expose complete tab ARIA", page.locator('#loTab-lessons').get_attribute("aria-selected") == "true" and page.locator('#loTab-glossary').get_attribute("aria-selected") == "false" and page.locator('#loTab-lessons').get_attribute("aria-controls") == "loBody" and page.locator("#loBody").get_attribute("role") == "tabpanel")
    page.locator("#loTab-lessons").focus()
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(150)
    sel = active(page)
    check("lounge tabs support arrow-key navigation", sel["id"] == "loTab-visuals" and page.locator("#loTab-visuals").get_attribute("aria-selected") == "true" and page.locator("#loBody").get_attribute("aria-labelledby") == "loTab-visuals", sel)
    check("lounge filter chips expose aria-pressed", page.locator('#loSystems [data-system="all"]').get_attribute("aria-pressed") == "true")
    page.evaluate("location.hash = '#/diagnostics'")
    page.wait_for_selector(".dx-card")
    check("diagnostic hub uses one consistent name and h2 cards", page.locator("#view h1").inner_text().strip() == "Diagnostic Studio" and page.locator("#view h2.lo-card-title").count() == 15 and page.locator('#dxMods [data-mod="all"]').get_attribute("aria-pressed") == "true")
    page.click('#dxMods [data-mod="abg"]')
    check("diagnostic modality chip moves aria-pressed", page.locator('#dxMods [data-mod="abg"]').get_attribute("aria-pressed") == "true" and page.locator('#dxMods [data-mod="all"]').get_attribute("aria-pressed") == "false")
    page.evaluate("location.hash = '#/osce'")
    page.wait_for_selector(".dx-card")
    check("OSCE hub uses one consistent name and h2 cards", page.locator("#view h1").inner_text().strip() == "OSCE Studio" and page.locator("#view h2.lo-card-title").count() == 6 and page.locator('#osTypes [data-type="all"]').get_attribute("aria-pressed") == "true")
    page.evaluate("location.hash = '#/labs'")
    page.wait_for_selector(".lab-card")
    check("lab hub pill matches its h1 and chips expose aria-pressed", page.locator(".intro-top .pill-info").inner_text().strip().lower() == "lab library" and page.locator('#labSystems [data-system="all"]').get_attribute("aria-pressed") == "true")
    page.evaluate("location.hash = '#/cases'")
    page.wait_for_selector(".cs-card")
    page.click('#csSystems [data-system="endocrine"]')
    check("case system chip moves aria-pressed", page.locator('#csSystems [data-system="endocrine"]').get_attribute("aria-pressed") == "true" and page.locator('#csSystems [data-system="all"]').get_attribute("aria-pressed") == "false")
    for route, sel in [("/#/labs", ".lab-card"), ("/#/lounge", ".lo-card"), ("/#/diagnostics", ".dx-card"), ("/#/osce", ".dx-card"), ("/#/cases", ".cs-card")]:
        page.evaluate(f"location.hash = '{route[1:]}'")
        page.wait_for_selector(sel)
        total = page.locator('[role="search"]').count()
        named = page.locator('[role="search"][aria-label]').count()
        check(f"search landmark on {route} has a label", total >= 1 and named == total, f"{named}/{total}")
    ctx.close()

    # ---- lab tabs keyboard and lesson check focus
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/lab/resp", wait_until="networkidle")
    page.wait_for_selector("#labTabs")
    check("lab header eyebrow matches Lab Library", page.locator(".lab-head .eyebrow").inner_text().strip().lower() == "lab library" and page.locator("#labMode").get_attribute("role") == "tabpanel")
    page.locator("#labTab-explore").focus()
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(150)
    check("lab tabs support arrow-key navigation", page.locator("#labTab-guided").get_attribute("aria-selected") == "true" and page.locator("#labMode").get_attribute("aria-labelledby") == "labTab-guided" and active(page)["id"] == "labTab-guided")
    page.goto(BASE + "/#/lounge/lesson/resp-alveolar-ventilation", wait_until="networkidle")
    page.wait_for_selector(".lo-check .quiz-opt")
    cid = page.locator(".lo-check").first.get_attribute("data-check")
    page.locator(f".lo-check[data-check='{cid}'] .quiz-opt").first.click()
    page.wait_for_timeout(120)
    a = active(page)
    check("lesson knowledge check keeps focus on the answered check", "lo-check" in a["cls"] and a["dc"] == cid, a)
    ctx.close()

    # ---- exam practice focus flow and headings
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/exams", wait_until="networkidle")
    page.wait_for_selector("#exStart")
    page.click("#exStart")
    page.wait_for_selector(".ex-q h1.ex-question")
    check("practice question is the page h1", page.locator("#view h1").count() == 1 and "question" in page.locator("#view h1").get_attribute("class"))
    qid = page.locator(".ex-q").get_attribute("data-qid")
    # find a question type with options if the first is numeric/text; otherwise type a value
    if page.locator("#exAnswer [data-opt]").count():
        page.locator("#exAnswer [data-opt]").first.click()
        page.wait_for_timeout(80)
        a = active(page)
        check("choosing an option keeps focus on that option", "quiz-opt" in a["cls"] and a["dl"] != "", a)
    elif page.locator("#exNum").count():
        page.fill("#exNum", "1")
        page.locator("#exNum").focus()
    else:
        page.fill("#exText", "test")
        page.locator("#exText").focus()
    page.click("#exCheck")
    page.wait_for_selector("#exExplain")
    a = active(page)
    check("checking an answer moves focus to the explanation", a["id"] == "exExplain", a)
    page.keyboard.press("Tab")
    a2 = active(page)
    check("Tab from the explanation reaches the Next button", a2["id"] == "exNext", a2)
    page.keyboard.press("Enter")
    page.wait_for_timeout(150)
    a3 = active(page)
    check("moving to the next question focuses its answer control", "quiz-opt" in a3["cls"] or a3["id"] in ("exNum", "exText"), a3)
    ctx.close()

    # ---- timed navigation focus
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/exams", wait_until="networkidle")
    page.wait_for_selector("#exStart")
    page.click(".ex-mode[data-mode=timed]")
    page.click("#exStart")
    page.wait_for_selector("#exTimer")
    page.locator("#exNav [data-nav-q='1']").click()
    page.wait_for_timeout(100)
    a = active(page)
    check("jumping to a question focuses its heading", a["tag"] == "H1" and "ex-question" in a["cls"], a)
    page.click("#exFlag")
    page.wait_for_timeout(100)
    check("flagging keeps focus on the flag button", active(page)["id"] == "exFlag", active(page))
    ctx.close()

    # ---- review runner focus, planner filter focus, empty state wording
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/plan/review", wait_until="networkidle")
    page.wait_for_selector("#plNothingDue")
    check("empty review state links back to the Study Planner", "Back to Study Planner" in page.locator("#plNothingDue").inner_text() and page.locator("#view h1").count() == 1)
    page.evaluate("""localStorage.setItem('medmove.v2', JSON.stringify({version:2, seq:0, events:[], labs:{}, lessons:{}, exams:{sessions:[]}, osce:{}, dx:{}, migratedV1:true, reviews:{'q:q.frankstarling.001':{cardId:'q:q.frankstarling.001', kind:'question', refId:'q.frankstarling.001', title:'Frank-Starling relationship', conceptId:'frank_starling', concepts:['frank_starling'], href:'#/plan/review', due:1, interval:0, ease:2.5, reps:0, lapses:0, last:1, lastQ:0, created:1}}}))""")
    page.evaluate("location.hash = '#/plan'")
    page.wait_for_selector(".pl-mrow")
    page.click('#plFilters [data-level="not_started"]')
    page.wait_for_timeout(120)
    a = active(page)
    check("mastery filter keeps focus on the chosen chip", a["dl"] == "not_started" and page.locator('#plFilters [data-level="not_started"]').get_attribute("aria-pressed") == "true", a)
    page.evaluate("location.hash = '#/plan/review'")
    page.wait_for_selector("#plReveal")
    page.click("#plReveal")
    page.wait_for_selector("#plAnswer")
    check("revealing a review card focuses the answer", active(page)["id"] == "plAnswer", active(page))
    page.locator("#plRate [data-q='2']").click()
    page.wait_for_selector("#plDone")
    check("finishing the last review card focuses the summary", active(page)["id"] == "plDone", active(page))
    ctx.close()


def block_polish2(browser):
    print("\n== 16. Polish round 2: focus visibility, touch targets, reduced motion ==")
    m = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    mp = m.new_page()
    watch(mp, "polish2-mobile")
    no_ai(mp)

    mp.goto(BASE + "/#/exams", wait_until="networkidle")
    mp.wait_for_selector("#exStart")
    mp.click(".ex-mode[data-mode=timed]")
    mp.click("#exStart")
    mp.wait_for_selector("#exNav .ex-nav-btn")
    nb = mp.locator("#exNav .ex-nav-btn").first.bounding_box()
    check("390px timed question buttons are at least 40px", nb and nb["width"] >= 40 and nb["height"] >= 40, nb)
    lang = mp.locator("#langSelect").bounding_box()
    check("390px language select is comfortable to tap", lang and lang["height"] >= 36, lang)

    mp.goto(BASE + "/#/plan", wait_until="networkidle")
    mp.wait_for_selector(".pl-mrow")
    sysb = mp.locator("#plSystem").bounding_box()
    sumb = mp.locator(".pl-levels-help summary").bounding_box()
    check("390px planner select and mastery summary have 36px+ targets", sysb and sysb["height"] >= 36 and sumb and sumb["height"] >= 36, f"select {sysb}, summary {sumb}")

    mp.goto(BASE + "/#/cases", wait_until="networkidle")
    mp.wait_for_selector(".cs-card")
    sb = mp.locator(".cs-sources summary").first.bounding_box()
    rl = mp.locator(".cs-rel-link").first.bounding_box()
    check("390px case sources summary and related link have larger targets", sb and sb["height"] >= 36 and rl and rl["height"] >= 32, f"summary {sb}, link {rl}")

    mp.goto(BASE + "/#/lounge/lesson/resp-alveolar-ventilation", wait_until="networkidle")
    mp.wait_for_selector(".lesson-toc a")
    toc = mp.locator(".lesson-toc a").first.bounding_box()
    check("390px lesson table-of-contents links are 40px+ tall", toc and toc["height"] >= 40, toc)

    mp.goto(BASE + "/#/lab/resp", wait_until="networkidle")
    mp.wait_for_selector("#labSliders input[type=range]")
    rg = mp.locator("#labSliders input[type=range]").first.bounding_box()
    check("390px lab sliders have a 36px touch area", rg and rg["height"] >= 36, rg)
    m.close()

    # ---- visible focus rings appear immediately for keyboard users
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/exams", wait_until="networkidle")
    page.wait_for_selector("#exStart")
    page.click("#exStart")
    page.wait_for_selector(".ex-q[data-qid]")
    if page.locator("#exAnswer .quiz-opt").count():
        page.locator("#exAnswer .quiz-opt").first.focus()
        ring = page.evaluate("() => { const a = document.activeElement; const cs = getComputedStyle(a); return { cls: a.className, w: cs.outlineWidth, s: cs.outlineStyle }; }")
        # programmatic focus shows :focus-visible for buttons in Chromium; fall back to keyboard tab if not
        if ring["w"] == "0px":
            page.locator("#exQuit").focus()
            page.keyboard.press("Tab")
            ring = page.evaluate("() => { const a = document.activeElement; const cs = getComputedStyle(a); return { cls: a.className, w: cs.outlineWidth, s: cs.outlineStyle }; }")
        check("keyboard focus on an exam option shows an immediate 2px ring", ring["w"] == "2px" and ring["s"] == "solid", ring)
    page.goto(BASE + "/#/diagnostics/dx.abg.001", wait_until="networkidle")
    page.wait_for_selector("#dxStepBox .quiz-opt")
    page.locator("#dxStepBox .quiz-opt").first.focus()
    page.keyboard.press("Tab")
    page.keyboard.press("Shift+Tab")
    ring = page.evaluate("() => { const a = document.activeElement; const cs = getComputedStyle(a); return { cls: a.className, w: cs.outlineWidth, s: cs.outlineStyle }; }")
    check("keyboard focus on a diagnostic option shows a 2px ring", ring["w"] == "2px" and ring["s"] == "solid", ring)
    ctx.close()

    # ---- reduced motion: lab guided scroll is instant when the user asks for reduced motion
    for reduce, expect in [(True, False), (False, True)]:
        ctx = browser.new_context(viewport={"width": 1366, "height": 900}, reduced_motion="reduce" if reduce else "no-preference")
        page = ctx.new_page()
        watch(page, "polish2-motion")
        no_ai(page)
        page.goto(BASE + "/#/lab/resp", wait_until="networkidle")
        page.click("[data-mode=guided]")
        page.wait_for_selector("[data-guided]")
        page.click("[data-guided=deadspace]")
        page.wait_for_selector("#gRun")
        page.evaluate("() => { window.__scrollBehaviors = []; Element.prototype.scrollIntoView = function (opts) { window.__scrollBehaviors.push((opts && opts.behavior) || 'auto'); }; }")
        page.locator("input[name=gpred]").nth(0).check()
        page.click("#gRun")
        page.wait_for_selector(".gexp-table")
        behaviors = page.evaluate("window.__scrollBehaviors || []")
        has_smooth = "smooth" in behaviors
        check(f"lab guided scroll {'respects' if reduce else 'uses'} reduced-motion preference", has_smooth == expect and len(behaviors) >= 1, behaviors)
        ctx.close()


def block_polish3(browser):
    print("\n== 17. Polish round 3: first-load weight, lazy routes, PWA ==")
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, service_workers="block")
    page = ctx.new_page()
    watch(page)
    no_ai(page)
    page.goto(BASE + "/#/", wait_until="networkidle")
    page.wait_for_selector(".hero-title")
    page.wait_for_timeout(250)
    res = page.evaluate("performance.getEntriesByType('resource').map(e => [e.name, e.encodedBodySize])")
    total = sum(x[1] for x in res)
    names = [x[0] for x in res]
    check("first load stays under 14 resources and 260 KB of code and styles", len(res) <= 14 and total <= 260000, f"{len(res)} resources, {total} bytes")
    check("first load does not download the room, exams or lab engines", not any("views/room.js" in n for n in names) and not any("views/exams.js" in n for n in names) and not any("sim/respiratory.js" in n for n in names))
    page.evaluate("location.hash = '#/room/dka'")
    page.wait_for_selector(".vitals-grid .vital", timeout=8000)
    names = page.evaluate("performance.getEntriesByType('resource').map(e => e.name)")
    check("opening the room loads its view on demand", any("views/room.js" in n for n in names) and page.locator(".vitals-grid .vital").count() >= 1)
    page.evaluate("location.hash = '#/lab/resp'")
    page.wait_for_selector("#labMetrics", timeout=8000)
    names = page.evaluate("performance.getEntriesByType('resource').map(e => e.name)")
    check("opening a lab loads its simulation module on demand", any("sim/respiratory.js" in n for n in names) and any("views/labShell.js" in n for n in names))
    page.evaluate("location.hash = '#/exams'")
    page.wait_for_selector(".ex-config", timeout=8000)
    page.evaluate("location.hash = '#/lounge'")
    page.wait_for_selector(".lo-card", timeout=8000)
    page.evaluate("location.hash = '#/lounge/lesson/resp-alveolar-ventilation'")
    page.wait_for_selector(".lesson-article h1", timeout=8000)
    check("lazy routes including the lesson view render after navigation", page.locator(".lesson-article h1").count() == 1)
    page.evaluate("location.hash = '#/plan'")
    page.wait_for_selector(".pl-mrow", timeout=8000)
    page.evaluate("location.hash = '#/cases'")
    page.wait_for_selector(".cs-card", timeout=8000)
    check("lazy plan and case routes render after navigation", page.locator(".cs-card").count() == 2)
    ctx.close()

    # ---- manifest and page metadata
    here = os.path.dirname(os.path.abspath(__file__))
    manifest = json.loads(open(os.path.join(here, "..", "manifest.webmanifest"), encoding="utf-8").read())
    check("manifest carries id, language, direction and categories", manifest.get("id") == "./" and manifest.get("lang") == "en" and manifest.get("dir") == "ltr" and "education" in manifest.get("categories", []) and len(manifest.get("icons", [])) == 4)
    html = open(os.path.join(here, "..", "index.html"), encoding="utf-8").read()
    check("page head declares both colour schemes and link preview metadata", 'name="color-scheme" content="dark light"' in html and 'property="og:title"' in html and 'rel="manifest"' in html and "medmove.theme" in html)

    # ---- service worker: full offline navigation to a deep route falls back to the cached shell
    ctx = browser.new_context(viewport={"width": 1366, "height": 900})
    page = ctx.new_page()
    watch(page, "polish3-sw", allow_offline=True)
    no_ai(page)
    page.goto(BASE, wait_until="networkidle")
    page.wait_for_selector(".hero-title")
    page.evaluate("navigator.serviceWorker.ready")
    try:
        page.wait_for_function("() => !!navigator.serviceWorker.controller", timeout=8000)
    except Exception:
        page.reload(wait_until="networkidle")
        page.wait_for_function("() => !!navigator.serviceWorker.controller", timeout=8000)
    ctx.set_offline(True)
    page.goto(BASE + "/#/exams", wait_until="domcontentloaded")
    page.wait_for_selector(".ex-config", timeout=12000)
    check("offline full navigation to a deep route boots the app from the cached shell", page.locator(".ex-config").count() == 1 and page.locator("#installBtn").is_hidden())
    check("offline pill appears after an offline page load", page.locator("#offlinePill").is_visible())
    page.click("#exStart")
    page.wait_for_selector(".ex-q[data-qid]", timeout=8000)
    check("an assessment runs after the offline cold start", page.locator("#exCheck, #exAnswer .quiz-opt, #exNum, #exText").count() >= 1)
    ctx.set_offline(False)
    ctx.close()


def _luminance(rgb_text):
    nums = [float(x) for x in re.findall(r"[\d.]+", rgb_text)[:3]]
    def lin(c):
        c = c / 255.0
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = [lin(v) for v in nums]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _canvas_stats(page, cid):
    return page.evaluate("""(id) => { const c = document.getElementById(id); if (!c) return null;
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let sum = 0, sum2 = 0; const n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) { const v = d[i] + d[i+1] + d[i+2]; sum += v; sum2 += v * v; }
      const mean = sum / n; const sd = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
      const corner = ctx.getImageData(3, 3, 1, 1).data;
      return { w: c.width, h: c.height, mean, sd, corner: corner[0] + corner[1] + corner[2], url: c.toDataURL() }; }""", cid)


def block_daymode(browser):
    print("\n== 18. Day mode and animated lab visuals ==")
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, service_workers="block")
    page = ctx.new_page()
    watch(page, "daymode")
    no_ai(page)
    page.goto(BASE + "/#/", wait_until="networkidle")
    page.wait_for_selector("#themeToggle")
    page.wait_for_timeout(200)
    check("app starts in night mode with a labelled day mode toggle", page.evaluate("document.documentElement.dataset.theme") == "dark" and page.locator("#themeToggle").is_visible() and page.locator("#themeToggle").get_attribute("aria-label") == "Day mode" and page.locator("#themeToggle svg").count() == 1)
    page.click("#themeToggle")
    page.wait_for_timeout(260)
    st = page.evaluate("""() => { const cs = getComputedStyle(document.body);
      const title = document.querySelector('.hero-title'); const sub = document.querySelector('.hero-sub');
      const tg = document.getElementById('themeToggle');
      return { theme: document.documentElement.dataset.theme, bg: cs.backgroundColor, color: cs.color,
               h1: title ? getComputedStyle(title).color : '', sub: sub ? getComputedStyle(sub).color : '', pressed: tg.getAttribute('aria-pressed'),
               title: tg.getAttribute('title'), meta: document.getElementById('themeColorMeta').content,
               stored: localStorage.getItem('medmove.theme'), scheme: getComputedStyle(document.documentElement).colorScheme }; }""")
    lbg, ltx = _luminance(st["bg"]), _luminance(st["color"])
    contrast = (max(lbg, ltx) + 0.05) / (min(lbg, ltx) + 0.05)
    sub_c = (lbg + 0.05) / (_luminance(st["sub"]) + 0.05) if st["sub"] else 0
    check("day mode switch flips the theme, button state, meta and storage", st["theme"] == "light" and st["pressed"] == "true" and st["stored"] == "light" and st["meta"] == "#eef3fb" and st["scheme"] == "light" and "night mode" in (st["title"] or ""), st)
    check("day mode paints a light page with dark readable text", lbg > 0.8 and ltx < 0.12 and contrast > 9 and _luminance(st["h1"]) < 0.05 and sub_c > 6, f"bg L={lbg:.2f} text L={ltx:.3f} h1={st['h1']} sub contrast={sub_c:.1f}")
    page.reload(wait_until="networkidle")
    page.wait_for_selector("#themeToggle")
    page.wait_for_timeout(200)
    st2 = page.evaluate("""() => ({ theme: document.documentElement.dataset.theme, stored: localStorage.getItem('medmove.theme'),
      pressed: document.getElementById('themeToggle').getAttribute('aria-pressed'), bg: getComputedStyle(document.body).backgroundColor })""")
    check("day mode survives a reload without losing the choice", st2["theme"] == "light" and st2["stored"] == "light" and st2["pressed"] == "true" and _luminance(st2["bg"]) > 0.8, st2)

    # ---- respiratory lab: two animated canvases in day mode
    page.goto(BASE + "/#/lab/resp", wait_until="networkidle")
    page.wait_for_selector("#labMetrics")
    page.wait_for_timeout(220)
    resp1 = _canvas_stats(page, "labCanvas")
    odc1 = _canvas_stats(page, "labCanvas2")
    check("respiratory lab shows a breathing canvas and an ODC canvas", resp1 is not None and odc1 is not None and resp1["w"] == 640 and resp1["h"] == 290 and odc1["w"] == 640 and odc1["h"] == 260, f"{resp1 and (resp1['w'], resp1['h'])} / {odc1 and (odc1['w'], odc1['h'])}")
    check("respiratory canvases draw real content on the light palette", resp1["sd"] > 8 and resp1["corner"] > 600 and resp1["mean"] > 500 and odc1["sd"] > 5 and odc1["corner"] > 600, f"resp sd={resp1['sd']:.1f} corner={resp1['corner']} odc sd={odc1['sd']:.1f}")
    page.wait_for_timeout(450)
    resp2 = _canvas_stats(page, "labCanvas")
    odc2 = _canvas_stats(page, "labCanvas2")
    check("respiratory breathing and ODC canvases animate over time", resp1["url"] != resp2["url"] and odc1["url"] != odc2["url"])
    page.evaluate("() => { const i = document.getElementById('in-vt'); i.value = '300'; i.dispatchEvent(new Event('input', { bubbles: true })); }")
    page.wait_for_timeout(160)
    resp3 = _canvas_stats(page, "labCanvas")
    check("changing a control redraws the animation with the new state", resp3["url"] != resp2["url"])

    # ---- renal lab: animated nephron in day mode
    page.goto(BASE + "/#/lab/renal", wait_until="networkidle")
    page.wait_for_selector("#labMetrics")
    page.wait_for_timeout(220)
    ren1 = _canvas_stats(page, "labCanvas")
    check("renal lab draws an animated nephron on a 640x300 canvas", ren1 is not None and ren1["w"] == 640 and ren1["h"] == 300 and ren1["sd"] > 5 and ren1["corner"] > 600, f"{ren1 and (ren1['w'], ren1['h'], round(ren1['sd'], 1), ren1['corner'])}")
    page.wait_for_timeout(450)
    ren2 = _canvas_stats(page, "labCanvas")
    check("renal nephron particles and urine stream animate", ren1["url"] != ren2["url"])
    page.evaluate("() => { const i = document.getElementById('in-adh'); i.value = '0.9'; i.dispatchEvent(new Event('input', { bubbles: true })); }")
    page.wait_for_timeout(160)
    ren3 = _canvas_stats(page, "labCanvas")
    check("renal control changes redraw the animated nephron", ren3["url"] != ren2["url"])

    # ---- toggling back to night mode repaints the canvas live
    page.click("#themeToggle")
    page.wait_for_timeout(260)
    ren_dark = _canvas_stats(page, "labCanvas")
    check("switching to night mode repaints the lab canvas in the dark palette", page.evaluate("document.documentElement.dataset.theme") == "dark" and ren_dark["corner"] < 160 and ren_dark["url"] != ren3["url"], f"corner={ren_dark['corner']}")

    # ---- heart lab canvases follow the theme
    page.goto(BASE + "/#/heart", wait_until="networkidle")
    page.wait_for_selector(".heart-grid")
    page.wait_for_timeout(300)
    page.click("#themeToggle")
    page.wait_for_timeout(300)
    hc = page.evaluate("""() => { const cs = [...document.querySelectorAll('canvas')].map(c => {
      const ctx = c.getContext('2d'); const d = ctx.getImageData(3, 3, 1, 1).data; return d[0] + d[1] + d[2]; });
      return { theme: document.documentElement.dataset.theme, corners: cs }; }""")
    check("heart lab monitors repaint on the light palette when day mode is toggled", hc["theme"] == "light" and len(hc["corners"]) >= 1 and all(v > 600 for v in hc["corners"]), hc)
    page.click("#themeToggle")
    page.wait_for_timeout(200)
    ctx.close()

    # ---- mobile: toggle fits the header, the sticky vitals strip clears the header
    for w, h in [(390, 844), (360, 780), (320, 700)]:
        m = browser.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=True, service_workers="block")
        mp = m.new_page()
        watch(mp, f"daymode-{w}")
        no_ai(mp)
        mp.goto(BASE + "/#/", wait_until="networkidle")
        mp.wait_for_selector("#themeToggle")
        mp.wait_for_timeout(160)
        sw, iw = scroll_pair(mp)
        tb = mp.locator("#themeToggle").bounding_box()
        check(f"{w}px home header fits with the theme toggle and has no horizontal scroll", sw <= iw + 1 and tb is not None and tb["width"] >= 24 and tb["x"] + tb["width"] <= w, f"scroll {sw}/{iw} toggle {tb}")
        mp.click("#themeToggle")
        mp.wait_for_timeout(200)
        check(f"{w}px day mode toggles on touch", mp.evaluate("document.documentElement.dataset.theme") == "light")
        mp.goto(BASE + "/#/room/dka", wait_until="networkidle")
        mp.wait_for_selector(".vitals-grid .vital")
        mp.wait_for_timeout(200)
        mp.evaluate("window.scrollTo(0, 600)")
        mp.wait_for_timeout(260)
        rect = mp.evaluate("""() => { const t = document.querySelector('.topbar').getBoundingClientRect();
          const v = document.querySelector('.vitals-strip').getBoundingClientRect();
          return { tbBottom: t.bottom, vsTop: v.top, vsH: v.height, vsVisible: v.height > 10 }; }""")
        sw2, iw2 = scroll_pair(mp)
        check(f"{w}px day mode room: sticky vitals strip stays below the header without sideways scroll", rect["vsVisible"] and rect["vsTop"] >= rect["tbBottom"] - 1 and sw2 <= iw2 + 1, f"{rect} scroll {sw2}/{iw2}")
        m.close()



def block_conceptmap(browser):
    print("\n== 19. Concept Map ==")
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, service_workers="block")
    page = ctx.new_page()
    watch(page, "conceptmap")
    no_ai(page)
    page.goto(BASE + "/#/map", wait_until="networkidle")
    page.wait_for_selector(".cm-node")
    page.wait_for_timeout(200)
    n_nodes, n_edges = page.locator(".cm-node").count(), page.locator(".cm-edge").count()
    check("concept map draws all 26 concepts and 19 prerequisite lines", n_nodes == 26 and n_edges == 19, f"{n_nodes} nodes, {n_edges} edges")
    check("concept map header, legend and summary render", "Concept Map" in page.locator("h1").inner_text() and page.locator(".cm-legend .cm-lg").count() == 5 and "0 of 26 explored" in page.locator("#cmSummary").inner_text(), page.locator("#cmSummary").inner_text())
    check("fresh profile has every node not started and shows suggested starts", page.locator('.cm-node[data-level="not_started"]').count() == 26 and page.locator(".cm-start").count() >= 4 and page.locator("#cmDetailTitle").count() == 0)
    page.locator('.cm-node[data-concept="alveolar_ventilation"]').click(force=True)
    page.wait_for_timeout(150)
    det = page.locator("#cmDetail").inner_text()
    check("clicking a node opens its detail panel with evidence, prerequisites and unlocks", "Alveolar ventilation" in det and "No activity yet" in det and "Pulmonary ventilation" in det and "Alveolar gas exchange" in det and "Acid-base balance" in det, det[:140])
    check("node selection highlights its prerequisite lines and dims the rest", page.locator(".cm-edge.cm-on").count() == 3 and page.locator(".cm-edge.cm-dim").count() == 16 and page.locator(".cm-node.sel").count() == 1)
    hrefs = page.evaluate("[...document.querySelectorAll('#cmDetail a.cm-res')].map(a => a.getAttribute('href'))")
    check("detail panel links the best available resources, never planned ones", "#/lab/resp" in hrefs and "#/lounge/lesson/resp-alveolar-ventilation" in hrefs and not any("endocrine" in h or "neuro" in h for h in hrefs), hrefs)
    page.locator('#cmDetail [data-goto="pulmonary_ventilation"]').first.click()
    page.wait_for_timeout(120)
    check("prerequisite chips jump to the linked concept", "Pulmonary ventilation" in page.locator("#cmDetailTitle").inner_text() and page.locator('.cm-node[data-concept="pulmonary_ventilation"].sel').count() == 1)
    page.locator('.cm-node[data-concept="shock"]').focus()
    page.keyboard.press("Enter")
    page.wait_for_timeout(120)
    check("concept nodes work from the keyboard", page.locator('.cm-node[data-concept="shock"].sel').count() == 1 and "Shock patterns" in page.locator("#cmDetailTitle").inner_text())

    # seed real activity and reload: levels must match the Study Planner's mastery model
    page.evaluate("""() => { const now = Date.now(), day = 86400000; const ev = (i, type, concepts, correct, ts) => ({ id: 'e' + i, type, ts: ts || now, objectId: 'seed', concepts, objectives: [], meta: {}, ...(correct === null ? {} : { correct }) });
      const events = [];
      for (let i = 0; i < 3; i++) events.push(ev(i + 1, 'question_answered', ['alveolar_ventilation'], true, now - day));
      for (let i = 0; i < 2; i++) events.push(ev(i + 4, 'question_answered', ['alveolar_ventilation'], true, now));
      events.push(ev(9, 'lab_experiment_completed', ['cardiac_output'], null));
      events.push(ev(10, 'lesson_completed', ['action_potential'], null));
      events.push(ev(11, 'question_answered', ['shock'], false));
      localStorage.setItem('medmove.v2', JSON.stringify({ version: 2, seq: 11, events, reviews: {}, labs: {}, lessons: {}, exams: { sessions: [] }, osce: {}, dx: {}, migratedV1: true })); }""")
    page.reload(wait_until="networkidle")
    page.wait_for_selector(".cm-node")
    page.wait_for_timeout(200)
    lv = page.evaluate("Object.fromEntries([...document.querySelectorAll('.cm-node')].map(n => [n.dataset.concept, n.dataset.level]))")
    want = {"alveolar_ventilation": "provisional", "cardiac_output": "practised", "action_potential": "in_progress", "shock": "in_progress", "anaphylaxis": "not_started"}
    check("node colours follow the real mastery model", all(lv.get(k) == v for k, v in want.items()), {k: lv.get(k) for k in want})
    check("summary and node evidence counts update from the store", "4 of 26 explored" in page.locator("#cmSummary").inner_text() and page.locator('.cm-node[data-concept="alveolar_ventilation"] .cm-num').text_content() == "5" and page.locator('.cm-node[data-concept="cardiac_output"] .cm-num').text_content() == "1", page.locator("#cmSummary").inner_text())
    page.locator('.cm-node[data-concept="alveolar_ventilation"]').click(force=True)
    page.wait_for_timeout(150)
    det2 = page.locator("#cmDetail").inner_text()
    check("seeded concept shows its evidence and mastery pill", "5 of 5 answers correct" in det2 and "provisional mastery" in det2.lower(), det2[:120])
    shot(page, "40_concept_map")
    page.click("#themeToggle")
    page.wait_for_timeout(250)
    check("concept map renders in day mode with all 26 labels", page.evaluate("document.documentElement.dataset.theme") == "light" and page.locator(".cm-label").count() == 26)
    ctx.close()

    for w, h in [(390, 844), (320, 700)]:
        m = browser.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=True, service_workers="block")
        mp = m.new_page()
        watch(mp, f"conceptmap-{w}")
        no_ai(mp)
        mp.goto(BASE + "/#/map", wait_until="networkidle")
        mp.wait_for_selector(".cm-lrow")
        mp.wait_for_timeout(200)
        sw, iw = scroll_pair(mp)
        check(f"{w}px concept map uses the list layout with no horizontal scroll", mp.locator("#cmMapPanel").is_hidden() and mp.locator("#cmListPanel").is_visible() and mp.locator(".cm-lrow").count() == 26 and sw <= iw + 1, f"scroll {sw}/{iw}")
        mp.locator('.cm-lrow[data-concept="shock"]').click()
        mp.wait_for_timeout(350)
        check(f"{w}px tapping a concept opens its detail panel", "Shock patterns" in mp.locator("#cmDetailTitle").inner_text() and mp.locator('.cm-lrow[data-concept="shock"].sel').count() == 1 and mp.locator("#cmDetail").is_visible())
        m.close()

    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, service_workers="block")
    page = ctx.new_page()
    watch(page, "conceptmap-plan")
    no_ai(page)
    page.goto(BASE + "/#/plan", wait_until="networkidle")
    page.wait_for_selector(".pl-mrow", timeout=8000)
    check("Study Planner links to the concept map", page.locator('a[href="#/map"]').count() >= 1)
    page.locator('a[href="#/map"]').first.click()
    page.wait_for_selector(".cm-node", timeout=8000)
    check("the plan link opens the map and keeps Plan highlighted in the nav", page.locator('nav [data-nav="plan"].active').count() == 1 and page.locator(".cm-node").count() == 26)
    ctx.close()


def block_ward(browser):
    print("\n== 20. Daily Ward Round ==")
    import glob
    bank = {}
    for f in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "content", "questions", "*.json")):
        for q in json.load(open(f, encoding="utf-8"))["items"]:
            if q["type"] == "single_best_answer":
                bank[q["id"]] = ([o["id"] for o in q["options"]], q["answer"])

    def today_key(pg):
        return pg.evaluate("(() => { const d = new Date(); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })()")

    def wrong_opt(qid):
        ids, ans = bank[qid]
        return next(i for i in ids if i != ans)

    def play_round(pg, all_correct=True, started=False):
        if not started:
            pg.click("#wdStart")
            pg.wait_for_selector(".wd-opt")
        for i in range(5):
            qid = pg.locator(".wd-play").get_attribute("data-qid")
            opt = bank[qid][1] if (all_correct or i < 4) else wrong_opt(qid)
            pg.locator(f'.wd-opt[data-opt="{opt}"]').click()
            pg.wait_for_selector("#wdNext")
            pg.click("#wdNext")
            if i < 4:
                pg.wait_for_selector(".wd-opt")
        pg.wait_for_selector("#wdResTitle")

    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, service_workers="block")
    page = ctx.new_page()
    watch(page, "ward")
    no_ai(page)
    page.goto(BASE + "/#/", wait_until="networkidle")
    page.wait_for_selector(".wd-banner")
    banner = page.locator(".wd-banner").inner_text()
    bl = banner.lower()
    check("home banner announces today's ward round with a start button", "daily ward round" in bl and "round #" in bl and "start today's round" in bl and "no streak yet" in bl, banner[:120])
    page.locator(".wd-banner").click()
    page.wait_for_selector("#wdStart", timeout=8000)
    check("the banner opens the ward and keeps Home highlighted in the nav", page.locator('nav [data-nav="home"].active').count() == 1 and "#/ward" in page.url)
    head = page.locator(".section-head").inner_text()
    m = re.search(r"Round #(\d+)", head)
    round_no = int(m.group(1)) if m else 0
    themes = ["Cardiovascular", "Respiratory", "Renal & fluids", "Endocrine", "Neurological", "Haematology", "Immunology & allergy"]
    theme = next((t for t in themes if t + " ward" in head), "")
    lobby = page.locator(".wd-intro").inner_text()
    check("lobby shows the round number, today's ward, the five-call mix and a full stability meter", round_no >= 1 and bool(theme) and page.locator(".wd-mix-pill").count() == 5 and "100%" in lobby and "Patient stable" in lobby, f"#{round_no} {theme}")
    page.click("#wdStart")
    page.wait_for_selector(".wd-opt")
    check("start opens call 1 of 5 on the question heading with four options", page.locator(".wd-step").inner_text().strip().lower() == "call 1 of 5" and page.locator(".wd-pip").count() == 5 and page.locator(".wd-opt").count() == 4 and page.evaluate("document.activeElement.id") == "wdQ", page.locator(".wd-step").inner_text())
    qids = []
    held = True
    for i in range(4):
        qid = page.locator(".wd-play").get_attribute("data-qid")
        qids.append(qid)
        page.locator(f'.wd-opt[data-opt="{bank[qid][1]}"]').click()
        page.wait_for_selector("#wdNext")
        fb = page.locator(".wd-feedback").inner_text()
        if "Right call" not in fb or "100%" not in page.locator(".wd-meter").inner_text():
            held = False
        if i == 0 and page.evaluate("document.activeElement.id") != "wdNext":
            held = False
        page.click("#wdNext")
        page.wait_for_selector(".wd-opt")
    check("four right calls hold the patient at 100% and move focus to Next", held)
    qid = page.locator(".wd-play").get_attribute("data-qid")
    qids.append(qid)
    page.locator(f'.wd-opt[data-opt="{wrong_opt(qid)}"]').click()
    page.wait_for_selector("#wdNext")
    fb = page.locator(".wd-feedback").inner_text()
    meter = page.locator(".wd-meter").inner_text()
    opt_cls = page.evaluate("[...document.querySelectorAll('.wd-opt')].map(b => b.className)")
    check("a wrong fifth call drops stability to 85% and shows a near miss with the right answer", "Near miss" in fb and "85%" in meter and "Patient guarded" in meter and "Correct answer:" in fb and any("wrong" in c for c in opt_cls) and any("correct" in c for c in opt_cls), fb[:90])
    check("today's five calls are five different single-best-answer questions", len(set(qids)) == 5 and all(q in bank for q in qids), qids)
    page.click("#wdNext")
    page.wait_for_selector("#wdResTitle")
    res = page.locator(".wd-result").inner_text()
    check("result reports 4 of 5 calls right, Patient guarded, 85% stability and a one-day streak", "4 of 5 calls right" in res and "Patient guarded" in res and "85%" in res and "80%" in res and "1 day" in res, res[:120].replace("\n", " | "))
    share = page.locator("#wdShareText").inner_text()
    check("share text carries the round, score, squares and outcome", f"MedMove Daily Ward Round #{round_no} · 4/5" in share and "🟩🟩🟩🟩🟥" in share and "Patient guarded · stability 85%" in share, share)
    check("review lists five calls and opens the missed one with its explanation", page.locator(".wd-rev").count() == 5 and page.locator(".wd-rev[open]").count() == 1 and "Correct answer:" in page.locator(".wd-rev[open]").inner_text())
    shot(page, "41_ward_result")
    today = today_key(page)
    state = page.evaluate("JSON.parse(localStorage.getItem('medmove.v2'))")
    rec = ((state.get("ward") or {}).get("days") or {}).get(today) or {}
    check("the finished round is saved to the store with its answers and outcome", rec.get("round") == round_no and rec.get("correct") == 4 and rec.get("total") == 5 and rec.get("stability") == 85 and rec.get("outcome") == "guarded" and len(rec.get("answers") or []) == 5, rec)
    evs = state.get("events", [])
    qa = [e for e in evs if e.get("type") == "question_answered" and (e.get("meta") or {}).get("source") == "ward"]
    qc = [e for e in evs if e.get("type") == "quiz_completed" and (e.get("meta") or {}).get("mode") == "ward"]
    check("the round is logged to the study record as five answers and a completed quiz", len(qa) == 5 and sum(1 for e in qa if e.get("correct")) == 4 and len(qc) == 1 and qc[0].get("objectId") == "ward:" + today and qc[0].get("meta", {}).get("correct") == 4, f"{len(qa)} answers, {len(qc)} quiz")
    page.reload(wait_until="networkidle")
    page.wait_for_selector("#wdResTitle")
    check("a reload keeps today's result and offers no second attempt", "4 of 5 calls right" in page.locator(".wd-result").inner_text() and page.locator("#wdStart").count() == 0)
    page.goto(BASE + "/#/", wait_until="networkidle")
    page.wait_for_selector(".wd-banner")
    hb = page.locator(".wd-banner").inner_text()
    check("home banner shows today's result, the streak and a link back", "Today's round: 4/5 calls right" in hb and "Patient guarded" in hb and "1-day streak" in hb and "See today's result" in hb, hb[:130].replace("\n", " | "))
    page.locator(".wd-banner").click()
    page.wait_for_selector("#wdResTitle")
    page.evaluate("""() => { const s = JSON.parse(localStorage.getItem('medmove.v2')); const key = Object.keys(s.ward.days)[0]; const [y, m, d] = key.split('-').map(Number);
      const dt = new Date(y, m - 1, d); dt.setDate(dt.getDate() - 1); const p = n => String(n).padStart(2, '0');
      const yk = dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate()); const t = s.ward.days[key];
      s.ward.days[yk] = { round: t.round - 1, theme: 'resp', correct: 5, total: 5, percent: 100, stability: 100, outcome: 'stable', answers: [{ qid: 'x', choice: 'a', correct: true }], ts: Date.now() - 86400000, seconds: 50 };
      localStorage.setItem('medmove.v2', JSON.stringify(s)); }""")
    page.reload(wait_until="networkidle")
    page.wait_for_selector("#wdResTitle")
    top = page.locator("#wdTop").inner_text()
    stats = page.locator(".wd-stats").inner_text()
    check("a completed yesterday extends the streak to two days", "2-day streak" in top and "2 days" in stats and "best 2" in top, top)
    ctx.close()

    # Day mode: light theme on the ward view, and a fresh profile builds the same round for the same day.
    ctx = browser.new_context(viewport={"width": 1366, "height": 900}, service_workers="block")
    page = ctx.new_page()
    watch(page, "ward-light")
    no_ai(page)
    page.goto(BASE + "/#/ward", wait_until="networkidle")
    page.wait_for_selector("#wdStart")
    page.click("#themeToggle")
    page.wait_for_timeout(250)
    title_col = page.evaluate("getComputedStyle(document.querySelector('#wdLobbyTitle')).color")
    meter_bg = page.evaluate("getComputedStyle(document.querySelector('.wd-intro-meter')).backgroundColor")
    check("day mode renders the ward round with dark text on a light panel", page.evaluate("document.documentElement.dataset.theme") == "light" and _luminance(title_col) < 0.2 and _luminance(meter_bg) > 0.5, f"{title_col} / {meter_bg}")
    page.click("#wdStart")
    page.wait_for_selector(".wd-opt")
    first_light = page.locator(".wd-play").get_attribute("data-qid")
    check("the same day builds the same round on a fresh profile", first_light == qids[0], f"{first_light} vs {qids[0]}")
    ctx.close()

    # 390 px: full perfect round on a phone.
    m = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, service_workers="block")
    mp = m.new_page()
    watch(mp, "ward-390")
    no_ai(mp)
    mp.goto(BASE + "/#/ward", wait_until="networkidle")
    mp.wait_for_selector("#wdStart")
    sw0, iw0 = scroll_pair(mp)
    mp.click("#wdStart")
    mp.wait_for_selector(".wd-opt")
    sw1, iw1 = scroll_pair(mp)
    hmin = mp.evaluate("Math.min(...[...document.querySelectorAll('.wd-opt')].map(b => b.getBoundingClientRect().height))")
    check("390px ward round fits without horizontal scroll and options are 44px tall", sw0 <= iw0 + 1 and sw1 <= iw1 + 1 and hmin >= 44, f"{sw0}/{iw0}, {sw1}/{iw1}, opt {hmin:.0f}")
    shot(mp, "42_ward_m_q")
    play_round(mp, all_correct=True, started=True)
    res_m = mp.locator(".wd-result").inner_text()
    share_m = mp.locator("#wdShareText").inner_text()
    sw2, iw2 = scroll_pair(mp)
    check("390px perfect round ends Patient stable at 100% with five green squares", "5 of 5 calls right" in res_m and "Patient stable" in res_m and "100%" in res_m and "🟩🟩🟩🟩🟩" in share_m and sw2 <= iw2 + 1, res_m[:100].replace("\n", " | "))
    st_m = mp.evaluate("JSON.parse(localStorage.getItem('medmove.v2'))")
    rec_m = ((st_m.get("ward") or {}).get("days") or {}).get(today_key(mp)) or {}
    check("390px perfect round is saved as stable with the maximum streak of one", rec_m.get("correct") == 5 and rec_m.get("stability") == 100 and rec_m.get("outcome") == "stable", rec_m)
    shot(mp, "43_ward_m_result")
    m.close()

    # 320 px: lobby, question and feedback fit the smallest screen.
    m = browser.new_context(viewport={"width": 320, "height": 700}, has_touch=True, is_mobile=True, service_workers="block")
    mp = m.new_page()
    watch(mp, "ward-320")
    no_ai(mp)
    mp.goto(BASE + "/#/ward", wait_until="networkidle")
    mp.wait_for_selector("#wdStart")
    sw0, iw0 = scroll_pair(mp)
    mp.click("#wdStart")
    mp.wait_for_selector(".wd-opt")
    sw1, iw1 = scroll_pair(mp)
    check("320px ward round fits without horizontal scroll", sw0 <= iw0 + 1 and sw1 <= iw1 + 1, f"{sw0}/{iw0}, {sw1}/{iw1}")
    mp.locator(".wd-opt").first.tap()
    mp.wait_for_selector("#wdNext")
    sw2, iw2 = scroll_pair(mp)
    check("320px tapping an option shows feedback and the Next button without sideways scroll", mp.locator(".wd-feedback").is_visible() and mp.locator("#wdNext").is_visible() and sw2 <= iw2 + 1, f"{sw2}/{iw2}")
    m.close()


def main():
    t0 = time.time()
    print(f"MedMove E2E against {BASE} ({'LIVE AI' if LIVE else 'no-AI: /api/ai aborted'})")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            block_dka(browser)
        except Exception as e:
            check("block 1 DKA completed", False, repr(e))
        try:
            block_ana(browser)
        except Exception as e:
            check("block 3 anaphylaxis completed", False, repr(e))
        try:
            block_heart(browser)
        except Exception as e:
            check("block 4 Heart Lab completed", False, repr(e))
        try:
            block_mobile(browser)
        except Exception as e:
            check("block 5 mobile completed", False, repr(e))
        try:
            block_offline(browser)
        except Exception as e:
            check("block 6 offline completed", False, repr(e))
        try:
            block_labs(browser)
        except Exception as e:
            check("block 7 labs completed", False, repr(e))
        try:
            block_lounge(browser)
        except Exception as e:
            check("block 8 lounge completed", False, repr(e))
        try:
            block_diagnostics(browser)
        except Exception as e:
            check("block 9 diagnostics completed", False, repr(e))
        try:
            block_osce(browser)
        except Exception as e:
            check("block 10 osce completed", False, repr(e))
        try:
            block_exams(browser)
        except Exception as e:
            check("block 11 exams completed", False, repr(e))
        try:
            block_plan(browser)
        except Exception as e:
            check("block 12 plan completed", False, repr(e))
        try:
            block_cases(browser)
        except Exception as e:
            check("block 13 cases completed", False, repr(e))
        try:
            block_sweep(browser)
        except Exception as e:
            check("block 14 sweep completed", False, repr(e))
        try:
            block_polish1(browser)
        except Exception as e:
            check("block 15 polish1 completed", False, repr(e))
        try:
            block_polish2(browser)
        except Exception as e:
            check("block 16 polish2 completed", False, repr(e))
        try:
            block_polish3(browser)
        except Exception as e:
            check("block 17 polish3 completed", False, repr(e))
        try:
            block_daymode(browser)
        except Exception as e:
            check("block 18 day mode completed", False, repr(e))
        try:
            block_conceptmap(browser)
        except Exception as e:
            check("block 19 concept map completed", False, repr(e))
        try:
            block_ward(browser)
        except Exception as e:
            check("block 20 daily ward round completed", False, repr(e))
        browser.close()

    fails = [r for r in RESULTS if not r[1]]
    print("\n=== SUMMARY ===")
    print(f"{len(RESULTS) - len(fails)}/{len(RESULTS)} checks passed in {time.time() - t0:.1f}s")
    for name, ok, detail in fails:
        print("FAIL", name, "|", detail)
    if CONSOLE:
        print("=== CONSOLE ERRORS ===")
        for e in CONSOLE:
            print(e)
    else:
        print("console errors: none")
    sys.exit(1 if fails or CONSOLE else 0)


if __name__ == "__main__":
    main()
