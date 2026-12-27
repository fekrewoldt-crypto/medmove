// Unit checks for the shared learning core: concept graph, v2 store + migration, SRS, mastery, recommender.
// Run: node scripts/core_test.mjs
import assert from 'node:assert/strict';
import {
  SYSTEMS, SUBJECTS, CONCEPTS, RESOURCES, getConcept, resourcesForConcept, dependantsOf, validateConceptGraph
} from '../js/core/concepts.js';
import {
  V1_KEY, V2_KEY, MAX_EVENTS, blankStore, normalizeStore, getStore, saveStore, updateStore, importV1, migrate, logEvent, getEvents
} from '../js/core/store.js';
import { DAY_MS, RELEARN_MS, QUALITY, qualityFromAnswer, schedule, dueQueue, describeInterval } from '../js/core/srs.js';
import { conceptStats, masteryLevel, weaknessOf, masteryReport, weakConcepts, hasDueReview } from '../js/core/mastery.js';
import { WEIGHTS, priorityOf, recommend, explainPriority, overdueFactor } from '../js/core/recommend.js';
import { clamp, applyInputs, stateFrom, createSession, optionOrder, inputDef } from '../js/core/lab.js';
import { gradeStep, stepFeedback, dataRows, dataNotes, filterDiagnostics, MODALITIES } from '../js/core/diagnostics.js';
import { matchFact, scoreStation, suggestedQuestion, ratingBand, filterStations, normalize, STATION_TYPES, patientFallbackText } from '../js/core/osce.js';

let passed = 0;
function ok(name, cond) { assert.ok(cond, name); passed += 1; }

// ---------- 1. concept graph ----------
const problems = validateConceptGraph();
assert.deepEqual(problems, [], 'concept graph problems: ' + problems.join('; '));
passed += 1;
ok('graph has a broad initial concept set', CONCEPTS.length >= 20);
ok('graph systems are defined', Object.keys(SYSTEMS).length >= 6 && Object.keys(SUBJECTS).length >= 8);
ok('concept lookup works', getConcept('alveolar_ventilation').system === 'resp' && getConcept('nope') === null);
ok('case resources map to concepts', resourcesForConcept('acid_base_balance').some((r) => r.id === 'case:dka'));
ok('unavailable resources are hidden', resourcesForConcept('acid_base_balance').every((r) => r.available));
ok('prerequisites build a graph', dependantsOf('frank_starling').includes('cardiac_output'));
ok('every listed resource has at least one concept', Object.values(RESOURCES).every((r) => r.concepts.length > 0));

// ---------- 2. store ----------
function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => m.delete(k), _map: m };
}
const st = memStorage();
const fresh = getStore(st);
ok('fresh store is blank v2', fresh.version === 2 && fresh.events.length === 0 && Array.isArray(fresh.exams.sessions));
const e1 = logEvent({ type: 'question_answered', objectId: 'q:x', concepts: ['acid_base_balance'], correct: false, confidence: 9, seconds: 12.6 }, st);
ok('event gets an id and is clamped', e1.id === 'e1' && e1.confidence === 4 && e1.seconds === 13);
ok('unknown event type is rejected', logEvent({ type: 'nope' }, st) === null);
ok('event persisted', getStore(st).events.length === 1 && getEvents({ concept: 'acid_base_balance' }, st).length === 1);
ok('invalid stored shape is normalised', normalizeStore({ events: 'x', labs: 5, seq: 'bad' }).events.length === 0);
const big = blankStore(); big.seq = MAX_EVENTS + 10; for (let i = 0; i < MAX_EVENTS + 10; i++) big.events.push({ id: 'e' + i, type: 'review_completed', ts: i, concepts: [] });
saveStore(normalizeStore(big), st);
logEvent({ type: 'review_completed' }, st);
ok('event log is trimmed to the newest events', getStore(st).events.length === MAX_EVENTS);
const st2 = memStorage({ [V1_KEY]: JSON.stringify({
  cases: { dka: { best: 82, last: 80, grade: 'B', attempts: 2, at: 1700000000000 } },
  quiz: { dka: { best: 4, total: 6 } }, challenges: { shock: true, septic: false }, heartUses: 12, language: 'am'
}) });
const m1 = migrate(st2);
const m2 = migrate(st2);
ok('v1 baseline is imported once', m1.events.length === 3 && m2.events.length === 3 && m1.migratedV1 === true);
ok('v1 import carries concepts and legacy metadata', m1.events[0].objectId === 'case:dka' && m1.events[0].concepts.includes('acid_base_balance') && m1.events[0].meta.legacy === true);
ok('v1 key is untouched by migration', JSON.parse(st2.getItem(V1_KEY)).heartUses === 12);
ok('second migrate adds nothing', importV1(JSON.parse(st2.getItem(V1_KEY)), m2) === 0);
updateStore((s) => { s.labs.heart = { uses: 1 }; }, st2);
ok('updateStore persists nested feature state', getStore(st2).labs.heart.uses === 1);

// ---------- 3. SRS ----------
const now = 1_800_000_000_000;
ok('quality mapping', qualityFromAnswer(true) === QUALITY.good && qualityFromAnswer(false, 4) === QUALITY.wrong && qualityFromAnswer(true, 1) === QUALITY.hard && qualityFromAnswer(true, 4) === QUALITY.easy);
let r = schedule(null, QUALITY.wrong, now);
ok('wrong answer returns after 10 minutes', r.interval === 0 && r.due === now + RELEARN_MS && r.lapses === 1 && r.ease === 2.3);
r = schedule(null, QUALITY.good, now);
ok('first good answer is scheduled for 1 day', r.interval === 1 && r.due === now + DAY_MS && r.reps === 1);
r = schedule(r, QUALITY.good, now);
ok('second good answer multiplies by ease', r.interval === 3 && r.ease === 2.5);
const hardRun = schedule(null, QUALITY.hard, now);
ok('hard first answer is 1 day and ease drops', hardRun.interval === 1 && hardRun.ease === 2.35);
let e = null; for (let i = 0; i < 12; i++) e = schedule(e, QUALITY.wrong, now);
ok('ease has a floor of 1.3', e.ease === 1.3);
const easy = schedule(schedule(null, QUALITY.easy, now), QUALITY.easy, now);
ok('easy answers accelerate', easy.interval >= 5 && easy.ease > 2.5);
const q = dueQueue({ a: { due: now - 2 * DAY_MS, concepts: ['x'] }, b: { due: now - 1 * DAY_MS, concepts: ['x'] }, c: { due: now + DAY_MS, concepts: ['x'] } }, now);
ok('due queue returns only due items, most overdue first', q.length === 2 && q[0].cardId === 'a' && q[0].overdueMs === 2 * DAY_MS);
ok('interval text', describeInterval(RELEARN_MS) === '10 min' && describeInterval(DAY_MS) === '1 day' && describeInterval(3 * DAY_MS) === '3 days');

// ---------- 4. mastery ----------
const ev = (o) => ({ ts: now - 2 * DAY_MS, concepts: ['alveolar_ventilation'], ...o });
const events = [
  ev({ type: 'question_answered', correct: true, confidence: 3 }), ev({ type: 'question_answered', correct: true, confidence: 3 }),
  { ts: now - DAY_MS, type: 'question_answered', correct: true, confidence: 3, concepts: ['alveolar_ventilation'] },
  { ts: now - DAY_MS, type: 'question_answered', correct: true, confidence: 3, concepts: ['alveolar_ventilation'] },
  { ts: now - 60000, type: 'question_answered', correct: true, confidence: 3, concepts: ['alveolar_ventilation'] }
];
ok('not started with no events', masteryLevel('alveolar_ventilation', [], {}, now) === 'not_started');
ok('provisional after 5 correct on two days', masteryLevel('alveolar_ventilation', events, {}, now) === 'provisional');
ok('due review turns provisional into review_due', masteryLevel('alveolar_ventilation', events, { c1: { due: now - 1, concepts: ['alveolar_ventilation'] } }, now) === 'review_due');
const bad = [ev({ type: 'question_answered', correct: false, confidence: 4 }), ev({ type: 'question_answered', correct: true, confidence: 3 }), ev({ type: 'question_answered', correct: false, confidence: 2 })];
ok('confident wrong answers block provisional mastery', masteryLevel('alveolar_ventilation', bad, {}, now) === 'in_progress');
ok('weakness is high after misses', weaknessOf('alveolar_ventilation', bad, now) > 0.8);
const fragile = [ev({ type: 'question_answered', correct: true, confidence: 1 }), ev({ type: 'question_answered', correct: true, confidence: 2 })];
ok('fragile knowledge is counted', conceptStats(fragile, 'alveolar_ventilation', now).fragile === 2);
ok('guided experiment counts as practisable evidence', masteryLevel('alveolar_ventilation', [ev({ type: 'lab_experiment_completed' })], {}, now) === 'practised');
ok('weak concepts are ranked', weakConcepts(['alveolar_ventilation', 'acid_base_balance'], bad, now)[0].conceptId === 'alveolar_ventilation');
ok('mastery report covers requested ids', masteryReport(['alveolar_ventilation', 'shock'], events, {}, now).length === 2);
ok('hasDueReview ignores future reviews', hasDueReview('shock', { c: { due: now + 10, concepts: ['shock'] } }, now) === false);

// ---------- 5. recommender ----------
ok('weights sum to one', Math.abs(Object.values(WEIGHTS).reduce((a, b) => a + b, 0) - 1) < 1e-9);
ok('priority is a weighted sum', priorityOf({ weakness: 1, overdue: 0, prereq: 0, confidence: 0, goal: 0 }) === 0.3);
const dkaEvents = [
  { ts: now - DAY_MS, type: 'question_answered', objectId: 'q:abg.1', concepts: ['acid_base_balance'], correct: false, confidence: 4 },
  { ts: now - DAY_MS, type: 'question_answered', objectId: 'q:abg.2', concepts: ['acid_base_balance'], correct: false, confidence: 3 },
  { ts: now - DAY_MS, type: 'question_answered', objectId: 'q:abg.3', concepts: ['acid_base_balance'], correct: true, confidence: 3 }
];
const recs = recommend({ events: dkaEvents, reviews: {}, now });
const rec = recs.find((x) => x.conceptId === 'acid_base_balance');
ok('a recommendation is produced for the weak concept', Boolean(rec));
ok('it points at an available resource with an href (lab preferred over decoder)', rec.resourceId === 'lab:resp' && rec.href === '#/lab/resp');
ok('the reason cites the confident mistakes', /confidently and wrongly/.test(rec.reason) && /missed 2 of your last 3/.test(rec.reason));
ok('signals are reported for transparency', rec.signals.weakness > 0.6 && rec.signals.confidence === 1 && rec.signals.goal === 1);
ok('priority explanation is human readable', /0\.30 x weakness/.test(explainPriority(rec.signals)) && /\d\.\d{3}$/.test(explainPriority(rec.signals)));
const dueRecs = recommend({ events: [], reviews: { c1: { due: now - 3 * DAY_MS, concepts: ['shock'], ease: 2.5 } }, cards: { c1: { title: 'Anaphylaxis first-line', conceptId: 'anaphylaxis', href: '#/plan/review' } }, now });
ok('overdue cards become review recommendations', dueRecs[0].type === 'review' && /3 day\(s\) overdue/.test(dueRecs[0].reason));
ok('overdue factor saturates at a week', overdueFactor('shock', { c1: { due: now - 30 * DAY_MS, concepts: ['shock'] } }, now) === 1);
ok('empty history recommends nothing rather than something random', recommend({ events: [], reviews: {}, now }).length === 0);
ok('recommendations are sorted by priority', recs.every((x, i) => i === 0 || recs[i - 1].priority >= x.priority));

// ---------- 6. lab contract helpers ----------
const toy = {
  inputs: [{ key: 'vt', label: 'Tidal volume', min: 100, max: 1000, unit: 'mL' }, { key: 'rr', label: 'Rate', min: 4, max: 50, unit: '/min' }],
  defaults: () => ({ vt: 500, rr: 12 }),
  derived: (s) => ({ metrics: [], flags: [], extra: { ve: s.vt * s.rr } })
};
ok('clamp', clamp(5, 1, 3) === 3 && clamp(-1, 0, 2) === 0);
ok('inputDef finds a definition', inputDef(toy, 'vt').unit === 'mL' && inputDef(toy, 'zzz') === null);
const s0 = stateFrom(toy, { vt: 99999 });
ok('stateFrom clamps setups', s0.vt === 1000 && s0.rr === 12);
ok('applyInputs clamps and ignores unknown keys', JSON.stringify(applyInputs(toy, s0, { rr: 99, zzz: 1 })) === JSON.stringify({ vt: 1000, rr: 50 }));
const session = createSession(toy);
const change = session.setInputs({ rr: 20 }, 'Tachypnoea');
ok('session records history on change', change.changed && session.history.length === 1 && session.history[0].state.rr === 12);
ok('session ignores no-op changes', session.setInputs({ rr: 20 }).changed === false && session.history.length === 1);
ok('session reset returns to defaults', session.reset().rr === 12 && session.history.length === 0);
ok('session derived runs the model', session.derived().extra.ve === 6000);
const ord = optionOrder(7, 4);
ok('option order is a permutation and deterministic', ord.length === 4 && [...ord].sort().join() === '0,1,2,3' && optionOrder(7, 4).join() === ord.join());



// ---------- 7. diagnostic grading ----------
const multi = { id: 's1', kind: 'multi_select', options: [{ id: 'a', text: 'A', explain: 'ea' }, { id: 'b', text: 'B', explain: 'eb' }, { id: 'c', text: 'C', explain: 'ec' }], answer: ['a', 'c'] };
ok('multi_select grades exact sets regardless of order', gradeStep(multi, ['c', 'a']).correct && !gradeStep(multi, ['a']).correct && !gradeStep(multi, ['a', 'b']).correct && !gradeStep(multi, []).correct);
const single = { id: 's2', kind: 'single_select', options: [{ id: 'a', text: 'A', explain: 'ea' }, { id: 'b', text: 'B', explain: 'eb' }], answer: 'b' };
ok('single_select grades by id', gradeStep(single, 'b').correct && !gradeStep(single, 'a').correct);
const numeric = { id: 's3', kind: 'numeric', answer: { value: 24.2, unit: 'L/min', tolerance: 0.3 } };
ok('numeric grades within tolerance', gradeStep(numeric, '24.5').correct && gradeStep(numeric, '24.2').correct && !gradeStep(numeric, '25').correct && !gradeStep(numeric, 'abc').correct);
const fb = stepFeedback(multi, ['a', 'b']);
ok('feedback marks correct, wrong and missed options', fb.find((f) => f.id === 'a').state === 'correct' && fb.find((f) => f.id === 'b').state === 'wrong' && fb.find((f) => f.id === 'c').state === 'missed');
ok('numeric feedback reports expected value and tolerance', stepFeedback(numeric, 20)[0].expected === 24.2 && stepFeedback(numeric, 20)[0].correct === false);
const abgRows = dataRows('abg', { ph: 7.12, paCO2_mmHg: 22, hco3_mmolL: 7, fio2: 0.21, note: 'sample note', unknown_field: 5 });
ok('ABG rows show pH, gases and FiO2 as a percent, and ignore unknown fields', abgRows.some((r) => r.label === 'pH' && r.value === '7.12') && abgRows.some((r) => r.label === 'Inspired oxygen (FiO2)' && r.value === '21%') && !abgRows.some((r) => r.label === 'unknown_field'));
ok('data notes carry the free-text note', dataNotes('abg', { note: 'sample note' })[0].text === 'sample note');
ok('ECG rows include rate and tracing notes', dataRows('ecg', { rate_bpm: 150, rhythm_regularity: 'regular', qrs_ms: 80, leads_affected: ['II'] }).some((r) => r.label === 'Rate') && dataNotes('ecg', { rhythm_description: 'narrow regular tachycardia' })[0].label === 'Tracing description');
const dxItems = [{ id: 'dx.abg.001', modality: 'abg', title: 'Acidosis after vomiting', brief: 'A girl with vomiting', tags: ['dka'] }, { id: 'dx.ecg.001', modality: 'ecg', title: 'Fast regular rhythm', brief: 'Palpitations', tags: [] }];
ok('diagnostic filter by modality and text', filterDiagnostics(dxItems, { modality: 'abg' }).length === 1 && filterDiagnostics(dxItems, { q: 'vomiting' }).length === 1 && filterDiagnostics(dxItems, { q: 'zzz' }).length === 0);
ok('modalities registry covers the five exercise types', ['abg', 'ecg', 'cbc', 'electrolytes', 'urinalysis'].every((m) => MODALITIES[m] && MODALITIES[m].name));



// ---------- 8. OSCE matching and scoring ----------
const station = {
  type: 'history_taking',
  rubric: { passPercent: 70, globalRating: [1, 2, 3, 4].map((n) => ({ score: n, label: 'L' + n, descriptor: 'D' + n })) },
  patientFacts: [
    { id: 'p1', topic: 'thirst', triggers: ['very thirsty', 'water intake'], fact: 'Three days.' },
    { id: 'p2', topic: 'urination', triggers: ['passing urine'], fact: 'Often.' }
  ],
  requiredTasks: [{ id: 't1', text: 'Intro', weight: 1 }, { id: 't2', text: 'Close', weight: 2 }],
  criticalErrors: [{ id: 'e1', text: 'Bad', penalty: 2 }],
  checklist: [
    { id: 'c1', domain: 'comm', item: 'Intro', weight: 1, critical: false, auto: 'manual' },
    { id: 'c2', domain: 'history', item: 'Thirst', weight: 2, critical: true, auto: 'fact', factIds: ['p1'] },
    { id: 'c3', domain: 'history', item: 'Urine', weight: 2, critical: true, auto: 'fact', factIds: ['p2'] },
    { id: 'c4', domain: 'organisation', item: 'Summary', weight: 1, critical: false, auto: 'manual' }
  ]
};
ok('normalize strips punctuation and case', normalize("Hello, Doctor! How's it?") === 'hello doctor how s it');
ok('trigger phrase match wins', matchFact(station, 'Have you been very thirsty?').fact.id === 'p1' && matchFact(station, 'Any water intake?').via === 'trigger');
ok('topic word matches when no trigger appears', matchFact(station, 'Can you tell me about urination?').fact.id === 'p2' && matchFact(station, 'urination').via === 'topic');
ok('unrelated question returns null and a gentle fallback', matchFact(station, 'What is your favourite colour?') === null && /don't understand/.test(patientFallbackText(station)));
ok('suggested question contains the topic and matches its own fact', suggestedQuestion(station, station.patientFacts[1]) === 'Can you tell me about urination?' && matchFact(station, suggestedQuestion(station, station.patientFacts[1])).fact.id === 'p2');
const full = scoreStation(station, { askedFacts: ['p1', 'p2'], manual: ['c1', 'c4'], tasks: ['t1', 't2'] });
ok('full completion scores 100 and passes', full.percent === 100 && full.passed && full.earned === full.total && full.total === 9);
const none = scoreStation(station, {});
ok('empty attempt scores 0, fails and lists missed critical steps', none.percent === 0 && !none.passed && none.missedCritical.length === 2);
const partial = scoreStation(station, { askedFacts: ['p1'], manual: ['c1'], tasks: ['t1'] });
ok('partial attempt gives the weighted percentage and domain breakdown', partial.earned === 4 && partial.total === 9 && partial.rawPercent === 44 && partial.percent === 44 && partial.domains.comm.earned === 1 && partial.domains.history.earned === 2);
const withErr = scoreStation(station, { askedFacts: ['p1', 'p2'], manual: ['c1', 'c4'], tasks: ['t1', 't2'], criticalErrors: ['e1'] });
ok('a critical error subtracts its penalty and fails the station', withErr.percent === 90 && !withErr.passed && withErr.criticalErrors.length === 1);
ok('rating band maps percentage to the four rubric levels', ratingBand(station, 92).score === 4 && ratingBand(station, 70).score === 3 && ratingBand(station, 55).score === 2 && ratingBand(station, 20).score === 1);
const twoStations = [{ id: 'a', type: 'history_taking', title: 'Chest pain', tags: ['cardio'], instructions: '', patientContext: '' }, { id: 'b', type: 'examination', title: 'Resp exam', tags: [], instructions: '', patientContext: '' }];
ok('station filter by type and text', filterStations(twoStations, { type: 'history_taking' }).length === 1 && filterStations(twoStations, { q: 'chest' }).length === 1 && filterStations(twoStations, { q: 'zzz' }).length === 0);
ok('station type registry covers the three types', Object.keys(STATION_TYPES).length === 3);

console.log(`ALL CORE CHECKS PASSED (${passed} checks)`);
