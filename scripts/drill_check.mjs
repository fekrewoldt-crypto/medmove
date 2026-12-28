// Unit checks for the Skill Drill core and content: procedure validation, tile pools, tap resolution,
// scoring and stars, labels, saved-record sanitising and seeds.
// Run: node scripts/drill_check.mjs
import assert from 'node:assert/strict';
import {
  DRILL_WRONG_COST, DRILL_PASS, isDrill, drillPool, newDrillState, tapTile, drillScore, drillLabel, drillRecord, drillSeed,
  drillMistakes, cleanDrillRun, drillRunSummary
} from '../js/core/drill.js';
import { DRILLS } from '../js/data/drill.js';
import { SYSTEMS, CONCEPTS } from '../js/core/concepts.js';

let passed = 0;
function ok(name, cond) { assert.ok(cond, name); passed += 1; }

const CONCEPT_IDS = new Set(CONCEPTS.map((c) => c.id));

// ---------- 1. content ----------
ok('there are eight drills with the expected ids', DRILLS.length === 8 && ['anaphylaxis', 'dka', 'bls', 'sepsis', 'hypoglycaemia', 'status', 'asthma', 'choking'].every((id) => DRILLS.some((d) => d.id === id)) && new Set(DRILLS.map((d) => d.id)).size === 8);
ok('every drill is well formed', DRILLS.every((d) => isDrill(d) && d.title.length >= 10 && d.blurb.length >= 30 && SYSTEMS[d.system]));
ok('every drill maps to real concept ids', DRILLS.every((d) => Array.isArray(d.concepts) && d.concepts.length >= 1 && d.concepts.every((c) => CONCEPT_IDS.has(c))));
ok('every drill has 6 to 8 ordered steps, each with a reason', DRILLS.every((d) => d.steps.length >= 6 && d.steps.length <= 8 && d.steps.every((s) => s.text.length >= 12 && s.why.length >= 30)));
ok('every drill has at least two distractors, each with a reason', DRILLS.every((d) => d.distractors.length >= 2 && d.distractors.every((s) => s.text.length >= 12 && s.why.length >= 30)));
ok('step and distractor texts are unique within a drill', DRILLS.every((d) => { const all = [...d.steps, ...d.distractors].map((s) => s.text.toLowerCase()); return new Set(all).size === all.length; }));
ok('every drill carries a citable source', DRILLS.every((d) => Array.isArray(d.refs) && d.refs.length >= 1 && d.refs.every((r) => r.org && r.title && Number.isFinite(r.year) && /^https:\/\//.test(r.link))));
ok('the anaphylaxis drill opens with recognition and puts IM adrenaline before antihistamine', (() => { const d = DRILLS.find((x) => x.id === 'anaphylaxis'); const texts = d.steps.map((s) => s.text.toLowerCase()); return texts[0].includes('recognise') && texts.findIndex((t) => t.includes('adrenaline 0.5 mg im')) < texts.findIndex((t) => t.includes('antihistamine')); })());
ok('the DKA drill checks potassium before starting insulin', (() => { const d = DRILLS.find((x) => x.id === 'dka'); const texts = d.steps.map((s) => s.text.toLowerCase()); return texts.findIndex((t) => t.includes('potassium')) < texts.findIndex((t) => t.includes('insulin infusion')); })());

// ---------- 2. tile pools ----------
const anaph = DRILLS[0];
const pool1 = drillPool(anaph, 7);
const pool1b = drillPool(anaph, 7);
ok('the same seed gives the same tile order', JSON.stringify(pool1) === JSON.stringify(pool1b));
ok('the pool holds every step and every distractor exactly once', pool1.length === anaph.steps.length + anaph.distractors.length && pool1.filter((t) => t.kind === 'step').length === anaph.steps.length && pool1.filter((t) => t.kind === 'distractor').length === anaph.distractors.length && new Set(pool1.map((t) => t.key)).size === pool1.length);
ok('step tiles carry their position and text', pool1.filter((t) => t.kind === 'step').every((t) => t.key === 's' + t.index && t.text === anaph.steps[t.index].text));
ok('distractor tiles carry their index and text', pool1.filter((t) => t.kind === 'distractor').every((t) => t.key === 'd' + t.index && t.text === anaph.distractors[t.index].text));
ok('a different seed reshuffles at least one drill', DRILLS.some((d) => JSON.stringify(drillPool(d, 1).map((t) => t.key)) !== JSON.stringify(drillPool(d, 2).map((t) => t.key))));
ok('building the pool does not mutate the drill', anaph.steps.length === 8 && anaph.steps[0].text.startsWith('Recognise the reaction'));

// ---------- 3. tapping tiles ----------
let st = newDrillState();
ok('a new drill state is empty', st.placed === 0 && st.wrongTaps === 0 && st.eliminated.length === 0 && st.wrongKeys.length === 0);
let r;
for (let i = 0; i < anaph.steps.length; i++) {
  r = tapTile(anaph, st, 's' + i);
  ok(`correct step ${i + 1} is accepted`, r.result === (i === anaph.steps.length - 1 ? 'done' : 'ok') && r.kind === 'step' && r.why === anaph.steps[i].why && r.state.placed === i + 1);
  st = r.state;
}
const clean = drillScore(anaph, st);
ok('a clean run scores 100 with three stars and completes', clean.score === 100 && clean.stars === 3 && clean.wrongTaps === 0 && clean.complete && clean.passed && clean.placed === 8);
ok('the finished state keeps no wrong keys or eliminations', st.wrongKeys.length === 0 && st.eliminated.length === 0 && st.wrongTaps === 0);

const early = tapTile(anaph, newDrillState(), 's3');
ok('tapping a later step too soon is wrong, costs points and does not place it', early.result === 'wrong' && early.kind === 'early' && early.why === anaph.steps[3].why && early.state.placed === 0 && early.state.wrongTaps === 1 && early.state.eliminated.length === 0 && early.state.wrongKeys.includes('s3'));
ok('an early step stays available for later', early.state.eliminated.includes('s3') === false && drillScore(anaph, early.state).score === 100 - DRILL_WRONG_COST);

const dist = tapTile(anaph, newDrillState(), 'd1');
ok('tapping a distractor is wrong and eliminates it with the reason', dist.result === 'wrong' && dist.kind === 'distractor' && dist.why === anaph.distractors[1].why && dist.state.eliminated.includes('d1') && dist.state.wrongTaps === 1 && dist.state.placed === 0);
const distAgain = tapTile(anaph, dist.state, 'd1');
ok('an eliminated distractor cannot be tapped again', distAgain.result === 'ignore' && distAgain.state.wrongTaps === 1 && distAgain.state.eliminated.length === 1);

const placedOnce = tapTile(anaph, newDrillState(), 's0');
const placedAgain = tapTile(anaph, placedOnce.state, 's0');
ok('an already placed step is ignored', placedOnce.result === 'ok' && placedAgain.result === 'ignore' && placedAgain.state.placed === 1 && placedAgain.state.wrongTaps === 0);
ok('unknown keys and out-of-range keys are ignored', tapTile(anaph, newDrillState(), 'x1').result === 'ignore' && tapTile(anaph, newDrillState(), 's99').result === 'ignore' && tapTile(anaph, newDrillState(), 'd99').result === 'ignore' && tapTile(anaph, newDrillState(), '').result === 'ignore');
ok('tapTile never mutates the state it is given', (() => { const s0 = newDrillState(); tapTile(anaph, s0, 'd0'); tapTile(anaph, s0, 's0'); return s0.wrongTaps === 0 && s0.placed === 0 && s0.eliminated.length === 0 && s0.wrongKeys.length === 0; })());

// a run with two wrong taps in the middle
let mixed = newDrillState();
mixed = tapTile(anaph, mixed, 'd0').state;
mixed = tapTile(anaph, mixed, 's5').state;
for (let i = 0; i < anaph.steps.length; i++) mixed = tapTile(anaph, mixed, 's' + i).state;
const mixedScore = drillScore(anaph, mixed);
ok('a completed run with two wrong taps scores 80 with two stars and still passes', mixedScore.score === 80 && mixedScore.stars === 2 && mixedScore.complete && mixedScore.passed && mixedScore.wrongTaps === 2 && mixed.eliminated.join() === 'd0');

// ---------- 4. scoring, stars, labels ----------
const scoreAt = (n) => drillScore(anaph, { placed: 8, wrongTaps: n, wrongKeys: [], eliminated: [] });
ok('each wrong tap costs ten points with a floor at zero', DRILL_WRONG_COST === 10 && scoreAt(0).score === 100 && scoreAt(1).score === 90 && scoreAt(3).score === 70 && scoreAt(4).score === 60 && scoreAt(10).score === 0 && scoreAt(15).score === 0);
ok('stars step at 90, 70 and 50', scoreAt(0).stars === 3 && scoreAt(1).stars === 3 && scoreAt(2).stars === 2 && scoreAt(3).stars === 2 && scoreAt(4).stars === 1 && scoreAt(5).stars === 1 && scoreAt(6).stars === 0);
ok('the pass mark is 70', DRILL_PASS === 70 && scoreAt(3).passed && !scoreAt(4).passed);
ok('an incomplete drill is not marked complete', drillScore(anaph, { placed: 3, wrongTaps: 0 }).complete === false && drillScore(anaph, { placed: 0, wrongTaps: 0 }).passed);
ok('labels match the three bands', drillLabel(95).id === 'clean' && drillLabel(95).tone === 'good' && drillLabel(75).id === 'passed' && drillLabel(75).tone === 'warn' && drillLabel(40).id === 'needs_work' && drillLabel(40).tone === 'bad');
ok('malformed state objects score safely', drillScore(anaph, null).score === 100 && drillScore(anaph, {}).complete === false && Number.isFinite(drillScore(anaph, { placed: 'x', wrongTaps: -5 }).score));

// ---------- 5. saved records and seeds ----------
ok('a missing drill record reads empty', JSON.stringify(drillRecord(null)) === JSON.stringify({ best: {}, done: {} }) && JSON.stringify(drillRecord({ drill: [] })) === JSON.stringify({ best: {}, done: {} }));
const rec = drillRecord({ drill: { best: { anaphylaxis: '88.6', bad: 'x', huge: 150, neg: -4 }, done: { dka: 2.4, junk: 'nope' } } });
ok('drill best scores are rounded and clamped, junk dropped', rec.best.anaphylaxis === 89 && rec.best.huge === 100 && rec.best.neg === 0 && rec.best.bad === undefined && rec.done.dka === 2 && rec.done.junk === undefined);
ok('the tile seed is stable and varies by drill and run', drillSeed('dka', 1) === drillSeed('dka', 1) && drillSeed('dka', 1) !== drillSeed('dka', 2) && drillSeed('dka', 1) !== drillSeed('bls', 1) && drillSeed('dka', 1) > 0, 'seed');

// ---------- 6. mistakes, saved runs and summaries ----------
let mst = newDrillState();
mst = tapTile(anaph, mst, 'd0').state;
mst = tapTile(anaph, mst, 's2').state;
mst = tapTile(anaph, mst, 's0').state;
const mis = drillMistakes(anaph, mst);
ok('drillMistakes lists the trapped distractor and the early step by index', mis.traps.length === 1 && mis.traps[0] === 0 && mis.early.length === 1 && mis.early[0] === 2 && drillMistakes(anaph, newDrillState()).traps.length === 0 && drillMistakes(anaph, null).early.length === 0);
ok('a clean state has no mistakes', (() => { let c = newDrillState(); for (let i = 0; i < anaph.steps.length; i++) c = tapTile(anaph, c, 's' + i).state; const m = drillMistakes(anaph, c); return m.traps.length === 0 && m.early.length === 0; })());
const drawn = { v: 1, drillId: 'anaphylaxis', run: 3, startedAt: 99, state: mst };
const dclean = cleanDrillRun(drawn, DRILLS);
ok('a saved drill run rehydrates with its tap state and run number', dclean && dclean.drillId === 'anaphylaxis' && dclean.run === 3 && dclean.state.placed === 1 && dclean.state.wrongTaps === 2 && dclean.state.eliminated.join() === 'd0' && dclean.state.wrongKeys.length === 2);
ok('malformed or unknown saved drills are rejected', cleanDrillRun({ ...drawn, drillId: 'nope' }, DRILLS) === null && cleanDrillRun({ ...drawn, state: { placed: 'x' } }, DRILLS) === null && cleanDrillRun(null, DRILLS) === null && cleanDrillRun(drawn, null) === null);
ok('out-of-range keys are dropped and counts clamped', (() => { const c = cleanDrillRun({ ...drawn, state: { placed: 99, wrongTaps: -4, wrongKeys: ['d9', 's99', 'zzz', 'd0', 'd0'], eliminated: ['d9', 's0', 'd0'] } }, DRILLS); return c && c.state.placed === 8 && c.state.wrongTaps === 0 && c.state.wrongKeys.join() === 'd0' && c.state.eliminated.join() === 'd0'; })());
const dsum = drillRunSummary(drawn, DRILLS);
ok('drillRunSummary names the procedure and step from a saved run', dsum && dsum.drillId === 'anaphylaxis' && dsum.title === anaph.title && dsum.placed === 1 && dsum.total === anaph.steps.length && drillRunSummary({ drillId: 'nope' }, DRILLS) === null && drillRunSummary(null, DRILLS) === null);
console.log(`ALL DRILL CHECKS PASSED (${passed} checks)`);
