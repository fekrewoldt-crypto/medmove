"""MedMove end-to-end test suite.

Run the server first (node server.mjs), then:
    python3 scripts/ui_test.py            # offline-safe: /api/ai is aborted, scripted fallbacks only
    python3 scripts/ui_test.py --live-ai  # slow pass against the real AI proxy
    MEDMOVE_URL=https://... python3 scripts/ui_test.py

Exit code 0 only when every check passes and no console or page errors occurred.
Screenshots are written to /tmp/medmove/ (not part of the repo).
"""
import os, sys, time, re, json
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


def watch(page, tag="desktop", allow_offline=False):
    # In no-AI mode the suite aborts /api/ai on purpose and goes offline on purpose; the browser
    # logs those deliberate failures as console errors. The offline block disconnects the network
    # on purpose in live-AI mode too. Anything else is a real error.
    ignore = []
    if allow_offline or not LIVE:
        ignore.append("net::ERR_INTERNET_DISCONNECTED")
    if not LIVE:
        ignore.append("net::ERR_FAILED")
    def on_console(m):
        if m.type == "error" and not any(x in m.text for x in ignore):
            CONSOLE.append(f"{tag} console: {m.text}")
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
