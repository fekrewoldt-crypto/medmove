// Shared lab page shell. Renders any lab model that follows the contract in js/core/lab.js:
// sliders -> live metrics, flags, optional breath bar and canvas; Guided experiments (predict -> run -> explain -> knowledge check);
// Challenges with graduated hints; Mastery test with immediate feedback. All progress is logged to the v2 store.
import { createSession, optionOrder } from '../core/lab.js';
import { getStore, updateStore, logEvent } from '../core/store.js';
import { SYSTEMS, RESOURCES, resourcesForConcept, conceptTitle } from '../core/concepts.js';
import { esc, icon, toast } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

function hashStr(s) {
  let h = 7;
  for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) & 0x7fffffff;
  return h || 1;
}

const fmtVal = (def, v) => {
  if (def.step < 0.05) return Number(v).toFixed(2);
  if (def.step < 1) return Number(v).toFixed(1);
  return String(Math.round(Number(v)));
};

export function renderLabShell(container, lab) {
  const saved = (getStore().labs || {})[lab.id] || {};
  const doneGuided = new Set(saved.guided || []);
  const doneChallenges = new Set(saved.challenges || []);
  let masteryBest = Number.isFinite(saved.mastery) ? saved.mastery : null;
  const session = createSession(lab);
  const sys = SYSTEMS[lab.system] || { name: lab.system, color: 'var(--blue)' };
  const metricDefs = Object.fromEntries(lab.inputs.map((i) => [i.key, i]));
  const keyMetrics = lab.keyMetrics || [];
  // Visuals: new labs pass a `canvases` list (one or more animated canvases). The older single
  // `drawCanvas` pair still works and is treated as one animated canvas.
  const canvases = Array.isArray(lab.canvases) && lab.canvases.length
    ? lab.canvases
    : (lab.drawCanvas ? [{ id: 'labCanvas', title: lab.canvasTitle || 'Graph', draw: lab.drawCanvas, caption: lab.canvasCaption, width: 640, height: 260 }] : []);

  let mode = 'explore';
  let guided = null;
  let challenge = null;
  let mastery = null;

  saveLab((cur) => ({ ...cur, uses: (cur.uses || 0) + 1 }));

  const related = [];
  const seenRes = new Set();
  for (const cid of (RESOURCES[lab.resourceId] ? RESOURCES[lab.resourceId].concepts : [])) {
    for (const r of resourcesForConcept(cid)) {
      if (r.id === lab.resourceId || seenRes.has(r.id) || !r.href) continue;
      seenRes.add(r.id);
      related.push({ ...r, via: conceptTitle(cid) });
    }
  }

  container.innerHTML = `
    <div class="lab-wrap">
      <div class="intro-top">
        ${crumbHtml([{ label: 'Lab Library', href: '#/labs', back: true }])}
        <span class="pill" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
        <span class="pill pill-good">Works offline</span>
      </div>
      <div class="lab-head">
        <div>
          <div class="eyebrow">Lab Library</div>
          <h1 class="page-title">${esc(lab.title)}</h1>
          <p class="muted">Change any control and watch the numbers answer. Predict first in the guided experiments, then solve the challenges.</p>
        </div>
        <button class="btn btn-ghost btn-sm" id="labReset" type="button">${icon('refresh', 15)} Reset to normal</button>
      </div>

      <div class="lab-layout">
        <section class="lab-stage" aria-label="Model outputs">
          <div class="panel">
            <div class="panel-title">Live numbers</div>
            <div class="lab-metrics" id="labMetrics"></div>
            <div class="lab-flags" id="labFlags" role="status" aria-live="polite"></div>
            <div id="labBreath"></div>
          </div>
          ${canvases.map((c) => `<div class="panel lab-visual-panel">
            <div class="panel-title">${esc(c.title || 'Graph')}</div>
            <canvas class="lab-canvas" id="${esc(c.id)}" width="${c.width || 640}" height="${c.height || 260}" role="img" aria-label="${esc(c.ariaLabel || c.title || 'Graph')}"></canvas>
            ${c.caption ? `<div class="muted lab-cap" id="${esc(c.id)}Cap"></div>` : ''}
          </div>`).join('')}
        </section>

        <section class="lab-side">
          <div class="tabs" role="tablist" aria-label="Lab modes" id="labTabs">
            <button class="tab" role="tab" id="labTab-explore" data-mode="explore" aria-controls="labMode" aria-selected="true" tabindex="0" type="button">Explore</button>
            <button class="tab" role="tab" id="labTab-guided" data-mode="guided" aria-controls="labMode" aria-selected="false" tabindex="-1" type="button">Guided</button>
            <button class="tab" role="tab" id="labTab-challenge" data-mode="challenge" aria-controls="labMode" aria-selected="false" tabindex="-1" type="button">Challenges</button>
            <button class="tab" role="tab" id="labTab-mastery" data-mode="mastery" aria-controls="labMode" aria-selected="false" tabindex="-1" type="button">Mastery test</button>
          </div>
          <div class="panel lab-controls">
            <div class="panel-title">Controls</div>
            <div id="labSliders" class="lab-sliders"></div>
          </div>
          <div class="panel lab-mode" id="labMode" role="tabpanel" aria-labelledby="labTab-explore"></div>
        </section>
      </div>

      <div class="panel lab-about">
        <div class="panel-title">About this model</div>
        <ul class="lab-assumptions">${(lab.assumptions || []).map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
        <p class="muted lab-disclaimer">Educational model, not a clinical tool. It is deliberately simplified and has not been clinically reviewed.</p>
        ${related.length ? `<div class="lab-related"><b>Practise this elsewhere:</b> ${related.map((r) => `<a class="btn btn-ghost btn-sm" href="${r.href}">${icon('arrow', 14)} ${esc(r.title)}</a>`).join(' ')}</div>` : ''}
      </div>
    </div>`;

  const $ = (sel) => container.querySelector(sel);
  const metricsEl = $('#labMetrics');
  const flagsEl = $('#labFlags');
  const breathEl = $('#labBreath');
  const canvasNodes = canvases.map((def) => {
    const cv = container.querySelector('#' + def.id);
    return { def, cv, ctx: cv ? cv.getContext('2d') : null, cap: container.querySelector('#' + def.id + 'Cap') };
  });
  const anchorCanvas = canvasNodes.length ? canvasNodes[0].cv : null;
  const slidersEl = $('#labSliders');
  const modeEl = $('#labMode');
  const tabsEl = $('#labTabs');

  slidersEl.innerHTML = lab.inputs.map((def) => `
    <div class="slider-row">
      <label for="in-${def.key}">${esc(def.label)} <b id="val-${def.key}"></b></label>
      <input type="range" id="in-${def.key}" min="${def.min}" max="${def.max}" step="${def.step}" aria-describedby="hint-${def.key}" />
      <span class="sr-only" id="hint-${def.key}">${esc(def.hint || '')}</span>
    </div>`).join('');

  function saveLab(fn) {
    updateStore((s) => { const cur = s.labs[lab.id] || {}; s.labs[lab.id] = fn(cur) || cur; });
  }

  function syncSliders() {
    const st = session.state;
    for (const def of lab.inputs) {
      const input = slidersEl.querySelector('#in-' + def.key);
      const valEl = slidersEl.querySelector('#val-' + def.key);
      if (input) {
        const sval = String(st[def.key]);
        if (input.value !== sval) input.value = sval;
        input.setAttribute('aria-valuetext', fmtVal(def, st[def.key]) + ' ' + def.unit);
      }
      if (valEl) valEl.textContent = fmtVal(def, st[def.key]) + (def.unit ? ' ' + def.unit : '');
    }
  }

  // Animation clock: seconds since the lab opened, starting mid-breath so a reduced-motion
  // still frame (and the first paint) already shows the model in action.
  let animT = 1.0;
  let rafId = 0;
  let lastDrawAt = 0;
  let lastNow = performance.now();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function drawVisuals(st, d, t) {
    for (const n of canvasNodes) {
      if (n.ctx) n.def.draw(n.ctx, n.cv.width, n.cv.height, st, d, t);
    }
  }
  function updateCaptions(st, d) {
    for (const n of canvasNodes) {
      if (!n.cap) continue;
      n.cap.textContent = typeof n.def.caption === 'function' ? n.def.caption(st, d) : (n.def.caption || '');
    }
  }

  function renderOutputs() {
    const st = session.state;
    const d = session.derived();
    metricsEl.innerHTML = d.metrics.map((m) => `
      <div class="lab-metric"><span>${esc(m.label)}</span><b>${esc(String(m.value))}</b><small>${esc(m.unit)}</small></div>`).join('');
    flagsEl.innerHTML = d.flags.map((f) => `<div class="lab-flag ${f.tone}">${esc(f.text)}</div>`).join('');
    if (breathEl) {
      if (lab.breathSplit) {
        const bs = lab.breathSplit(st);
        const total = Math.max(1, bs.parts.reduce((a, p) => a + p.ml, 0));
        breathEl.innerHTML = `<div class="breath-bar" aria-hidden="true">${bs.parts.map((p) => `<span class="bp-${p.tone}" style="width:${(p.ml / total * 100).toFixed(1)}%"></span>`).join('')}</div>
          <div class="muted lab-cap">${esc(bs.caption)}</div>`;
      } else breathEl.innerHTML = '';
    }
    drawVisuals(st, d, animT);
    updateCaptions(st, d);
    return d;
  }

  function refresh() {
    syncSliders();
    renderOutputs();
    if (mode === 'challenge' && challenge && !challenge.solved) checkChallenge();
  }

  // ---------- modes ----------
  function setMode(next) {
    mode = next;
    tabsEl.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.mode === mode;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('tabindex', on ? '0' : '-1');
    });
    modeEl.setAttribute('aria-labelledby', 'labTab-' + mode);
    renderMode();
  }

  function renderMode() {
    if (mode === 'explore') return renderExplore();
    if (mode === 'guided') return renderGuided();
    if (mode === 'challenge') return renderChallenge();
    return renderMastery();
  }

  function renderExplore() {
    modeEl.innerHTML = `
      <div class="panel-title">Explore</div>
      <p class="muted">Move any control and watch the model respond. Nothing here is graded. Use <b>Reset to normal</b> to return to the resting baseline.</p>
      <p class="muted" style="margin-top:10px">Ready for a question? Open <b>Guided</b> to predict before you test, or <b>Challenges</b> to solve a patient problem. Try the <b>Mastery test</b> when you want to check yourself without hints.</p>`;
  }

  // ---------- guided experiments ----------
  function kcFor(g) {
    return (lab.mastery || []).find((m) => m.concepts.some((c) => g.concepts.includes(c))) || null;
  }

  function renderGuided() {
    if (!lab.guided || !lab.guided.length) { modeEl.innerHTML = '<div class="panel-title">Guided</div><p class="muted">No guided experiments in this lab yet.</p>'; return; }
    if (!guided) {
      modeEl.innerHTML = `<div class="panel-title">Guided experiments</div>
        <p class="muted">Read the question, commit to a prediction, then run the experiment and explain the result.</p>
        <div class="gexp-list">
          ${lab.guided.map((g, i) => `<button class="gexp-item" type="button" data-guided="${g.id}">
            <span class="gexp-num">${i + 1}</span>
            <span class="gexp-name">${esc(g.title)}</span>
            ${doneGuided.has(g.id) ? `<span class="pill pill-good">Done</span>` : '<span class="pill">Start</span>'}
          </button>`).join('')}
        </div>`;
      modeEl.querySelectorAll('[data-guided]').forEach((b) => b.addEventListener('click', () => {
        guided = { id: b.dataset.guided, predicted: null, ran: null, kc: null };
        renderGuided();
      }));
      return;
    }
    const g = lab.guided.find((x) => x.id === guided.id);
    const kc = kcFor(g);
    let html = `<button class="btn btn-ghost btn-sm" id="gBack" type="button">${icon('back', 14)} All experiments</button>
      <div class="panel-title" style="margin-top:12px">${esc(g.title)}</div>
      <p class="gexp-q">${esc(g.question)}</p>`;
    if (!guided.ran) {
      html += `<div class="gexp-predict" role="radiogroup" aria-label="Your prediction">
          ${g.predict.map((p, i) => `<label class="gexp-opt"><input type="radio" name="gpred" value="${i}" ${guided.predicted === i ? 'checked' : ''}/> <span>${esc(p)}</span></label>`).join('')}
        </div>
        <button class="btn btn-primary btn-sm" id="gRun" type="button" ${guided.predicted === null ? 'disabled' : ''}>${icon('play', 14)} Run experiment</button>
        <p class="muted lab-cap">The experiment sets the controls for you. You can keep exploring afterwards.</p>`;
    } else {
      const { pass, before, predicted, d } = guided.ran;
      const predictedRight = predicted === g.correctPredict;
      html += `<div class="gexp-result ${pass ? 'good' : 'warn'}" role="status">
          <b>${pass ? 'Experiment complete' : 'The model did not reach the expected state'}</b>
          <span>${predictedRight ? 'Your prediction was right.' : 'Not quite. The result points to: ' + esc(g.predict[g.correctPredict])}</span>
        </div>
        ${beforeTable(before, d)}
        <div class="gexp-explain"><b>Why</b><p>${esc(g.explain)}</p></div>`;
      if (kc) {
        const order = optionOrder(hashStr(kc.id + lab.id), kc.options.length);
        const ans = guided.kc;
        html += `<div class="gexp-kc"><b>Check your understanding</b><p>${esc(kc.q)}</p>
          <div class="gexp-opts">${order.map((oi) => {
            const chosen = ans && ans.chosen === oi;
            const cls = ans && ans.done ? (oi === kc.answer ? 'correct' : chosen ? 'wrong' : '') : '';
            return `<button class="quiz-opt ${cls}" type="button" data-kc="${oi}" ${ans && ans.done ? 'disabled' : ''}>${esc(kc.options[oi])}</button>`;
          }).join('')}</div>
          ${ans && ans.done ? `<div class="quiz-explain"><b>${ans.correct ? 'Correct.' : 'Not this one.'}</b> ${esc(kc.explain)}</div>` : ''}
        </div>`;
      }
      html += `<div class="gexp-foot">
          <button class="btn btn-ghost btn-sm" id="gRetry" type="button">${icon('refresh', 14)} Run again</button>
          ${nextGuidedId(g.id) ? `<button class="btn btn-primary btn-sm" id="gNext" type="button">Next experiment ${icon('arrow', 14)}</button>` : ''}
        </div>`;
    }
    modeEl.innerHTML = html;

    $('#gBack').addEventListener('click', () => { guided = null; renderGuided(); });
    modeEl.querySelectorAll('input[name=gpred]').forEach((r) => r.addEventListener('change', () => {
      guided.predicted = Number(r.value);
      const btn = $('#gRun'); if (btn) btn.disabled = false;
    }));
    const runBtn = $('#gRun');
    if (runBtn) runBtn.addEventListener('click', () => {
      if (guided.predicted === null) return;
      const before = session.derived();
      session.setState(g.setup, g.title);
      const after = session.derived();
      const pass = Boolean(g.check(after, session.state));
      guided.ran = { pass, before, predicted: guided.predicted, d: after };
      if (!doneGuided.has(g.id)) {
        doneGuided.add(g.id);
        saveLab((cur) => ({ ...cur, guided: Array.from(doneGuided) }));
      }
      logEvent({ type: 'lab_experiment_completed', objectId: `lab:${lab.id}#${g.id}`, concepts: g.concepts, correct: pass, meta: { lab: lab.id, experiment: g.id, predictionCorrect: guided.predicted === g.correctPredict } });
      refresh();
      renderGuided();
      modeEl.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    modeEl.querySelectorAll('[data-kc]').forEach((b) => b.addEventListener('click', () => {
      if (guided.kc && guided.kc.done) return;
      const oi = Number(b.dataset.kc);
      const correct = oi === kc.answer;
      guided.kc = { chosen: oi, done: true, correct };
      logEvent({ type: 'question_answered', objectId: `q:${kc.id}`, concepts: kc.concepts, correct, difficulty: 1, meta: { lab: lab.id, guided: g.id } });
      renderGuided();
    }));
    const retry = $('#gRetry');
    if (retry) retry.addEventListener('click', () => { guided.ran = null; renderGuided(); });
    const next = $('#gNext');
    if (next) next.addEventListener('click', () => {
      const nid = nextGuidedId(g.id);
      guided = { id: nid, predicted: null, ran: null, kc: null };
      renderGuided();
      modeEl.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }

  function nextGuidedId(id) {
    const list = lab.guided || [];
    const i = list.findIndex((g) => g.id === id);
    return i >= 0 && i + 1 < list.length ? list[i + 1].id : null;
  }

  function beforeTable(before, after) {
    const bMap = Object.fromEntries(before.metrics.map((m) => [m.key, m]));
    const keys = keyMetrics.length ? keyMetrics : after.metrics.slice(0, 6).map((m) => m.key);
    const rows = keys.map((k) => {
      const a = after.metrics.find((m) => m.key === k);
      const b = bMap[k];
      if (!a || !b) return '';
      const changed = a.value !== b.value;
      return `<tr><td>${esc(a.label)}</td><td>${esc(String(b.value))}</td><td><b>${esc(String(a.value))}</b> ${esc(a.unit)}${changed ? '' : ' <span class="muted">(unchanged)</span>'}</td></tr>`;
    }).join('');
    return `<table class="gexp-table"><thead><tr><th>Measure</th><th>Before</th><th>After</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  // ---------- challenges ----------
  function renderChallenge() {
    if (!lab.challenges || !lab.challenges.length) { modeEl.innerHTML = '<div class="panel-title">Challenges</div><p class="muted">No challenges in this lab yet.</p>'; return; }
    if (!challenge) {
      modeEl.innerHTML = `<div class="panel-title">Challenges</div>
        <p class="muted">Each challenge starts a patient. Use the controls to reach the goal. Hints appear one at a time.</p>
        <div class="gexp-list">
          ${lab.challenges.map((c) => `<button class="gexp-item" type="button" data-challenge="${c.id}">
            <span class="gexp-name">${esc(c.title)}</span>
            ${doneChallenges.has(c.id) ? '<span class="pill pill-good">Solved</span>' : '<span class="pill">Start</span>'}
          </button>`).join('')}
        </div>`;
      modeEl.querySelectorAll('[data-challenge]').forEach((b) => b.addEventListener('click', () => startChallenge(b.dataset.challenge)));
      return;
    }
    const c = lab.challenges.find((x) => x.id === challenge.id);
    const st = session.state;
    const d = session.derived();
    const solved = challenge.solved;
    modeEl.innerHTML = `<button class="btn btn-ghost btn-sm" id="cBack" type="button">${icon('back', 14)} All challenges</button>
      <div class="panel-title" style="margin-top:12px">${esc(c.title)}</div>
      <p class="gexp-q">${esc(c.brief)}</p>
      <div class="gexp-result ${solved ? 'good' : 'warn'}" role="status">${solved ? '<b>Solved.</b> The patient reached the goal.' : '<b>Not solved yet.</b> Adjust the controls on the right and watch the live numbers.'}</div>
      ${solved ? `<div class="gexp-explain"><b>Why it works</b><p>${esc(c.explain)}</p></div>` : ''}
      ${challenge.hint > 0 ? `<div class="gexp-hints">${c.hints.slice(0, challenge.hint).map((h, i) => `<p><b>Hint ${i + 1}.</b> ${esc(h)}</p>`).join('')}</div>` : ''}
      <div class="gexp-foot">
        ${!solved && challenge.hint < c.hints.length ? `<button class="btn btn-amber btn-sm" id="cHint" type="button">Show hint ${challenge.hint + 1} of ${c.hints.length}</button>` : ''}
        <button class="btn btn-ghost btn-sm" id="cRestart" type="button">${icon('refresh', 14)} Restart challenge</button>
      </div>`;
    $('#cBack').addEventListener('click', () => { challenge = null; renderChallenge(); });
    const hintBtn = $('#cHint');
    if (hintBtn) hintBtn.addEventListener('click', () => { challenge.hint = Math.min(c.hints.length, challenge.hint + 1); renderChallenge(); });
    $('#cRestart').addEventListener('click', () => startChallenge(c.id));
  }

  function startChallenge(id) {
    const c = lab.challenges.find((x) => x.id === id);
    session.setState(c.setup, c.title);
    challenge = { id, hint: 0, solved: false };
    syncSliders();
    renderOutputs();
    checkChallenge();
    renderChallenge();
  }

  function checkChallenge() {
    if (!challenge || challenge.solved) return;
    const c = lab.challenges.find((x) => x.id === challenge.id);
    const d = session.derived();
    if (!c.check(d, session.state)) return;
    challenge.solved = true;
    if (!doneChallenges.has(c.id)) {
      doneChallenges.add(c.id);
      saveLab((cur) => ({ ...cur, challenges: Array.from(doneChallenges) }));
    }
    logEvent({ type: 'lab_challenge_completed', objectId: `lab:${lab.id}#${c.id}`, concepts: c.concepts, correct: true, meta: { lab: lab.id, challenge: c.id, hintsUsed: challenge.hint } });
    toast('good', 'Challenge solved', c.title);
    renderChallenge();
  }

  // ---------- mastery test ----------
  function masteryQuestions() { return lab.mastery || []; }

  function renderMastery() {
    const qs = masteryQuestions();
    if (!qs.length) { modeEl.innerHTML = '<div class="panel-title">Mastery test</div><p class="muted">No mastery questions in this lab yet.</p>'; return; }
    const passMark = Math.ceil(qs.length * 0.7);
    if (!mastery) {
      modeEl.innerHTML = `<div class="panel-title">Mastery test</div>
        <p class="muted">${qs.length} questions, no hints. Each answer is explained straight away. Score ${passMark} or more to pass.</p>
        ${masteryBest !== null ? `<p class="muted">Your best so far: <b>${masteryBest}/${qs.length}</b></p>` : ''}
        <button class="btn btn-primary btn-sm" id="mStart" type="button">${icon('play', 14)} Start mastery test</button>`;
      $('#mStart').addEventListener('click', () => { mastery = { idx: 0, answers: {}, done: false, score: 0 }; renderMastery(); });
      return;
    }
    if (mastery.done) {
      const passed = mastery.score >= passMark;
      modeEl.innerHTML = `<div class="panel-title">Mastery test</div>
        <div class="gexp-result ${passed ? 'good' : 'warn'}" role="status"><b>${mastery.score} of ${qs.length} correct.</b> ${passed ? 'Passed. The ideas below are worth keeping fresh with a review later.' : `Not passed yet. You need ${passMark} of ${qs.length}. Read the explanations, then try again.`}</div>
        <div class="gexp-foot"><button class="btn btn-primary btn-sm" id="mAgain" type="button">${icon('refresh', 14)} Retake test</button></div>`;
      $('#mAgain').addEventListener('click', () => { mastery = { idx: 0, answers: {}, done: false, score: 0 }; renderMastery(); });
      return;
    }
    const m = qs[mastery.idx];
    const order = optionOrder(hashStr(m.id + lab.id), m.options.length);
    const ans = mastery.answers[m.id];
    modeEl.innerHTML = `<div class="panel-title">Mastery test · question ${mastery.idx + 1} of ${qs.length}</div>
      <p class="gexp-q">${esc(m.q)}</p>
      <div class="gexp-opts">${order.map((oi) => {
        const chosen = ans && ans.chosen === oi;
        const cls = ans && ans.done ? (oi === m.answer ? 'correct' : chosen ? 'wrong' : '') : '';
        return `<button class="quiz-opt ${cls}" type="button" data-mo="${oi}" ${ans && ans.done ? 'disabled' : ''}>${esc(m.options[oi])}</button>`;
      }).join('')}</div>
      ${ans && ans.done ? `<div class="quiz-explain"><b>${ans.correct ? 'Correct.' : 'Not this one.'}</b> ${esc(m.explain)}</div>
        <button class="btn btn-primary btn-sm" id="mNext" type="button">${mastery.idx + 1 < qs.length ? 'Next question' : 'See result'} ${icon('arrow', 14)}</button>` : ''}`;
    modeEl.querySelectorAll('[data-mo]').forEach((b) => b.addEventListener('click', () => {
      const oi = Number(b.dataset.mo);
      const correct = oi === m.answer;
      mastery.answers[m.id] = { chosen: oi, done: true, correct };
      if (correct) mastery.score += 1;
      logEvent({ type: 'question_answered', objectId: `q:${m.id}`, concepts: m.concepts, correct, difficulty: 1, meta: { lab: lab.id, mastery: true } });
      renderMastery();
    }));
    const nextBtn = $('#mNext');
    if (nextBtn) nextBtn.addEventListener('click', () => {
      if (mastery.idx + 1 < qs.length) { mastery.idx += 1; renderMastery(); }
      else {
        mastery.done = true;
        const passed = mastery.score >= passMark;
        masteryBest = masteryBest === null ? mastery.score : Math.max(masteryBest, mastery.score);
        saveLab((cur) => ({ ...cur, mastery: masteryBest, masteryPassed: Boolean(cur.masteryPassed) || passed }));
        const concepts = Array.from(new Set(qs.flatMap((q) => q.concepts)));
        logEvent({ type: 'lab_mastery_completed', objectId: `lab:${lab.id}#mastery`, concepts, correct: passed, meta: { lab: lab.id, score: mastery.score, total: qs.length } });
        renderMastery();
      }
    });
  }

  // ---------- wiring ----------
  slidersEl.addEventListener('input', (e) => {
    const input = e.target.closest('input[type=range]');
    if (!input) return;
    const key = input.id.replace(/^in-/, '');
    const def = metricDefs[key];
    if (!def) return;
    session.setInputs({ [key]: Number(input.value) }, def.label);
    refresh();
  });
  tabsEl.addEventListener('keydown', (e) => {
    const order = ['explore', 'guided', 'challenge', 'mastery'];
    const i = order.indexOf(mode);
    let next = null;
    if (e.key === 'ArrowRight') next = order[(i + 1) % order.length];
    else if (e.key === 'ArrowLeft') next = order[(i - 1 + order.length) % order.length];
    else if (e.key === 'Home') next = order[0];
    else if (e.key === 'End') next = order[order.length - 1];
    if (!next) return;
    e.preventDefault();
    setMode(next);
    const btn = tabsEl.querySelector('#labTab-' + next);
    if (btn) btn.focus();
  });
  tabsEl.addEventListener('click', (e) => {
    const t = e.target.closest('[data-mode]');
    if (t) setMode(t.dataset.mode);
  });
  $('#labReset').addEventListener('click', () => {
    session.reset();
    if (challenge) { challenge = null; }
    refresh();
    renderMode();
  });

  // Repaint canvases when the theme flips, and stop the frame loop when the route changes.
  const onTheme = () => renderOutputs();
  window.addEventListener('medmove:theme', onTheme);
  container.addEventListener('medmove:leave', () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('medmove:theme', onTheme);
  }, { once: true });

  function frame(now) {
    if (!anchorCanvas || !document.body.contains(anchorCanvas)) return;
    rafId = requestAnimationFrame(frame);
    if (document.hidden) return;
    if (now - lastDrawAt < 33) return; // cap near 30 fps for low-end phones
    lastDrawAt = now;
    const dt = Math.max(0, Math.min(0.1, (now - lastNow) / 1000));
    lastNow = now;
    animT += dt;
    drawVisuals(session.state, session.derived(), animT);
  }

  setMode('explore');
  refresh();
  if (anchorCanvas && !reduceMotion) rafId = requestAnimationFrame(frame);
}
