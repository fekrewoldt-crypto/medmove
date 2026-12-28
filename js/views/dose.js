// Dose Doctor view (#/dose): clinical calculations trainer. Five generated questions per set
// (drip rates, infusion rates, insulin, paediatric paracetamol, fluid deficit, 4-2-1 maintenance,
// IM adrenaline, noradrenaline). Numeric entry with a rounding tolerance, a hint, and full
// step-by-step working after the answer is locked. The lobby carries a formula sheet and mastery
// by template, missed types can be drilled as a focus set, and an in-progress set is saved locally.
import { getStore, updateStore, logEvent, getRuns, saveRun, clearRun } from '../core/store.js';
import {
  DOSE_SET_SIZE, DOSE_TEMPLATES, DOSE_FORMULAS, buildDoseSet, buildFocusSet, gradeDose, formatDoseAnswer,
  doseSetResult, doseRecord, doseTopics, cleanDoseRun
} from '../core/dose.js';
import { esc, icon } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

const TONE_PILL = { good: 'pill-good', warn: 'pill-warn', bad: 'pill-danger' };

export function renderDose(container) {
  let phase = 'lobby';          // lobby | play | result
  let seed = (Date.now() % 1000000007) + 1;
  let focus = null;             // null for a mixed set, or template id(s) joined by commas
  let set = buildDoseSet(seed);
  let idx = 0;
  let results = [];
  let inputText = '';
  let hintShown = false;
  let wrongOnce = false;
  let locked = false;           // current question answered or shown
  let current = null;           // { correct, shown, raw }
  let summary = null;
  let startedAt = 0;
  let seq = 0;
  let saved = null;

  function readSaved() {
    const raw = getRuns(getStore()).dose;
    return raw ? cleanDoseRun(raw) : null;
  }
  saved = readSaved();

  container.innerHTML = `<div class="dx-wrap dd-wrap">
    <div class="intro-top">
      ${crumbHtml([{ label: 'Practise', href: '#/practice', back: true }])}
      <span class="pill pill-info">Dose Doctor</span>
      <span class="pill pill-good">Works offline</span>
    </div>
    <div class="section-head">
      <div class="eyebrow">Five sums, real doses</div>
      <h1 class="page-title">Dose Doctor</h1>
      <p class="muted">Drip rates, infusion rates, insulin, paediatric doses, fluid deficits and vasopressor rates from the vitals to the pump. A calculator is allowed, because the skill is setting the sum up. Five questions a set, working shown for every one, best score kept.</p>
    </div>
    <div id="ddStage"></div>
    <p class="lo-note muted">Draft practice content built on standard formulas (4-2-1 maintenance fluids, 24 mg/mL paediatric paracetamol syrup, 1:1000 adrenaline). Local protocols and a pharmacist or senior doctor check every real prescription. Not for clinical use.</p>
  </div>`;

  const stageEl = container.querySelector('#ddStage');
  const n = () => set.questions.length;
  const nextSeed = (s) => ((Math.imul(s >>> 0, 1664525) + 1013904223) >>> 0) || 1;

  function build(focusSpec, s) {
    return focusSpec ? buildFocusSet(focusSpec, s) : buildDoseSet(s);
  }

  function focusTitle(spec) {
    if (!spec) return '';
    const ids = String(spec).split(',').map((x) => x.trim()).filter(Boolean);
    const tpls = ids.map((id) => DOSE_TEMPLATES.find((t) => t.id === id)).filter(Boolean);
    if (!tpls.length) return '';
    if (tpls.length === 1) return tpls[0].title;
    return `${tpls.length} missed types`;
  }

  function pipsHtml() {
    let h = '';
    for (let i = 0; i < n(); i++) {
      const r = results[i];
      h += `<span class="wd-pip ${r ? (r.correct ? 'ok' : 'miss') : (i === idx ? 'now' : 'todo')}"></span>`;
    }
    return `<div class="wd-pips" role="img" aria-label="${results.filter((r) => r && r.correct).length} of ${results.length} answered correctly">${h}</div>`;
  }

  function sheetHtml() {
    const rows = DOSE_FORMULAS.map((f) => `<div class="dd-formula">
      <div class="dd-formula-head"><b>${esc(f.title)}</b><span class="pill dd-topic">${esc(f.topic)}</span></div>
      <span class="dd-formula-line">${esc(f.formula)}</span>
      <span class="muted dd-formula-ex">Example: ${esc(f.example)}</span>
    </div>`).join('');
    return `<details class="panel dd-sheet" id="ddSheet">
      <summary><span class="panel-title">Formula sheet</span><span class="muted wd-small">The eight templates, with a worked example</span></summary>
      <div class="dd-sheet-body">${rows}</div>
    </details>`;
  }

  function topicsHtml() {
    const topics = doseTopics(getStore());
    const rows = DOSE_TEMPLATES.map((t) => {
      const r = topics[t.id];
      const ratio = r ? r.correct / r.asked : 0;
      const tone = !r ? 'todo' : ratio >= 0.8 ? 'good' : ratio >= 0.5 ? 'warn' : 'bad';
      const stats = r ? `${r.correct}/${r.asked} right` : 'Not tried';
      return `<div class="dd-topic-row dd-topic-row--${tone}" data-template="${esc(t.id)}">
        <span class="dd-dot" aria-hidden="true"></span>
        <span class="dd-topic-name"><b>${esc(t.title)}</b><span class="muted">${esc(t.topic)}</span></span>
        <span class="dd-topic-stat">${stats}</span>
        <button class="btn btn-ghost btn-sm dd-focus-start" type="button" data-template="${esc(t.id)}" aria-label="Practise ${esc(t.title)}">Practise</button>
      </div>`;
    }).join('');
    return `<section class="panel dd-topics-panel" aria-label="Mastery by template">
      <div class="dd-topics-head"><span class="panel-title">By template</span><span class="muted wd-small">Correct out of asked. Practise one type at a time.</span></div>
      <div class="dd-topics">${rows}</div>
    </section>`;
  }

  function lobbyHtml() {
    const rec = doseRecord(getStore());
    const sv = saved ? (() => {
      const s = build(saved.focus, saved.seed);
      return { idx: saved.idx, total: s.questions.length, answered: saved.results.length, focus: saved.focus };
    })() : null;
    return `<div class="dd-lobby">
      <div class="panel dd-intro">
        <div class="eyebrow">Set ${rec.sets + 1}</div>
        <h2 class="wd-title" id="ddLobbyTitle" tabindex="-1">Set up the sum before you reach for the calculator</h2>
        <p class="muted">Each set has ${DOSE_SET_SIZE} questions drawn from eight templates: drip rate, infusion rate, insulin infusion, paediatric paracetamol, fluid deficit, 4-2-1 maintenance fluids, IM adrenaline for a child and noradrenaline infusion. Type the number and check it. One retry is allowed; after a second miss, or if you tap "Show the working", the question counts as missed and the full working appears.</p>
        ${sv ? `<p class="dd-resume-note"><span class="pill pill-warn">In progress</span> ${sv.focus ? `${esc(focusTitle(sv.focus))} focus · ` : ''}Question ${sv.idx + 1} of ${sv.total} · ${sv.answered} answered. Continue the set, or start a fresh one.</p>` : ''}
        <div class="wd-actions">
          ${sv
            ? `<button class="btn btn-primary" id="ddResume" type="button">Continue set ${icon('arrow', 15)}</button>
               <button class="btn btn-ghost" id="ddStart" type="button">Start a fresh set</button>`
            : `<button class="btn btn-primary" id="ddStart" type="button">Start a set ${icon('arrow', 15)}</button>`}
          <span class="muted wd-small">${rec.sets ? `Sets done: ${rec.sets} · best ${rec.best}% · ${rec.correct} of ${rec.asked} correct` : 'Your first set'}</span>
        </div>
      </div>
      ${sheetHtml()}
      ${topicsHtml()}
    </div>`;
  }

  function playHtml() {
    const q = set.questions[idx];
    const rawShown = locked ? (current && current.raw != null ? current.raw : inputText) : inputText;
    const steps = q.steps.map((s) => `<li>${esc(s)}</li>`).join('');
    const fb = locked ? (() => {
      const good = Boolean(current && current.correct);
      const head = good ? `${icon('check', 16)} Correct`
        : current && current.shown ? `${icon('close', 16)} Working shown`
        : `${icon('close', 16)} Not quite`;
      const sub = good ? `Answer: ${formatDoseAnswer(q)}`
        : `The answer is ${formatDoseAnswer(q)}${current && current.raw ? ` — you wrote ${current.raw} ${q.unit}` : ''}`;
      return `<div class="wd-feedback ${good ? 'good' : 'bad'}" role="status" aria-live="polite">
        <div class="wd-fb-head">${head}<span class="wd-fb-sub">${esc(sub)}</span></div>
        <p class="muted dd-work-head">Step by step</p>
        <ol class="dd-steps">${steps}</ol>
        <div class="wd-actions"><button class="btn btn-primary" id="ddNext" type="button">${idx + 1 >= n() ? 'See the result' : 'Next question'} ${icon('arrow', 15)}</button></div>
      </div>`;
    })() : (wrongOnce ? `<div class="wd-feedback bad" role="status" aria-live="polite">
        <div class="wd-fb-head">${icon('close', 16)} Not quite<span class="wd-fb-sub">Check the units, then try one more time. A second miss shows the working.</span></div>
      </div>` : '');
    return `<div class="dd-play" data-qid="${esc(q.id)}">
      <div class="wd-play-head">
        <span class="wd-step">Question ${idx + 1} of ${n()}</span>
        <span class="ns-head-right">
          ${pipsHtml()}
          <button class="btn btn-ghost btn-sm ns-leave" id="ddLeave" type="button">${icon('back', 14)} Save &amp; exit</button>
        </span>
      </div>
      <div class="panel wd-card">
        <div class="wd-card-meta">
          <span class="pill dd-topic">${esc(q.topic)}</span>
          <span class="wd-topic">${esc(q.title)}</span>
          ${focus ? '<span class="pill dd-focus-pill">Focus set</span>' : ''}
        </div>
        <h2 class="wd-q" id="ddQ" tabindex="-1">${esc(q.prompt)}</h2>
        <form class="dd-form" id="ddForm" autocomplete="off" novalidate>
          <label class="dd-label" for="ddInput">Your answer</label>
          <div class="dd-entry">
            <input class="dd-input" id="ddInput" name="answer" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-describedby="ddUnit" value="${esc(rawShown)}"${locked ? ' disabled' : ''}>
            <span class="dd-unit" id="ddUnit">${esc(q.unit)}</span>
            <button class="btn btn-primary" id="ddCheck" type="submit"${locked ? ' disabled' : ''}>Check ${icon('arrow', 15)}</button>
          </div>
        </form>
        ${locked ? '' : `<div class="wd-actions dd-tools">
          <button class="btn btn-ghost btn-sm" id="ddHint" type="button" aria-expanded="${hintShown ? 'true' : 'false'}">${hintShown ? 'Hide hint' : 'Show hint'}</button>
          <button class="btn btn-ghost btn-sm" id="ddShow" type="button">Show the working</button>
          <span class="muted wd-small">A calculator is allowed. Set the sum up first.</span>
        </div>
        ${hintShown ? `<p class="dd-hint"><b>Hint:</b> ${esc(q.hint)}</p>` : ''}`}
        ${fb}
      </div>
    </div>`;
  }

  function resultHtml() {
    const tone = summary.percent >= 80 ? 'good' : summary.percent >= 60 ? 'warn' : 'bad';
    const label = summary.percent === 100 ? 'Perfect set' : summary.percent >= 80 ? 'Strong set' : summary.percent >= 60 ? 'Getting there' : 'More practice';
    const rec = doseRecord(getStore());
    const missedIds = [];
    const rows = results.map((r) => {
      const good = r.correct;
      const tag = good ? 'Correct' : r.shown ? 'Shown' : 'Missed';
      if (!good && !missedIds.includes(r.q.id)) missedIds.push(r.q.id);
      return `<div class="dd-rev ${good ? 'ok' : 'miss'}">
        <div class="dd-rev-head">
          <span class="wd-pip ${good ? 'ok' : 'miss'}" aria-hidden="true"></span>
          <b>${esc(r.q.title)}</b>
          <span class="dd-rev-tag ${good ? 'ok' : 'miss'}">${tag}</span>
        </div>
        <p class="dd-rev-q">${esc(r.q.prompt)}</p>
        <p class="dd-rev-line"><b>Your answer:</b> ${r.raw ? `${esc(r.raw)} ${esc(r.q.unit)}` : '(not answered)'}</p>
        <p class="dd-rev-line"><b>Correct answer:</b> ${esc(formatDoseAnswer(r.q))}</p>
        <ol class="dd-steps">${r.q.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
        ${good ? '' : `<div class="dd-rev-actions"><button class="btn btn-ghost btn-sm dd-again" type="button" data-template="${esc(r.q.id)}">Practise ${esc(r.q.title)} again ${icon('arrow', 14)}</button></div>`}
      </div>`;
    }).join('');
    return `<div class="panel wd-result tone-${tone}">
        <div class="wd-result-head">
          <div>
            <span class="pill ${TONE_PILL[tone]}">${esc(label)}</span>
            <h2 class="wd-title" id="ddResTitle" tabindex="-1">${summary.correct} of ${summary.total} correct</h2>
            <p class="muted">${summary.percent}% this set${rec.best > summary.percent ? ` · best ${rec.best}%` : ''}. Read the working for every question below.</p>
          </div>
        </div>
        <div class="wd-stats">
          <div><span>Correct</span><b>${summary.correct}/${summary.total}</b></div>
          <div><span>This set</span><b>${summary.percent}%</b></div>
          <div><span>Best set</span><b>${rec.best}%</b></div>
          <div><span>Doses solved</span><b>${rec.correct}/${rec.asked}</b></div>
        </div>
        <div class="wd-actions">
          <button class="btn btn-primary" id="ddNew" type="button">New set ${icon('arrow', 15)}</button>
          ${missedIds.length ? `<button class="btn btn-ghost" id="ddFix" type="button" data-focus="${esc(missedIds.join(','))}">Practise the ones you missed ${icon('arrow', 15)}</button>` : ''}
          <a class="btn btn-ghost" href="#/">Home</a>
        </div>
      </div>
      <div class="panel dd-review">
        <div class="panel-title">Every question, with the working</div>
        ${rows}
      </div>
      <div class="pr-next" aria-label="Practise next">
        <span class="pr-next-label">Practise next</span>
        <a class="hub-link" href="#/shift">${icon('moon', 15)} Night Shift</a>
        <a class="hub-link" href="#/drill">${icon('list', 15)} Skill Drill</a>
        <a class="hub-link" href="#/practice">${icon('bolt', 15)} Practise hub</a>
      </div>`;
  }

  function persist() {
    if (phase !== 'play') return;
    const answered = idx + (locked ? 1 : 0);
    saveRun('dose', {
      v: 1, seed, focus, idx, startedAt, inputText, hintShown, wrongOnce, locked,
      current: current ? { correct: current.correct, shown: current.shown, raw: current.raw } : null,
      results: Array.from({ length: answered }, (_, i) => {
        const r = results[i] || {};
        return { correct: Boolean(r.correct), shown: Boolean(r.shown), raw: r.raw == null ? '' : String(r.raw) };
      })
    });
  }

  function paint(focusSel) {
    const my = ++seq;
    stageEl.innerHTML = phase === 'lobby' ? lobbyHtml() : phase === 'play' ? playHtml() : resultHtml();
    if (my !== seq) return;
    persist();
    if (focusSel) {
      const el = stageEl.querySelector(focusSel);
      if (el) { try { el.focus({ preventScroll: false }); } catch { el.focus(); } }
    }
  }

  function startSet(focusSpec = null) {
    focus = focusSpec || null;
    set = build(focus, seed);
    idx = 0; results = [];
    inputText = ''; hintShown = false; wrongOnce = false; locked = false; current = null; summary = null;
    saved = null;
    startedAt = Date.now();
    phase = 'play';
    paint('#ddQ');
  }

  function startFocus(focusSpec) {
    if (!focusSpec) return;
    seed = nextSeed(seed);
    startSet(focusSpec);
  }

  function resumeSet() {
    if (!saved) return;
    seed = saved.seed;
    focus = saved.focus;
    set = build(focus, seed);
    idx = saved.idx;
    results = saved.results.map((r, i) => ({ q: set.questions[i], correct: r.correct, shown: r.shown, raw: r.raw }));
    inputText = saved.inputText;
    hintShown = saved.hintShown;
    wrongOnce = saved.wrongOnce;
    locked = saved.locked;
    current = saved.current ? { ...saved.current } : null;
    summary = null;
    startedAt = saved.startedAt || Date.now();
    phase = 'play';
    paint(locked ? '#ddNext' : '#ddQ');
  }

  function lock(correct, shown, raw) {
    const q = set.questions[idx];
    locked = true;
    current = { correct: Boolean(correct), shown: Boolean(shown), raw: raw == null ? '' : String(raw) };
    results[idx] = { q, correct: Boolean(correct), shown: Boolean(shown), raw: current.raw };
    paint('#ddNext');
  }

  function finish() {
    summary = doseSetResult(results);
    const now = Date.now();
    updateStore((s) => {
      const prev = doseRecord(s);
      const topics = { ...doseTopics(s) };
      for (const r of results) {
        if (!r || !r.q) continue;
        const id = r.q.id;
        if (!DOSE_TEMPLATES.some((t) => t.id === id)) continue;
        const cur = topics[id] || { correct: 0, asked: 0 };
        topics[id] = { correct: cur.correct + (r.correct ? 1 : 0), asked: cur.asked + 1 };
      }
      s.dose = {
        sets: prev.sets + 1,
        best: Math.max(prev.best, summary.percent),
        correct: prev.correct + summary.correct,
        asked: prev.asked + summary.total,
        topics
      };
    });
    const concepts = Array.from(new Set(results.flatMap((r) => (r && r.q ? r.q.concepts : []) || [])));
    logEvent({
      type: 'quiz_completed', objectId: `dose:${seed}`, concepts,
      meta: { mode: 'dose', set: seed, correct: summary.correct, total: summary.total, percent: summary.percent, seconds: Math.max(0, Math.round((now - startedAt) / 1000)) }
    });
    clearRun('dose');
    saved = null;
    phase = 'result';
    paint('#ddResTitle');
  }

  stageEl.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'ddInput') inputText = e.target.value;
  });

  stageEl.addEventListener('submit', (e) => {
    if (!e.target || e.target.id !== 'ddForm') return;
    e.preventDefault();
    if (phase !== 'play' || locked) return;
    const q = set.questions[idx];
    const raw = inputText;
    const g = gradeDose(q, raw);
    if (g.ok) { lock(true, false, raw.trim()); return; }
    if (!wrongOnce) {
      wrongOnce = true;
      if (raw.trim() === '') inputText = raw;
      paint('#ddInput');
      return;
    }
    lock(false, false, raw.trim());
  });

  stageEl.addEventListener('click', (e) => {
    if (e.target.closest('#ddStart')) { startSet(null); return; }
    if (e.target.closest('#ddResume')) { resumeSet(); return; }
    if (e.target.closest('#ddLeave')) { saved = readSaved(); phase = 'lobby'; paint('#ddLobbyTitle'); return; }
    const focusBtn = e.target.closest('.dd-focus-start');
    if (focusBtn && phase === 'lobby') { startFocus(focusBtn.dataset.template); return; }
    const again = e.target.closest('.dd-again');
    if (again && phase === 'result') { startFocus(again.dataset.template); return; }
    if (e.target.closest('#ddFix') && phase === 'result') {
      startFocus(e.target.closest('#ddFix').dataset.focus);
      return;
    }
    if (e.target.closest('#ddHint') && phase === 'play' && !locked) {
      hintShown = !hintShown;
      paint('#ddInput');
      return;
    }
    if (e.target.closest('#ddShow') && phase === 'play' && !locked) {
      lock(false, true, inputText.trim());
      return;
    }
    if (e.target.closest('#ddNext')) {
      if (idx + 1 >= n()) { finish(); return; }
      idx += 1;
      inputText = ''; hintShown = false; wrongOnce = false; locked = false; current = null;
      paint('#ddQ');
      return;
    }
    if (e.target.closest('#ddNew')) {
      seed = nextSeed(seed);
      startSet(null);
    }
  });

  paint('#ddLobbyTitle');
}
