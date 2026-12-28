// OSCE and Clinical Skills Studio: hub (#/osce) and station runner (#/osce/:id).
// The simulated patient is deterministic: replies come only from the station's predefined facts.
// Scoring uses the station checklist weights; nothing here calls an AI.
import { loadOsce, filterStations, STATION_TYPES, DOMAIN_LABELS, matchFact, patientFallbackText, suggestedQuestion, scoreStation, ratingBand } from '../core/osce.js';
import { SYSTEMS } from '../core/concepts.js';
import { getStore, updateStore, logEvent } from '../core/store.js';
import { esc, icon, toast, bindRetry, focusEl, togglePressed } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

const DIFF_LABEL = { 1: 'Foundation', 2: 'Intermediate', 3: 'Advanced' };
const MISSING = '<div class="panel" style="max-width:640px;margin:40px auto"><h2>Could not load OSCE stations</h2><p class="muted" style="margin:8px 0 14px">Check your connection and try again. Everything else in MedMove still works.</p><button class="btn btn-primary" id="retryLoad" type="button">Try again</button></div>';

function progressOf(id) { return ((getStore().osce || {})[id]) || null; }

// ---------------------------------------------------------------- hub
async function renderHub(container) {
  const myHash = location.hash;
  container.innerHTML = '<div class="panel lo-loading"><p class="muted">Loading stations...</p></div>';
  let data;
  try { data = await loadOsce(); } catch { if (location.hash === myHash) { container.innerHTML = MISSING; bindRetry(container, () => renderHub(container)); } return; }
  if (location.hash !== myHash) return;
  let type = 'all', q = '';
  const typesPresent = Object.keys(STATION_TYPES).filter((t) => data.items.some((s) => s.type === t));

  container.innerHTML = `
    <div class="dx-wrap">
      <div class="intro-top">
        ${crumbHtml([{ label: 'Practise', href: '#/practice', back: true }])}
        <span class="pill pill-info">OSCE Studio</span>
        <span class="pill pill-good">Works offline</span>
      </div>
      <div class="section-head">
        <div class="eyebrow">Practise the station, not just the knowledge</div>
        <h1 class="page-title">OSCE Studio</h1>
        <p class="muted">Structured stations for history taking, examination and communication. Each station gives candidate instructions, a scripted patient who only knows the station's facts, an observable checklist and feedback on the published rubric. ${data.items.length} stations.</p>
      </div>
      <div class="labs-controls panel" role="search" aria-label="Search stations">
        <label class="labs-search">
          <span class="sr-only">Search stations</span>
          ${icon('search', 16)}
          <input type="search" id="osSearch" placeholder="Search stations, for example history or consent..." autocomplete="off" />
        </label>
        <div class="chip-row" id="osTypes" role="group" aria-label="Filter by station type">
          <button class="chip active" data-type="all" type="button" aria-pressed="true">All (${data.items.length})</button>
          ${typesPresent.map((t) => `<button class="chip" data-type="${t}" type="button" aria-pressed="false">${esc(STATION_TYPES[t].name)} (${data.items.filter((s) => s.type === t).length})</button>`).join('')}
        </div>
      </div>
      <div class="lo-count muted" id="osCount" aria-live="polite"></div>
      <div class="dx-list" id="osList"></div>
      <p class="lo-note muted">All stations describe fictional patients and are draft study material, not clinically reviewed. The patient replies come from a fixed set of station facts, not from an AI. Scores are formative practice feedback, not an examination result.</p>
    </div>`;

  const listEl = container.querySelector('#osList');
  const countEl = container.querySelector('#osCount');
  const searchEl = container.querySelector('#osSearch');
  const typesEl = container.querySelector('#osTypes');

  function render() {
    const list = filterStations(data.items, { type, q });
    countEl.textContent = `${list.length} of ${data.items.length} stations`;
    listEl.innerHTML = list.length ? list.map((s) => {
      const p = progressOf(s.id);
      const sys = SYSTEMS[s.system] || { name: s.system, color: 'var(--blue)' };
      const status = p && p.passed ? `<span class="pill pill-good">Passed · best ${p.best}%</span>` : p ? `<span class="pill pill-info">Attempted · best ${p.best}%</span>` : '<span class="pill">Not attempted</span>';
      return `<a class="dx-card" href="#/osce/${esc(s.id)}">
        <div class="dx-card-head">
          <span class="pill pill-violet">${esc((STATION_TYPES[s.type] || {}).short || s.type)}</span>
          <span class="pill" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
          <span class="pill">${icon('clock', 12)} ${s.minutes} min</span>
          <span class="pill">${esc(DIFF_LABEL[s.difficulty] || '')}</span>
          ${status}
        </div>
        <h2 class="lo-card-title">${esc(s.title)}</h2>
        <p class="lo-card-summary">${esc(s.patientContext)}</p>
        <div class="lo-card-foot"><span class="muted">${s.checklist.length} checklist items · ${s.patientFacts.length} patient facts · pass ${s.rubric.passPercent}%</span><span class="btn btn-soft btn-sm">Open station ${icon('arrow', 14)}</span></div>
      </a>`;
    }).join('') : '<div class="panel labs-empty"><b>No stations match that search.</b><p class="muted">Clear the search or pick another station type.</p></div>';
  }

  searchEl.addEventListener('input', () => { q = searchEl.value; render(); });
  typesEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-type]');
    if (!b) return;
    type = b.dataset.type;
    togglePressed(typesEl, 'data-type', b);
    render();
  });
  render();
}

// ---------------------------------------------------------------- station
async function renderStation(container, id) {
  const myHash = location.hash;
  container.innerHTML = '<div class="panel lo-loading"><p class="muted">Loading station...</p></div>';
  let data;
  try { data = await loadOsce(); } catch { if (location.hash === myHash) { container.innerHTML = MISSING; bindRetry(container, () => renderStation(container, id)); } return; }
  if (location.hash !== myHash) return;
  const st = data.items.find((s) => s.id === id);
  if (!st) {
    container.innerHTML = '<div class="panel" style="max-width:640px;margin:40px auto"><h2>Station not found</h2><p class="muted" style="margin:8px 0 14px">That station is not in the OSCE studio.</p><a class="btn btn-primary" href="#/osce">Open OSCE Studio</a></div>';
    return;
  }
  const sys = SYSTEMS[st.system] || { name: st.system, color: 'var(--blue)' };
  const typeInfo = STATION_TYPES[st.type] || { name: st.type, short: st.type };

  container.innerHTML = `
    <div class="dx-wrap">
      <div class="intro-top">
        ${crumbHtml([{ label: 'OSCE Studio', href: '#/osce', back: true }])}
        <span class="pill pill-violet">${esc(typeInfo.name)}</span>
        <span class="pill" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
        <span class="pill">${icon('clock', 12)} ${st.minutes} min</span>
        <span class="pill pill-amber">Draft · not clinically reviewed</span>
      </div>
      <h1 class="page-title">${esc(st.title)}</h1>
      <div id="osBody"></div>
    </div>`;
  const body = container.querySelector('#osBody');

  function renderBrief() {
    body.innerHTML = `<div class="os-brief-grid">
      <div class="panel">
        <div class="panel-title">Candidate instructions</div>
        <p class="os-instructions">${esc(st.instructions)}</p>
        <div class="lo-callout info"><b>Patient context</b><p>${esc(st.patientContext)}</p></div>
        <div class="panel-title" style="margin-top:14px">Learning objectives</div>
        <ul class="lesson-objs os-objs">${st.learningObjectives.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>
        <div class="gexp-foot"><button class="btn btn-primary" id="osStart" type="button">${icon('play', 15)} Start station (${st.minutes} min)</button></div>
        <p class="muted lo-side-note">This is a learning-mode station: hints are not hidden, and you can retry as often as you like. The patient only knows the station's written facts.</p>
      </div>
      <div class="panel">
        <div class="panel-title">How this station is scored</div>
        <p class="muted lo-side-note">Your checklist is scored from the published weights: items detected from the questions you ask are ticked automatically, and the rest you tick honestly as you perform them. Recording a critical error lowers the score and fails the station. The patient is scripted, not an AI.</p>
        <ul class="lo-refs os-rubric">${st.rubric.globalRating.map((g) => `<li><b>${g.score} · ${esc(g.label)}.</b> <span class="muted">${esc(g.descriptor)}</span></li>`).join('')}</ul>
        <p class="muted lo-side-note">Pass mark: ${st.rubric.passPercent}%.</p>
      </div>
    </div>`;
    body.querySelector('#osStart').addEventListener('click', runStation);
  }

  function runStation() {
    const chat = [{ role: 'patient', name: 'Patient', text: st.openingLine || 'Hello.' }];
    const askedFacts = new Set();
    const manual = new Set();
    const tasks = new Set();
    const criticalErrors = new Set();
    let finished = false;

    body.innerHTML = `<div class="os-layout">
      <section class="panel os-chat-panel" aria-label="Patient conversation">
        <div class="panel-title">Talk to the patient</div>
        <p class="muted lo-side-note">Type a question or tap a suggestion. The patient answers from the station's written facts only.</p>
        <div class="os-chat" id="osChat" aria-live="polite"></div>
        <div class="chip-row" id="osChips" aria-label="Suggested questions"></div>
        <form class="os-form" id="osForm" autocomplete="off">
          <label class="sr-only" for="osAsk">Your question to the patient</label>
          <input type="text" id="osAsk" class="os-input" placeholder="Ask the patient a question..." maxlength="300" />
          <button class="btn btn-primary btn-sm" id="osSend" type="submit">${icon('send', 14)} Ask</button>
        </form>
      </section>
      <section class="os-work">
        <div class="panel">
          <div class="panel-title">Station tasks</div>
          <div class="os-check-list" id="osTasks"></div>
          <div class="panel-title" style="margin-top:14px">Checklist</div>
          <div id="osChecklist"></div>
          <div class="panel-title" style="margin-top:14px">Critical errors</div>
          <p class="muted lo-side-note">Tick any that happened during your station. Recording one fails the station, as it would in a real OSCE.</p>
          <div class="os-check-list" id="osErrors"></div>
          <div class="gexp-foot"><button class="btn btn-primary" id="osFinish" type="button">Finish station &amp; see feedback</button></div>
        </div>
      </section>
    </div>`;

    const chatEl = body.querySelector('#osChat');
    const chipsEl = body.querySelector('#osChips');
    const formEl = body.querySelector('#osForm');
    const askEl = body.querySelector('#osAsk');
    const tasksEl = body.querySelector('#osTasks');
    const listEl = body.querySelector('#osChecklist');
    const errorsEl = body.querySelector('#osErrors');

    function renderChat() {
      chatEl.innerHTML = chat.map((m) => `<div class="msg ${m.role}"><span class="msg-name">${esc(m.name)}</span>${esc(m.text)}</div>`).join('');
      chatEl.scrollTop = chatEl.scrollHeight;
    }

    function renderChips() {
      chipsEl.innerHTML = st.patientFacts.map((f) => {
        const used = askedFacts.has(f.id);
        return `<button class="chip ${used ? 'used' : ''}" type="button" data-fact="${esc(f.id)}" ${used ? 'disabled' : ''}>${esc(suggestedQuestion(st, f))}</button>`;
      }).join('');
    }

    function renderTasks() {
      tasksEl.innerHTML = st.requiredTasks.map((t) => `<label class="os-check"><input type="checkbox" data-task="${esc(t.id)}" ${tasks.has(t.id) ? 'checked' : ''} /> <span>${esc(t.text)} <span class="muted">· weight ${t.weight}</span></span></label>`).join('');
    }

    function renderChecklist() {
      const byDomain = {};
      for (const c of st.checklist) (byDomain[c.domain] = byDomain[c.domain] || []).push(c);
      listEl.innerHTML = Object.entries(byDomain).map(([dom, items]) => `<div class="os-domain"><div class="dx-step-kicker">${esc(DOMAIN_LABELS[dom] || dom)}</div>${items.map((c) => {
        if (c.auto === 'fact') {
          const done = (c.factIds || []).some((fid) => askedFacts.has(fid));
          return `<div class="os-check os-auto ${done ? 'done' : ''}"><span class="os-tick" aria-hidden="true">${done ? '✓' : '○'}</span><span>${esc(c.item)} <span class="muted">· auto-detected from your questions · weight ${c.weight}${c.critical ? ' · critical' : ''}</span></span></div>`;
        }
        return `<label class="os-check"><input type="checkbox" data-cl="${esc(c.id)}" ${manual.has(c.id) ? 'checked' : ''} /> <span>${esc(c.item)} <span class="muted">· weight ${c.weight}${c.critical ? ' · critical' : ''}</span></span></label>`;
      }).join('')}</div>`).join('');
    }

    function renderErrors() {
      errorsEl.innerHTML = (st.criticalErrors || []).map((e) => `<label class="os-check"><input type="checkbox" data-ce="${esc(e.id)}" ${criticalErrors.has(e.id) ? 'checked' : ''} /> <span>${esc(e.text)} <span class="muted">· penalty ${e.penalty}</span></span></label>`).join('') || '<p class="muted lo-side-note">No critical errors listed for this station.</p>';
    }

    function ask(text) {
      const msg = String(text || '').trim();
      if (!msg || finished) return;
      chat.push({ role: 'student', name: 'You', text: msg });
      const hit = matchFact(st, msg);
      if (hit) {
        askedFacts.add(hit.fact.id);
        chat.push({ role: 'patient', name: 'Patient', text: hit.fact.fact });
      } else {
        chat.push({ role: 'patient', name: 'Patient', text: patientFallbackText(st) });
      }
      renderChat();
      renderChips();
      renderChecklist();
    }

    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      ask(askEl.value);
      askEl.value = '';
      askEl.focus();
    });
    chipsEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fact]');
      if (!b || b.disabled) return;
      const f = st.patientFacts.find((x) => x.id === b.dataset.fact);
      if (f) ask(suggestedQuestion(st, f));
      focusEl('#osAsk', body);
    });
    tasksEl.addEventListener('change', (e) => {
      const t = e.target.closest('[data-task]');
      if (!t) return;
      if (t.checked) tasks.add(t.dataset.task); else tasks.delete(t.dataset.task);
    });
    listEl.addEventListener('change', (e) => {
      const c = e.target.closest('[data-cl]');
      if (!c) return;
      if (c.checked) manual.add(c.dataset.cl); else manual.delete(c.dataset.cl);
    });
    errorsEl.addEventListener('change', (e) => {
      const c = e.target.closest('[data-ce]');
      if (!c) return;
      if (c.checked) criticalErrors.add(c.dataset.ce); else criticalErrors.delete(c.dataset.ce);
    });
    body.querySelector('#osFinish').addEventListener('click', () => {
      finished = true;
      const result = scoreStation(st, { askedFacts: Array.from(askedFacts), manual: Array.from(manual), tasks: Array.from(tasks), criticalErrors: Array.from(criticalErrors) });
      renderFeedback(result, { asked: askedFacts.size, manual: manual.size, tasks: tasks.size });
    });

    renderChat();
    renderChips();
    renderTasks();
    renderChecklist();
    renderErrors();
    askEl.focus();
  }

  function renderFeedback(result, counts) {
    const band = ratingBand(st, result.percent);
    updateStore((s) => {
      const cur = s.osce[st.id] || {};
      s.osce[st.id] = { attempts: (cur.attempts || 0) + 1, best: Math.max(cur.best || 0, result.percent), last: result.percent, passed: Boolean(cur.passed) || result.passed, lastTs: Date.now() };
    });
    logEvent({ type: 'osce_attempted', objectId: `osce:${st.id}`, concepts: st.concepts, objectives: st.objectives || [], correct: result.passed, difficulty: st.difficulty, meta: { osce: st.id, type: st.type, percent: result.percent, earned: result.earned, total: result.total, criticalErrors: result.criticalErrors.length } });
    if (result.passed) toast('good', 'Station passed', `${result.percent}%`);

    const domainRows = Object.entries(result.domains).map(([dom, d]) => {
      const pct = d.total ? Math.round((d.earned / d.total) * 100) : 0;
      const advice = (st.feedback && st.feedback.byDomain && st.feedback.byDomain[dom]) || '';
      return `<div class="os-domain-row">
        <div class="os-domain-head"><b>${esc(DOMAIN_LABELS[dom] || dom)}</b><span>${d.earned} / ${d.total} (${pct}%)</span></div>
        <div class="os-bar" aria-hidden="true"><span style="width:${pct}%" class="${pct >= 70 ? 'good' : pct >= 40 ? 'warn' : 'low'}"></span></div>
        ${advice ? `<p class="muted lo-side-note">${esc(advice)}</p>` : ''}
      </div>`;
    }).join('');

    body.innerHTML = `<div class="panel os-feedback" tabindex="-1">
      <div class="os-score-row">
        <div class="os-score ${result.passed ? 'pass' : 'fail'}"><b>${result.percent}%</b><span>${result.passed ? 'Passed' : 'Not passed yet'}</span></div>
        <div>
          <p><b>${result.earned} of ${result.total} weighted points</b> (checklist and station tasks). Pass mark ${result.passPercent}%.</p>
          <p class="muted lo-side-note">Facts found: ${counts.asked} of ${st.patientFacts.length}. Self-ticked behaviours: ${counts.manual}. Tasks ticked: ${counts.tasks}.${result.penalty ? ` Critical error penalty: −${result.penalty * 5} points.` : ''}</p>
          ${band ? `<p class="lo-side-note"><b>Indicative rating band: ${esc(band.label)}.</b> <span class="muted">${esc(band.descriptor)} A formative guide from your score, not an examiner's judgement.</span></p>` : ''}
        </div>
      </div>
      <div class="panel-title" style="margin-top:16px">By domain</div>
      ${domainRows}
      ${result.missedCritical.length ? `<div class="lo-callout warn" style="margin-top:12px"><b>Critical steps missed (${result.missedCritical.length})</b><p>${result.missedCritical.map((m) => esc(m.item)).join(' · ')}</p></div>` : '<div class="lo-callout info" style="margin-top:12px"><b>No critical steps missed.</b><p>You covered every checklist item marked critical.</p></div>'}
      ${result.criticalErrors.length ? `<div class="lo-callout warn" style="margin-top:12px"><b>Critical errors recorded</b><p>${result.criticalErrors.map((e) => esc(e.text)).join(' · ')}</p></div>` : ''}
      <div class="panel-title" style="margin-top:16px">Model approach</div>
      <ol class="lo-list">${st.modelApproach.map((m) => `<li>${esc(m)}</li>`).join('')}</ol>
      <div class="gexp-foot">
        <button class="btn btn-primary btn-sm" id="osRetry" type="button">${icon('refresh', 14)} Retry station</button>
        <a class="btn btn-ghost btn-sm" href="#/osce">All stations</a>
      </div>
    </div>
    <div class="panel" style="margin-top:14px">
      <div class="panel-title">Sources</div>
      <ul class="lo-refs">${(st.refs || []).map((r) => `<li>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.org)}. ${esc(r.title)} (${esc(String(r.year))}).</a>` : `${esc(r.org)}. ${esc(r.title)} (${esc(String(r.year))}).`}${r.note ? `<span class="muted"> ${esc(r.note)}</span>` : ''}</li>`).join('')}</ul>
      <p class="muted lo-side-note">Draft educational station with a fictional patient. Not clinically reviewed. Practice feedback only.</p>
    </div>`;
    body.querySelector('#osRetry').addEventListener('click', runStation);
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    focusEl('.os-feedback', body);
  }

  renderBrief();
}

export async function renderOsce(container, id) {
  if (id) return renderStation(container, id);
  return renderHub(container);
}
