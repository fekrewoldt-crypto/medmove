// Unit checks for the Dose Doctor core: the eight calculation templates, hand-computed answers,
// deterministic sets, numeric parsing and tolerance grading, results and saved-record sanitising.
// Run: node scripts/dose_check.mjs
import assert from 'node:assert/strict';
import {
  DOSE_SET_SIZE, DOSE_TEMPLATES, isDoseQuestion, makeDoseQuestion, buildDoseSet, parseDose, gradeDose,
  formatDoseAnswer, doseSetResult, doseRecord, lcg,
  DOSE_FORMULAS, buildFocusSet, doseTopics, cleanDoseRun, doseRunSummary
} from '../js/core/dose.js';
import { CONCEPTS } from '../js/core/concepts.js';

let passed = 0;
function ok(name, cond) { assert.ok(cond, name); passed += 1; }

const CONCEPT_IDS = new Set(CONCEPTS.map((c) => c.id));
const gen0 = (id) => { const t = DOSE_TEMPLATES.find((x) => x.id === id); return { ...t.gen(() => 0), id: t.id, title: t.title, topic: t.topic, concepts: t.concepts.slice() }; };
const pickRng = (len, i) => () => (i + 0.5) / len;

// ---------- 1. template catalogue ----------
ok('there are eight templates with unique ids', DOSE_TEMPLATES.length === 8 && new Set(DOSE_TEMPLATES.map((t) => t.id)).size === 8);
ok('every template has a title, a topic, a generator and valid concepts', DOSE_TEMPLATES.every((t) => t.title.length >= 4 && t.topic.length >= 4 && typeof t.gen === 'function' && Array.isArray(t.concepts) && t.concepts.every((c) => CONCEPT_IDS.has(c))));
ok('the expected templates are all present', ['drip', 'rate', 'insulin', 'paracetamol', 'deficit', 'maintenance', 'adrenaline', 'noradrenaline'].every((id) => DOSE_TEMPLATES.some((t) => t.id === id)));

// ---------- 2. every template generates valid questions across many seeds ----------
let allValid = true;
const promptVariety = {};
for (const t of DOSE_TEMPLATES) {
  promptVariety[t.id] = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const q = makeDoseQuestion(t.id, seed);
    promptVariety[t.id].add(q.prompt);
    const good = isDoseQuestion(q) && q.id === t.id && q.title === t.title && q.topic === t.topic && q.prompt.length > 30 &&
      Number.isFinite(q.answer) && q.answer > 0 && q.tolerance > 0 && typeof q.unit === 'string' && q.unit.length > 0 &&
      q.steps.length >= 1 && q.steps.every((s) => typeof s === 'string' && s.length > 8) && typeof q.hint === 'string' && q.hint.length > 10 &&
      Number.isFinite(Number(q.display)) && Math.abs(Number(q.display) - q.answer) <= Math.max(q.tolerance, 0.5) + 1e-9 &&
      q.concepts.every((c) => CONCEPT_IDS.has(c));
    if (!good) { allValid = false; console.log('bad question', t.id, seed, JSON.stringify(q)); break; }
  }
}
ok('every generated question is well formed across sixty seeds per template', allValid);
ok('every template varies its numbers across seeds', DOSE_TEMPLATES.every((t) => promptVariety[t.id].size >= 2));
ok('the same template and seed always give the same question', JSON.stringify(makeDoseQuestion('drip', 42)) === JSON.stringify(makeDoseQuestion('drip', 42)) && JSON.stringify(makeDoseQuestion('anaphylaxis', 1)) === JSON.stringify(makeDoseQuestion('anaphylaxis', 1)) && JSON.stringify(makeDoseQuestion('noradrenaline', 7)) === JSON.stringify(makeDoseQuestion('noradrenaline', 7)));
ok('different templates do not share questions', ['drip', 'rate', 'insulin', 'paracetamol', 'deficit', 'maintenance', 'adrenaline', 'noradrenaline'].map((id) => makeDoseQuestion(id, 5).id).join() === 'drip,rate,insulin,paracetamol,deficit,maintenance,adrenaline,noradrenaline');
ok('an unknown template returns null and an index still works', makeDoseQuestion('nope', 1) === null && makeDoseQuestion(0, 3).id === 'drip' && makeDoseQuestion(7, 3).id === 'noradrenaline');
ok('insulin and adrenaline carry their real concept ids', DOSE_TEMPLATES.find((t) => t.id === 'insulin').concepts.includes('insulin_signalling') && DOSE_TEMPLATES.find((t) => t.id === 'adrenaline').concepts.includes('anaphylaxis'));

// ---------- 3. hand-computed answers (first option picks, rng = 0) ----------
const dripQ = gen0('drip');
ok('drip rate: 500 mL over 4 h at 15 drops/mL is 31 drops/min (31.25 exact)', dripQ.answer === 31.25 && dripQ.display === '31' && dripQ.tolerance === 0.5 && dripQ.unit === 'drops/min' && dripQ.steps[0].includes('7500') && dripQ.steps[1].includes('240') && dripQ.steps[2].includes('31.3'));
const rateQ = gen0('rate');
ok('infusion rate: 500 mL over 4 h is 125 mL/h', rateQ.answer === 125 && rateQ.display === '125' && rateQ.unit === 'mL/h');
const insQ = gen0('insulin');
ok('insulin infusion for 40 kg at 0.1 units/kg/h is 4 mL/h with a 1 unit/mL syringe', insQ.answer === 4 && insQ.display === '4' && insQ.steps.some((s) => s.includes('1 unit/mL')));
const paraQ = gen0('paracetamol');
ok('paracetamol for 8 kg at 15 mg/kg with 120 mg/5 mL is 5 mL', paraQ.answer === 5 && paraQ.display === '5' && paraQ.steps[0].includes('120 mg') && paraQ.steps[1].includes('24 mg/mL'));
const defQ = gen0('deficit');
ok('fluid deficit for 8 kg at 5% is 400 mL', defQ.answer === 400 && defQ.display === '400' && defQ.steps[0].includes('0.4 kg'));
const mainQ = gen0('maintenance');
ok('4-2-1 maintenance for 8 kg is 32 mL/h in one step', mainQ.answer === 32 && mainQ.display === '32' && mainQ.steps.length === 1);
const adrQ = gen0('adrenaline');
ok('IM adrenaline for a 15 kg child at 10 mcg/kg from 1 mg/mL is 0.15 mL', adrQ.answer === 0.15 && adrQ.display === '0.15' && adrQ.unit === 'mL' && adrQ.steps[0].includes('150 micrograms') && adrQ.steps[1].includes('0.15 mg'));
const norQ = gen0('noradrenaline');
ok('noradrenaline for 40 kg at 0.05 mcg/kg/min at 80 mcg/mL is 1.5 mL/h', norQ.answer === 1.5 && norQ.display === '1.5' && norQ.steps[0].includes('80 micrograms/mL') && norQ.steps[3].includes('1.5 mL/h'));

// last-option picks (rng near 1)
const lastRng = () => 0.999999;
const genLast = (id) => { const t = DOSE_TEMPLATES.find((x) => x.id === id); return { ...t.gen(lastRng), id: t.id }; };
ok('drip last variant: 1000 mL over 12 h at 60 drops/mL is 83 drops/min (83.33 exact)', Math.abs(genLast('drip').answer - 83.3333) < 0.01 && genLast('drip').display === '83');
ok('rate last variant: 1000 mL over 20 h is 50 mL/h', genLast('rate').answer === 50);
ok('insulin last variant: 90 kg is 9 mL/h', genLast('insulin').answer === 9);
ok('paracetamol last variant: 20 kg is 12.5 mL', genLast('paracetamol').answer === 12.5 && genLast('paracetamol').display === '12.5');
ok('deficit last variant: 20 kg at 10% is 2000 mL', genLast('deficit').answer === 2000);
ok('maintenance last variant: 32 kg is 72 mL/h', genLast('maintenance').answer === 72 && genLast('maintenance').steps.length === 4);
ok('adrenaline last variant: 50 kg hits the 0.5 mg maximum as 0.5 mL', genLast('adrenaline').answer === 0.5 && genLast('adrenaline').display === '0.5');
ok('noradrenaline last variant: 80 kg is 3 mL/h', genLast('noradrenaline').answer === 3);

// maintenance 4-2-1 middle and upper brackets, chosen through the rng index
const maintT = DOSE_TEMPLATES.find((t) => t.id === 'maintenance');
ok('4-2-1 for 15 kg is 40 + 2 x 5 = 50 mL/h', maintT.gen(pickRng(7, 2)).answer === 50 && maintT.gen(pickRng(7, 2)).steps.length === 3);
ok('4-2-1 for 24 kg is 40 + 20 + 4 = 64 mL/h', maintT.gen(pickRng(7, 4)).answer === 64 && maintT.gen(pickRng(7, 5)).answer === 68 && maintT.gen(pickRng(7, 3)).answer === 56);

// ---------- 4. seeded sets ----------
const setA = buildDoseSet(1234);
const setB = buildDoseSet(1234);
ok('a set holds five distinct questions and is deterministic for a seed', setA.questions.length === DOSE_SET_SIZE && DOSE_SET_SIZE === 5 && new Set(setA.questions.map((q) => q.id)).size === 5 && JSON.stringify(setA) === JSON.stringify(setB) && setA.questions.every((q) => isDoseQuestion(q)));
ok('a set can be sized down and is capped at the template count', buildDoseSet(9, 3).questions.length === 3 && buildDoseSet(9, 0).questions.length === 1 && buildDoseSet(9, 99).questions.length === 8);
ok('different seeds vary the set order', new Set([1, 2, 3, 4, 5, 6].map((s) => buildDoseSet(s).questions.map((q) => q.id).join())).size >= 2);
ok('the lcg is deterministic and stays in the unit interval', (() => { const a = lcg(7), b = lcg(7); const xs = [a(), a(), a()]; const ys = [b(), b(), b()]; return xs.join() === ys.join() && xs.every((x) => x >= 0 && x < 1); })());

// ---------- 5. parsing and grading ----------
ok('numbers parse with decimals, commas, spaces and a leading dot', parseDose('42') === 42 && parseDose(' 7,5 ') === 7.5 && parseDose('.5') === 0.5 && parseDose('5.') === 5 && parseDose('-3') === -3 && parseDose('0.15') === 0.15);
ok('non-numbers are rejected', parseDose('') === null && parseDose(null) === null && parseDose('abc') === null && parseDose('1/2') === null && parseDose('7.5.2') === null && parseDose('5 mL') === null);
ok('the rounded drip answer and the exact value both pass', gradeDose(dripQ, '31').ok && gradeDose(dripQ, '31.25').ok && gradeDose(dripQ, '31.3').ok);
ok('a drip answer one off the rounded value fails', gradeDose(dripQ, '32').ok === false && gradeDose(dripQ, '30').ok === false);
ok('grading accepts values inside the tolerance and rejects just outside', gradeDose(insQ, '4').ok && gradeDose(insQ, '4.05').ok && gradeDose(insQ, '4.1').ok === false && gradeDose(paraQ, '5.1').ok && gradeDose(paraQ, '5.2').ok === false && gradeDose(adrQ, '0.15').ok && gradeDose(adrQ, '0.2').ok === false);
ok('blank and garbage input fail cleanly', (() => { const b = gradeDose(insQ, ''); const g = gradeDose(insQ, 'four'); return b.ok === false && b.blank === true && b.value === null && g.ok === false && g.blank === false && g.value === null; })());
ok('answers format with their unit', formatDoseAnswer(dripQ) === '31 drops/min' && formatDoseAnswer(paraQ) === '5 mL' && formatDoseAnswer(norQ) === '1.5 mL/h');

// ---------- 6. results and saved records ----------
ok('set results count booleans and graded objects alike', (() => { const r = doseSetResult([true, false, true, { ok: true }, { ok: false }]); return r.correct === 3 && r.total === 5 && r.percent === 60; })());
ok('set results also count the view result records that carry a correct flag', (() => { const r = doseSetResult([{ correct: true }, { correct: false }, { correct: true }]); return r.correct === 2 && r.total === 3 && r.percent === 67; })());
ok('an empty result is zero with no division by zero', JSON.stringify(doseSetResult([])) === JSON.stringify({ correct: 0, total: 0, percent: 0 }));
ok('a missing or broken record reads as zero', JSON.stringify(doseRecord(null)) === JSON.stringify({ sets: 0, best: 0, correct: 0, asked: 0 }) && JSON.stringify(doseRecord({ dose: [] })) === JSON.stringify({ sets: 0, best: 0, correct: 0, asked: 0 }));
ok('record values are clamped and rounded', JSON.stringify(doseRecord({ dose: { sets: '2.6', best: 130, correct: -1, asked: 'x' } })) === JSON.stringify({ sets: 3, best: 100, correct: 0, asked: 0 }));

// ---------- 7. formula sheet, focus sets, topics and saved runs ----------
ok('every template has a formula sheet entry with formula and example', DOSE_FORMULAS.length === DOSE_TEMPLATES.length && DOSE_TEMPLATES.every((t) => { const f = DOSE_FORMULAS.find((x) => x.id === t.id); return f && f.title === t.title && f.topic === t.topic && f.formula.length >= 12 && f.example.length >= 12; }));
const fset = buildFocusSet('drip', 77);
const fset2 = buildFocusSet('drip', 77);
ok('a focus set draws five valid questions all from one template', fset.focus === 'drip' && fset.seed === 77 && fset.questions.length === DOSE_SET_SIZE && fset.questions.every((q) => q.id === 'drip' && isDoseQuestion(q)) && JSON.stringify(fset) === JSON.stringify(fset2));
ok('a focus set varies its variants across questions and seeds', new Set(buildFocusSet('drip', 1).questions.map((q) => q.prompt)).size >= 2 && buildFocusSet('drip', 1).questions[0].prompt !== buildFocusSet('drip', 2).questions[0].prompt);
ok('focus sets clamp their size and reject unknown templates', buildFocusSet('drip', 5, 0).questions.length === 1 && buildFocusSet('drip', 5, 99).questions.length === DOSE_SET_SIZE && buildFocusSet('nope', 5).questions.length === 0 && buildFocusSet('insulin', 5).questions.every((q) => q.id === 'insulin'));
const tstore = { dose: { topics: { drip: { correct: 3, asked: 4 }, rate: { correct: 9, asked: 2 }, nope: { correct: 1, asked: 1 }, insulin: { correct: 'x', asked: 2 }, deficit: { correct: 0, asked: 0 } } } };
const topics = doseTopics(tstore);
ok('doseTopics keeps known templates and clamps counts', topics.drip.correct === 3 && topics.drip.asked === 4 && topics.rate.correct === 2 && topics.rate.asked === 2 && !topics.nope && !topics.deficit && JSON.stringify(doseTopics(null)) === '{}' && JSON.stringify(doseTopics({ dose: [] })) === '{}');
const drunRaw = { v: 1, seed: 4242, focus: null, idx: 2, startedAt: 55, inputText: '12', hintShown: true, wrongOnce: true, locked: false, current: null, results: [{ correct: true, shown: false, raw: '5' }, { correct: false, shown: true, raw: '12' }] };
const drun = cleanDoseRun(drunRaw);
ok('a saved dose set rehydrates its cursor, answers and hint state', drun && drun.seed === 4242 && drun.focus === null && drun.idx === 2 && drun.inputText === '12' && drun.hintShown === true && drun.wrongOnce === true && drun.locked === false && drun.results.length === 2 && drun.results[1].shown === true && drun.current === null);
ok('a locked current question keeps its result and working state', (() => { const c = cleanDoseRun({ ...drunRaw, idx: 2, locked: true, current: { correct: false, shown: true, raw: '7' }, results: [...drunRaw.results, { correct: false, shown: true, raw: '7' }] }); return c && c.locked && c.current && c.current.correct === false && c.current.raw === '7' && c.results.length === 3; })());
ok('malformed dose runs are rejected and stray answers ignored', cleanDoseRun({ ...drunRaw, seed: 'x' }) === null && cleanDoseRun({ ...drunRaw, idx: 99 }) === null && cleanDoseRun({ ...drunRaw, results: [{ correct: true }, 'junk', { correct: true }] }).results.length === 2 && cleanDoseRun(null) === null);
const frun = cleanDoseRun({ ...drunRaw, focus: 'insulin', seed: 9 });
ok('a saved focus set rehydrates with its template', frun && frun.focus === 'insulin' && frun.results.length === 2 && doseRunSummary(frun).focus === 'insulin' && doseRunSummary(frun).title === 'Insulin infusion');
const dsum2 = doseRunSummary(drun);
ok('doseRunSummary reports the question position', dsum2 && dsum2.idx === 2 && dsum2.total === DOSE_SET_SIZE && dsum2.focus === null && dsum2.title === '' && doseRunSummary(null) === null && doseRunSummary({ seed: 'x' }) === null);
console.log(`ALL DOSE CHECKS PASSED (${passed} checks)`);
