import { createHeart, derivedHeart, applyHeartAction, HEART_ACTIONS, HEART_CHALLENGES, RANGES } from '../js/sim/heart.js';
let fail = 0;
const check = (label, cond) => { if (!cond) { fail++; console.log('FAIL', label); } else console.log('ok  ', label); };
const acts = HEART_ACTIONS.map(a => a.id);
for (const ch of HEART_CHALLENGES) {
  const start = { ...createHeart(), ...ch.setup };
  const d0 = derivedHeart(start);
  console.log('\n==', ch.id, ch.title, 'start', JSON.stringify(d0), 'hr', start.hr);
  check(ch.id + ' not pre-solved', !ch.check(d0, start));
  let singleSolved = [];
  for (const a of acts) {
    const s = applyHeartAction(start, a);
    const d = derivedHeart(s);
    if (ch.check(d, s)) singleSolved.push(a);
  }
  console.log('   single-action solutions:', singleSolved.join(', ') || 'none');
  check(ch.id + ' no single-action solution', singleSolved.length === 0);
}
// 2-step solutions
const two = {
  shock: ['fluids', 'fluids'],
  racing: ['adenosine', 'fluids'],
  failing: ['dobutamine', 'nitroglycerin'],
  septic: ['fluids', 'noradrenaline']
};
for (const ch of HEART_CHALLENGES) {
  let s = { ...createHeart(), ...ch.setup };
  for (const a of two[ch.id]) s = applyHeartAction(s, a);
  const d = derivedHeart(s);
  console.log('2-step', ch.id, two[ch.id].join('+'), JSON.stringify(d), 'hr', s.hr, '=>', ch.check(d, s));
  check(ch.id + ' 2-step solution passes', ch.check(d, s));
}
// distractors
const distract = {
  shock: [['adrenaline'], ['exercise']],
  racing: [['propranolol'], ['propranolol', 'propranolol']],
  failing: [['dobutamine'], ['adrenaline']],
  septic: [['adrenaline'], ['fluids']]
};
for (const ch of HEART_CHALLENGES) {
  for (const seq of distract[ch.id]) {
    let s = { ...createHeart(), ...ch.setup };
    for (const a of seq) s = applyHeartAction(s, a);
    const d = derivedHeart(s);
    check(ch.id + ' distractor ' + seq.join('+') + ' fails', !ch.check(d, s));
  }
}
// exercise
let ex = applyHeartAction(createHeart(), 'exercise');
console.log('\nexercise', ex.hr, ex.contractility, ex.preload, ex.afterload, JSON.stringify(derivedHeart(ex)));
check('exercise MAP modest', derivedHeart(ex).map >= 100 && derivedHeart(ex).map <= 140);
// extremes sweep
let bad = 0;
for (const hr of [RANGES.hr[0], RANGES.hr[1]]) for (const c of [RANGES.contractility[0], RANGES.contractility[1]]) for (const p of [RANGES.preload[0], RANGES.preload[1]]) for (const a of [RANGES.afterload[0], RANGES.afterload[1]]) {
  const d = derivedHeart({ hr, contractility: c, preload: p, afterload: a });
  if (!(d.sbp > d.dbp && d.dbp >= 20 && d.dbp <= d.sbp - 10 && d.map >= 20 && d.map <= 200 && d.sbp <= 260)) { bad++; console.log('bad extreme', hr, c, p, a, JSON.stringify(d)); }
}
check('all 16 slider extremes plausible', bad === 0);
console.log(fail ? '\nFAILURES: ' + fail : '\nALL HEART CHECKS PASSED');
process.exit(fail ? 1 : 0);
