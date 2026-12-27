import { CASES, patientFallback, tutorFallback } from '../data/cases.js';
import * as Dka from '../sim/dka.js';
import * as Ana from '../sim/ana.js';
import { bodySVG, setBodyState, organReport, ORGAN_NAMES, ORGAN_ORDER } from '../ui/body.js';
import { askAI } from '../ai.js';
import { getData, setData, esc, toast, clearToasts, trapFocus, formatClock, icon, recordCaseResult } from '../utils.js';

function getSim(caseId) { return caseId === 'dka' ? Dka : Ana; }
const lang = () => getData().language || 'en';

const TREAT_KEY = {
  iv_access: 'ivAccess', bicarbonate: 'bicarbonateGiven', fluids: 'fluidsGiven', steroid: 'steroids',
  mannitol: 'mannitolGiven', hss: 'hssGiven'
};

function vitalState(key, d) {
  switch (key) {
    case 'hr': return d.hr >= 150 || d.hr < 48 ? 'danger' : (d.hr > 100 || d.hr < 60) ? 'warn' : 'ok';
    case 'sbp': return d.sbp < 70 ? 'danger' : d.sbp < 100 ? 'warn' : 'ok';
    case 'rr': return d.rr >= 36 ? 'danger' : d.rr > 20 ? 'warn' : 'ok';
    case 'spo2': return d.spo2 < 90 ? 'danger' : d.spo2 < 94 ? 'warn' : 'ok';
    case 'gcs': return d.gcs <= 11 ? 'danger' : d.gcs < 15 ? 'warn' : 'ok';
    default: return 'ok';
  }
}

function vitalDisplay(key, d) {
  switch (key) {
    case 'hr': return String(d.hr);
    case 'sbp': return d.sbp + '/' + d.dbp;
    case 'rr': return String(d.rr);
    case 'spo2': return String(d.spo2);
    case 'temp': return d.temp.toFixed(1);
    case 'gcs': return String(d.gcs);
    default: return '—';
  }
}

function patientAvatar(caseId, s, d) {
  const fast = d.rr > 24;
  const drowsy = caseId === 'dka' && (s.cerebralEdema || d.gcs < 15);
  const eyes = drowsy
    ? '<path d="M68 62 q4 3 8 0 M84 62 q4 3 8 0" stroke="#14203c" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
    : '<circle cx="72" cy="62" r="3" fill="#14203c"/><circle cx="88" cy="62" r="3" fill="#14203c"/>';
  const mouth = drowsy
    ? '<path d="M74 76 q6 4 12 0" stroke="#14203c" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
    : caseId === 'ana'
      ? '<path d="M74 78 q6 -6 12 0" stroke="#14203c" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
      : '<path d="M76 76 h8" stroke="#14203c" stroke-width="2.4" stroke-linecap="round"/>';
  const hair = caseId === 'dka'
    ? '<path d="M48 62 Q46 28 80 26 Q114 28 112 62 Q100 40 80 42 Q60 40 48 62 Z" fill="#161f3a"/><path d="M110 62 q10 12 4 30" stroke="#161f3a" stroke-width="6" fill="none" stroke-linecap="round"/>'
    : '<path d="M50 56 Q52 30 80 28 Q108 30 110 56 Q96 40 80 42 Q64 40 50 56 Z" fill="#161f3a"/>';
  const hives = caseId === 'ana' && s.edema > 22
    ? '<circle cx="62" cy="52" r="3" fill="#ff8fa3"/><circle cx="100" cy="48" r="2.5" fill="#ff8fa3"/><circle cx="66" cy="100" r="3" fill="#ff8fa3"/><circle cx="98" cy="98" r="2.5" fill="#ff8fa3"/>'
    : '';
  const sweat = caseId === 'dka' ? '<path d="M112 50 q4 7 0 10 q-4 -3 0 -10z" fill="#8fd0ff" opacity="0.8"/>' : '';
  return `<svg viewBox="0 0 160 190" aria-hidden="true">
    <g class="breath${fast ? ' fast' : ''}">
      <path d="M38 190 Q42 122 80 112 Q118 122 122 190 Z" fill="#22355f" stroke="#3b5387" stroke-width="1.5"/>
      <rect x="70" y="90" width="20" height="24" rx="7" fill="#d9a57c"/>
      <circle cx="80" cy="62" r="30" fill="#e2b088"/>
      ${hair}${eyes}${mouth}${sweat}${hives}
    </g>
  </svg>`;
}

function bubbleText(caseId, s, d) {
  if (caseId === 'dka') {
    if (s.cerebralEdema) return '<b>Aster:</b> "My head hurts badly... I feel so sleepy."';
    if (s.severeHypoglycemia) return '<b>Aster:</b> sweaty, shaky, confused. "I feel strange..."';
    if (s.resolved) return '<b>Aster:</b> "I feel much better. I am thirsty, but I can breathe normally."';
    if (s.ketones > 2) return '<b>Aster:</b> deep, fast breathing. Drowsy, lips dry.';
    return '<b>Aster:</b> "I feel weak and thirsty. My breathing is still fast."';
  }
  if (s.arrested) return '<b>Dawit:</b> unresponsive.';
  if (s.resolved) return '<b>Dawit:</b> "I can breathe again. The swelling is going down."';
  if (s.edema >= 50) return '<b>Dawit:</b> "My tongue is swollen... I cannot breathe properly..."';
  return '<b>Dawit:</b> "My skin is itching and my chest feels tight."';
}

function guessIntent(q) {
  const t = (q || '').toLowerCase();
  if (/what should i do|what next|next step|what do i do/.test(t)) return 'next';
  if (/read the vitals|vitals|abnormal/.test(t)) return 'vitals';
  return 'explain';
}

export function renderRoom(container, caseId) {
  if (!Object.prototype.hasOwnProperty.call(CASES, caseId)) { container.innerHTML = '<p>Case not found.</p>'; return; }
  const c = CASES[caseId];
  const dka = caseId === 'dka';
  const sim = { ...getSim(caseId), score: dka ? Dka.scoreDka : Ana.scoreAna };

  let state = dka ? Dka.createDka() : Ana.createAna();
  let tab = 'ask';
  let chat = [{ role: 'patient', text: dka ? 'I feel very thirsty... and my breathing became strange last night.' : 'A bee stung me on my arm... now I cannot breathe properly.' }];
  let tutorLog = [];
  let chart = [];
  let pending = { ask: null, tutor: null };
  let unreadTutor = 0;
  let elapsedTimer = null;
  let lastEvents = [];
  let lastDelta = null;
  let deltaAt = null;
  let prevTutor = null;

  const D = () => sim.derived(state);
  const has = (node) => document.body.contains(node);

  container.innerHTML = `
    <div class="room-top">
      <div class="room-top-left">
        <a class="btn btn-ghost btn-sm" href="#/case/${caseId}">${icon('back', 15)} Case</a>
        <div>
          <div class="room-title">${esc(c.title)}</div>
          <div class="muted" style="font-size:.8rem">${esc(c.patient.name)} · ${c.patient.age} ${esc(c.patient.sex)} · ${esc(c.patient.weight)}</div>
        </div>
      </div>
      <div class="room-top-right">
        <span class="clock" id="clock"></span>
        <span class="status-pill" id="statusPill"></span>
        <button class="btn btn-primary btn-sm" id="decideBtn">Lock in decision ${icon('arrow', 15)}</button>
      </div>
    </div>
    <div class="vitals-strip" id="vitalsStrip" aria-label="Live vitals"></div>
    <div class="room-grid">
      <div class="patient-col">
        <div class="panel patient-card">
          <div class="patient-head">
            <div class="patient-avatar">${icon('steth', 24)}</div>
            <div>
              <div class="patient-name">${esc(c.patient.name)}</div>
              <div class="patient-line">${c.patient.age} y · ${esc(c.patient.sex)} · ${esc(c.patient.weight)} · ${esc(c.patient.role)}</div>
            </div>
          </div>
          <div class="patient-stage" id="patientStage"></div>
          <div class="vitals-grid" id="vitals"></div>
          <button class="insight-btn" id="bodyBtn">${icon('body', 18)} Look inside the body</button>
        </div>
      </div>
      <div class="room-main">
        <div class="tabs" id="tabs" role="tablist" aria-label="Case tools">
          <button class="tab" role="tab" data-tab="ask">Ask</button>
          <button class="tab" role="tab" data-tab="tests">Examine &amp; test</button>
          <button class="tab" role="tab" data-tab="treat">Treat</button>
          <button class="tab" role="tab" data-tab="tutor">Tutor<span class="tab-badge" id="tutorBadge"></span></button>
        </div>
        <div class="panel tab-panel" id="tabPanel"></div>
        <div class="advance-box">
          <div class="advance-note">${esc(c.advanceNote)}</div>
          <button class="btn btn-amber advance-btn" id="advanceBtn">${icon('clock', 16)} ${esc(c.advanceLabel)}</button>
        </div>
        <div class="panel delta-panel" id="deltaPanel" hidden></div>
        <div class="panel">
          <div class="panel-title">Patient chart <span class="muted" id="chartCount"></span></div>
          <div class="chart" id="chart"></div>
        </div>
      </div>
    </div>`;

  const $ = (id) => container.querySelector('#' + id);
  const tabsEl = $('tabs');
  const panelEl = $('tabPanel');
  const vitalsEl = $('vitals');
  const stageEl = $('patientStage');
  const chartEl = $('chart');
  const clockEl = $('clock');
  const statusEl = $('statusPill');
  const deltaEl = $('deltaPanel');

  function addChart(severity, title, text = '') {
    chart.push({ at: state.minutes, severity, title, text });
  }

  function elapsed(start) { return Math.floor((Date.now() - start) / 1000); }

  function startElapsed() {
    if (elapsedTimer) return;
    elapsedTimer = setInterval(() => {
      if (!has(container)) { clearInterval(elapsedTimer); elapsedTimer = null; return; }
      for (const surface of ['ask', 'tutor']) {
        const row = panelEl.querySelector('#' + surface + 'Pending');
        if (pending[surface] && row) {
          const t = row.querySelector('.pending-text');
          if (t) t.textContent = '… ' + elapsed(pending[surface]) + ' s';
        }
      }
      if (!pending.ask && !pending.tutor) { clearInterval(elapsedTimer); elapsedTimer = null; }
    }, 1000);
  }

  function handleEvents(events, snap) {
    if (!events || !events.length) return [];
    lastEvents = events.map((e) => e.title + (e.text ? ': ' + e.text : ''));
    for (const e of events) addChart(e.severity, e.title, e.text);
    const bad = events.filter((e) => e.severity === 'danger');
    for (const e of events) if (e.severity !== 'danger') toast(e.severity, e.title, e.text);
    if (bad.length && snap) showHarmCard(bad, snap);
    return bad;
  }

  function renderHeader() {
    clockEl.textContent = formatClock(state.minutes);
    const o = state.outcome || 'ongoing';
    statusEl.className = 'status-pill status-' + (o === 'stabilized' ? 'stabilized' : o === 'critical' ? 'critical' : 'ongoing');
    statusEl.textContent = o === 'stabilized' ? 'Stabilized' : o === 'critical' ? 'Critical' : 'Ongoing';
  }

  function renderVitals() {
    const d = D();
    vitalsEl.innerHTML = c.vitals.map((key) => {
      const m = c.vitalsMeta[key];
      const st = vitalState(key, d);
      return `<div class="vital ${st}">
        <div class="vital-label">${esc(m.label)}</div>
        <div class="vital-value">${esc(vitalDisplay(key, d))}<span class="vital-unit">${esc(m.unit)}</span></div>
      </div>`;
    }).join('');
    stageEl.innerHTML = `<div class="patient-bubble">${bubbleText(caseId, state, d)}</div>${patientAvatar(caseId, state, d)}`;
    const strip = $('vitalsStrip');
    if (strip) {
      const keys = c.vitals.filter((k) => k !== 'temp');
      strip.innerHTML = keys.map((k) => {
        const m = c.vitalsMeta[k];
        return `<span class="vs-item ${vitalState(k, d)}"><span class="vs-label">${esc(m.label)}</span><b>${esc(vitalDisplay(k, d))}</b></span>`;
      }).join('') + `<button class="vs-body" id="stripBody" type="button">${icon('body', 15)} Body</button>`;
    }
  }

  function renderChart() {
    $('chartCount').textContent = chart.length ? '(' + chart.length + ')' : '';
    if (!chart.length) {
      chartEl.innerHTML = '<div class="chart-empty">Your findings, tests and events will appear here.</div>';
      return;
    }
    chartEl.innerHTML = chart.slice().reverse().map((item) =>
      `<div class="chart-item ${item.severity}"><span class="chart-time">${esc(formatClock(item.at))}</span><span class="chart-text"><b>${esc(item.title)}</b>${item.text ? `<span>${esc(item.text)}</span>` : ''}</span></div>`
    ).join('');
  }

  function renderTabs() {
    tabsEl.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    const badge = $('tutorBadge');
    if (badge) badge.textContent = unreadTutor ? String(unreadTutor) : '';
  }

  function noteText(m) {
    if (m.note) return esc(m.note);
    if (m.live) return 'Live AI · ' + (m.ms / 1000).toFixed(1) + ' s';
    return '';
  }

  function renderAsk() {
    const msgs = chat.map((m) => {
      const cls = m.role === 'patient' ? 'patient' : 'student';
      const name = m.role === 'patient' ? c.patient.name : 'You';
      return `<div class="msg ${cls}"><span class="msg-name">${esc(name)}${m.note ? ' · ' + esc(m.note) : m.live ? ' · ' + esc(noteText({ live: true, ms: m.ms })) : ''}</span>${esc(m.text)}</div>`;
    }).join('');
    const wait = pending.ask
      ? `<div class="msg patient typing" id="askPending"><span class="msg-name">${esc(c.patient.name)} · AI role-play</span>is answering<span class="pending-text">… ${elapsed(pending.ask)} s</span></div>`
      : '';
    const chips = c.historyChips.map((h, i) =>
      `<button class="chip ${state.history.includes(h.key) ? 'used' : ''}" data-chip="${i}">${esc(h.q)}</button>`
    ).join('');
    panelEl.innerHTML = `
      <div class="chat-log" id="chatLog" aria-live="polite">${msgs}${wait}</div>
      <form class="chat-form" id="chatForm" autocomplete="off">
        <input class="chat-input" id="chatInput" aria-label="Ask the patient a question" placeholder="Ask ${esc(c.patient.name.split(' ')[0])} a question…" ${pending.ask ? 'disabled' : ''} />
        <button class="btn btn-primary btn-sm btn-icon" type="submit" aria-label="Send question" ${pending.ask ? 'disabled' : ''}>${icon('send', 15)}</button>
      </form>
      <div class="chip-row">${chips}</div>
      <div class="hint-row">Tap a suggested question to cover a key history point. Typed questions are answered by the patient but do not count toward your history score.</div>`;
    const log = $('chatLog');
    if (log) log.scrollTop = log.scrollHeight;
    if (pending.ask) startElapsed();
  }

  function renderTests() {
    const d = D();
    const examHtml = c.exams.map((ex) => {
      const done = state.exams.includes(ex.id);
      const txt = done ? ex.finding(state, d) : '';
      return `<button class="action-item tone-setup ${done ? 'done' : ''}" data-exam="${ex.id}" ${done ? 'disabled' : ''}>
        <span class="ai-mark">${done ? '✓' : '+'}</span>
        <span class="ai-body"><span class="ai-title">${esc(ex.label)}</span>${txt ? `<div class="ai-finding">${esc(txt)}</div>` : ''}</span>
      </button>`;
    }).join('');
    const testHtml = c.tests.map((t) => {
      const ordered = state.tests.includes(t.id);
      const val = ordered ? t.result(state, d, Dka.ecgNote) : '';
      return `<button class="action-item tone-fluid ${ordered ? 'done' : ''}" data-test="${t.id}" ${ordered ? 'disabled' : ''}>
        <span class="ai-mark">${ordered ? '✓' : 'Lab'}</span>
        <span class="ai-body"><span class="ai-title">${esc(t.label)}</span><span class="ai-sub">${esc(t.panel)}</span>${ordered ? `<div class="ai-finding mono" style="font-size:.8rem">${esc(val)}</div>` : ''}</span>
      </button>`;
    }).join('');
    panelEl.innerHTML = `
      <div class="group-label">Examine the patient</div>
      <div class="action-list">${examHtml}</div>
      <div class="group-label">Order tests</div>
      <div class="action-list">${testHtml}</div>
      <div class="hint-row">Ordered results update live as the patient changes. Only essential tests count toward your score.</div>`;
  }

  function treatActive(id) {
    return Boolean(state[TREAT_KEY[id] || id]);
  }

  function renderTreat() {
    const list = c.treatments.map((t) => {
      const done = treatActive(t.id);
      let badge = '+';
      let sub = t.sub;
      if (t.id === 'bolus') { badge = state.boluses ? '×' + state.boluses : '+'; sub = t.sub + (state.boluses ? ' · given ' + state.boluses + '×' : ''); }
      else if (t.id === 'epiWrong' && done) badge = '!';
      else if (done) badge = '✓';
      const active = (t.id === 'bolus' && state.boluses > 0) || (t.id === 'epiWrong' && done) || (t.id !== 'bolus' && t.id !== 'epiWrong' && done);
      return `<button class="action-item tone-${t.tone} ${active ? 'active' : ''}" data-treat="${t.id}">
        <span class="ai-mark">${badge}</span>
        <span class="ai-body"><span class="ai-title">${esc(t.label)}</span><span class="ai-sub">${esc(sub)}</span></span>
      </button>`;
    }).join('');
    panelEl.innerHTML = `
      <div class="group-label">Interventions — try them and watch the body answer</div>
      <div class="action-list">${list}</div>
      <div class="hint-row">Nothing happens until you press "${esc(c.advanceLabel)}". Give an order, then watch the monitor and labs respond.</div>`;
  }

  function renderTutor() {
    const msgs = tutorLog.length
      ? tutorLog.map((m) => {
          const note = m.role === 'student' ? '' : (m.note ? ' · ' + esc(m.note) : m.live ? ' · ' + esc(noteText({ live: true, ms: m.ms })) : '');
          const stale = m.stale ? ' · answered before your last action' : '';
          return `<div class="msg ${m.role === 'student' ? 'student' : 'tutor'}${m.stale ? ' stale' : ''}"><span class="msg-name">${m.role === 'student' ? 'You' : 'MedMove tutor'}${note}${stale}</span>${esc(m.text)}</div>`;
        }).join('')
      : '<div class="chart-empty">Ask the tutor to explain the live numbers, the last change, or the mechanism behind the disease. The tutor can see your simulation state. Educational simulation only.</div>';
    const wait = pending.tutor
      ? `<div class="msg tutor typing" id="tutorPending"><span class="msg-name">MedMove tutor</span>Reading the numbers<span class="pending-text">… ${elapsed(pending.tutor)} s</span></div>`
      : '';
    panelEl.innerHTML = `
      <div class="tutor-controls">
        <div class="chip-row" style="margin-top:0">
          <button class="chip" data-tutor-preset="last">Explain what just happened</button>
          <button class="chip" data-tutor-preset="vitals">Read the vitals</button>
          <button class="chip" data-tutor-preset="why">Why is the patient like this?</button>
          <button class="chip" data-tutor-preset="next">What should I do next?</button>
        </div>
        <label class="switch"><input type="checkbox" id="amToggle" ${lang() === 'am' ? 'checked' : ''}/> Answer in Amharic</label>
      </div>
      <div class="tutor-log" id="tutorLog" aria-live="polite">${msgs}${wait}</div>
      <form class="ask-row" id="tutorForm" autocomplete="off">
        <input class="chat-input" id="tutorInput" aria-label="Ask the tutor a question" placeholder="Ask anything about this case…" ${pending.tutor ? 'disabled' : ''} />
        <button class="btn btn-primary btn-sm" type="submit" ${pending.tutor ? 'disabled' : ''}>${icon('spark', 15)} Ask</button>
      </form>`;
    const log = panelEl.querySelector('#tutorLog');
    if (log) log.scrollTop = log.scrollHeight;
    if (pending.tutor) startElapsed();
  }

  function renderDelta() {
    if (!lastDelta) { deltaEl.hidden = true; deltaEl.innerHTML = ''; return; }
    deltaEl.hidden = false;
    const at = deltaAt !== null ? 'up to ' + formatClock(deltaAt) : '';
    deltaEl.innerHTML = `
      <div class="panel-title">Why the numbers moved <span class="muted" style="font-weight:400">${esc(at)}</span></div>
      <div class="delta-list">
        ${lastDelta.map((r, i) => r.text
          ? `<div class="delta-row"><span class="delta-text">${esc(r.text)}</span><span class="delta-cause">${esc(r.cause)}</span><button class="btn btn-ghost btn-sm delta-why" data-why="${i}">Why?</button></div>`
          : `<div class="delta-row"><span class="delta-text">${esc(r.cause)}</span></div>`).join('')}
      </div>`;
  }

  function renderTab() {
    renderTabs();
    if (tab === 'ask') renderAsk();
    else if (tab === 'tests') renderTests();
    else if (tab === 'treat') renderTreat();
    else { unreadTutor = 0; renderTabs(); renderTutor(); }
  }

  function refresh() {
    renderHeader();
    renderVitals();
    renderChart();
    renderDelta();
    renderTab();
  }

  // ---------- snapshots for rewind ----------
  function makeSnapshot() {
    return {
      state: structuredClone(state),
      chart: chart.slice(),
      lastEvents: lastEvents.slice(),
      prevTutor,
      lastDelta,
      deltaAt
    };
  }

  // ---------- delta ("why the numbers moved") ----------
  function buildDelta(before, after) {
    const db = sim.derived(before);
    const da = sim.derived(after);
    const rows = [];
    const add = (label, from, to, unit, cause, digits) => {
      if (from === to) return;
      const fmt = (v) => digits ? Number(v).toFixed(digits) : String(v);
      rows.push({ label, from: fmt(from), to: fmt(to), unit, cause, text: label + ' ' + fmt(from) + ' → ' + fmt(to) + (unit ? ' ' + unit : '') });
    };
    if (dka) {
      add('Glucose', Math.round(before.glucose), Math.round(after.glucose), 'mg/dL',
        after.insulin ? (after.dextrose && after.glucose >= before.glucose ? 'Insulin is running and dextrose 5% is buffering the fall.' : 'Insulin moves glucose out of the blood and into cells.')
          : 'No insulin: the liver keeps releasing glucose.');
      add('Ketones', before.ketones, after.ketones, 'mmol/L',
        after.insulin ? 'Insulin stops the liver making ketones, so they clear.' : 'No insulin: ketones keep building.', 2);
      add('K+', before.k, after.k, 'mmol/L',
        after.insulin && after.kcl ? 'Insulin shifts K+ into cells (−0.30); KCl replaces it.'
          : after.insulin ? 'Insulin shifts K+ into cells and nothing is replacing it.'
            : after.kcl ? 'KCl is replacing the total body deficit.' : 'No insulin or KCl: potassium drifts slightly.', 2);
      add('Dehydration', before.dehydration, after.dehydration, '%',
        after.maintenance ? 'Maintenance fluids replace the deficit over 48 h.' : 'No maintenance fluids: dehydration worsens.', 1);
      add('Heart rate', db.hr, da.hr, 'bpm', 'Heart rate follows dehydration and acidosis.');
      add('Blood pressure', db.sbp + '/' + db.dbp, da.sbp + '/' + da.dbp, 'mmHg', 'Blood pressure follows the circulating volume.');
    } else {
      add('Airway swelling', Math.round(before.edema), Math.round(after.edema), '/100',
        after.edema > before.edema ? 'Adrenaline is wearing off. Reassess at 5 min and repeat IM if not improving.' : 'IM adrenaline reduces airway swelling.');
      add('SpO₂', db.spo2, da.spo2, '%', da.spo2 >= db.spo2 ? 'Oxygen and a more open airway raise saturation.' : 'Airway swelling is reducing oxygen uptake.');
      add('Blood pressure', db.sbp + '/' + db.dbp, da.sbp + '/' + da.dbp, 'mmHg', da.sbp >= db.sbp ? 'Adrenaline and fluids support the circulation.' : 'Leaky vessels and swelling pull blood pressure down.');
      add('Heart rate', db.hr, da.hr, 'bpm', da.hr <= db.hr ? 'Heart rate settles as blood pressure recovers.' : 'The heart races to compensate for falling pressure.');
    }
    if (!rows.length) rows.push({ text: null, cause: after.resolved ? 'No change — the patient is stable and recovering.' : 'No change in the last step.' });
    return rows.slice(0, 5);
  }

  // ---------- actions ----------
  async function sendChat(text, chipKey) {
    const msg = (text || '').trim();
    if (!msg || pending.ask) return;
    chat.push({ role: 'student', text: msg });
    if (chipKey && !state.history.includes(chipKey)) {
      state.history.push(chipKey);
      addChart('info', 'History uncovered', chipKey);
    }
    renderChart();
    const history = chat.filter((m) => m.role === 'student' || m.role === 'patient').slice(0, -1).slice(-8)
      .map((m) => ({ role: m.role === 'student' ? 'user' : 'assistant', content: m.text }));
    pending.ask = Date.now();
    if (tab === 'ask') renderAsk();
    const res = await askAI({ mode: 'patient', caseId, message: msg, history, language: lang() });
    if (!has(container)) return;
    const ms = Date.now() - pending.ask;
    pending.ask = null;
    if (res.ok) chat.push({ role: 'patient', text: res.text, live: true, ms });
    else chat.push({ role: 'patient', text: patientFallback(caseId, msg, chipKey), note: lang() === 'am' ? 'scripted · English' : 'scripted' });
    renderChart();
    if (tab === 'ask') renderAsk();
  }

  function tutorState() {
    const d = D();
    if (dka) {
      return {
        time_min: state.minutes, glucose_mg_dL: Math.round(state.glucose), ketones_mmol_L: +state.ketones.toFixed(2),
        pH: d.ph, HCO3: d.hco3, K: +state.k.toFixed(1), Na: Math.round(state.na), anion_gap: d.ag,
        HR: d.hr, BP: d.sbp + '/' + d.dbp, RR: d.rr, SpO2: d.spo2, GCS: d.gcs,
        dehydration_pct: +state.dehydration.toFixed(1), IV_access: state.ivAccess, saline_boluses: state.boluses,
        maintenance_fluids: state.maintenance, insulin_infusion: state.insulin, KCl_added: state.kcl,
        dextrose_added: state.dextrose, bicarbonate_given: state.bicarbonateGiven, resolved: state.resolved
      };
    }
    return {
      time_min: state.minutes, airway_swelling_0_100: Math.round(state.edema), SpO2: d.spo2, BP: d.sbp + '/' + d.dbp,
      HR: d.hr, RR: d.rr, IM_adrenaline_doses: state.epiDoses.length, oxygen: state.oxygen, IV_fluids: state.fluidsGiven,
      antihistamine: state.antihistamine, steroid: state.steroids, resolved: state.resolved, arrested: state.arrested
    };
  }

  function tutorKey() {
    const tr = state.treatments ? state.treatments.length : state.actionsLog.length;
    return [state.minutes, tr, state.resolved, state.outcome, state.epiDoses ? state.epiDoses.length : 0].join('|');
  }

  async function askTutor(question, intent) {
    if (pending.tutor) return;
    const q = (question || '').trim();
    const useIntent = intent || guessIntent(q);
    tutorLog.push({ role: 'student', text: q || 'Explain the current state.' });
    pending.tutor = Date.now();
    const keyAtAsk = tutorKey();
    if (tab === 'tutor') renderTutor();
    const d = D();
    const res = await askAI({
      mode: 'tutor', caseId, intent: useIntent, state: tutorState(), prevState: prevTutor,
      recent: lastEvents.slice(-4), question: q, language: lang()
    });
    if (!has(container)) return;
    const ms = Date.now() - pending.tutor;
    pending.tutor = null;
    const stale = tutorKey() !== keyAtAsk;
    if (res.ok) tutorLog.push({ role: 'tutor', text: res.text, live: true, ms, stale });
    else tutorLog.push({
      role: 'tutor',
      text: tutorFallback(caseId, state, d, lastEvents[lastEvents.length - 1] || '', lang(), { intent: useIntent, delta: lastDelta }),
      note: lang() === 'am' ? 'scripted · English' : 'scripted', stale
    });
    if (tab === 'tutor') renderTutor();
    else { unreadTutor += 1; renderTabs(); }
  }

  function goTutorWith(q) {
    tab = 'tutor';
    renderTab();
    askTutor(q, 'explain');
  }

  function runExam(id) {
    if (state.exams.includes(id)) return;
    const ex = c.exams.find((e) => e.id === id);
    const text = ex.finding(state, D());
    state.exams.push(id);
    addChart('info', ex.label, text);
    toast('info', ex.label, text, 4000);
    refresh();
  }

  function runTest(id) {
    if (state.tests.includes(id)) return;
    const t = c.tests.find((x) => x.id === id);
    const text = t.result(state, D(), Dka.ecgNote);
    state.tests.push(id);
    addChart('info', t.label, text);
    refresh();
  }

  function runTreat(id) {
    const snap = makeSnapshot();
    prevTutor = tutorState();
    const res = sim.doAction(state, id);
    state = res.state;
    const bad = handleEvents(res.events, snap);
    refresh();
    return bad.length > 0;
  }

  function advanceTime() {
    const snap = makeSnapshot();
    prevTutor = tutorState();
    const before = state;
    const res = sim.advance(state);
    state = res.state;
    if (res.events.some((e) => e.severity === 'info' && e.title === 'Patient stable') || (state.resolved && !res.events.some((e) => /resolved|stabiliz|stable/i.test(e.title)))) {
      // stable events are already logged by the engine; nothing extra needed
    }
    lastDelta = buildDelta(before, state);
    deltaAt = state.minutes;
    const bad = handleEvents(res.events, snap);
    refresh();
    return bad.length > 0;
  }

  // ---------- consequence card ----------
  function harmInfo(st) {
    const d = sim.derived(st);
    if (dka) return {
      hr: { label: 'Heart rate', value: d.hr + ' bpm' },
      bp: { label: 'Blood pressure', value: d.sbp + '/' + d.dbp + ' mmHg' },
      k: { label: 'Potassium', value: st.k.toFixed(1) + ' mmol/L' },
      glucose: { label: 'Glucose', value: Math.round(st.glucose) + ' mg/dL' },
      ph: { label: 'pH', value: String(d.ph) },
      ketones: { label: 'Ketones', value: st.ketones.toFixed(1) + ' mmol/L' }
    };
    return {
      spo2: { label: 'SpO₂', value: d.spo2 + '%' },
      bp: { label: 'Blood pressure', value: d.sbp + '/' + d.dbp + ' mmHg' },
      hr: { label: 'Heart rate', value: d.hr + ' bpm' },
      airway: { label: 'Airway swelling', value: Math.round(st.edema) + '/100' }
    };
  }

  function showHarmCard(bad, snap) {
    const root = document.getElementById('modal-root');
    const bi = harmInfo(snap.state);
    const ai = harmInfo(state);
    const rows = Object.keys(ai).map((k) => ({ label: ai[k].label, from: bi[k].value, to: ai[k].value, changed: bi[k].value !== ai[k].value }));
    const changed = rows.filter((r) => r.changed);
    const shown = changed.length ? changed : rows;
    const d = D();
    const monitor = dka ? Dka.ecgNote(state)
      : state.arrhythmia ? 'Ventricular ectopy with runs of ventricular tachycardia on the monitor.'
        : state.arrested ? 'Cardiac arrest. Resuscitation in progress.'
          : 'Sinus tachycardia ' + d.hr + ' bpm on the monitor.';
    root.innerHTML = `
      <div class="modal-backdrop harm-backdrop" id="harmBackdrop">
        <div class="modal-card harm-card" role="alertdialog" aria-modal="true" aria-labelledby="harmTitle" tabindex="-1">
          <div class="eyebrow harm-eyebrow">What just happened</div>
          <h3 id="harmTitle" class="harm-title">${esc(bad[0].title)}</h3>
          ${bad.map((e) => `<p class="harm-mech">${esc(e.text)}</p>`).join('')}
          <table class="harm-table" aria-label="Before and after">
            <thead><tr><th>Measure</th><th>Before</th><th>After</th></tr></thead>
            <tbody>${shown.map((r) => `<tr class="${r.changed ? 'changed' : ''}"><td>${esc(r.label)}</td><td>${esc(r.from)}</td><td>${esc(r.to)}</td></tr>`).join('')}</tbody>
          </table>
          <div class="harm-monitor"><b>Monitor</b> ${esc(monitor)}</div>
          <div class="modal-foot harm-foot">
            <button class="btn btn-primary" id="harmRewind">${icon('refresh', 15)} Rewind and try again</button>
            <button class="btn btn-ghost" id="harmContinue">Continue with consequences</button>
          </div>
        </div>
      </div>`;
    const card = root.querySelector('.harm-card');
    const close = (rewind) => {
      root.innerHTML = '';
      trap.release();
      if (rewind) {
        state = snap.state;
        chart = snap.chart.slice();
        lastEvents = snap.lastEvents.slice();
        prevTutor = snap.prevTutor;
        lastDelta = snap.lastDelta;
        deltaAt = snap.deltaAt;
        clearToasts();
        toast('info', 'Rewound', 'The clock, vitals and chart are back to before that choice. Nothing was recorded.');
      }
      refresh();
    };
    const trap = trapFocus(card, () => close(false));
    root.querySelector('#harmRewind').addEventListener('click', () => close(true));
    root.querySelector('#harmContinue').addEventListener('click', () => close(false));
    root.querySelector('#harmBackdrop').addEventListener('click', (e) => { if (e.target.id === 'harmBackdrop') close(false); });
    const rb = root.querySelector('#harmRewind');
    if (rb) rb.focus();
  }

  // ---------- modal / decision ----------
  function openDecision() {
    const root = document.getElementById('modal-root');
    const unstable = state.outcome !== 'stabilized';
    root.innerHTML = `
      <div class="modal-backdrop" id="dxBackdrop">
        <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="dxTitle" tabindex="-1">
          <div class="modal-head">
            <div>
              <div class="eyebrow">Final answer</div>
              <h3 id="dxTitle">Lock in your diagnosis</h3>
            </div>
            <button class="modal-close" id="dxClose" aria-label="Close">×</button>
          </div>
          <p class="muted" style="font-size:.9rem">${unstable ? 'The patient is still unstable. You can keep treating, or lock in now and take your score.' : 'The patient is stable. Choose the diagnosis and lock in.'}</p>
          <div class="dx-list" id="dxList">
            ${c.diagnoses.map((dx) => `<label class="dx-option"><input type="radio" name="dx" value="${dx.id}" /><span>${esc(dx.label)}</span></label>`).join('')}
          </div>
          <div class="modal-foot">
            <button class="btn btn-ghost" id="dxCancel">Keep treating</button>
            <button class="btn btn-primary" id="dxSubmit">Submit &amp; see score ${icon('arrow', 15)}</button>
          </div>
        </div>
      </div>`;
    const card = root.querySelector('.modal-card');
    const close = () => { root.innerHTML = ''; trap.release(); };
    const trap = trapFocus(card, close);
    root.querySelector('#dxBackdrop').addEventListener('click', (e) => { if (e.target.id === 'dxBackdrop') close(); });
    root.querySelector('#dxClose').addEventListener('click', close);
    root.querySelector('#dxCancel').addEventListener('click', close);
    root.querySelectorAll('.dx-option').forEach((opt) => {
      opt.addEventListener('click', () => {
        root.querySelectorAll('.dx-option').forEach((o) => o.classList.remove('selected'));
        setTimeout(() => { const inp = opt.querySelector('input'); if (inp && inp.checked) opt.classList.add('selected'); }, 0);
      });
    });
    root.querySelector('#dxSubmit').addEventListener('click', () => {
      const picked = root.querySelector('input[name="dx"]:checked');
      if (!picked) { toast('warn', 'Choose a diagnosis', 'Select the diagnosis you believe is correct.'); return; }
      const report = sim.score(state, { diagnosis: picked.value });
      report.caseId = caseId;
      report.minutes = state.minutes;
      report.diagnosisLabel = (c.diagnoses.find((dx) => dx.id === picked.value) || {}).label || picked.value;
      const saved = { caseId, report };
      sessionStorage.setItem('medmove.last', JSON.stringify(saved));
      setData({ lastReport: { ...(getData().lastReport || {}), [caseId]: saved } });
      recordCaseResult(caseId, report);
      close();
      location.hash = '#/score/' + caseId;
    });
    const first = root.querySelector('input[name="dx"]');
    if (first) first.focus();
  }

  // ---------- inside the body ----------
  function organMetric(k) {
    const d = D();
    if (dka) {
      switch (k) {
        case 'blood': return 'pH ' + d.ph;
        case 'heart': return 'K+ ' + state.k.toFixed(1);
        case 'lungs': return 'RR ' + d.rr;
        case 'kidneys': return 'dehydration ' + state.dehydration.toFixed(1) + '%';
        case 'brain': return 'GCS ' + d.gcs;
        case 'pancreas': return state.insulin ? 'insulin on' : 'no insulin';
        case 'liver': return 'ketones ' + state.ketones.toFixed(1);
        case 'airway': return 'open';
        case 'stomach': return 'vomiting';
        case 'skin': return 'dry';
        default: return '';
      }
    }
    switch (k) {
      case 'airway': return 'swelling ' + Math.round(state.edema) + '/100';
      case 'lungs': return 'SpO₂ ' + d.spo2 + '%';
      case 'blood': return 'BP ' + d.sbp + '/' + d.dbp;
      case 'heart': return 'HR ' + d.hr;
      case 'brain': return 'GCS ' + d.gcs;
      case 'skin': return 'hives';
      default: return '';
    }
  }

  function openBody() {
    const root = document.getElementById('body-root');
    let selected = dka ? 'blood' : 'airway';
    const firstReport = organReport(caseId, state, D());
    if (!firstReport[selected]) selected = Object.keys(firstReport)[0];
    const prevFocus = document.activeElement;

    root.innerHTML = `
      <div class="body-overlay" id="bodyOverlay">
        <div class="body-shell" role="dialog" aria-modal="true" aria-labelledby="bodyTitle" tabindex="-1">
          <div class="body-visual">
            <div class="body-visual-head">
              <h3 id="bodyTitle">Inside ${esc(c.patient.name)}</h3>
              <button class="modal-close" id="bodyClose" aria-label="Close">×</button>
            </div>
            <div class="body-svg-holder" id="bodyHolder">${bodySVG()}</div>
            <div class="organ-chips" id="organChips"></div>
          </div>
          <div class="body-side">
            <div class="organ-card" id="organCard"></div>
            <button class="btn btn-amber btn-sm body-adv-btn" id="bodyAdvance">${icon('clock', 15)} ${esc(c.advanceLabel)}</button>
            <div class="muted" style="font-size:.8rem">Tap an organ on the body or in the list. Let time pass here to watch the picture change. It updates as you treat.</div>
            <div class="organ-legend">Colours: mint = stable · amber = watch closely · coral = danger</div>
          </div>
        </div>
      </div>`;

    const shell = root.querySelector('.body-shell');
    const holder = root.querySelector('#bodyHolder');
    const chipsEl = root.querySelector('#organChips');
    const cardEl = root.querySelector('#organCard');

    function paint() {
      const report = organReport(caseId, state, D());
      const states = {};
      for (const [k, v] of Object.entries(report)) states[k] = v.state;
      setBodyState(holder, states, selected);
      const keys = ORGAN_ORDER.filter((k) => report[k]);
      chipsEl.innerHTML = keys.map((k) => `<button class="organ-chip st-${report[k].state} ${k === selected ? 'active' : ''}" data-organ-chip="${k}" aria-pressed="${k === selected}"><span class="dot"></span>${esc(ORGAN_NAMES[k])}<span class="chip-metric">${esc(organMetric(k))}</span></button>`).join('');
      const o = report[selected];
      if (!o) return;
      cardEl.innerHTML = `<div class="eyebrow" style="margin-bottom:4px">${esc(ORGAN_NAMES[selected])}</div>
        <h4>${esc(o.headline)}</h4>
        <div class="organ-status st-${o.state}">${esc(o.statusWord)}</div>
        <p><b>${esc(o.line1)}</b></p>
        <p>${esc(o.line2)}</p>`;
    }

    const trap = trapFocus(shell, closeBody);
    function closeBody() {
      root.innerHTML = '';
      trap.release();
      if (prevFocus && typeof prevFocus.focus === 'function') { try { prevFocus.focus(); } catch { /* ignore */ } }
    }

    holder.addEventListener('click', (e) => {
      const g = e.target.closest('.organ');
      const report = organReport(caseId, state, D());
      if (g && report[g.dataset.organ]) { selected = g.dataset.organ; paint(); }
    });
    chipsEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-organ-chip]');
      if (b) { selected = b.dataset.organChip; paint(); }
    });
    root.querySelector('#bodyClose').addEventListener('click', closeBody);
    root.querySelector('#bodyOverlay').addEventListener('click', (e) => { if (e.target.id === 'bodyOverlay') closeBody(); });
    root.querySelector('#bodyAdvance').addEventListener('click', () => {
      const harm = advanceTime();
      if (harm) closeBody(); else paint();
    });
    const closeBtn = root.querySelector('#bodyClose');
    if (closeBtn) closeBtn.focus();
    paint();
  }

  // ---------- listeners ----------
  tabsEl.addEventListener('click', (e) => {
    const b = e.target.closest('.tab');
    if (!b) return;
    tab = b.dataset.tab;
    renderTab();
  });

  panelEl.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-chip]');
    if (chip) {
      const h = c.historyChips[Number(chip.dataset.chip)];
      if (h && !pending.ask) sendChat(h.q, h.key);
      return;
    }
    const ex = e.target.closest('[data-exam]');
    if (ex) { runExam(ex.dataset.exam); return; }
    const te = e.target.closest('[data-test]');
    if (te) { runTest(te.dataset.test); return; }
    const tr = e.target.closest('[data-treat]');
    if (tr) { runTreat(tr.dataset.treat); return; }
    const pre = e.target.closest('[data-tutor-preset]');
    if (pre) {
      const map = {
        last: { q: 'Explain what just happened and why.', intent: 'explain' },
        why: { q: 'Why is the patient like this right now? Explain the pathophysiology from the live numbers.', intent: 'explain' },
        vitals: { q: 'Read the vitals: what is abnormal and which direction did it move since the last step?', intent: 'vitals' },
        next: { q: 'What should I do next, and what should I watch for?', intent: 'next' }
      };
      const m = map[pre.dataset.tutorPreset];
      if (m) askTutor(m.q, m.intent);
      return;
    }
  });

  deltaEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-why]');
    if (!b || !lastDelta) return;
    const r = lastDelta[Number(b.dataset.why)];
    if (!r || !r.text) return;
    goTutorWith('Explain this change: ' + r.text + '. ' + r.cause);
  });

  panelEl.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'chatForm') {
      const input = $('chatInput');
      const val = input ? input.value : '';
      if (input) input.value = '';
      sendChat(val);
    } else if (e.target.id === 'tutorForm') {
      const input = $('tutorInput');
      const val = input ? input.value : '';
      if (input) input.value = '';
      if (val.trim()) askTutor(val.trim());
    }
  });

  panelEl.addEventListener('change', (e) => {
    if (e.target.id === 'amToggle') {
      setData({ language: e.target.checked ? 'am' : 'en' });
      window.dispatchEvent(new CustomEvent('medmove:lang', { detail: e.target.checked ? 'am' : 'en' }));
    }
  });

  $('advanceBtn').addEventListener('click', () => { advanceTime(); });
  $('vitalsStrip').addEventListener('click', (e) => { if (e.target.closest('#stripBody')) openBody(); });
  $('bodyBtn').addEventListener('click', openBody);
  $('decideBtn').addEventListener('click', openDecision);

  refresh();
}
