// Unit checks for the Daily Ward Round core: date keys, round numbers, theme cycle, deterministic
// day selection from the real question bank, option shuffling, stability bands, streak maths, share text.
// Run: node scripts/ward_check.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  WARD_SIZE, WARD_PENALTY, OUTCOMES, WARD_SYSTEM_ORDER,
  localDateKey, isValidDateKey, prevDateKey, nextDateKey, roundNumberOf, wardTheme,
  buildWardRound, outcomeFor, stabilityFor, wardDays, wardStreak, bestStreak, shareText,
  msUntilNextRound, formatCountdown
} from '../js/core/ward.js';

let passed = 0;
function ok(name, cond) { assert.ok(cond, name); passed += 1; }

// The real question bank, read from disk the same way the app reads it over HTTP.
const dir = new URL('../content/questions/', import.meta.url);
const items = fs.readdirSync(dir).filter((f) => f.endsWith('.json'))
  .flatMap((f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')).items || []);
const sba = items.filter((it) => it.type === 'single_best_answer');

// ---------- 1. date keys and round numbers ----------
ok('local date key uses the local calendar date', localDateKey(new Date(2026, 11, 28, 23, 30).getTime()) === '2026-12-28' && localDateKey(new Date(2026, 0, 5, 0, 1).getTime()) === '2026-01-05');
ok('date key validation rejects impossible dates', isValidDateKey('2026-12-28') && !isValidDateKey('2026-02-30') && !isValidDateKey('2026-13-01') && !isValidDateKey('ward') && !isValidDateKey(''));
ok('prev and next step across month and year ends', prevDateKey('2026-03-01') === '2026-02-28' && nextDateKey('2026-12-31') === '2027-01-01' && nextDateKey('2028-02-28') === '2028-02-29' && prevDateKey('2026-01-01') === '2025-12-31');
ok('invalid keys have no neighbours', prevDateKey('nope') === null && nextDateKey('2026-02-30') === null);
ok('round 1 is 1 January 2026 and the deadline day is round 362', roundNumberOf('2026-01-01') === 1 && roundNumberOf('2026-12-28') === 362);
ok('consecutive days have consecutive round numbers', roundNumberOf(nextDateKey('2026-02-28')) === roundNumberOf('2026-02-28') + 1 && roundNumberOf('2027-01-01') === 366);
ok('invalid dates fall back to round 1', roundNumberOf('bad') === 1 && roundNumberOf('2026-02-30') === 1);

// ---------- 2. theme cycle ----------
const dayKey = (n) => { let key = '2026-01-01'; for (let i = 0; i < n; i++) key = nextDateKey(key); return key; };
const themes = WARD_SYSTEM_ORDER.map((_, i) => wardTheme(dayKey(i)).id);
ok('the wards cycle through all seven systems in order', JSON.stringify(themes) === JSON.stringify(WARD_SYSTEM_ORDER) && wardTheme(dayKey(7)).id === 'cardio');
ok('round 362 lands on the neurological ward with its real colour', wardTheme('2026-12-28').id === 'neuro' && wardTheme('2026-12-28').name === 'Neurological' && wardTheme('2026-12-28').color === 'var(--mint)' && wardTheme('2026-12-28').round === 362);
ok('every theme has a name and a colour', WARD_SYSTEM_ORDER.every((id, i) => { const t = wardTheme(dayKey(i)); return t.id === id && t.name.length > 3 && /^var\(--/.test(t.color); }));

// ---------- 3. deterministic round selection on the real bank ----------
const r1 = buildWardRound(items, '2026-12-28');
const r1b = buildWardRound(items.slice().reverse(), '2026-12-28');
ok('a round has five calls, all single best answer', r1.items.length === WARD_SIZE && r1.items.every((it) => it.type === 'single_best_answer'));
ok('the round is deterministic and ignores input order', r1.items.map((it) => it.id).join() === r1b.items.map((it) => it.id).join() && JSON.stringify(r1.optionOrders) === JSON.stringify(r1b.optionOrders));
ok('two calls come from today\'s ward and three from across the bank', r1.items.filter((it) => it.system === 'neuro').length === 2 && r1.items.filter((it) => it.system !== 'neuro').length === 3);
ok('the five calls cover a broad set of concepts with the later calls all new', new Set(r1.items.flatMap((it) => it.concepts)).size >= WARD_SIZE && r1.items.slice(2).every((it, i) => (it.concepts || []).every((c) => !r1.items.slice(0, i + 2).some((p) => (p.concepts || []).includes(c)))));
ok('every question appears at most once in a round', new Set(r1.items.map((it) => it.id)).size === WARD_SIZE);
ok('round carries its date, number and theme', r1.dateKey === '2026-12-28' && r1.round === 362 && r1.theme.id === 'neuro');
ok('option order is shuffled per day and is always a permutation of the real options', r1.items.every((it) => {
  const order = r1.optionOrders[it.id];
  return Array.isArray(order) && order.length === it.options.length && new Set(order).size === it.options.length && it.options.every((o) => order.includes(o.id));
}));

// Walk a full year of rounds: every day builds cleanly, variants repeat every 7 days, themes rotate.
let allOk = true, varied = new Set(), correctPositions = new Set(), distinctDays = new Set();
let k = '2026-01-01';
for (let i = 0; i < 365; i++) {
  const r = buildWardRound(items, k);
  if (r.items.length !== WARD_SIZE) allOk = false;
  if (r.items.some((it) => it.type !== 'single_best_answer' || !r.optionOrders[it.id])) allOk = false;
  if (new Set(r.items.map((it) => it.id)).size !== WARD_SIZE) allOk = false;
  if (new Set(r.items.flatMap((it) => it.concepts)).size < WARD_SIZE - 1) allOk = false;
  if (!r.items.slice(2).every((it, j) => (it.concepts || []).every((c) => !r.items.slice(0, j + 2).some((p) => (p.concepts || []).includes(c))))) allOk = false;
  if (r.items.filter((it) => it.system === r.theme.id).length < 1) allOk = false;
  if (r.theme.id !== WARD_SYSTEM_ORDER[i % WARD_SYSTEM_ORDER.length]) allOk = false;
  if (new Set(r.items.map((it) => it.id)).size === WARD_SIZE) distinctDays.add(r.items.map((it) => it.id).slice().sort().join('|'));
  for (const it of r.items) {
    correctPositions.add(r.optionOrders[it.id].indexOf(it.answer));
    varied.add(it.id);
  }
  k = nextDateKey(k);
}
ok('a full year of rounds is valid: five calls, fresh concepts after the ward pair, theme rotation', allOk);
ok('rounds vary across the year and draw from the whole single-best-answer pool', distinctDays.size > 30 && varied.size === sba.length);
ok('the correct option lands in more than one position across the year', correctPositions.size === 4 && correctPositions.has(0) && correctPositions.has(3));
ok('theme system with few questions is topped up from the rest of the bank', WARD_SYSTEM_ORDER.filter((id) => sba.filter((q) => q.system === id).length < 2).every((id) => {
  const key = nextDateKey(Array.from({ length: WARD_SYSTEM_ORDER.indexOf(id) }).reduce((kk) => nextDateKey(kk), '2026-01-01'));
  const r = buildWardRound(items, key);
  return r.items.length === WARD_SIZE && new Set(r.items.map((it) => it.id)).size === WARD_SIZE;
}));

// Small or malformed pools never crash and never invent questions.
const fixture = sba.slice(0, 3).map((it) => ({ ...it }));
const small = buildWardRound(fixture, '2026-12-28');
ok('a short pool returns only real questions, without duplicates', small.items.length <= 3 && small.items.every((it) => fixture.some((f) => f.id === it.id)) && new Set(small.items.map((it) => it.id)).size === small.items.length);
ok('non single-best-answer and malformed items are ignored', buildWardRound([...items.filter((it) => it.type !== 'single_best_answer'), { id: 'x', type: 'single_best_answer', options: null }, null, {}], '2026-12-28').items.length === 0);
ok('an empty or missing bank gives an empty round', buildWardRound([], '2026-12-28').items.length === 0 && buildWardRound(null, '2026-12-28').items.length === 0);
ok('two different days give different rounds', buildWardRound(items, '2026-12-28').items.map((it) => it.id).join() !== buildWardRound(items, '2026-12-29').items.map((it) => it.id).join());

// ---------- 4. stability and outcomes ----------
ok('a fresh round starts stable at 100', stabilityFor([]).value === 100 && stabilityFor([]).outcome.id === 'stable');
ok('a perfect round stays stable at 100', stabilityFor([true, true, true, true, true]).value === 100 && stabilityFor([{ correct: true }, { correct: true }]).value === 100);
ok('each wrong call costs 15 and four of five is guarded', WARD_PENALTY === 15 && stabilityFor([true, true, true, true, false]).value === 85 && stabilityFor([true, true, true, true, false]).outcome.id === 'guarded' && stabilityFor([{ correct: true }, { correct: true }, { correct: true }, { correct: false }, { correct: false }]).value === 70);
ok('three or more wrong calls deteriorate the patient', stabilityFor([true, true, false, false, false]).value === 55 && stabilityFor([true, true, false, false, false]).outcome.id === 'deteriorating' && stabilityFor([false, false, false, false, false]).value === 25 && stabilityFor([false, false, false, false, false]).outcome.id === 'deteriorating');
ok('stability never goes below zero', stabilityFor(Array(12).fill(false)).value === 0);
ok('outcome bands sit at 95 and 65', outcomeFor(100).id === 'stable' && outcomeFor(95).id === 'stable' && outcomeFor(94).id === 'guarded' && outcomeFor(65).id === 'guarded' && outcomeFor(64).id === 'deteriorating' && outcomeFor(0).id === 'deteriorating');
ok('every outcome has a label, tone and blurb', Object.values(OUTCOMES).every((o) => o.label && ['good', 'warn', 'bad'].includes(o.tone) && o.blurb));

// ---------- 5. saved days ----------
const goodRecord = { round: 362, theme: 'neuro', correct: 4, total: 5, stability: 85, outcome: 'guarded', answers: [{ qid: 'a', choice: 'c', correct: true }, { qid: 'b', choice: 'a', correct: false }], ts: 1000, seconds: 60 };
const store = { ward: { days: {
  '2026-12-28': goodRecord,
  'bad-key': goodRecord,
  '2026-02-30': goodRecord,
  '2026-12-27': { correct: '3', total: '5', outcome: 'nonsense', answers: 'x' }
} } };
const days = wardDays(store);
ok('ward days drop invalid keys and keep valid ones', Object.keys(days).sort().join() === '2026-12-27,2026-12-28');
ok('a valid record keeps its numbers', days['2026-12-28'].correct === 4 && days['2026-12-28'].stability === 85 && days['2026-12-28'].outcome === 'guarded' && days['2026-12-28'].percent === 80 && days['2026-12-28'].answers.length === 2);
ok('a malformed record is repaired, not trusted blindly', days['2026-12-27'].correct === 3 && days['2026-12-27'].stability === 70 && days['2026-12-27'].outcome === 'guarded' && Array.isArray(days['2026-12-27'].answers) && days['2026-12-27'].round === 361);
ok('missing or corrupt ward state gives an empty map', Object.keys(wardDays(null)).length === 0 && Object.keys(wardDays({})).length === 0 && Object.keys(wardDays({ ward: { days: [] } })).length === 0);

// ---------- 6. streaks ----------
const streakDays = { '2026-12-25': {}, '2026-12-26': {}, '2026-12-27': {}, '2026-12-28': {} };
ok('a streak counts back from today when today is done', wardStreak(streakDays, '2026-12-28') === 4);
ok('a streak still counts from yesterday while today is open', wardStreak({ '2026-12-26': {}, '2026-12-27': {} }, '2026-12-28') === 2);
ok('a missed yesterday ends the current streak', wardStreak({ '2026-12-26': {} }, '2026-12-28') === 0 && wardStreak({ '2026-12-28': {} }, '2026-12-28') === 1);
ok('a gap in the middle breaks the count', wardStreak({ '2026-12-25': {}, '2026-12-27': {}, '2026-12-28': {} }, '2026-12-28') === 2);
ok('streaks cross month and year boundaries', wardStreak({ '2026-12-30': {}, '2026-12-31': {}, '2027-01-01': {} }, '2027-01-01') === 3 && wardStreak({ '2026-02-27': {}, '2026-02-28': {}, '2026-03-01': {} }, '2026-03-01') === 3);
ok('best streak survives gaps and ignores invalid keys', bestStreak({ '2026-12-20': {}, '2026-12-21': {}, '2026-12-22': {}, 'bad': {}, '2026-12-28': {} }) === 3 && bestStreak({}) === 0);

// ---------- 7. share text and countdown ----------
const share = shareText({ round: 362, correct: 4, total: 5, stability: 85, outcome: 'guarded', answers: [true, true, true, true, false].map((correct, i) => ({ qid: 'q' + i, correct })) });
ok('share text names the round, score, squares and outcome', share === 'MedMove Daily Ward Round #362 · 4/5\n🟩🟩🟩🟩🟥\nPatient guarded · stability 85%');
ok('share text adds a streak only when it is more than one day', shareText({ round: 1, correct: 5, total: 5, stability: 100, outcome: 'stable', answers: [] }, 1) === 'MedMove Daily Ward Round #1 · 5/5\n\nPatient stable · stability 100%' && shareText({ round: 1, correct: 5, total: 5, stability: 100, outcome: 'stable', answers: [{ correct: true }] }, 3).endsWith('· 3-day streak'));
const midnight = new Date(2026, 11, 28, 0, 0, 0, 0).getTime();
ok('the next round is the next local midnight', msUntilNextRound(midnight) === 86400000 && msUntilNextRound(new Date(2026, 11, 28, 12, 0, 0, 0).getTime()) === 43200000);
ok('countdown reads in hours and minutes', formatCountdown(43200000) === '12 h 0 min' && formatCountdown(3540000) === '59 min' && formatCountdown(7500000) === '2 h 5 min' && formatCountdown(-5) === '0 min');

console.log(`ALL WARD CHECKS PASSED (${passed} checks)`);
