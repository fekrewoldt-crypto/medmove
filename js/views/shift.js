// Night Shift view (#/shift): four patients on one ward, one doctor, one clock. The board shows each
// patient's vital signs, acuity score and stability; the learner triages who to see first, answers a
// bedside call drawn from the real question bank, and every call lets time pass. Ends in a handover.
import { SYSTEMS } from '../core/concepts.js';
import { getStore, updateStore, logEvent, getRuns, saveRun, clearRun } from '../core/store.js';
import { loadQuestions } from '../core/exams.js';
import {
  SHIFT_SIZE, SHIFT_CALL_MIN, SHIFT_MISS_EXTRA_MIN, SHIFT_RIGHT_GAIN, SHIFT_MISS_LOSS, buildShift, createShiftState,
  nextQuestionId, applyCall, shiftSummary, shiftRecord, systemOf, acuityParts, afterCallPreview, triageCoach, cleanShiftRun
} from '../core/shift.js';
import { SHIFT_PATIENTS } from '../data/shift.js';
import { esc, icon } from '../utils.js';
import { crumbHtml } from '../data/catalog.js';

const TONE_PILL = { good: 'pill-good', warn: 'pill-warn', bad: 'pill-danger' };

function meterHtml(value, tone, label, what = 'Patient stability') {
  return `<div class="wd-meter tone-${tone}" role="img" aria-label="${esc(what)} ${value} percent, ${esc(label)}">
    <div class="wd-meter-top"><span class="wd-meter-label">${esc(what)}</span><span class="wd-meter-val">${value}%</span><span class="wd-meter-state">${esc(label)}</span></div>
    <div class="wd-meter-track"><div class="wd-meter-fill" style="width:${value}%"></div></div>
  </div>`;
}

function vitalsHtml(v) {
  const cell = (k, val) => `<div class="ns-vital"><span>${k}</span><b>${val}</b></div>`;
  return `<div class="ns-vitals" aria-label="Vital signs">
    ${cell('RR', esc(v.rr))}${cell('HR', esc(v.hr))}${cell('SBP', esc(v.sbp))}${cell('SpO₂', esc(v.spo2) + '%')}${cell('AVPU', esc(v.avpu))}
  </div>`;
}

function sysOf(id) { return SYSTEMS[id] || systemOf(id); }

function whyHtml(v) {
  const p = acuityParts(v);
  const cell = (label, part, unit = '') => `<span class="ns-part">${label} ${esc(part.value)}${unit} <b>+${part.points}</b></span>`;
  return `<details class="ns-why"><summary>Why this score?</summary>
    <div class="ns-parts">${cell('RR', p.rr)}${cell('HR', p.hr)}${cell('SBP', p.sbp)}${cell('SpO₂', p.spo2, '%')}<span class="ns-part">AVPU ${esc(p.avpu.value)} <b>+${p.avpu.points}</b></span></div>
    <p class="ns-why-total">Total <b>${p.total}</b>. Higher score means sicker and faster to fall.</p>
  </details>`;
}

export async function renderShift(container) {
  let bank;
  try {
    bank = await loadQuestions();
  } catch (err) {
    container.innerHTML = `<div class="dx-wrap ns-wrap"><div class="panel lo-loading"><h2>Night Shift could not be loaded</h2>
      <p class="muted" style="margin:8px 0 14px">${esc(String(err && err.message ? err.message : err))}</p>
      <button class="btn btn-primary" id="nsRetry" type="button">Try again</button></div></div>`;
    const btn = container.querySelector('#nsRetry');
    if (btn) btn.addEventListener('click', () => renderShift(container));
    return;
  }
  if (!location.hash.startsWith('#/shift')) return;

  const byId = new Map((bank.items || []).filter((q) => q && q.id).map((q) => [q.id, q]));

  let shiftNumber = shiftRecord(getStore()).played + 1;
  let round = buildShift(SHIFT_PATIENTS, bank.items, shiftNumber);
  let state = createShiftState(round);
  let phase = 'lobby';
  let currentPid = null;
  let currentQid = null;
  let picked = null;
  let startedAt = 0;
  let answeredQids = [];
  let seq = 0;
  let saved = null;

  function readSaved() {
    const raw = getRuns(getStore()).shift;
    if (!raw) return null;
    const n = Number(raw.shiftNumber);
    if (!Number.isFinite(n) || n < 1) return null;
    const r = Math.round(n);
    return cleanShiftRun(raw, buildShift(SHIFT_PATIENTS, bank.items, r));
  }
  saved = readSaved();

  function savedInfo() {
    if (!saved) return null;
    const pts = saved.state.patients;
    return { n: saved.shiftNumber, settled: pts.filter((p) => p.settled).length, total: pts.length, clock: saved.state.clock };
  }

  container.innerHTML = `<div class="dx-wrap ns-wrap">
    <div class="intro-top">
      ${crumbHtml([{ label: 'Practise', href: '#/practice', back: true }])}
      <span class="pill pill-info">Night Shift</span>
      <span class="pill pill-good">Works offline</span>
    </div>
    <div class="section-head">
      <div class="eyebrow">On call on Ward 3</div>
      <h1 class="page-title">Night Shift</h1>
      <p class="muted">Four patients, one doctor, one clock. Read the vital signs, decide who is sickest, and see them before they deteriorate. Every bedside call is a real question from the shared bank, and every minute you spend with one patient is a minute another patient waits.</p>
    </div>
    <div id="nsStage"></div>
    <p class="lo-note muted">The acuity score is a simplified track-and-trigger aggregate of the five vital signs, built for triage practice and not NEWS2. Every patient, value and outcome is illustrative draft teaching content and not for clinical use. Each shift draws new patients and calls from the date-independent shift number, so it can be replayed as often as you like offline.</p>
  </div>`;

  const stageEl = container.querySelector('#nsStage');

  function patientView(pid) {
    return round.patients.find((p) => p.id === pid) || null;
  }
  function pstate(pid) { return state.patients.find((p) => p.id === pid) || null; }

  function lobbyHtml() {
    const rec = shiftRecord(getStore());
    const sv = savedInfo();
    return `<div class="panel ns-intro">
      <div class="eyebrow">Shift #${sv ? sv.n : shiftNumber}</div>
      <h2 class="wd-title" id="nsLobbyTitle" tabindex="-1">Can you settle all four patients?</h2>
      <p class="muted">Ward 3 has four patients tonight. Each card shows their vital signs and an acuity score: the higher the score, the sicker the patient and the faster their stability falls while they wait. A stable patient starts at 100 and loses ground every minute left alone; a high-acuity patient starts lower and falls faster.</p>
      <div class="ns-rules">
        <div class="ns-rule"><b>1 · Triage</b><span>Pick the sickest patient first. The clock only moves when you finish a call.</span></div>
        <div class="ns-rule"><b>2 · Bedside call</b><span>A right call settles the patient (+${SHIFT_RIGHT_GAIN} stability, ${SHIFT_CALL_MIN} min). A wrong call costs ${SHIFT_MISS_LOSS} stability and ${SHIFT_CALL_MIN + SHIFT_MISS_EXTRA_MIN} min, and they stay on your list.</span></div>
        <div class="ns-rule"><b>3 · Handover</b><span>Every patient settled is a cleared shift. One patient reaching zero ends the night early.</span></div>
      </div>
      ${sv ? `<p class="ns-resume-note"><span class="pill pill-warn">In progress</span> Shift #${sv.n}: ${sv.settled} of ${sv.total} settled · clock ${sv.clock} min left. Continue where you left off, or start the shift again.</p>` : ''}
      <div class="wd-actions">
        ${sv
          ? `<button class="btn btn-primary" id="nsResume" type="button">Continue shift #${sv.n} ${icon('arrow', 15)}</button>
             <button class="btn btn-ghost" id="nsStart" type="button">Start fresh</button>`
          : `<button class="btn btn-primary" id="nsStart" type="button">Start shift ${icon('arrow', 15)}</button>`}
        <span class="muted wd-small">${rec.played ? `Shifts worked: ${rec.played} · cleared ${rec.cleared} · best ${rec.bestSettled}/${SHIFT_SIZE} settled` : 'Your first shift'}</span>
      </div>
    </div>`;
  }

  function patientCard(p) {
    const st = pstate(p.id);
    const sys = sysOf(p.system);
    const band = p.band;
    const status = st.settled ? `<span class="pill pill-good">Settled</span>`
      : st.wrong > 0 ? `<span class="pill pill-danger">Unstable · needs a second call</span>`
      : `<span class="pill pill-warn">Waiting</span>`;
    const btnLabel = st.settled ? 'Settled' : st.wrong > 0 ? 'Call again' : 'See patient';
    return `<article class="panel ns-card tone-${band.tone}${st.settled ? ' settled' : ''}" data-pid="${esc(p.id)}">
      <div class="ns-card-head">
        <span class="pill wd-sys" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
        <span class="pill ns-acuity tone-${band.tone}">${esc(band.label)} · ${p.score}</span>
      </div>
      <h3 class="ns-name">Bed ${p.bed} · ${esc(p.name)}, ${esc(p.age)}</h3>
      <p class="ns-complaint">${esc(p.complaint)}</p>
      ${vitalsHtml(p.vitals)}
      ${whyHtml(p.vitals)}
      ${meterHtml(st.stability, band.tone, band.label, 'Stability')}
      <div class="ns-card-foot">
        ${status}
        <button class="btn btn-primary btn-sm ns-see" type="button" data-pid="${esc(p.id)}"${st.settled ? ' disabled' : ''}>${btnLabel} ${icon('arrow', 14)}</button>
      </div>
    </article>`;
  }

  function boardHtml() {
    const settled = state.patients.filter((p) => p.settled).length;
    const total = round.patients.length;
    const cards = round.patients.slice().sort((a, b) => a.bed - b.bed).map(patientCard).join('');
    return `<div class="ns-board">
      <div class="ns-bar">
        <div>
          <div class="eyebrow">Ward 3 · Shift #${shiftNumber}</div>
          <h2 class="wd-title" id="nsBoardTitle" tabindex="-1">Who needs you first?</h2>
        </div>
        <div class="ns-bar-stats">
          <span class="ns-clock">${icon('clock', 14)} ${state.clock} min left</span>
          <span class="ns-settled">${settled} of ${total} settled</span>
        </div>
      </div>
      <div class="ns-grid">${cards}</div>
      <div class="ns-board-foot">
        <button class="btn btn-ghost btn-sm ns-leave" id="nsLeave" type="button">${icon('back', 14)} Save &amp; exit</button>
        <span class="muted wd-small">Your shift is saved. Pick it up again from the briefing.</span>
      </div>
    </div>`;
  }

  function callHtml() {
    const p = patientView(currentPid);
    const st = pstate(currentPid);
    const it = byId.get(currentQid);
    if (!p || !st || !it) return '';
    const sys = sysOf(p.system);
    const order = round.optionOrders[it.id] || it.options.map((o) => o.id);
    const optById = new Map(it.options.map((o) => [o.id, o]));
    const correctId = it.answer;
    const correctOpt = optById.get(correctId);
    const chosenOpt = picked ? optById.get(picked.choice) : null;
    const exp = it.explanation && typeof it.explanation === 'object' ? it.explanation : { correct: typeof it.explanation === 'string' ? it.explanation : '' };
    const opts = order.map((oid, i) => {
      const o = optById.get(oid);
      let cls = 'wd-opt';
      if (picked) {
        if (oid === correctId) cls += ' correct';
        else if (oid === picked.choice) cls += ' wrong';
        else cls += ' faded';
      }
      return `<button class="${cls}" type="button" data-opt="${esc(oid)}"${picked ? ' disabled' : ''} aria-keyshortcuts="${String.fromCharCode(65 + i)} ${i + 1}">
        <span class="wd-opt-key">${String.fromCharCode(65 + i)}</span><span class="wd-opt-text">${esc(o.text)}</span>
        ${picked && oid === correctId ? `<span class="wd-opt-mark" aria-hidden="true">${icon('check', 16)}</span>` : ''}
        ${picked && oid === picked.choice && oid !== correctId ? `<span class="wd-opt-mark" aria-hidden="true">${icon('close', 16)}</span>` : ''}
      </button>`;
    }).join('');
    const fb = picked ? (picked.correct
      ? { cls: 'good', head: `${icon('check', 16)} Right call`, text: `Stability rises by 12 and ${p.name} is settled. 5 minutes pass.` }
      : { cls: 'bad', head: `${icon('close', 16)} Near miss`, text: `Stability falls by ${SHIFT_MISS_LOSS} and ${p.name} stays on your list. 9 minutes pass.` }) : null;
    const again = st.wrong > 0 && st.calls > 0 ? 'Second call' : 'Bedside call';
    let tip = '';
    if (picked) {
      const pv = afterCallPreview(state, round, currentPid, picked.correct);
      if (pv.outcome === 'cleared') tip = 'That settles the last patient. The handover is next.';
      else if (pv.crashed) tip = `${pv.crashed.name} in Bed ${pv.crashed.bed} has reached zero stability. The shift ends here.`;
      else if (pv.leastStable) tip = `After this call, ${pv.leastStable.name} in Bed ${pv.leastStable.bed} will be the least stable at ${pv.leastStable.stability}%.`;
    }
    return `<div class="wd-play ns-play" data-qid="${esc(it.id)}" data-pid="${esc(p.id)}">
      <div class="wd-play-head">
        <span class="wd-step">Bed ${p.bed} · ${esc(p.name)}, ${esc(p.age)} · ${again}</span>
        <span class="ns-head-right">
          <span class="ns-clock">${icon('clock', 14)} ${state.clock} min left</span>
          <button class="btn btn-ghost btn-sm ns-leave" id="nsLeave" type="button">Save &amp; exit</button>
        </span>
      </div>
      ${meterHtml(st.stability, p.band.tone, p.band.label, 'Stability')}
      ${vitalsHtml(p.vitals)}
      <div class="panel wd-card">
        <div class="wd-card-meta">
          <span class="pill wd-sys" style="border-color:${sys.color};color:${sys.color}">${esc(sys.name)}</span>
          <span class="wd-topic">${esc(p.complaint)}</span>
        </div>
        ${it.vignette ? `<p class="wd-vig">${esc(it.vignette)}</p>` : ''}
        <h2 class="wd-q" id="nsQ" tabindex="-1">${esc(it.question)}</h2>
        <div class="wd-opts" role="group" aria-label="Choose the single best answer">${opts}</div>
        ${picked ? `<div class="wd-feedback ${fb.cls}" role="status" aria-live="polite">
          <div class="wd-fb-head">${fb.head}<span class="wd-fb-sub">${esc(fb.text)}</span></div>
          <p><b>Correct answer:</b> ${esc(correctOpt ? correctOpt.text : String(correctId))}</p>
          ${exp.correct ? `<p>${esc(exp.correct)}</p>` : ''}
          ${picked.correct ? '' : (chosenOpt && chosenOpt.explain ? `<p class="wd-misc"><b>Your pick:</b> ${esc(chosenOpt.explain)}</p>` : '')}
          ${exp.misconception ? `<p class="wd-misc"><b>Watch out:</b> ${esc(exp.misconception)}</p>` : ''}
          ${tip ? `<p class="ns-tip"><b>Next:</b> ${esc(tip)}</p>` : ''}
          <div class="wd-actions">
            <button class="btn btn-primary" id="nsBack" type="button">Back to the ward ${icon('arrow', 15)}</button>
          </div>
        </div>` : ''}
      </div>
    </div>`;
  }

  function coachHtml() {
    const c = triageCoach(state, round);
    const notes = [];
    if (c.inversions.length) {
      for (const inv of c.inversions.slice(0, 4)) {
        notes.push(`You saw Bed ${inv.earlier.bed} (${inv.earlier.name}, score ${inv.earlier.score}) before Bed ${inv.later.bed} (${inv.later.name}, score ${inv.later.score}). The higher score was sicker and falling faster.`);
      }
    } else if (state.log.length) {
      notes.push('Triage order held: no patient was seen before someone sicker than them.');
    }
    if (c.missedSickest) notes.push(`The sickest patient on the ward was ${c.missedSickest.name} in Bed ${c.missedSickest.bed} (score ${c.missedSickest.score}). Read the scores before you pick.`);
    if (c.deteriorated) notes.push(`${c.deteriorated.name} in Bed ${c.deteriorated.bed} reached zero stability before being settled.`);
    notes.push(state.outcome === 'cleared'
      ? 'Next shift brings four new patients and a fresh 26 minutes.'
      : state.outcome === 'crashed'
        ? 'On the next shift, check the acuity score first and see the highest score straight away.'
        : 'On the next shift, start with the highest acuity score; every minute a patient waits costs stability.');
    return `<div class="panel ns-coach" aria-label="After-action notes">
      <div class="panel-title">After-action notes</div>
      <ul class="ns-coach-list">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
    </div>`;
  }

  function handoverHtml() {
    const sum = shiftSummary(state, round);
    const oc = sum.outcome;
    const order = [];
    for (const id of state.seen) if (!order.includes(id)) order.push(id);
    const rows = sum.patients.map((p) => {
      const sys = sysOf(p.system);
      const seenAt = order.indexOf(p.id);
      const status = p.settled ? `<span class="pill pill-good">Settled</span>`
        : p.stability <= 0 ? `<span class="pill pill-danger">Deteriorated</span>`
        : `<span class="pill pill-warn">Unstable</span>`;
      return `<div class="ns-hrow" data-pid="${esc(p.id)}">
        <div class="ns-hrow-main">
          <span class="wd-pip ${p.settled ? 'ok' : 'miss'}" aria-hidden="true"></span>
          <div><b>Bed ${p.bed} · ${esc(p.name)}, ${esc(p.age)}</b><span class="ns-hrow-sub">${esc(sys.name)} · ${esc(p.complaint)}</span></div>
        </div>
        <div class="ns-hrow-nums">
          <span>Start ${p.startStability}% → end ${p.stability}%</span>
          <span>${p.calls} call${p.calls === 1 ? '' : 's'}${p.wrong ? ` · ${p.wrong} missed` : ''}${seenAt >= 0 ? ` · seen #${seenAt + 1}` : ''}</span>
        </div>
        ${status}
      </div>`;
    }).join('');
    const triage = sum.triageOk ? 'Sickest first'
      : sum.inversions ? `${sum.inversions} inversion${sum.inversions === 1 ? '' : 's'}`
      : 'Missed the sickest';
    return `<div class="panel wd-result tone-${oc.tone}">
        <div class="wd-result-head">
          <div>
            <span class="pill ${TONE_PILL[oc.tone]}">${esc(oc.label)}</span>
            <h2 class="wd-title" id="nsResTitle" tabindex="-1">${sum.settled} of ${sum.total} patients settled</h2>
            <p class="muted">${esc(oc.blurb)}</p>
          </div>
          <div class="wd-result-meter">
            ${meterHtml(sum.avg, oc.tone, oc.label, 'Ward stability')}
          </div>
        </div>
        <div class="wd-stats">
          <div><span>Calls right</span><b>${sum.callsRight}/${sum.callsRight + sum.callsWrong}</b></div>
          <div><span>Triage</span><b>${esc(triage)}</b></div>
          <div><span>Clock used</span><b>${sum.used} min</b></div>
          <div><span>Ward stability</span><b>${sum.avg}%</b></div>
        </div>
        <div class="wd-actions">
          <button class="btn btn-primary" id="nsNext" type="button">Next shift ${icon('arrow', 15)}</button>
          <button class="btn btn-ghost" id="nsLobby" type="button">Shift briefing</button>
          <a class="btn btn-ghost" href="#/">Home</a>
        </div>
      </div>
      ${coachHtml()}
      <div class="panel ns-handover">
        <div class="panel-title">Handover sheet</div>
        ${rows}
      </div>`;
  }

  function persist() {
    if (phase !== 'board' && phase !== 'call') return;
    saveRun('shift', { v: 1, shiftNumber, startedAt, state, currentPid, currentQid, picked, answeredQids: answeredQids.slice() });
  }

  function paint(focusSel) {
    const my = ++seq;
    stageEl.innerHTML = phase === 'lobby' ? lobbyHtml() : phase === 'board' ? boardHtml() : phase === 'call' ? callHtml() : handoverHtml();
    if (my !== seq) return;
    persist();
    if (focusSel) {
      const el = stageEl.querySelector(focusSel);
      if (el) { try { el.focus({ preventScroll: false }); } catch { el.focus(); } }
    }
  }

  function beginShift() {
    shiftNumber = shiftRecord(getStore()).played + 1;
    round = buildShift(SHIFT_PATIENTS, bank.items, shiftNumber);
    state = createShiftState(round);
    currentPid = null; currentQid = null; picked = null;
    answeredQids = [];
    saved = null;
    if (!round.patients.length) { phase = 'lobby'; paint('#nsLobbyTitle'); return false; }
    startedAt = Date.now();
    phase = 'board';
    return true;
  }

  function resumeShift() {
    if (!saved) return;
    shiftNumber = saved.shiftNumber;
    round = buildShift(SHIFT_PATIENTS, bank.items, shiftNumber);
    state = saved.state;
    answeredQids = saved.answeredQids.slice();
    startedAt = saved.startedAt || Date.now();
    currentPid = saved.currentPid;
    currentQid = saved.currentQid;
    picked = saved.picked;
    if (currentPid && currentQid && byId.has(currentQid)) {
      phase = 'call';
      paint(picked ? '#nsBack' : '#nsQ');
    } else {
      currentPid = null; currentQid = null; picked = null;
      phase = 'board';
      paint('#nsBoardTitle');
    }
  }

  function openPatient(pid) {
    const st = pstate(pid);
    const qid = nextQuestionId(round, state, pid);
    if (!st || st.settled || !qid || !byId.has(qid)) return;
    currentPid = pid; currentQid = qid; picked = null;
    phase = 'call';
    paint('#nsQ');
  }

  function finish() {
    const sum = shiftSummary(state, round);
    const now = Date.now();
    updateStore((s) => {
      const prev = shiftRecord(s);
      s.shift = {
        played: prev.played + 1,
        cleared: prev.cleared + (sum.outcome.id === 'cleared' ? 1 : 0),
        bestSettled: Math.max(prev.bestSettled, sum.settled)
      };
    });
    const concepts = Array.from(new Set(answeredQids.flatMap((qid) => (byId.get(qid) || {}).concepts || [])));
    logEvent({
      type: 'quiz_completed', objectId: `shift:${shiftNumber}`, concepts,
      meta: {
        mode: 'shift', shift: shiftNumber, outcome: sum.outcome.id, settled: sum.settled, total: sum.total,
        triageOk: sum.triageOk, inversions: sum.inversions, stabilityAvg: sum.avg,
        callsRight: sum.callsRight, callsWrong: sum.callsWrong, seconds: Math.max(0, Math.round((now - startedAt) / 1000))
      }
    });
    clearRun('shift');
    saved = null;
    phase = 'handover';
    paint('#nsResTitle');
  }

  window.addEventListener('keydown', onHotkey);
  container.addEventListener('medmove:leave', () => window.removeEventListener('keydown', onHotkey), { once: true });

  function onHotkey(e) {
    if (phase !== 'call' || picked) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const k = String(e.key || '').toLowerCase();
    let idx = -1;
    if (k.length === 1 && k >= 'a' && k <= 'd') idx = k.charCodeAt(0) - 97;
    else if (k >= '1' && k <= '4') idx = Number(k) - 1;
    if (idx < 0) return;
    const opts = stageEl.querySelectorAll('.wd-opt');
    if (idx >= opts.length) return;
    e.preventDefault();
    opts[idx].click();
  }

  stageEl.addEventListener('click', (e) => {
    if (e.target.closest('#nsStart')) {
      if (beginShift()) paint('#nsBoardTitle');
      return;
    }
    if (e.target.closest('#nsResume')) { resumeShift(); return; }
    if (e.target.closest('#nsLeave')) {
      phase = 'lobby';
      saved = readSaved();
      paint('#nsLobbyTitle');
      return;
    }
    const see = e.target.closest('.ns-see');
    if (see && !see.disabled) { openPatient(see.dataset.pid); return; }
    const opt = e.target.closest('.wd-opt');
    if (opt && !picked && phase === 'call') {
      const it = byId.get(currentQid);
      const p = patientView(currentPid);
      if (!it || !p) return;
      const choice = opt.dataset.opt;
      const correct = choice === it.answer;
      picked = { choice, correct };
      answeredQids.push(it.id);
      logEvent({
        type: 'question_answered', objectId: `q:${it.id}`, concepts: it.concepts || [], objectives: it.objectives || [],
        correct, difficulty: it.difficulty,
        meta: { source: 'shift', shift: shiftNumber, system: it.system, patient: p.id }
      });
      paint('#nsBack');
      return;
    }
    if (e.target.closest('#nsBack') && picked) {
      state = applyCall(state, round, currentPid, picked.correct);
      picked = null; currentPid = null; currentQid = null;
      if (state.done) { finish(); return; }
      phase = 'board';
      paint('#nsBoardTitle');
      return;
    }
    if (e.target.closest('#nsNext')) {
      if (beginShift()) paint('#nsBoardTitle');
      return;
    }
    if (e.target.closest('#nsLobby')) {
      shiftNumber = shiftRecord(getStore()).played + 1;
      round = buildShift(SHIFT_PATIENTS, bank.items, shiftNumber);
      state = createShiftState(round);
      saved = readSaved();
      phase = 'lobby';
      paint('#nsLobbyTitle');
    }
  });

  paint('#nsLobbyTitle');
}
