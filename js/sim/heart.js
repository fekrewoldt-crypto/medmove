// Heart Lab - interactive cardiovascular physiology model for experiments.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const RANGES = {
  hr: [35, 190],
  contractility: [0.25, 2.2],
  preload: [0.25, 1.7],
  afterload: [0.45, 1.9]
};

export function createHeart() {
  return { hr: 75, contractility: 1, preload: 1, afterload: 1, lastAction: 'Baseline healthy adult', actionsLog: [] };
}

export function derivedHeart(s) {
  const sv = clamp(80 * s.contractility * s.preload * (1 - 0.22 * (s.afterload - 1)), 10, 200);
  const co = (s.hr * sv) / 1000;
  const svr = 1300 * s.afterload;
  let map = (co * svr) / 80;
  // Display guards: the model has no baroreflex, so clamp implausible tails.
  if (map < 20) map = 20;
  if (map > 200) map = 200;
  const pp = (0.45 * sv) / (0.5 + 0.5 * s.afterload);
  let sbp = map + pp / 2;
  let dbp = Math.max(20, map - pp / 2);
  if (sbp > 260) sbp = 260;
  if (dbp > sbp - 12) dbp = Math.max(20, sbp - 12);
  if (sbp < dbp + 12) sbp = Math.min(260, dbp + 12);
  return {
    sv: Math.round(sv),
    co: Math.round(co * 10) / 10,
    map: Math.round(map),
    sbp: Math.round(sbp),
    dbp: Math.round(dbp),
    svr: Math.round(svr)
  };
}

export const HEART_ACTIONS = [
  { id: 'adrenaline', label: 'Adrenaline infusion', tag: 'β1 + β2 + α1', desc: 'Raises heart rate, contractility, and vascular tone.', delta: { hr: 25, contractility: 0.35, afterload: 0.18 } },
  { id: 'dobutamine', label: 'Dobutamine', tag: 'β1', desc: 'Strong inotrope: more force, little rate change.', delta: { hr: 12, contractility: 0.45, afterload: -0.12 } },
  { id: 'atropine', label: 'Atropine', tag: 'Antimuscarinic', desc: 'Blocks vagal tone: heart rate rises.', delta: { hr: 35 } },
  { id: 'adenosine', label: 'Adenosine 6 mg IV', tag: 'AV node block', desc: 'Rapid IV push. Slows conduction through the AV node and breaks SVT.', delta: { hr: -55 } },
  { id: 'noradrenaline', label: 'Noradrenaline infusion', tag: 'α1 + mild β1', desc: 'Strong vasoconstriction: raises afterload, contracts vessels.', delta: { afterload: 0.5, contractility: 0.15, hr: 5 } },
  { id: 'propranolol', label: 'Propranolol', tag: 'β-blocker', desc: 'Slows the heart and weakens contraction.', delta: { hr: -25, contractility: -0.30 } },
  { id: 'nitroglycerin', label: 'Nitroglycerin', tag: 'Venodilator', desc: 'Drops afterload, less work for the left ventricle.', delta: { afterload: -0.45, preload: -0.08 } },
  { id: 'fluids', label: 'IV fluid bolus', tag: 'Volume', desc: 'Raises preload: more stretch, more stroke volume (Frank-Starling).', delta: { preload: 0.2 } },
  { id: 'bleed', label: 'Blood loss', tag: 'Hypovolaemia', desc: 'Drops preload: less filling, lower stroke volume.', delta: { preload: -0.2 } },
  { id: 'exercise', label: 'Exercise', tag: 'Sympathetic surge', desc: 'Raises rate and contractility. Muscle vasodilation drops afterload and venous return rises.', delta: { hr: 55, contractility: 0.25, preload: 0.10, afterload: -0.55 } }
];

export function applyHeartAction(state, id, deltasOverride) {
  const s = structuredClone(state);
  if (id === 'reset') return createHeart();
  const act = HEART_ACTIONS.find((a) => a.id === id);
  const delta = deltasOverride || (act && act.delta);
  if (!delta) return s;
  for (const key of Object.keys(delta)) {
    if (RANGES[key]) s[key] = clamp(s[key] + delta[key], RANGES[key][0], RANGES[key][1]);
  }
  s.hr = Math.round(s.hr * 10) / 10;
  s.contractility = Math.round(s.contractility * 100) / 100;
  s.preload = Math.round(s.preload * 100) / 100;
  s.afterload = Math.round(s.afterload * 100) / 100;
  s.lastAction = act ? act.label : 'Manual change';
  s.actionsLog = [...(s.actionsLog || []), { id, label: s.lastAction, at: Date.now() }].slice(-6);
  return s;
}

export function setHeartParam(state, key, value) {
  const s = structuredClone(state);
  const r = RANGES[key];
  if (!r) return s;
  s[key] = clamp(Number(value), r[0], r[1]);
  s.lastAction = 'Manual adjustment of ' + key;
  return s;
}

export const HEART_CHALLENGES = [
  {
    id: 'shock',
    title: 'Bleeding patient',
    goalText: 'Restore MAP to 65 mmHg or more, cardiac output to 5.0 L/min or more, and refill the tank (preload 0.55 or more).',
    setup: { hr: 125, contractility: 1.05, preload: 0.25, afterload: 1.15, lastAction: 'Blood loss: compensatory tachycardia', actionsLog: [] },
    check: (d, s) => d.map >= 65 && d.co >= 5.0 && s.preload >= 0.55,
    hint: 'The tank is empty. Fill it before you squeeze it: pressure without flow is not resuscitation.'
  },
  {
    id: 'racing',
    title: 'Racing heart (SVT)',
    goalText: 'Bring heart rate to 100 bpm or less while keeping cardiac output at 5.0 L/min or more and MAP at 65 mmHg or more.',
    setup: { hr: 150, contractility: 0.95, preload: 0.55, afterload: 0.85, lastAction: 'Supraventricular tachycardia', actionsLog: [] },
    check: (d, s) => s.hr <= 100 && d.co >= 5.0 && d.map >= 65,
    hint: 'Slow the rate at the AV node, then think about filling. A beta-blocker slows the heart but also weakens it.'
  },
  {
    id: 'failing',
    title: 'Failing heart',
    goalText: 'Raise cardiac output to 5.0 L/min or more and keep MAP between 65 and 100 mmHg.',
    setup: { hr: 55, contractility: 0.4, preload: 1.2, afterload: 1.4, lastAction: 'Severe systolic heart failure', actionsLog: [] },
    check: (d) => d.co >= 5.0 && d.map >= 65 && d.map <= 100,
    hint: 'The pump needs more force and less resistance. Too much squeeze alone drives the pressure too high.'
  },
  {
    id: 'septic',
    title: 'Septic shock',
    goalText: 'Restore MAP to 65 mmHg or more and cardiac output to 7.0 L/min or more while keeping heart rate 130 bpm or less.',
    setup: { hr: 120, contractility: 0.75, preload: 0.70, afterload: 0.45, lastAction: 'Septic shock: vasodilation and hypovolaemia', actionsLog: [] },
    check: (d, s) => d.map >= 65 && d.co >= 7.0 && s.hr <= 130,
    hint: 'Vessels are too wide and the tank is low. Fill the tank and squeeze the vessels. A beta agonist will race the heart.'
  }
];
