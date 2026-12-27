// Unit checks for the shared learning core: concept graph, v2 store + migration, SRS, mastery, recommender.
// Run: node scripts/core_test.mjs
import assert from 'node:assert/strict';
import {
  SYSTEMS, SUBJECTS, CONCEPTS, RESOURCES, getConcept, conceptTitle, resourcesForConcept, dependantsOf, validateConceptGraph
} from '../js/core/concepts.js';
import {
  V1_KEY, V2_KEY, MAX_EVENTS, blankStore, normalizeStore, getStore, saveStore, updateStore, importV1, migrate, logEvent, getEvents
} from '../js/core/store.js';
import { DAY_MS, RELEARN_MS, QUALITY, qualityFromAnswer, schedule, dueQueue, describeInterval } from '../js/core/srs.js';
import { conceptStats, masteryLevel, weaknessOf, masteryReport, weakConcepts, hasDueReview, evidenceLine } from '../js/core/mastery.js';
import { WEIGHTS, priorityOf, recommend, explainPriority, overdueFactor } from '../js/core/recommend.js';
import { clamp, applyInputs, stateFrom, createSession, optionOrder, inputDef } from '../js/core/lab.js';
import { gradeStep, stepFeedback, dataRows, dataNotes, filterDiagnostics, MODALITIES } from '../js/core/diagnostics.js';
import { matchFact, scoreStation, suggestedQuestion, ratingBand, filterStations, normalize, STATION_TYPES, patientFallbackText } from '../js/core/osce.js';
import { seededShuffle, buildSession, timeLimitSeconds, optionOrderFor, gradeQuestion, correctAnswerText, answerText, optionFeedback, summarizeSession, filterQuestions, QUESTION_TYPES, EXAM_MODES } from '../js/core/exams.js';
import { cardFromQuestion, cardTitle, buildCardRegistry, scheduleMissedQuestion, applyReview, upcomingReviews, reviewSummary, dueLabel } from '../js/core/cards.js';
import { CASE_LIBRARY, getCaseMeta, caseSystems, filterCases } from '../js/data/caseLibrary.js';
import { CASES } from '../js/data/cases.js';
import fs from 'node:fs';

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

// ---------- 9. assessment centre ----------
const qSingle = { id: 'q.one', type: 'single_best_answer', system: 'resp', difficulty: 2, concepts: ['alveolar_ventilation'], question: 'Which?', options: [{ id: 'a', text: 'A', explain: 'ea' }, { id: 'b', text: 'B', explain: 'eb' }, { id: 'c', text: 'C', explain: 'ec' }], answer: 'b' };
const qMulti = { id: 'q.two', type: 'multiple_select', system: 'resp', difficulty: 3, concepts: ['oxygen_transport'], question: 'Pick two', options: [{ id: 'a', text: 'A', explain: 'ea' }, { id: 'b', text: 'B', explain: 'eb' }, { id: 'c', text: 'C', explain: 'ec' }], answer: ['a', 'c'] };
const qCalc = { id: 'q.three', type: 'calculation', system: 'cardio', difficulty: 2, concepts: ['cardiac_output'], question: 'Calculate', answer: { value: 5.04, unit: 'L/min', tolerance: 0.05 } };
const qShort = { id: 'q.four', type: 'short_answer', system: 'endocrine', difficulty: 1, concepts: ['glucagon'], question: 'Name it', answer: { accepted: ['Glucagon', 'glucagon hormone'] } };
const bank = [qSingle, qMulti, qCalc, qShort];
ok('seed shuffle is a deterministic permutation', seededShuffle([1, 2, 3, 4, 5], 7).join() === seededShuffle([1, 2, 3, 4, 5], 7).join() && seededShuffle([1, 2, 3, 4, 5], 7).slice().sort().join() === '1,2,3,4,5');
ok('buildSession filters by system, respects count and seed', buildSession(bank, { system: 'resp', count: 10, seed: 3 }).length === 2 && buildSession(bank, { count: 2, seed: 3 }).length === 2 && buildSession(bank, { count: 2, seed: 3 }).join() === buildSession(bank, { count: 2, seed: 3 }).join());
ok('buildSession never exceeds pool and needs no more than one question', buildSession(bank, { system: 'cardio', count: 20, seed: 1 }).join() === 'q.three' && buildSession(bank, { count: 0, seed: 1 }).length === 1);
ok('time limit is one minute per question, minimum one minute', timeLimitSeconds(10) === 600 && timeLimitSeconds(1) === 60);
const oo = optionOrderFor(qSingle);
ok('option display order is a deterministic permutation that moves the answer', oo.slice().sort().join() === '0,1,2' && oo.join() === optionOrderFor(qSingle).join() && [qSingle, qMulti, qCalc, qShort].some((it) => (it.options || []).length && optionOrderFor(it).join() !== (it.options || []).map((_, i) => i).join()));
ok('single best answer grades by id', gradeQuestion(qSingle, 'b').correct && !gradeQuestion(qSingle, 'a').correct && !gradeQuestion(qSingle, undefined).correct);
ok('multiple select needs the exact set', gradeQuestion(qMulti, ['c', 'a']).correct && !gradeQuestion(qMulti, ['a']).correct && !gradeQuestion(qMulti, ['a', 'b', 'c']).correct && !gradeQuestion(qMulti, []).correct && !gradeQuestion(qMulti, 'a').correct);
ok('calculation grades inside tolerance and rejects junk', gradeQuestion(qCalc, '5.04').correct && gradeQuestion(qCalc, '5.09').correct && gradeQuestion(qCalc, 4.99).correct && !gradeQuestion(qCalc, '5.1').correct && !gradeQuestion(qCalc, 'abc').correct && !gradeQuestion(qCalc, '').correct);
ok('short answer is case, space and punctuation insensitive', gradeQuestion(qShort, '  glucagon. ').correct && gradeQuestion(qShort, 'GLUCAGON HORMONE').correct && !gradeQuestion(qShort, 'insulin').correct && !gradeQuestion(qShort, '').correct);
ok('correct answer text covers every type', correctAnswerText(qSingle) === 'B' && correctAnswerText(qMulti) === 'A + C' && /5\.04 L\/min/.test(correctAnswerText(qCalc)) && /Glucagon/.test(correctAnswerText(qShort)));
ok('answer text shows the chosen response or a clear blank', answerText(qSingle, 'a') === 'A' && answerText(qMulti, ['c', 'b']) === 'B + C' && answerText(qMulti, ['c']) === 'C' && answerText(qMulti, []) === '(no answer)' && answerText(qCalc, '4.2') === '4.2 L/min');
const ofb = optionFeedback(qMulti, ['a', 'b']);
ok('option feedback states correct, wrong, missed and neutral', ofb.find((f) => f.id === 'a').state === 'correct' && ofb.find((f) => f.id === 'b').state === 'wrong' && ofb.find((f) => f.id === 'c').state === 'missed' && optionFeedback(qSingle, 'a').find((f) => f.id === 'c').state === 'neutral');
const byId = Object.fromEntries(bank.map((it) => [it.id, it]));
const sum = summarizeSession(byId, { 'q.one': { response: 'a', correct: false }, 'q.two': { response: ['a', 'c'], correct: true }, 'q.three': { response: '5.04', correct: true }, 'q.four': { response: 'insulin', correct: false } }, ['q.one', 'q.two', 'q.three', 'q.four']);
ok('session summary scores accuracy and lists missed questions', sum.total === 4 && sum.correct === 2 && sum.percent === 50 && sum.missed.join() === 'q.one,q.four');
ok('summary breaks down by system', sum.bySystem.resp.total === 2 && sum.bySystem.resp.correct === 1 && sum.bySystem.cardio.correct === 1 && sum.bySystem.endocrine.correct === 0);
ok('summary flags concepts missed in at least half their questions', sum.weakConcepts.includes('alveolar_ventilation') && sum.weakConcepts.includes('glucagon') && !sum.weakConcepts.includes('oxygen_transport') && sum.conceptMisses.glucagon === 1);
ok('an empty session summarises safely', summarizeSession(byId, {}, []).percent === 0 && summarizeSession(byId, {}, []).total === 0);
ok('question filter works by system, difficulty, type and text', filterQuestions(bank, { system: 'resp' }).length === 2 && filterQuestions(bank, { difficulty: 3 }).length === 1 && filterQuestions(bank, { type: 'calculation' }).length === 1 && filterQuestions(bank, { q: 'pick two' }).length === 1 && filterQuestions(bank, { q: 'zzz' }).length === 0);
ok('type and mode registries are complete', Object.keys(QUESTION_TYPES).length === 4 && Object.keys(EXAM_MODES).join() === 'practice,timed');
// Real question bank: every item grades its own published answer as correct and has a usable explanation.
const qDir = new URL('../content/questions/', import.meta.url);
const realItems = fs.readdirSync(qDir).filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(fs.readFileSync(new URL(f, qDir), 'utf8')).items);
ok('every bank question grades its own answer as correct', realItems.length >= 40 && realItems.every((it) => gradeQuestion(it, it.type === 'calculation' ? it.answer.value : it.type === 'short_answer' ? it.answer.accepted[0] : it.answer).correct));
ok('every bank question has an explanation, concepts and hints', realItems.every((it) => it.explanation && it.explanation.correct && it.explanation.concept && it.concepts && it.concepts.length && Array.isArray(it.hints)));
ok('every single-best-answer option has its own explanation', realItems.filter((it) => it.options).every((it) => it.options.every((o) => o.explain && o.text)));

// ---------- 10. study planner cards ----------
const missItem = { id: 'q.miss.1', type: 'single_best_answer', system: 'resp', difficulty: 2, concepts: ['oxygen_transport'], topic: 'Oxygen transport', question: 'Which?', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], answer: 'a' };
const missCard = cardFromQuestion(missItem);
ok('a review card is built from a missed question', missCard.cardId === 'q:q.miss.1' && missCard.title === 'Oxygen transport' && missCard.conceptId === 'oxygen_transport' && missCard.refId === 'q.miss.1' && missCard.href === '#/plan/review');
const reg = buildCardRegistry([missItem, qSingle]);
ok('card registry is keyed by card id and uses readable concept titles', Object.keys(reg).length === 2 && reg['q:q.one'].title === conceptTitle('alveolar_ventilation') && reg['q:q.miss.1'].title === 'Oxygen transport' && reg['q:q.miss.1'].concepts.join() === 'oxygen_transport');
const dst = memStorage();
const c1 = scheduleMissedQuestion(missItem, now, dst);
let pst = getStore(dst);
ok('a missed question becomes a card due now', Boolean(c1) && pst.reviews['q:q.miss.1'].due === now && pst.reviews['q:q.miss.1'].ease === 2.5 && pst.reviews['q:q.miss.1'].reps === 0 && pst.reviews['q:q.miss.1'].title === 'Oxygen transport');
ok('card titles fall back to a humanised topic and then the question text', cardTitle({ concepts: ['not_a_concept'], topic: 'adh_water_balance', question: 'Q' }) === 'Adh Water Balance' && cardTitle({ concepts: [], topic: '', question: 'Will this work?' }) === 'Will this work?');
ok('the first miss logs review_scheduled once', pst.events.filter((e) => e.type === 'review_scheduled' && e.objectId === 'card:q:q.miss.1').length === 1 && pst.events[0].concepts.includes('oxygen_transport'));
const firstGood = applyReview(pst.reviews['q:q.miss.1'], 2, now, dst);
pst = getStore(dst);
ok('a good review schedules the card for tomorrow', firstGood.interval === 1 && firstGood.due === now + DAY_MS && firstGood.reps === 1 && pst.reviews['q:q.miss.1'].due === now + DAY_MS);
ok('review completion is logged with its quality', pst.events.some((e) => e.type === 'review_completed' && e.objectId === 'card:q:q.miss.1' && e.correct === true && e.meta.quality === 2 && e.meta.interval === 1));
const secondGood = applyReview(pst.reviews['q:q.miss.1'], 2, now + DAY_MS, dst);
ok('a second good review multiplies the interval by ease', secondGood.interval === 3 && secondGood.due === now + 4 * DAY_MS);
const lapsedCard = applyReview(getStore(dst).reviews['q:q.miss.1'], 0, now + DAY_MS, dst);
ok('an again rating returns the card in ten minutes and lowers ease', lapsedCard.interval === 0 && lapsedCard.due === now + DAY_MS + RELEARN_MS && lapsedCard.ease < secondGood.ease && lapsedCard.lapses === 1);
ok('a wrong review is logged as incorrect', getStore(dst).events.some((e) => e.type === 'review_completed' && e.correct === false && e.meta.quality === 0));
ok('scheduled cards are future-dated, sorted and counted', upcomingReviews(pst.reviews, now).length === 1 && reviewSummary(pst.reviews, now).upcoming === 1 && reviewSummary(pst.reviews, now).due === 0 && reviewSummary(pst.reviews, now + DAY_MS + RELEARN_MS).due === 1);
ok('due labels explain when a card returns', dueLabel(now + 3 * DAY_MS, now) === 'in 3 days' && dueLabel(now - 1, now) === 'due now' && dueLabel(now + RELEARN_MS, now) === 'in 10 min');
scheduleMissedQuestion(missItem, now, dst);
pst = getStore(dst);
ok('missing the same question again brings its card back without a second schedule event', pst.reviews['q:q.miss.1'].due === now && pst.events.filter((e) => e.type === 'review_scheduled').length === 1);
const planRecs = recommend({ events: [], reviews: pst.reviews, cards: reg, now });
ok('a due card becomes a review recommendation pointing at the review runner', planRecs.some((r) => r.type === 'review' && r.cardId === 'q:q.miss.1' && r.href === '#/plan/review' && /due now/.test(r.reason)));

// ---------- 11. clinical case library ----------
ok('case library lists every live case with metadata', CASE_LIBRARY.length === 2 && CASE_LIBRARY.map((c) => c.id).sort().join() === 'ana,dka');
ok('every case links to its existing room route and keeps case objectives', CASE_LIBRARY.every((c) => c.href === '#/case/' + c.id && CASES[c.id] && c.title === CASES[c.id].title && c.objectives.join() === CASES[c.id].objectives.join()));
ok('every case concept exists in the shared graph', CASE_LIBRARY.every((c) => c.concepts.length >= 2 && c.concepts.every((k) => getConcept(k.id) && k.title)));
ok('every case has systems, skills and a time estimate', CASE_LIBRARY.every((c) => c.systems.length >= 1 && c.systems.every((sys) => SYSTEMS[sys]) && c.skills.length >= 4 && c.difficultyLabel && c.timeEstimate));
ok('every case carries draft review status and cited sources', CASE_LIBRARY.every((c) => c.review.status === 'draft' && c.review.reviewer === null && c.refs.length >= 2 && c.refs.every((r) => r.org && r.title && r.year && /^https:\/\//.test(r.url))));
ok('case related links point at in-app routes', CASE_LIBRARY.every((c) => c.related.length >= 2 && c.related.every((r) => r.href.startsWith('#/'))));
ok('case metadata lookup works', getCaseMeta('dka').title === 'The Thirsty Teen' && getCaseMeta('nope') === null);
ok('case system list is ordered and unique', caseSystems().join() === 'cardio,renal,endocrine,immune');
ok('case filter by system', filterCases(CASE_LIBRARY, { system: 'endocrine' }).map((c) => c.id).join() === 'dka' && filterCases(CASE_LIBRARY, { system: 'immune' }).map((c) => c.id).join() === 'ana' && filterCases(CASE_LIBRARY, { system: 'neuro' }).length === 0);
ok('case filter by difficulty', filterCases(CASE_LIBRARY, { difficulty: 3 }).map((c) => c.id).join() === 'ana' && filterCases(CASE_LIBRARY, { difficulty: 2 }).map((c) => c.id).join() === 'dka');
ok('case search covers overview, objectives, concepts and skills', filterCases(CASE_LIBRARY, { q: 'adrenaline' }).map((c) => c.id).join() === 'ana' && filterCases(CASE_LIBRARY, { q: 'ketoacidosis' }).map((c) => c.id).join() === 'dka' && filterCases(CASE_LIBRARY, { q: 'potassium' }).some((c) => c.id === 'dka') && filterCases(CASE_LIBRARY, { q: 'zzz' }).length === 0);

// ---------- 12. bug sweep regressions ----------
// SRS: "Hard" must always move the interval forward.
const hard1 = schedule({ interval: 1 }, QUALITY.hard, now);
const hard2 = schedule({ interval: 2 }, QUALITY.hard, now);
ok('hard reviews grow the interval instead of stalling', hard1.interval === 2 && hard2.interval === 3, `${hard1.interval}, ${hard2.interval}`);
// Lab option shuffle: the stored-correct first option must not always be displayed last.
const labOrders = Array.from({ length: 40 }, (_, i) => optionOrder(i + 1, 4));
const zeroLast = labOrders.filter((o) => o[o.length - 1] === 0).length;
ok('lab option shuffle spreads the correct answer across positions', zeroLast < 20 && new Set(labOrders.map((o) => o.indexOf(0))).size >= 3, `${zeroLast}/40 last`);
ok('lab option shuffle stays a deterministic permutation', labOrders.every((o) => o.slice().sort().join() === '0,1,2,3') && optionOrder(9, 4).join() === optionOrder(9, 4).join());
// Mastery: only real answers count as answers.
const osceFail = [{ ts: now, type: 'osce_attempted', concepts: ['shock'], correct: false }];
ok('a failed OSCE station is not counted as a wrong answer', conceptStats(osceFail, 'shock', now).answered === 0 && weaknessOf('shock', osceFail, now) === 0 && masteryLevel('shock', osceFail, now) === 'in_progress');
ok('OSCE evidence is still described in the evidence line', /1 OSCE station attempted/.test(evidenceLine(conceptStats(osceFail, 'shock', now))));
const oscePass = [{ ts: now, type: 'osce_attempted', concepts: ['shock'], correct: true }];
ok('a passed OSCE station counts as practice evidence, not as an answer', conceptStats(oscePass, 'shock', now).answered === 0 && masteryLevel('shock', oscePass, now) === 'practised' && /1 passed/.test(evidenceLine(conceptStats(oscePass, 'shock', now))));
const labRun = [{ ts: now, type: 'lab_challenge_completed', concepts: ['shock'], correct: true }, { ts: now, type: 'lab_experiment_completed', concepts: ['shock'], correct: true }];
ok('lab runs are counted as lab evidence, never as answers', conceptStats(labRun, 'shock', now).answered === 0 && conceptStats(labRun, 'shock', now).challenges === 1 && conceptStats(labRun, 'shock', now).guided === 1 && !/answers correct/.test(evidenceLine(conceptStats(labRun, 'shock', now))));
const lessonStart = [{ ts: now, type: 'lesson_started', concepts: ['shock'] }];
ok('opening a lesson shows evidence instead of an empty evidence line', masteryLevel('shock', lessonStart, now) === 'in_progress' && /1 lesson started/.test(evidenceLine(conceptStats(lessonStart, 'shock', now))));
const lessonDone = [{ ts: now, type: 'lesson_completed', concepts: ['shock'], correct: false }];
ok('a lesson completion is not counted as an answer either', conceptStats(lessonDone, 'shock', now).answered === 0 && /1 lesson completed/.test(evidenceLine(conceptStats(lessonDone, 'shock', now))));
const reviewRun = [{ ts: now, type: 'review_completed', concepts: ['shock'], correct: true }];
ok('a recalled review card is separate evidence and counts as practice', conceptStats(reviewRun, 'shock', now).answered === 0 && masteryLevel('shock', reviewRun, now) === 'practised' && /1 review card recalled \(1 correct\)/.test(evidenceLine(conceptStats(reviewRun, 'shock', now))));
const quizRun = [{ ts: now, type: 'quiz_completed', concepts: ['shock'] }];
ok('a completed quiz is described in the evidence line', /1 quiz completed/.test(evidenceLine(conceptStats(quizRun, 'shock', now))));
// Store: malformed session entries are dropped; legacy heart challenges carry their concepts.
const corrupt = normalizeStore({ version: 2, events: [], exams: { sessions: [null, 'x', { id: 'ok', at: 1 }] } });
ok('normalizeStore keeps only well-formed exam sessions', corrupt.exams.sessions.length === 1 && corrupt.exams.sessions[0].id === 'ok');
const legacy = migrate(memStorage({ [V1_KEY]: JSON.stringify({ challenges: { shock: true }, quiz: { ana: { best: 3, total: 4 } } }) }));
ok('legacy heart challenges are imported with the Heart Lab concepts', legacy.events.some((e) => e.type === 'lab_challenge_completed' && e.concepts.includes('shock')));
ok('legacy quiz results have usable evidence', legacy.events.some((e) => e.type === 'quiz_completed' && e.concepts.includes('anaphylaxis') && /quiz completed/.test(evidenceLine(conceptStats(legacy.events, 'anaphylaxis', now)))));
// Diagnostics: empty microscopy arrays never render a blank row.
const uaRows = dataRows('urinalysis', { microscopy: { rbc_per_hpf: 1, wbc_per_hpf: 0, casts: [], crystals: ['calcium oxalate'], bacteria: [] } });
ok('urinalysis rows skip or describe empty microscopy arrays', !uaRows.some((r) => r.value === '') && uaRows.some((r) => r.label === 'Bacteria' && r.value === 'none seen') && uaRows.some((r) => r.label === 'Crystals' && r.value === 'calcium oxalate'));

console.log(`ALL CORE CHECKS PASSED (${passed} checks)`);
