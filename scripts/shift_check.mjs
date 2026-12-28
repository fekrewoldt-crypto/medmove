// Unit checks for the Night Shift core: vital-sign scoring and bands, patient data, deterministic
// shift building from the real question bank, call resolution with decay and time, outcomes and handover.
// Run: node scripts/shift_check.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SHIFT_SIZE, SHIFT_WINDOW, SHIFT_CALL_MIN, SHIFT_MISS_EXTRA_MIN, SHIFT_MISS_LOSS, SHIFT_RIGHT_GAIN,
  SHIFT_OUTCOMES, ACUITY_BANDS, vitalPoints, newsScore, acuityBand, startStability, decayPerMin, patientProfile,
  buildShift, createShiftState, patientState, nextQuestionId, applyCall, shiftSummary, shiftRecord, systemOf,
  acuityParts, afterCallPreview, triageCoach, cleanShiftRun, shiftRunSummary
} from '../js/core/shift.js';
import { SHIFT_PATIENTS, SHIFT_SOURCES } from '../js/data/shift.js';
import { SYSTEMS, CONCEPTS } from '../js/core/concepts.js';

let passed = 0;
function ok(name, cond) { assert.ok(cond, name); passed += 1; }

const dir = new URL('../content/questions/', import.meta.url);
const items = fs.readdirSync(dir).filter((f) => f.endsWith('.json'))
  .flatMap((f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')).items || []);

// ---------- 1. vital-sign points and acuity bands ----------
const base = { rr: 18, hr: 80, sbp: 120, spo2: 97, avpu: 'A' };
ok('normal vitals score zero', vitalPoints(base).total === 0 && vitalPoints(base).rr === 0 && vitalPoints(base).avpu === 0);
const rrCases = [[8, 3], [9, 1], [11, 1], [12, 0], [20, 0], [21, 2], [24, 2], [25, 3]];
ok('respiratory rate bands score correctly', rrCases.every(([v, p]) => vitalPoints({ ...base, rr: v }).rr === p));
const hrCases = [[40, 3], [41, 1], [50, 1], [51, 0], [90, 0], [91, 1], [110, 1], [111, 2], [130, 2], [131, 3]];
ok('heart rate bands score correctly', hrCases.every(([v, p]) => vitalPoints({ ...base, hr: v }).hr === p));
const sbpCases = [[90, 3], [91, 2], [100, 2], [101, 1], [110, 1], [111, 0], [219, 0], [220, 3]];
ok('systolic blood pressure bands score correctly', sbpCases.every(([v, p]) => vitalPoints({ ...base, sbp: v }).sbp === p));
const spo2Cases = [[91, 3], [92, 2], [93, 2], [94, 1], [95, 1], [96, 0]];
ok('oxygen saturation bands score correctly', spo2Cases.every(([v, p]) => vitalPoints({ ...base, spo2: v }).spo2 === p));
ok('AVPU scores three for anything but alert', vitalPoints({ ...base, avpu: 'A' }).avpu === 0 && ['V', 'P', 'U', 'v'].every((a) => vitalPoints({ ...base, avpu: a }).avpu === 3));
ok('missing or odd values do not break the score', Number.isFinite(vitalPoints({}).total) && vitalPoints({}).total === 0 && vitalPoints(null).total === 0);
ok('scores add up across all five parameters', newsScore({ rr: 25, hr: 135, sbp: 88, spo2: 90, avpu: 'V' }) === 15);
ok('acuity bands split at 3 and 5', acuityBand(0).id === 'low' && acuityBand(2).id === 'low' && acuityBand(3).id === 'moderate' && acuityBand(4).id === 'moderate' && acuityBand(5).id === 'high' && acuityBand(12).id === 'high');
ok('each band has a label and a tone', ['low', 'moderate', 'high'].every((k) => ACUITY_BANDS[k].label.length > 4 && ['good', 'warn', 'bad'].includes(ACUITY_BANDS[k].tone)));
ok('starting stability falls with the score and stays clamped', startStability(0) === 100 && startStability(7) === 72 && startStability(10) === 60 && startStability(15) === 40 && startStability(30) === 40 && startStability(-1) === 100);
ok('decay per minute rises with the score', decayPerMin(0) === 0.3 && decayPerMin(7) === 1.35 && decayPerMin(10) === 1.8);
ok('patient profile combines score, band, start and decay', JSON.stringify(patientProfile({ vitals: { rr: 28, hr: 118, sbp: 88, spo2: 92, avpu: 'A' } })) === JSON.stringify({ score: 10, band: ACUITY_BANDS.high, startStability: 60, decayPerMin: 1.8 }));

// ---------- 2. the shift ward data ----------
const systemsInData = new Set(SHIFT_PATIENTS.map((p) => p.system));
ok('fourteen patients cover all seven systems, two each', SHIFT_PATIENTS.length === 14 && Object.keys(SYSTEMS).every((s) => SHIFT_PATIENTS.filter((p) => p.system === s).length === 2) && systemsInData.size === 7);
ok('patient ids, names and complaints are unique and complete', new Set(SHIFT_PATIENTS.map((p) => p.id)).size === 14 && new Set(SHIFT_PATIENTS.map((p) => p.name)).size === 14 && SHIFT_PATIENTS.every((p) => p.name.length >= 3 && p.complaint.length >= 12 && p.age >= 1 && p.age <= 110 && ['M', 'F'].includes(p.sex)));
ok('every patient has five plausible vital signs', SHIFT_PATIENTS.every((p) => { const v = p.vitals; return v.rr >= 4 && v.rr <= 60 && v.hr >= 20 && v.hr <= 220 && v.sbp >= 50 && v.sbp <= 260 && v.spo2 >= 50 && v.spo2 <= 100 && ['A', 'V', 'P', 'U'].includes(v.avpu); }));
const bandCounts = SHIFT_PATIENTS.reduce((m, p) => { const b = patientProfile(p).band.id; m[b] = (m[b] || 0) + 1; return m; }, {});
ok('the ward spans all three acuity bands', bandCounts.high >= 4 && bandCounts.moderate >= 3 && bandCounts.low >= 2, JSON.stringify(bandCounts));
ok('the sickest patient is the anaphylaxis presentation and the calmest is the drug rash', patientProfile(SHIFT_PATIENTS.find((p) => p.id === 'immune-dawit')).score === 10 && patientProfile(SHIFT_PATIENTS.find((p) => p.id === 'immune-rahel')).score === 1);
ok('ward data carries a citable source', SHIFT_SOURCES.length >= 1 && SHIFT_SOURCES.every((s) => s.org && s.title && Number.isFinite(s.year) && /^https:\/\//.test(s.link)));

// ---------- 3. deterministic shift building on the real bank ----------
const s1 = buildShift(SHIFT_PATIENTS, items, 1);
const s1b = buildShift(SHIFT_PATIENTS.slice().reverse(), items.slice().reverse(), 1);
ok('the same shift number builds the same shift whatever the input order', JSON.stringify(s1.patients.map((p) => [p.id, p.questionIds])) === JSON.stringify(s1b.patients.map((p) => [p.id, p.questionIds])) && JSON.stringify(s1.optionOrders) === JSON.stringify(s1b.optionOrders));
ok('a shift has four patients in four different systems, one per bed', s1.patients.length === SHIFT_SIZE && new Set(s1.patients.map((p) => p.system)).size === SHIFT_SIZE && s1.patients.map((p) => p.bed).join() === '1,2,3,4');
ok('each patient gets two calls from their own system with a real answer', s1.patients.every((p) => p.questionIds.length === 2 && p.questionIds.every((qid) => { const q = items.find((x) => x.id === qid); return q && q.type === 'single_best_answer' && q.system === p.system && Array.isArray(q.options) && q.options.length >= 3 && q.options.some((o) => o.id === q.answer); })));
ok('all eight calls in a shift are distinct', new Set(s1.patients.flatMap((p) => p.questionIds)).size === 8);
ok('every patient carries a score, band, start stability and decay rate', s1.patients.every((p) => Number.isFinite(p.score) && p.band && Number.isFinite(p.startStability) && Number.isFinite(p.decayPerMin)));
ok('option order is a per-shift permutation of the stored options', s1.patients.every((p) => p.questionIds.every((qid) => { const q = items.find((x) => x.id === qid); const order = s1.optionOrders[qid]; return Array.isArray(order) && order.length === q.options.length && order.slice().sort().join() === q.options.map((o) => o.id).sort().join(); })));
const signatures = new Set();
for (let n = 2; n <= 8; n++) { const r = buildShift(SHIFT_PATIENTS, items, n); signatures.add(r.patients.map((p) => p.id).join('|')); if (r.patients.length !== 4) ok('shift ' + n + ' has four patients', false); }
signatures.add(s1.patients.map((p) => p.id).join('|'));
ok('shifts vary across numbers', signatures.size >= 5);
const manyRounds = Array.from({ length: 14 }, (_, i) => buildShift(SHIFT_PATIENTS, items, i + 1));
ok('across a fortnight every patient appears and every SBA system is drawn on', (() => { const seen = new Set(manyRounds.flatMap((r) => r.patients.map((p) => p.id))); return SHIFT_PATIENTS.every((p) => seen.has(p.id)); })());
ok('a tiny bank still gives every patient at least one call', (() => { const tiny = items.filter((q) => q.type === 'single_best_answer' && q.system === 'cardio').slice(0, 2); const r = buildShift(SHIFT_PATIENTS, tiny, 3); return r.patients.length === 4 && r.patients.every((p) => p.questionIds.length >= 1 && r.optionOrders[p.questionIds[0]]); })());
ok('an empty bank gives an empty-call shift without crashing', (() => { const r = buildShift(SHIFT_PATIENTS, [], 1); return r.patients.length === 4 && r.patients.every((p) => p.questionIds.length === 0); })());
ok('no patients gives an empty round', buildShift([], items, 1).patients.length === 0);

// ---------- 4. shift state and call resolution ----------
const st0 = createShiftState(s1);
ok('a shift starts at a full clock with everyone unstable', st0.clock === SHIFT_WINDOW && st0.patients.length === 4 && st0.patients.every((p) => !p.settled && p.calls === 0 && p.stability === s1.patients.find((x) => x.id === p.id).startStability));
const first = nextQuestionId(s1, st0, s1.patients[0].id);
ok('the first call for a patient is their first question', first === s1.patients[0].questionIds[0]);
ok('a second call moves to the second question and then stays there', nextQuestionId(s1, { patients: [{ id: s1.patients[0].id, calls: 1 }] }, s1.patients[0].id) === s1.patients[0].questionIds[1] && nextQuestionId(s1, { patients: [{ id: s1.patients[0].id, calls: 5 }] }, s1.patients[0].id) === s1.patients[0].questionIds[1]);
ok('an unknown patient has no call', nextQuestionId(s1, st0, 'nobody') === null);

const order = s1.patients.slice().sort((a, b) => b.score - a.score);
let st = createShiftState(s1);
const before = createShiftState(s1);
st = applyCall(st, s1, order[0].id, true);
ok('a right call settles the patient, raises stability and costs five minutes', patientState(st, order[0].id).settled && patientState(st, order[0].id).stability === Math.min(100, order[0].startStability + SHIFT_RIGHT_GAIN) && st.clock === SHIFT_WINDOW - SHIFT_CALL_MIN && st.seen.length === 1 && st.log[0].correct === true);
ok('a right call leaves the input state untouched', patientState(before, order[0].id).settled === false && before.clock === SHIFT_WINDOW && before.seen.length === 0);
ok('unattended patients lose stability at their own rate while the call runs', st.patients.filter((p) => p.id !== order[0].id).every((p) => { const rp = s1.patients.find((x) => x.id === p.id); return p.stability === Math.max(0, Math.round(rp.startStability - rp.decayPerMin * SHIFT_CALL_MIN)); }));
ok('the settled patient does not decay during later calls', (() => { const next = order[1]; const after = applyCall(st, s1, next.id, true); return patientState(after, order[0].id).stability === patientState(st, order[0].id).stability; })());

let miss = createShiftState(s1);
const target = order[0];
miss = applyCall(miss, s1, target.id, false);
ok('a wrong call costs 20 stability and nine minutes and does not settle the patient', patientState(miss, target.id).settled === false && patientState(miss, target.id).wrong === 1 && patientState(miss, target.id).calls === 1 && miss.clock === SHIFT_WINDOW - SHIFT_CALL_MIN - SHIFT_MISS_EXTRA_MIN);
ok('after a wrong call everyone still unstable keeps decaying, including the patient just seen', patientState(miss, target.id).stability === Math.max(0, Math.round(target.startStability - SHIFT_MISS_LOSS - target.decayPerMin * (SHIFT_CALL_MIN + SHIFT_MISS_EXTRA_MIN))));
ok('the next call for a missed patient is their second question', nextQuestionId(s1, miss, target.id) === target.questionIds[1]);
ok('a wrong call is recorded in the log', miss.log.length === 1 && miss.log[0].correct === false && miss.log[0].patientId === target.id);

// ---------- 5. outcomes ----------
let cleared = createShiftState(s1);
for (const p of order) cleared = applyCall(cleared, s1, p.id, true);
ok('settling all four patients clears the shift with time to spare', cleared.done && cleared.outcome === 'cleared' && cleared.clock === SHIFT_WINDOW - 4 * SHIFT_CALL_MIN && cleared.patients.every((p) => p.settled));
ok('calls after the shift is done change nothing', (() => { const again = applyCall(cleared, s1, order[0].id, false); return again.clock === cleared.clock && again.log.length === cleared.log.length && again.outcome === 'cleared'; })());
const sumC = shiftSummary(cleared, s1);
ok('the cleared handover reports four settled, sickest first, no inversions and four right calls', sumC.outcome.id === 'cleared' && sumC.settled === 4 && sumC.total === 4 && sumC.triageOk && sumC.inversions === 0 && sumC.callsRight === 4 && sumC.callsWrong === 0 && sumC.used === 20 && sumC.clockLeft === 6);
ok('the handover average stability matches the patients', sumC.avg === Math.round(cleared.patients.reduce((n, p) => n + p.stability, 0) / 4) && sumC.patients.every((p) => p.name && p.startStability >= 0 && p.stability >= 0));

// triage in reverse order: the calmest first, then the sickest, then the rest
const calm = order[3];
const scoreOf = (id) => s1.patients.find((p) => p.id === id).score;
let reversed = createShiftState(s1);
for (const p of [calm, order[0], order[1], order[2]]) reversed = applyCall(reversed, s1, p.id, true);
const sumR = shiftSummary(reversed, s1);
ok('seeing a calmer patient first fails the triage check and counts inversions', reversed.outcome === 'cleared' && !sumR.triageOk && sumR.inversions > 0 && sumR.inversions === Array.from(new Set(reversed.seen)).filter((id) => scoreOf(id) > scoreOf(calm.id)).length);

// timeout: custom slow-decay round
const slowRound = {
  shiftNumber: 1, seed: 1, optionOrders: {},
  patients: [1, 2, 3, 4].map((i) => ({ id: 'p' + i, name: 'P' + i, age: 30, system: 'renal', complaint: 'Slow', vitals: base, bed: i, score: 1, band: ACUITY_BANDS.low, startStability: 100, decayPerMin: 0.1, questionIds: ['q1', 'q2'] }))
};
let slow = createShiftState(slowRound);
slow = applyCall(slow, slowRound, 'p1', false);
slow = applyCall(slow, slowRound, 'p1', false);
slow = applyCall(slow, slowRound, 'p1', false);
ok('when the clock runs out the shift ends as a timeout', slow.done && slow.outcome === 'timeout' && slow.clock === 0 && slow.patients.every((p) => p.stability > 0), JSON.stringify({ clock: slow.clock, outcome: slow.outcome, st: slow.patients.map((p) => p.stability) }));
ok('the timeout handover still lists the patients and the threshold', shiftSummary(slow, slowRound).outcome.id === 'timeout' && shiftSummary(slow, slowRound).settled === 0 && shiftSummary(slow, slowRound).callsWrong === 3 && SHIFT_OUTCOMES.timeout.tone === 'warn');

// crash: a fragile patient left while another is seen
const crashRound = {
  shiftNumber: 1, seed: 1, optionOrders: {},
  patients: [
    { id: 'frail', name: 'Frail', age: 70, system: 'cardio', complaint: 'Very unstable', vitals: base, bed: 1, score: 10, band: ACUITY_BANDS.high, startStability: 30, decayPerMin: 2, questionIds: ['q1', 'q2'] },
    { id: 'calm', name: 'Calm', age: 30, system: 'renal', complaint: 'Stable', vitals: base, bed: 2, score: 1, band: ACUITY_BANDS.low, startStability: 100, decayPerMin: 0.1, questionIds: ['q3', 'q4'] }
  ]
};
let crashed = createShiftState(crashRound);
crashed = applyCall(crashed, crashRound, 'frail', false);
ok('a patient hitting zero ends the shift immediately', crashed.done && crashed.outcome === 'crashed' && patientState(crashed, 'frail').stability === 0 && patientState(crashed, 'calm').stability === Math.round(100 - 0.1 * 9));
const sumX = shiftSummary(crashed, crashRound);
ok('the crashed handover names the outcome and counts no settled patients', sumX.outcome.id === 'crashed' && sumX.settled === 0 && sumX.callsWrong === 1 && SHIFT_OUTCOMES.crashed.tone === 'bad');
ok('all three outcomes carry labels, tones and blurbs', ['cleared', 'timeout', 'crashed'].every((k) => SHIFT_OUTCOMES[k].label.length > 4 && SHIFT_OUTCOMES[k].blurb.length > 20 && ['good', 'warn', 'bad'].includes(SHIFT_OUTCOMES[k].tone)));

// ---------- 6. store record and helpers ----------
ok('a missing or broken shift record reads as zero', JSON.stringify(shiftRecord(null)) === JSON.stringify({ played: 0, cleared: 0, bestSettled: 0 }) && JSON.stringify(shiftRecord({ shift: [] })) === JSON.stringify({ played: 0, cleared: 0, bestSettled: 0 }));
ok('the shift record is clamped and rounded', JSON.stringify(shiftRecord({ shift: { played: '3.4', cleared: -2, bestSettled: 99 } })) === JSON.stringify({ played: 3, cleared: 0, bestSettled: 4 }) && shiftRecord({ shift: { played: 'x', cleared: 'y', bestSettled: 'z' } }).bestSettled === 0);
ok('unknown systems fall back to a named blue pill', systemOf('nope').name === 'nope' && systemOf('nope').color === 'var(--blue)' && systemOf('cardio').name === 'Cardiovascular');
ok('every shift patient system exists in the concept graph', SHIFT_PATIENTS.every((p) => SYSTEMS[p.system]) && CONCEPTS.length === 26);

// ---------- 7. acuity breakdown, coaching and saved runs ----------
ok('acuityParts agrees with vitalPoints on every ward patient', SHIFT_PATIENTS.every((p) => { const a = acuityParts(p.vitals); const v = vitalPoints(p.vitals); return a.total === v.total && ['rr', 'hr', 'sbp', 'spo2', 'avpu'].every((k) => a[k].points === v[k] && a[k].value === p.vitals[k]); }));
ok('acuityParts keeps the measured values and totals them', (() => { const a = acuityParts({ rr: 30, hr: 124, sbp: 102, spo2: 86, avpu: 'A' }); return a.rr.points === 3 && a.hr.points === 2 && a.sbp.points === 1 && a.spo2.points === 3 && a.avpu.points === 0 && a.total === 9 && a.hr.value === 124; })());
ok('acuityParts handles missing vitals like vitalPoints', acuityParts(undefined).total === vitalPoints({}).total && acuityParts({ avpu: 'v' }).avpu.points === 3);
const prevRight = afterCallPreview(createShiftState(s1), s1, order[0].id, true);
ok('afterCallPreview shows a right call settling the patient without touching the live state', prevRight.state.patients.find((p) => p.id === order[0].id).settled && prevRight.outcome === null && prevRight.leastStable && prevRight.leastStable.id !== order[0].id && prevRight.crashed === null && createShiftState(s1).patients.every((p) => !p.settled));
ok('afterCallPreview names the least stable unsettled patient after the call', (() => { const after = prevRight.state.patients.filter((p) => !p.settled).sort((a, b) => a.stability - b.stability)[0]; return prevRight.leastStable.id === after.id && prevRight.leastStable.stability === after.stability; })());
let lastState = createShiftState(s1);
for (const p of order.slice(0, 3)) lastState = applyCall(lastState, s1, p.id, true);
const prevLast = afterCallPreview(lastState, s1, order[3].id, true);
ok('afterCallPreview reports the cleared outcome on the last patient', prevLast.outcome === 'cleared' && prevLast.leastStable === null && prevLast.crashed === null);
const prevCrash = afterCallPreview(createShiftState(crashRound), crashRound, 'frail', false);
ok('afterCallPreview reports a crashed patient and who is still standing', prevCrash.outcome === 'crashed' && prevCrash.crashed && prevCrash.crashed.id === 'frail' && prevCrash.leastStable && prevCrash.leastStable.id === 'calm');
const coachR = triageCoach(reversed, s1);
ok('triageCoach lists inversions when a calmer patient was seen first', coachR.inversions.length > 0 && coachR.inversions.some((inv) => inv.earlier.id === calm.id && inv.later.score > inv.earlier.score) && coachR.missedSickest && coachR.missedSickest.score === order[0].score && coachR.deteriorated === null);
const coachC = triageCoach(cleared, s1);
ok('triageCoach finds no inversions and no missed sickest on a perfect order', coachC.inversions.length === 0 && coachC.missedSickest === null && coachC.deteriorated === null);
ok('triageCoach names the patient who deteriorated without blaming triage when the sickest was seen first', (() => { const c = triageCoach(crashed, crashRound); return c.deteriorated && c.deteriorated.id === 'frail' && c.missedSickest === null && c.inversions.length === 0; })());

const rstate = applyCall(createShiftState(s1), s1, order[0].id, false);
const runRaw = { v: 1, shiftNumber: 1, startedAt: 1234, state: rstate, currentPid: order[0].id, currentQid: order[0].questionIds[1], picked: { choice: 'a', correct: false }, answeredQids: ['q'] };
const runClean = cleanShiftRun(runRaw, s1);
ok('a well-formed saved shift rehydrates with its state, call and picked answer', runClean && runClean.shiftNumber === 1 && runClean.state.clock === rstate.clock && runClean.currentPid === order[0].id && runClean.currentQid === order[0].questionIds[1] && runClean.picked.choice === 'a' && runClean.picked.correct === false && runClean.answeredQids.length === 1);
ok('a saved shift with the wrong patients or bad values is rejected', cleanShiftRun({ ...runRaw, state: { ...rstate, patients: rstate.patients.slice(1) } }, s1) === null && cleanShiftRun({ ...runRaw, shiftNumber: 'x' }, s1) === null && cleanShiftRun({ ...runRaw, state: { ...rstate, clock: 'nope' } }, s1) === null && cleanShiftRun(null, s1) === null && cleanShiftRun(runRaw, null) === null);
ok('a finished or lost ward is not offered as an in-progress run', cleanShiftRun({ ...runRaw, state: cleared }, s1) === null && cleanShiftRun({ ...runRaw, state: crashed }, crashRound) === null && cleanShiftRun({ ...runRaw, state: slow }, slowRound) === null);
ok('a stale call id is dropped while the board state is kept', (() => { const c = cleanShiftRun({ ...runRaw, currentQid: 'not-this-patient' }, s1); return c && c.currentPid === null && c.currentQid === null && c.picked === null && c.state.clock === rstate.clock; })());
const ssum = shiftRunSummary(runClean);
ok('shiftRunSummary reports the shift, settled count and clock without a round', ssum && ssum.shiftNumber === 1 && ssum.settled === 0 && ssum.total === 4 && ssum.clock === rstate.clock && shiftRunSummary(null) === null && shiftRunSummary({}) === null);
console.log(`ALL SHIFT CHECKS PASSED (${passed} checks)`);
