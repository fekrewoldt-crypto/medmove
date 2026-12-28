// Night Shift core: four patients on a ward, one doctor, one clock. Vital signs give a simplified
// NEWS-style acuity score that sets how sick each patient starts and how fast they deteriorate while
// they wait. Bedside calls are real single-best-answer questions from the shared bank.
// Pure functions over plain data, safe to import in Node. No timers: time passes only when a call ends.
import { SYSTEMS } from './concepts.js';
import { seededShuffle, hashSeed } from './ward.js';

export const SHIFT_SIZE = 4;
export const SHIFT_WINDOW = 26;          // minutes on the shift clock
export const SHIFT_CALL_MIN = 5;         // minutes a bedside call costs
export const SHIFT_MISS_EXTRA_MIN = 4;   // extra minutes when the call is wrong
export const SHIFT_MISS_LOSS = 20;       // stability lost by a wrong call
export const SHIFT_RIGHT_GAIN = 12;      // stability gained by a right call
export const SHIFT_HIGH_MIN = 5;         // acuity score bands (simplified, not NEWS2)
export const SHIFT_MODERATE_MIN = 3;

export const SHIFT_OUTCOMES = {
  cleared: { id: 'cleared', label: 'Shift cleared', tone: 'good', blurb: 'Every patient settled before the clock ran out. The ward is quiet.' },
  timeout: { id: 'timeout', label: 'Clock ran out', tone: 'warn', blurb: 'The shift ended with patients still unstable. See the sickest first next time.' },
  crashed: { id: 'crashed', label: 'A patient deteriorated', tone: 'bad', blurb: 'One patient reached zero stability before you reached them. Read the handover, then try the next shift.' }
};

export const ACUITY_BANDS = {
  high: { id: 'high', label: 'High acuity', tone: 'bad' },
  moderate: { id: 'moderate', label: 'Moderate acuity', tone: 'warn' },
  low: { id: 'low', label: 'Low acuity', tone: 'good' }
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

// Per-parameter points. Ranges follow the shape of a track-and-trigger score (NEWS-style), simplified to
// five parameters: respiratory rate, heart rate, systolic blood pressure, oxygen saturation and AVPU.
// acuityParts keeps the measured value beside each score so a card can explain where the total came from.
export function acuityParts(vitals = {}) {
  const v = vitals && typeof vitals === 'object' ? vitals : {};
  const rr = num(v.rr, 18), hr = num(v.hr, 80), sbp = num(v.sbp, 120), spo2 = num(v.spo2, 97);
  const avpu = String(v.avpu || 'A').toUpperCase();
  let prr, phr, psbp, pspo;
  if (rr <= 8) prr = 3; else if (rr <= 11) prr = 1; else if (rr <= 20) prr = 0; else if (rr <= 24) prr = 2; else prr = 3;
  if (hr <= 40) phr = 3; else if (hr <= 50) phr = 1; else if (hr <= 90) phr = 0; else if (hr <= 110) phr = 1; else if (hr <= 130) phr = 2; else phr = 3;
  if (sbp <= 90) psbp = 3; else if (sbp <= 100) psbp = 2; else if (sbp <= 110) psbp = 1; else if (sbp <= 219) psbp = 0; else psbp = 3;
  if (spo2 <= 91) pspo = 3; else if (spo2 <= 93) pspo = 2; else if (spo2 <= 95) pspo = 1; else pspo = 0;
  const pavpu = avpu === 'A' ? 0 : 3;
  return {
    rr: { value: rr, points: prr }, hr: { value: hr, points: phr }, sbp: { value: sbp, points: psbp },
    spo2: { value: spo2, points: pspo }, avpu: { value: avpu, points: pavpu },
    total: prr + phr + psbp + pspo + pavpu
  };
}

export function vitalPoints(vitals = {}) {
  const p = acuityParts(vitals);
  return { rr: p.rr.points, hr: p.hr.points, sbp: p.sbp.points, spo2: p.spo2.points, avpu: p.avpu.points, total: p.total };
}

export function newsScore(vitals) { return vitalPoints(vitals).total; }

export function acuityBand(score) {
  const s = num(score, 0);
  if (s >= SHIFT_HIGH_MIN) return ACUITY_BANDS.high;
  if (s >= SHIFT_MODERATE_MIN) return ACUITY_BANDS.moderate;
  return ACUITY_BANDS.low;
}

// Starting stability falls with the acuity score; deterioration per minute rises with it.
export function startStability(score) { return clamp(Math.round(100 - 4 * num(score, 0)), 40, 100); }
export function decayPerMin(score) { return Math.round((0.3 + 0.15 * num(score, 0)) * 100) / 100; }

export function patientProfile(patient) {
  const score = newsScore(patient && patient.vitals);
  return { score, band: acuityBand(score), startStability: startStability(score), decayPerMin: decayPerMin(score) };
}

// Deterministic shift: shuffle the ward list, take up to SHIFT_SIZE patients from different systems,
// then attach two single-best-answer calls per patient from the same system (fresh concepts first).
export function buildShift(patients, items, shiftNumber = 1) {
  const n = Math.max(1, Math.round(num(shiftNumber, 1)));
  const pool = (items || [])
    .filter((it) => it && it.id && it.type === 'single_best_answer' && it.answer && Array.isArray(it.options) && it.options.length >= 3)
    .slice()
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const list = (patients || [])
    .filter((p) => p && p.id && p.vitals && p.vitals.rr != null)
    .slice()
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const seed = hashSeed('shift:' + n);
  const ordered = seededShuffle(list, seed);
  const picked = [];
  const systemsUsed = new Set();
  for (const p of ordered) {
    if (picked.length >= SHIFT_SIZE) break;
    if (!systemsUsed.has(p.system)) { picked.push(p); systemsUsed.add(p.system); }
  }
  for (const p of ordered) {
    if (picked.length >= SHIFT_SIZE) break;
    if (!picked.includes(p)) picked.push(p);
  }
  const bySystem = new Map();
  for (const q of pool) {
    if (!bySystem.has(q.system)) bySystem.set(q.system, []);
    bySystem.get(q.system).push(q);
  }
  const usedQ = new Set();
  const usedConcepts = new Set();
  const optionOrders = {};
  const roundPatients = picked.map((p, i) => {
    const fromSystem = (bySystem.get(p.system) || []).filter((q) => !usedQ.has(q.id));
    const anyLeft = pool.filter((q) => !usedQ.has(q.id));
    let candidates = fromSystem.length ? fromSystem : anyLeft;
    if (!candidates.length) candidates = pool; // tiny bank: allow a repeated call rather than an empty shift
    const shuffled = seededShuffle(candidates, hashSeed('shift:' + n + '|' + p.id));
    const fresh = shuffled.filter((q) => (q.concepts || []).every((c) => !usedConcepts.has(c)));
    const ranked = fresh.concat(shuffled.filter((q) => !fresh.includes(q)));
    const qs = ranked.slice(0, 2);
    for (const q of qs) {
      if (!usedQ.has(q.id)) {
        usedQ.add(q.id);
        (q.concepts || []).forEach((c) => usedConcepts.add(c));
      }
      if (!optionOrders[q.id]) {
        optionOrders[q.id] = seededShuffle(q.options.map((o) => o.id), hashSeed('shift:' + n + '|' + q.id));
      }
    }
    return { ...p, bed: i + 1, ...patientProfile(p), questionIds: qs.map((q) => q.id) };
  });
  return { shiftNumber: n, seed, patients: roundPatients, optionOrders };
}

export function createShiftState(round) {
  return {
    clock: SHIFT_WINDOW, seen: [], log: [], done: false, outcome: null,
    patients: round.patients.map((p) => ({ id: p.id, stability: p.startStability, start: p.startStability, settled: false, calls: 0, wrong: 0 }))
  };
}

export function patientState(state, patientId) {
  return state.patients.find((p) => p.id === patientId) || null;
}

// Which call to show next for this patient (second call after a miss).
export function nextQuestionId(round, state, patientId) {
  const rp = round.patients.find((p) => p.id === patientId);
  const st = patientState(state, patientId);
  if (!rp || !rp.questionIds.length) return null;
  const idx = Math.min(st ? st.calls : 0, rp.questionIds.length - 1);
  return rp.questionIds[idx];
}

// Apply one finished bedside call. A right call raises stability and settles the patient; a wrong call
// costs stability and extra time. Then the clock runs: every patient still unstable loses stability
// at their own decay rate. Returns a new state; the outcome is set when the shift ends.
export function applyCall(state, round, patientId, correct) {
  const s = {
    clock: state.clock, seen: state.seen.slice(), log: state.log.slice(), done: state.done, outcome: state.outcome,
    patients: state.patients.map((p) => ({ ...p }))
  };
  const pt = s.patients.find((p) => p.id === patientId);
  if (!pt || !round.patients.some((p) => p.id === patientId) || pt.settled || s.done) return s;
  pt.calls += 1;
  if (correct) {
    pt.stability = clamp(pt.stability + SHIFT_RIGHT_GAIN, 0, 100);
    pt.settled = true;
  } else {
    pt.stability = clamp(pt.stability - SHIFT_MISS_LOSS, 0, 100);
    pt.wrong += 1;
  }
  const minutes = SHIFT_CALL_MIN + (correct ? 0 : SHIFT_MISS_EXTRA_MIN);
  s.clock = Math.max(0, s.clock - minutes);
  for (const p of s.patients) {
    if (p.settled || p.stability <= 0) continue;
    const rp = round.patients.find((x) => x.id === p.id);
    p.stability = Math.max(0, Math.round(p.stability - rp.decayPerMin * minutes));
  }
  s.seen.push(patientId);
  s.log.push({ patientId, correct: Boolean(correct), minutes, clock: s.clock });
  const allSettled = s.patients.every((p) => p.settled);
  const crashed = s.patients.some((p) => p.stability <= 0);
  if (allSettled) { s.done = true; s.outcome = 'cleared'; }
  else if (crashed) { s.done = true; s.outcome = 'crashed'; }
  else if (s.clock <= 0) { s.done = true; s.outcome = 'timeout'; }
  return s;
}

// Handover metrics: outcome, patients settled, triage quality (was the sickest patient seen first,
// how many priority inversions in the order patients were first seen), stability and calls.
export function shiftSummary(state, round) {
  const total = round.patients.length;
  const settled = state.patients.filter((p) => p.settled).length;
  const order = [];
  for (const id of state.seen) if (!order.includes(id)) order.push(id);
  const scoreOf = (id) => (round.patients.find((p) => p.id === id) || { score: 0 }).score;
  const maxScore = round.patients.reduce((m, p) => Math.max(m, p.score), 0);
  const triageOk = order.length > 0 && scoreOf(order[0]) >= maxScore;
  let inversions = 0;
  for (let i = 0; i < order.length; i++) {
    for (let j = i + 1; j < order.length; j++) if (scoreOf(order[i]) < scoreOf(order[j])) inversions += 1;
  }
  const avg = total ? Math.round(state.patients.reduce((n, p) => n + p.stability, 0) / total) : 0;
  const right = state.log.filter((l) => l.correct).length;
  const outcome = SHIFT_OUTCOMES[state.outcome] || SHIFT_OUTCOMES.timeout;
  return {
    outcome, settled, total, clockLeft: state.clock, used: SHIFT_WINDOW - state.clock,
    triageOk, inversions, avg, callsRight: right, callsWrong: state.log.length - right,
    patients: round.patients.map((p) => ({ ...p, ...state.patients.find((s) => s.id === p.id) }))
  };
}

// Preview of one bedside call without touching the live state: what the ward looks like afterwards,
// who is left least stable and whether anyone reached zero. Used for the post-call coaching line.
export function afterCallPreview(state, round, patientId, correct) {
  const next = applyCall(state, round, patientId, correct);
  let leastStable = null;
  let crashed = null;
  for (const p of next.patients) {
    const meta = round.patients.find((x) => x.id === p.id);
    if (!meta) continue;
    if (p.stability <= 0) {
      if (!crashed) crashed = { id: p.id, bed: meta.bed, name: meta.name };
      continue;
    }
    if (p.settled) continue;
    if (!leastStable || p.stability < leastStable.stability || (p.stability === leastStable.stability && meta.score > leastStable.score)) {
      leastStable = { id: p.id, bed: meta.bed, name: meta.name, stability: p.stability, score: meta.score };
    }
  }
  return { state: next, leastStable, crashed, outcome: next.outcome };
}

// After-action notes for the handover: which pairs of patients were seen out of acuity order, which
// patient was sickest but not seen first, and who reached zero stability.
export function triageCoach(state, round) {
  const seenIds = [];
  for (const id of (state && Array.isArray(state.seen) ? state.seen : [])) if (!seenIds.includes(id)) seenIds.push(id);
  const info = (id) => {
    const p = round.patients.find((x) => x.id === id);
    return p ? { id: p.id, bed: p.bed, name: p.name, score: p.score } : null;
  };
  const seen = seenIds.map(info).filter(Boolean);
  const inversions = [];
  for (let i = 0; i < seen.length; i++) {
    for (let j = i + 1; j < seen.length; j++) {
      if (seen[i].score < seen[j].score) inversions.push({ earlier: seen[i], later: seen[j] });
    }
  }
  const maxScore = round.patients.reduce((m, p) => Math.max(m, p.score), 0);
  const sickest = round.patients.filter((p) => p.score === maxScore)
    .map((p) => ({ id: p.id, bed: p.bed, name: p.name, score: p.score }));
  const missedSickest = seen.length && seen[0].score < maxScore ? (sickest[0] || null) : null;
  const st = state && Array.isArray(state.patients) ? state.patients : [];
  const det = st.find((p) => p && p.stability <= 0);
  const detMeta = det ? round.patients.find((p) => p.id === det.id) : null;
  const deteriorated = det && detMeta ? { id: det.id, bed: detMeta.bed, name: detMeta.name } : null;
  return { inversions, missedSickest, deteriorated };
}

// Validated in-progress shift for store.runs.shift. The round is rebuilt from the shift number, so the
// saved state must match its patients exactly; anything broken rehydrates as null (the lobby then
// starts fresh instead of resuming a corrupt shift).
export function cleanShiftRun(raw, round) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  if (!r || !round || !Array.isArray(round.patients) || !round.patients.length) return null;
  const int = (v, lo, hi) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : null);
  const shiftNumber = int(r.shiftNumber, 1, 1000000);
  if (shiftNumber === null) return null;
  const st = r.state && typeof r.state === 'object' && !Array.isArray(r.state) ? r.state : null;
  if (!st || !Array.isArray(st.patients) || st.patients.length !== round.patients.length) return null;
  const patients = [];
  for (const rp of round.patients) {
    const p = st.patients.find((x) => x && typeof x === 'object' && x.id === rp.id);
    if (!p) return null;
    const stability = int(p.stability, 0, 100), start = int(p.start, 0, 100), calls = int(p.calls, 0, 50), wrong = int(p.wrong, 0, 50);
    if (stability === null || start === null || calls === null || wrong === null) return null;
    patients.push({ id: rp.id, stability, start, settled: p.settled === true, calls, wrong });
  }
  const clock = int(st.clock, 0, SHIFT_WINDOW);
  if (clock === null) return null;
  // A finished ward (all settled, anyone at zero, or no time left) is not an in-progress run.
  if (patients.every((p) => p.settled) || patients.some((p) => p.stability <= 0) || clock <= 0) return null;
  const ids = new Set(round.patients.map((p) => p.id));
  const seen = (Array.isArray(st.seen) ? st.seen : []).filter((id) => ids.has(id)).slice(-100);
  const log = (Array.isArray(st.log) ? st.log : []).filter((l) => l && ids.has(l.patientId)).slice(-100)
    .map((l) => ({ patientId: l.patientId, correct: l.correct === true, minutes: int(l.minutes, 0, 60) || 0, clock: int(l.clock, 0, SHIFT_WINDOW) || 0 }));
  const state = { clock, seen, log, done: false, outcome: null, patients };
  const pidOk = typeof r.currentPid === 'string' && ids.has(r.currentPid);
  const rpNow = pidOk ? round.patients.find((p) => p.id === r.currentPid) : null;
  const qidOk = Boolean(rpNow && typeof r.currentQid === 'string' && rpNow.questionIds.includes(r.currentQid));
  const currentPid = pidOk && qidOk ? r.currentPid : null;
  const currentQid = currentPid ? r.currentQid : null;
  let picked = null;
  if (currentPid && r.picked && typeof r.picked === 'object' && typeof r.picked.choice === 'string' && r.picked.choice.length <= 24) {
    picked = { choice: r.picked.choice, correct: r.picked.correct === true };
  }
  const answeredQids = (Array.isArray(r.answeredQids) ? r.answeredQids : []).filter((x) => typeof x === 'string' && x.length <= 80).slice(-40);
  const startedAt = Number.isFinite(Number(r.startedAt)) ? Math.max(0, Number(r.startedAt)) : 0;
  return { v: 1, shiftNumber, startedAt, state, currentPid, currentQid, picked, answeredQids };
}

// Lightweight summary of a saved shift run for status lines (no round or question bank needed).
export function shiftRunSummary(run) {
  const r = run && typeof run === 'object' && !Array.isArray(run) ? run : null;
  if (!r) return null;
  const st = r.state && typeof r.state === 'object' && !Array.isArray(r.state) ? r.state : null;
  if (!st || !Array.isArray(st.patients)) return null;
  const pts = st.patients.filter((p) => p && typeof p === 'object');
  if (!pts.length) return null;
  const int = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d);
  return {
    shiftNumber: int(r.shiftNumber, 1, 1000000, 1),
    settled: pts.filter((p) => p.settled === true).length,
    total: pts.length,
    clock: int(st.clock, 0, SHIFT_WINDOW, 0)
  };
}

// Validated view of store.shift (unknown or malformed values fall back safely).
export function shiftRecord(store) {
  const raw = store && typeof store === 'object' ? store.shift : null;
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const int = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? clamp(Math.round(Number(v)), lo, hi) : d);
  return {
    played: int(r.played, 0, 1000000, 0),
    cleared: int(r.cleared, 0, 1000000, 0),
    bestSettled: int(r.bestSettled, 0, SHIFT_SIZE, 0)
  };
}

export function systemOf(id) { return SYSTEMS[id] || { id, name: id, color: 'var(--blue)' }; }
