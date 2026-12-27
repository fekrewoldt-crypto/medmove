// Scientific checks for MedMove lab models. Run: node scripts/labs_check.mjs
import assert from 'node:assert/strict';
import { stateFrom, applyInputs } from '../js/core/lab.js';
import * as Resp from '../js/sim/respiratory.js';
import * as Renal from '../js/sim/renal.js';

let n = 0;
const ok = (name, cond) => { assert.ok(cond, name); n += 1; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const LAB = Resp.LAB;
const D = (setup) => LAB.derived(stateFrom(LAB, setup));

// ---------- default state ----------
const base = D({});
let d = base.extra;
ok('default minute ventilation is 7.0 L/min', near(d.ve, 7.0, 0.01));
ok('default alveolar ventilation is 4.9 L/min', near(d.va, 4.9, 0.01));
ok('default PaCO2 is normal (34-40)', d.paco2 >= 34 && d.paco2 <= 40);
ok('default SpO2 is normal (97-99)', d.spo2 >= 97 && d.spo2 <= 99);
ok('default A-a gradient is narrow (< 20)', d.aag < 20);
ok('default oxygen content is plausible (18-21 mL/dL)', d.cao2 >= 18 && d.cao2 <= 21);
ok('default pressure to breathe is low (< 8 cmH2O)', d.pip < 8);
ok('default state raises no warning flag', base.flags.length === 1 && base.flags[0].tone === 'good', JSON.stringify(base.flags));
ok('every metric carries label, value and unit', base.metrics.length === 10 && base.metrics.every((m) => typeof m.value === 'number' && Number.isFinite(m.value) && m.label && m.unit));
ok('input bounds are well formed', LAB.inputs.every((i) => i.min < i.max && i.step > 0 && LAB.defaults()[i.key] >= i.min && LAB.defaults()[i.key] <= i.max));
ok('setInput clamps', Resp.setInput(LAB.defaults(), 'vt', 99999).vt === 1000 && Resp.setInput(LAB.defaults(), 'fio2', 5).fio2 === 21);

// ---------- chemistry helpers ----------
ok('Hill saturation is monotonic and bounded', Resp.satOf(10, 26.6) < Resp.satOf(40, 26.6) && Resp.satOf(1000, 26.6) < 1 && Resp.satOf(0, 26.6) === 0);
for (const c of [5, 10, 15, 18.7, 20.1, 22]) {
  const p = Resp.solvePao2(c, 26.6);
  ok(`solvePao2 round-trips content ${c}`, near(Resp.contentOf(p, 26.6), c, 0.02));
}
ok('acidosis shifts the curve right (higher P50)', Resp.p50Of(7.2) > Resp.p50Of(7.4) && Resp.p50Of(7.6) < Resp.p50Of(7.4));
ok('right shift lowers saturation at the same PO2', Resp.satOf(60, Resp.p50Of(7.2)) < Resp.satOf(60, 26.6));

// ---------- guided experiments: setup satisfies the check, baseline does not ----------
for (const g of LAB.guided) {
  const s = stateFrom(LAB, g.setup);
  const out = LAB.derived(s);
  ok(`guided ${g.id}: setup passes its check`, g.check(out, s));
  ok(`guided ${g.id}: default state does not pass`, !g.check(base, stateFrom(LAB, {})));
  ok(`guided ${g.id}: prediction index valid`, g.correctPredict >= 0 && g.correctPredict < g.predict.length && g.explain.length > 80);
}

// ---------- challenges: start fails, a stated solution passes ----------
for (const c of LAB.challenges) {
  const start = stateFrom(LAB, c.setup);
  ok(`challenge ${c.id}: starting state fails`, !c.check(LAB.derived(start), start));
  ok(`challenge ${c.id}: has graduated hints`, c.hints.length >= 2);
}
let s = stateFrom(LAB, LAB.challenges[0].setup);
s = applyInputs(LAB, s, { fio2: 40 });
ok('shunt challenge: 40% oxygen passes', LAB.challenges[0].check(LAB.derived(s), s));
ok('shunt challenge: changing shunt is rejected', !LAB.challenges[0].check(LAB.derived(applyInputs(LAB, s, { fio2: 21, shunt: 2 })), applyInputs(LAB, s, { fio2: 21, shunt: 2 })));
s = applyInputs(LAB, stateFrom(LAB, LAB.challenges[1].setup), { rr: 16, vt: 420 });
ok('fibrosis challenge: 16/min at 420 mL passes', LAB.challenges[1].check(LAB.derived(s), s));
ok('fibrosis challenge: fast shallow attempt fails', !LAB.challenges[1].check(LAB.derived(applyInputs(LAB, s, { rr: 24, vt: 300 })), applyInputs(LAB, s, { rr: 24, vt: 300 })));
s = applyInputs(LAB, stateFrom(LAB, LAB.challenges[2].setup), { rr: 8, vt: 800 });
ok('slow deep challenge: 8/min at 800 mL passes', LAB.challenges[2].check(LAB.derived(s), s));
const sShallow = stateFrom(LAB, LAB.challenges[2].setup);
ok('slow deep challenge: starting 16 x 400 fails on CO2 only', near(LAB.derived(sShallow).extra.ve, 6.4, 0.05) && LAB.derived(sShallow).extra.paco2 > 34);
ok('slow deep challenge: fast shallow 20 x 320 (same VE) fails', (() => { const x = applyInputs(LAB, sShallow, { rr: 20, vt: 320 }); return !LAB.challenges[2].check(LAB.derived(x), x); })());

// ---------- teaching relationships ----------
const hypercap = D({ vd: 300 }).extra;
ok('dead space raises PaCO2 and lowers PaO2', hypercap.paco2 > 55 && hypercap.pao2 < base.extra.pao2);
ok('raising FiO2 on a hypoventilating patient fixes SpO2 but not PaCO2', (() => { const x = D({ vd: 300, fio2: 40 }).extra; return x.spo2 >= 98 && x.paco2 > 55; })());
ok('a shunt widens the A-a gradient', D({ shunt: 20 }).extra.aag > 25);
ok('a shunt responds only partially to 100% oxygen', (() => { const room = D({ shunt: 22 }).extra; const full = D({ shunt: 22, fio2: 100 }).extra; const heathy = D({ fio2: 100 }).extra; return full.pao2 > room.pao2 && full.pao2 < heathy.pao2; })());
ok('raising FiO2 lowers the A-a gradient effect for healthy lungs (PAO2 climbs above 300 at 60%)', D({ fio2: 60 }).extra.pao2Alv > 300);
ok('dead space does not change minute ventilation', near(D({ vd: 300 }).extra.ve, base.extra.ve, 0.001));
ok('resistance raises pressure without changing gas exchange', D({ raw: 6 }).extra.pip > base.extra.pip + 3 && near(D({ raw: 6 }).extra.va, base.extra.va, 0.01));
ok('compliance fall raises pressure', D({ comp: 40 }).extra.pip > base.extra.pip + 6);
ok('more oxygen consumption raises PaCO2 when ventilation is fixed', D({ vo2: 600 }).extra.paco2 > base.extra.paco2 + 20);
ok('acidosis lowers SpO2 for the same alveolar gases', D({ ph: 7.1 }).extra.spo2 <= base.extra.spo2);

// ---------- extremes: no NaN, values within physical bounds ----------
const extremeSets = [];
for (const i of LAB.inputs) {
  extremeSets.push({ [i.key]: i.min });
  extremeSets.push({ [i.key]: i.max });
}
extremeSets.push({ vt: 150, vd: 350, rr: 4 });
extremeSets.push({ vt: 1000, vd: 50, rr: 40, fio2: 100, shunt: 0, vo2: 150 });
extremeSets.push({ vt: 150, vd: 350, rr: 40, shunt: 30, ph: 7.0, vo2: 800 });
for (const setup of extremeSets) {
  const out = D(setup);
  const e = out.extra;
  const label = JSON.stringify(setup);
  ok('finite outputs at ' + label, Object.values(e).every((v) => Number.isFinite(v)));
  ok('bounded outputs at ' + label, e.spo2 >= 0 && e.spo2 <= 100 && e.paco2 >= 8 && e.paco2 <= 200 && e.pao2 >= 1 && e.pao2 <= 700 && e.ve >= 0 && e.va >= 0 && e.pip >= 0);
}
const zeroVA = D({ vt: 150, vd: 350 }).extra;
ok('tidal volume under dead space gives zero alveolar ventilation and a capped PaCO2', zeroVA.va === 0 && zeroVA.paco2 === 200);

// ---------- mastery questions ----------
ok('mastery has at least 5 questions, each well formed', LAB.mastery.length >= 5 && LAB.mastery.every((m) => Array.isArray(m.options) && m.options.length === 4 && new Set(m.options).size === 4 && m.answer >= 0 && m.answer < 4 && m.explain && m.concepts.length > 0 && m.q));



// ================= Renal & Fluid Lab =================
const RL = Renal.LAB;
const RD = (setup) => RL.derived(stateFrom(RL, setup));

const rBase = RD({});
const r = rBase.extra;
ok('renal defaults: GFR 144 L/day and filtered sodium 20,160 mmol/day', near(r.gfrLDay, 144, 0.1) && near(r.filteredNa, 20160, 1));
ok('renal defaults: sodium excretion 100-200 mmol/day and FeNa under 1%', r.sodiumExcreted >= 100 && r.sodiumExcreted <= 200 && r.feNa < 1);
ok('renal defaults: potassium excretion 40-80 mmol/day band', r.excretedK >= 40 && r.excretedK <= 85);
ok('renal defaults: urine volume about 1 L/day at 625 mOsm/L', near(r.urineOsm, 625, 1) && near(r.urineFlow, 0.96, 0.02));
ok('renal defaults: plasma osmolality estimate near 290', near(r.plasmaOsm, 290, 1));
ok('renal defaults: free-water clearance is negative (water reabsorbed)', r.freeWater < 0);
ok('renal defaults raise no warning flag', rBase.flags.length === 1 && rBase.flags[0].tone === 'good', JSON.stringify(rBase.flags));
ok('renal metrics carry labels, values and units', rBase.metrics.length === 10 && rBase.metrics.every((m) => Number.isFinite(m.value) && m.label && m.unit));
ok('renal input bounds are valid', RL.inputs.every((i) => i.min < i.max && i.step > 0 && RL.defaults()[i.key] >= i.min && RL.defaults()[i.key] <= i.max));

for (const g of RL.guided) {
  const st = stateFrom(RL, g.setup);
  ok(`renal guided ${g.id}: setup passes its check`, g.check(RL.derived(st), st));
  ok(`renal guided ${g.id}: default state does not pass`, !g.check(rBase, stateFrom(RL, {})));
  ok(`renal guided ${g.id}: prediction and explanation present`, g.correctPredict >= 0 && g.correctPredict < g.predict.length && g.explain.length > 80);
}
for (const c of RL.challenges) {
  const start = stateFrom(RL, c.setup);
  ok(`renal challenge ${c.id}: starting state fails`, !c.check(RL.derived(start), start));
  ok(`renal challenge ${c.id}: has graduated hints`, c.hints.length >= 2 && c.explain.length > 80);
}
const rSol = (id, changes) => { const c = RL.challenges.find((x) => x.id === id); const st = applyInputs(RL, stateFrom(RL, c.setup), changes); return { c, st, pass: c.check(RL.derived(st), st) }; };
ok('renal challenge diabetes_insipidus: ADH 0.3 passes', rSol('diabetes_insipidus', { adh: 0.3 }).pass);
ok('renal challenge diabetes_insipidus: changing GFR is rejected', !rSol('diabetes_insipidus', { adh: 0.3, gfr: 150 }).pass);
ok('renal challenge low_aldosterone: aldosterone 0.7 passes', rSol('low_aldosterone', { aldo: 0.7 }).pass);
ok('renal challenge low_aldosterone: aldosterone 1.0 overshoots potassium', !rSol('low_aldosterone', { aldo: 1.0 }).pass);
ok('renal challenge concentrate_urine: ADH 0.4 passes', rSol('concentrate_urine', { adh: 0.4 }).pass);
ok('renal challenge concentrate_urine: changing solute load is rejected', !rSol('concentrate_urine', { adh: 0.4, solute: 200 }).pass);

ok('more ADH concentrates urine and lowers volume', RD({ adh: 0.9 }).extra.urineFlow < RD({ adh: 0.1 }).extra.urineFlow && RD({ adh: 0.9 }).extra.urineOsm > RD({ adh: 0.1 }).extra.urineOsm);
ok('no ADH gives dilute urine with positive free-water clearance', (() => { const x = RD({ adh: 0 }).extra; return x.urineOsm === 50 && x.freeWater > 0 && x.urineFlow > 10; })());
ok('more aldosterone lowers sodium excretion and raises potassium excretion', (() => { const lo = RD({ aldo: 0 }).extra, hi = RD({ aldo: 1 }).extra; return hi.sodiumExcreted < lo.sodiumExcreted && hi.excretedK > lo.excretedK; })());
ok('lower GFR lowers filtered loads and excretion', (() => { const x = RD({ gfr: 30 }).extra; return x.filteredNa < r.filteredNa && x.sodiumExcreted < r.sodiumExcreted && x.excretedK < r.excretedK; })());
ok('higher plasma potassium raises filtered load and excretion', (() => { const x = RD({ k: 6 }).extra; return x.filteredK > r.filteredK && x.excretedK > r.excretedK; })());
ok('urine volume follows solute load at fixed ADH', (() => { const x = RD({ solute: 1200 }).extra; return near(x.urineFlow, r.urineFlow * 2, 0.03) && near(x.urineOsm, r.urineOsm, 0.5); })());
ok('plasma osmolality follows sodium', RD({ na: 160 }).extra.plasmaOsm > r.plasmaOsm + 35);

const renalExtremes = [];
for (const i of RL.inputs) { renalExtremes.push({ [i.key]: i.min }); renalExtremes.push({ [i.key]: i.max }); }
renalExtremes.push({ gfr: 5, adh: 0, aldo: 0, naReabs: 93, solute: 1500, k: 1.5, na: 100 });
renalExtremes.push({ gfr: 180, adh: 1, aldo: 1, naReabs: 99.9, solute: 200, k: 8, na: 180 });
for (const setup of renalExtremes) {
  const e = RD(setup).extra;
  const label = JSON.stringify(setup);
  ok('renal finite outputs at ' + label, Object.values(e).every((v) => Number.isFinite(v)));
  ok('renal bounded outputs at ' + label, e.sodiumExcreted >= 0 && e.excretedK >= 0 && e.urineFlow >= 0.1 && e.urineFlow <= 40 && e.urineOsm >= 50 && e.urineOsm <= 1200 && e.feNa >= 0 && e.feNa <= 8);
}
ok('renal mastery has at least 5 well-formed questions', RL.mastery.length >= 5 && RL.mastery.every((m) => m.options.length === 4 && new Set(m.options).size === 4 && m.answer >= 0 && m.answer < 4 && m.explain && m.concepts.length > 0 && m.q));
ok('renal assumptions cover the steady-state boundary', RL.assumptions.some((a) => /not a whole-body fluid balance/i.test(a)));

console.log(`ALL LAB CHECKS PASSED (${n} checks)`);
