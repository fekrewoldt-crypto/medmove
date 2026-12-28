// Diagnostic Interpretation Studio: hub (#/diagnostics) and exercise view (#/diagnostics/:id).
// Content comes from content/diagnostics/*.json; grading is deterministic (js/core/diagnostics.js).
import { loadDiagnostics, filterDiagnostics, MODALITIES, gradeStep, stepFeedback, dataRows, dataNotes } from '../core/diagnostics.js';
import { SYSTEMS } from '../core/concepts.js';
import { getStore, updateStore, logEvent } from '../core/store.js';
import { esc, icon, toast, bindRetry, focusEl, togglePressed } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

const DIFF_LABEL = { 1: 'Foundation', 2: 'Intermediate', 3: 'Advanced' };
const MISSING = '<div class="panel" style="max-width:640px;margin:40px auto"><h2>Could not load diagnostic exercises</h2><p class="muted" style="margin:8px 0 14px">Check your connection and try again. Everything else in MedMove still works.</p><button class="btn btn-primary" id="retryLoad" type="button">Try again</button></div>';

function progressOf(id) {
  return ((getStore().dx || {})[id]) || null;
}

// ---------------------------------------------------------------- hub
async function renderHub(container) {
  const myHash = location.hash;
  container.innerHTML = '<div class="panel lo-loading"><p class="muted">Loading exercises...</p></div>';
  let data;
  try { data = await loadDiagnostics(); } catch { if (location.hash === myHash) { container.innerHTML = MISSING; bindRetry(container, () => renderHub(container)); } return; }
  if (location.hash !== myHash) return;
  let modality = 'all', q = '';
  const modsPresent = Object.keys(MODALITIES).filter((m) => data.items.some((i) => i.modality === m));

  container.innerHTML = `
    <div class="dx-wrap">
      <div class="intro-top">
        ${crumbHtml([{ label: 'Practise', href: '#/practice', back: true }])}
        <span class="pill pill-info">Diagnostic Studio</span>
        <span class="pill pill-good">Works offline</span>
      </div>
      <div class="section-head">
        <div class="eyebrow">Read the investigation, not just the number</div>
        <h1 class="page-title">Diagnostic Studio</h1>
        <p class="muted">Blood gases, tracings, blood counts, electrolytes and urine. For each report: spot the abnormal values, name the pattern, explain what it means, then read the full interpretation. ${data.items.length} exercises.</p>
      </div>
      <div class="labs-controls panel" role="search" aria-label="Search exercises">
        <label class="labs-search">
          <span class="sr-only">Search exercises</span>
          ${icon('search', 16)}
          <input type="search" id="dxSearch" placeholder="Search exercises, for example acidosis or anaemia..." autocomplete="off" />
        </label>
        <div class="chip-row" id="dxMods" role="group" aria-label="Filter by investigation">
          <button class="chip active" data-mod="all" type="button" aria-pressed="true">All (${data.items.length})</button>
          ${modsPresent.map((m) => `<button class="chip" data-mod="${m}" type="button" aria-pressed="false">${esc(MODALITIES[m].name)} (${data.items.filter((i) => i.modality === m).length})</button>`).join('')}
        </div>
      </div>
      <div class="lo-count muted" id="dxCount" aria-live="polite"></div>
      <div class="dx-list" id="dxList"></div>
      <p class="lo-note muted">All reports describe fictional patients and are draft study material, not clinically reviewed. Each exercise lists its sources. ECG exercises in this version are described tracings, not images.</p>
    </div>`;

  const listEl = container.querySelector('#dxList');
  const countEl = container.querySelector('#dxCount');
  const searchEl = container.querySelector('#dxSearch');
  const modsEl = container.querySelector('#dxMods');

  function render() {
    const list = filterDiagnostics(data.items, { modality, q });
    countEl.textContent = `${list.length} of ${data.items.length} exercises`;
    listEl.innerHTML = list.length ? list.map((it) => {
      const p = progressOf(it.id);
      const sys = SYSTEMS[it.system] || { name: it.system, color: 'var(--blue)' };
      const status = p && p.solved ? '<span class="pill pill-good">Solved</span>' : p ? `<span class="pill pill-info">Attempted · best ${p.best}/${p.total}</span>` : '<span class="pill">Not attempted</span>';
      return `<a class="dx-card" href="#/diagnostics/${esc(it.id)}">
        <div class="dx-card-head">
          <span class="pill pill-violet">${esc((MODALITIES[it.modality] || {}).short || it.modality)}</span>
          <span class="pill" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
          <span class="pill">${esc(DIFF_LABEL[it.difficulty] || '')}</span>
          ${status}
        </div>
        <h2 class="lo-card-title">${esc(it.title)}</h2>
        <p class="lo-card-summary">${esc(it.brief)}</p>
        <div class="lo-card-foot"><span class="muted">${it.steps.length} graded steps · ${it.refs.length} source${it.refs.length === 1 ? '' : 's'}</span><span class="btn btn-soft btn-sm">Open exercise ${icon('arrow', 14)}</span></div>
      </a>`;
    }).join('') : '<div class="panel labs-empty"><b>No exercises match that search.</b><p class="muted">Clear the search or pick another investigation.</p></div>';
  }

  searchEl.addEventListener('input', () => { q = searchEl.value; render(); });
  modsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mod]');
    if (!b) return;
    modality = b.dataset.mod;
    togglePressed(modsEl, 'data-mod', b);
    render();
  });
  render();
}

// ---------------------------------------------------------------- exercise
async function renderExercise(container, id) {
  const myHash = location.hash;
  container.innerHTML = '<div class="panel lo-loading"><p class="muted">Loading exercise...</p></div>';
  let data;
  try { data = await loadDiagnostics(); } catch { if (location.hash === myHash) { container.innerHTML = MISSING; bindRetry(container, () => renderExercise(container, id)); } return; }
  if (location.hash !== myHash) return;
  const ex = data.items.find((i) => i.id === id);
  if (!ex) {
    container.innerHTML = '<div class="panel" style="max-width:640px;margin:40px auto"><h2>Exercise not found</h2><p class="muted" style="margin:8px 0 14px">That diagnostic exercise is not in the studio.</p><a class="btn btn-primary" href="#/diagnostics">Open Diagnostic Studio</a></div>';
    return;
  }
  const meta = MODALITIES[ex.modality] || { name: ex.modality, short: ex.modality };
  const sys = SYSTEMS[ex.system] || { name: ex.system, color: 'var(--blue)' };
  const rows = dataRows(ex.modality, ex.data || {});
  const notes = dataNotes(ex.modality, ex.data || {});
  const steps = ex.steps || [];

  let stepIdx = 0;
  const answers = {}; // stepId -> { response, correct }
  let sel = new Set();
  let numVal = '';
  let finished = false;

  container.innerHTML = `
    <div class="dx-wrap">
      <div class="intro-top">
        ${crumbHtml([{ label: 'Diagnostic Studio', href: '#/diagnostics', back: true }])}
        <span class="pill pill-violet">${esc(meta.short)}</span>
        <span class="pill" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
        <span class="pill">${esc(DIFF_LABEL[ex.difficulty] || '')}</span>
        <span class="pill pill-amber">Draft · not clinically reviewed</span>
      </div>
      <div class="dx-layout">
        <section class="dx-report panel" aria-label="Investigation report">
          <div class="panel-title">${esc(meta.name)}</div>
          <h1 class="dx-title">${esc(ex.title)}</h1>
          <p class="dx-brief">${esc(ex.brief)}</p>
          <div class="dx-table-wrap">
            <table class="data-table">
              <thead><tr><th>Measure</th><th>Value</th></tr></thead>
              <tbody>${rows.map((r) => `<tr><td>${esc(r.label)}</td><td><b>${esc(r.value)}</b> ${esc(r.unit)}</td></tr>`).join('')}</tbody>
            </table>
          </div>
          ${notes.map((nt) => `<div class="lo-callout info dx-note"><b>${esc(nt.label)}</b><p>${esc(nt.text)}</p></div>`).join('')}
        </section>

        <section class="dx-work">
          <div class="panel dx-steps-panel">
            <div class="panel-title">Work through the report</div>
            <div id="dxStepBox" aria-live="polite"></div>
          </div>
          <div id="dxResult"></div>
          <div class="panel">
            <div class="panel-title">Sources</div>
            <ul class="lo-refs">${(ex.refs || []).map((r) => `<li>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.org)}. ${esc(r.title)} (${esc(String(r.year))}).</a>` : `${esc(r.org)}. ${esc(r.title)} (${esc(String(r.year))}).`}${r.note ? `<span class="muted"> ${esc(r.note)}</span>` : ''}</li>`).join('')}</ul>
            <p class="muted lo-side-note">Draft educational content, not clinically reviewed. This is a fictional report for learning interpretation only.</p>
          </div>
        </section>
      </div>
    </div>`;

  const stepBox = container.querySelector('#dxStepBox');
  const resultEl = container.querySelector('#dxResult');
  const step = () => steps[stepIdx];
  const checked = () => answers[step().id];

  function renderStep() {
    const st = step();
    const ans = checked();
    let html = `<div class="dx-step-kicker">Step ${stepIdx + 1} of ${steps.length}</div>
      <p class="lo-check-q" id="dxStepLead" tabindex="-1">${esc(st.prompt)}</p>`;
    if (st.kind === 'numeric') {
      const a = st.answer;
      html += `<div class="dx-num-row">
        <label class="sr-only" for="dxNum">Your value in ${esc(a.unit)}</label>
        <input type="number" step="any" inputmode="decimal" id="dxNum" class="dx-num" value="${ans ? esc(String(ans.response)) : esc(String(numVal))}" ${ans ? 'disabled' : ''} placeholder="Your value" />
        <span class="muted">${esc(a.unit)}</span>
        ${ans ? '' : '<button class="btn btn-primary btn-sm" id="dxCheck" type="button" disabled>Check answer</button>'}
      </div>`;
      if (ans) {
        const fb = stepFeedback(st, ans.response)[0];
        html += `<div class="quiz-explain"><b>${ans.correct ? 'Correct.' : 'Not quite.'}</b> You entered ${esc(String(ans.response))}; the expected value is ${esc(String(fb.expected))} ${esc(fb.unit)} (accepted within ${esc(String(fb.tolerance))}).</div>`;
      }
    } else {
      const multi = st.kind === 'multi_select';
      const chosen = ans ? (multi ? ans.response : [ans.response]) : Array.from(sel);
      const fb = ans ? stepFeedback(st, ans.response) : null;
      const fbById = fb ? Object.fromEntries(fb.map((f) => [f.id, f])) : {};
      html += `${multi ? '<p class="lo-sec-note">Select every correct option, then check your answer.</p>' : ''}
        <div class="gexp-opts">${(st.options || []).map((o) => {
          const isChosen = chosen.includes(o.id);
          let cls = isChosen && !ans ? 'sel' : '';
          if (ans) cls = fbById[o.id].state === 'correct' ? 'correct' : fbById[o.id].state === 'wrong' ? 'wrong' : fbById[o.id].state === 'missed' ? 'missed' : '';
          return `<button class="quiz-opt ${cls}" type="button" data-opt="${esc(o.id)}" aria-pressed="${isChosen}" ${ans ? 'disabled' : ''}>${esc(o.text)}</button>`;
        }).join('')}</div>`;
      if (!ans) html += `<button class="btn btn-primary btn-sm" id="dxCheck" type="button" ${chosen.length ? '' : 'disabled'}>Check answer</button>`;
      if (ans) {
        html += `<div class="dx-fb-list">${fb.filter((f) => f.state !== 'neutral' || chosen.includes(f.id)).map((f) => `<div class="dx-fb ${f.state}"><b>${f.state === 'correct' ? 'Correct' : f.state === 'missed' ? 'Also correct, not chosen' : 'Not this one'}:</b> ${esc(f.text)}. ${esc(f.explain)}</div>`).join('')}</div>`;
      }
    }
    if (ans) html += `<div class="gexp-foot"><button class="btn btn-primary btn-sm" id="dxNext" type="button">${stepIdx + 1 < steps.length ? 'Next step' : 'See interpretation'} ${icon('arrow', 14)}</button></div>`;
    stepBox.innerHTML = html;

    stepBox.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => {
      if (checked()) return;
      const oid = b.dataset.opt;
      if (st.kind === 'multi_select') { if (sel.has(oid)) sel.delete(oid); else sel.add(oid); }
      else { sel = new Set([oid]); }
      renderStep();
      focusEl(`[data-opt="${oid}"]`, stepBox);
    }));
    const num = stepBox.querySelector('#dxNum');
    const checkBtn = stepBox.querySelector('#dxCheck');
    if (num && checkBtn) {
      num.addEventListener('input', () => { numVal = num.value; checkBtn.disabled = num.value.trim() === ''; });
      num.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !checkBtn.disabled) checkBtn.click(); });
    }
    if (checkBtn) checkBtn.addEventListener('click', submitStep);
    const next = stepBox.querySelector('#dxNext');
    if (next) next.addEventListener('click', () => {
      if (stepIdx + 1 < steps.length) { stepIdx += 1; sel = new Set(); numVal = ''; renderStep(); focusEl('#dxStepLead', stepBox); }
      else finish();
    });
  }

  function submitStep() {
    const st = step();
    if (checked()) return;
    const response = st.kind === 'numeric' ? numVal.trim() : (st.kind === 'multi_select' ? Array.from(sel) : Array.from(sel)[0]);
    const g = gradeStep(st, response);
    answers[st.id] = { response, correct: g.correct };
    logEvent({ type: 'question_answered', objectId: `q:${ex.id}:${st.id}`, concepts: ex.concepts, objectives: ex.objectives || [], correct: g.correct, difficulty: ex.difficulty, meta: { dx: ex.id, step: st.id, modality: ex.modality } });
    renderStep();
    focusEl('#dxNext', stepBox);
  }

  function finish() {
    if (finished) return;
    finished = true;
    const total = steps.length;
    const correct = steps.filter((st) => answers[st.id] && answers[st.id].correct).length;
    const solved = correct === total;
    const prev = progressOf(ex.id) || { attempts: 0, best: 0, total };
    updateStore((s) => {
      const cur = s.dx[ex.id] || {};
      s.dx[ex.id] = { attempts: (cur.attempts || 0) + 1, best: Math.max(cur.best || 0, correct), total, solved: Boolean(cur.solved) || solved, lastTs: Date.now() };
    });
    logEvent({ type: 'dx_completed', objectId: `dx:${ex.id}`, concepts: ex.concepts, objectives: ex.objectives || [], difficulty: ex.difficulty, meta: { dx: ex.id, modality: ex.modality, stepsCorrect: correct, stepsTotal: total, solved } });
    if (solved) toast('good', 'Exercise solved', ex.title);
    stepBox.innerHTML = `<div class="gexp-result ${solved ? 'good' : 'warn'}" role="status"><b>${correct} of ${total} steps correct.</b> ${solved ? 'You read the whole report correctly.' : 'Read the interpretation below, then try the exercise again.'}</div>`;
    resultEl.innerHTML = `<div class="panel dx-result" tabindex="-1">
      <div class="panel-title">Interpretation</div>
      <p class="dx-interp-summary">${esc(ex.interpretation.summary)}</p>
      <div class="dx-interp-row"><span class="muted">Pattern</span><b>${esc(ex.interpretation.pattern)}</b></div>
      <div class="dx-interp-row"><span class="muted">Next step</span><b>${esc(ex.interpretation.nextStep)}</b></div>
      ${prev && prev.attempts ? `<p class="muted lo-side-note">Previous attempts: ${prev.attempts}. Best: ${prev.best}/${prev.total}.</p>` : ''}
      <div class="gexp-foot"><button class="btn btn-primary btn-sm" id="dxRetry" type="button">${icon('refresh', 14)} Try again</button><a class="btn btn-ghost btn-sm" href="#/plan">Open Study Planner</a><a class="btn btn-ghost btn-sm" href="#/diagnostics">All exercises</a></div>
    </div>`;
    resultEl.querySelector('#dxRetry').addEventListener('click', () => {
      stepIdx = 0; finished = false; sel = new Set(); numVal = '';
      for (const k of Object.keys(answers)) delete answers[k];
      resultEl.innerHTML = '';
      renderStep();
      focusEl('#dxStepLead', stepBox);
    });
    focusEl('.dx-result', resultEl);
    resultEl.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  renderStep();
}

export async function renderDiagnostics(container, id) {
  if (id) return renderExercise(container, id);
  return renderHub(container);
}
