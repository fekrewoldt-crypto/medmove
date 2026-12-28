// Renal & Fluid Lab: a steady-state teaching model of filtered loads, tubular handling, ADH and aldosterone.
// Adapted for MedMove's lab contract from the lab simulation handoff package (js/sim/labs/renal.js), with a wider
// aldosterone effect on sodium reabsorption and a plasma-potassium effect on potassium secretion so the experiments show.
// Units: GFR mL/min or L/day, sodium/potassium mmol/L and mmol/day, osmolality mOsm/L or mOsm/kg, volume L/day.
import { clamp, round } from '../core/lab.js';
import { vizPalette, FONT, DISPLAY, fract, clamp01, rand01, mixHex, roundRect, sampleSmooth, buildPath, tracePolyline, easeOut } from '../core/viz.js';

const GLUCOSE_MGDL = 90;   // fixed in the plasma osmolality estimate
const BUN_MGDL = 14;       // fixed
const K_REABSORPTION = 0.9; // fixed proximal potassium reabsorption fraction

export const INPUTS = [
  { key: 'gfr', label: 'GFR', min: 5, max: 180, step: 5, unit: 'mL/min', hint: 'Glomerular filtration rate. Filtered load = GFR x plasma concentration.' },
  { key: 'adh', label: 'ADH activity', min: 0, max: 1, step: 0.1, unit: '', hint: '0 = no ADH (large dilute urine), 1 = maximal ADH (small concentrated urine).' },
  { key: 'aldo', label: 'Aldosterone activity', min: 0, max: 1, step: 0.1, unit: '', hint: 'Raises sodium reabsorption and potassium secretion in the distal nephron.' },
  { key: 'naReabs', label: 'Baseline sodium reabsorption', min: 93, max: 99.9, step: 0.1, unit: '%', hint: 'Fraction of filtered sodium reabsorbed before the aldosterone effect.' },
  { key: 'solute', label: 'Daily solute load to excrete', min: 200, max: 1500, step: 25, unit: 'mOsm/day', hint: 'Osmoles the kidneys must excrete each day. Urine volume = solute load / urine osmolality.' },
  { key: 'k', label: 'Plasma potassium', min: 1.5, max: 8, step: 0.1, unit: 'mmol/L', hint: 'Treated as a fixed input in this model, not predicted.' },
  { key: 'na', label: 'Plasma sodium', min: 100, max: 180, step: 1, unit: 'mmol/L', hint: 'Treated as a fixed input in this model, not predicted.' }
];

export function defaults() {
  return { gfr: 100, adh: 0.5, aldo: 0.5, naReabs: 99.5, solute: 600, k: 4, na: 140 };
}

export function setInput(state, key, value) {
  const def = INPUTS.find((i) => i.key === key);
  const next = structuredClone(state);
  if (!def) return next;
  const v = Number(value);
  if (Number.isFinite(v)) next[key] = clamp(v, def.min, def.max);
  return next;
}

export function derived(s) {
  const gfrLDay = s.gfr * 1.44;                                           // mL/min x 1.44 = L/day
  const filteredNa = gfrLDay * s.na;                                      // mmol/day
  const naReabsEff = clamp(s.naReabs / 100 + (s.aldo - 0.5) * 0.02, 0.93, 0.999);
  const sodiumExcreted = filteredNa * (1 - naReabsEff);
  const feNa = (1 - naReabsEff) * 100;                                    // %

  const filteredK = gfrLDay * s.k;
  const kReabsorbed = filteredK * K_REABSORPTION;
  const aldoSecretion = (5 + 40 * s.aldo) * (0.6 + 0.1 * s.k);           // distal potassium secretion, mmol/day
  const excretedK = Math.max(0, filteredK - kReabsorbed + aldoSecretion);

  const urineOsm = 50 + 1150 * s.adh;                                     // linear teaching map, 50..1200 mOsm/L
  const urineFlow = s.solute / urineOsm;                                  // L/day
  const plasmaOsm = 2 * s.na + GLUCOSE_MGDL / 18 + BUN_MGDL / 2.8;       // mOsm/kg estimate
  const osmClear = (urineOsm * urineFlow) / plasmaOsm;                    // L/day
  const freeWater = urineFlow - osmClear;                                 // L/day; negative = water reabsorbed

  const x = {
    gfrLDay: round(gfrLDay, 1), filteredNa: round(filteredNa, 0), sodiumExcreted: round(sodiumExcreted, 1), feNa: round(feNa, 2),
    naReabsEff: round(naReabsEff * 100, 1), filteredK: round(filteredK, 0), kReabsorbed: round(kReabsorbed, 0),
    aldoSecretion: round(aldoSecretion, 1), excretedK: round(excretedK, 1),
    urineOsm: round(urineOsm, 0), urineFlow: round(urineFlow, 2), plasmaOsm: round(plasmaOsm, 0),
    osmClear: round(osmClear, 2), freeWater: round(freeWater, 2)
  };

  const metrics = [
    { key: 'filteredNa', label: 'Filtered sodium load', value: x.filteredNa, unit: 'mmol/day' },
    { key: 'sodiumExcreted', label: 'Sodium excreted', value: x.sodiumExcreted, unit: 'mmol/day' },
    { key: 'feNa', label: 'Fractional excretion of sodium', value: x.feNa, unit: '%' },
    { key: 'filteredK', label: 'Filtered potassium load', value: x.filteredK, unit: 'mmol/day' },
    { key: 'excretedK', label: 'Potassium excreted', value: x.excretedK, unit: 'mmol/day' },
    { key: 'urineOsm', label: 'Urine osmolality', value: x.urineOsm, unit: 'mOsm/L' },
    { key: 'urineFlow', label: 'Urine volume', value: x.urineFlow, unit: 'L/day' },
    { key: 'freeWater', label: 'Free-water clearance', value: x.freeWater, unit: 'L/day' },
    { key: 'plasmaOsm', label: 'Plasma osmolality (estimate)', value: x.plasmaOsm, unit: 'mOsm/kg' },
    { key: 'gfrLDay', label: 'GFR', value: x.gfrLDay, unit: 'L/day' }
  ];

  const flags = [];
  if (x.urineFlow > 10) flags.push({ tone: 'danger', text: `Extreme urine volume (${x.urineFlow} L/day): almost no ADH effect, as in untreated diabetes insipidus.` });
  else if (x.urineFlow > 3) flags.push({ tone: 'warn', text: `Large urine volume (${x.urineFlow} L/day) with dilute urine (${x.urineOsm} mOsm/L).` });
  else if (x.urineFlow < 0.6) flags.push({ tone: 'warn', text: `Small urine volume (${x.urineFlow} L/day) with concentrated urine (${x.urineOsm} mOsm/L).` });
  if (x.k > 5.5) flags.push({ tone: 'warn', text: `High plasma potassium (${s.k} mmol/L): more is filtered and more is secreted, but excretion may still lag behind the load.` });
  else if (s.k < 3.0) flags.push({ tone: 'warn', text: `Low plasma potassium (${s.k} mmol/L): the filtered load is small and the kidneys conserve potassium.` });
  if (s.na < 130) flags.push({ tone: 'warn', text: `Low plasma sodium (${s.na} mmol/L) is an input here. This model does not predict how sodium changes over time.` });
  else if (s.na > 150) flags.push({ tone: 'warn', text: `High plasma sodium (${s.na} mmol/L) is an input here. This model does not predict how sodium changes over time.` });
  if (s.gfr < 30) flags.push({ tone: 'warn', text: `Very low GFR (${s.gfr} mL/min): filtered loads fall, so excretion of sodium and potassium falls too.` });
  if (x.feNa < 0.5 && !flags.length) flags.push({ tone: 'warn', text: `Fractional excretion of sodium is very low (${x.feNa}%): the tubules are conserving sodium strongly.` });
  if (!flags.length) flags.push({ tone: 'good', text: 'Sodium, potassium and water handling look close to a healthy steady state for this model.' });

  return { metrics, flags, extra: x };
}

export const KEY_METRICS = ['sodiumExcreted', 'excretedK', 'urineOsm', 'urineFlow', 'freeWater', 'feNa'];

export const GUIDED = [
  {
    id: 'adh_high', title: 'ADH rises', concepts: ['adh_water_balance'],
    question: 'ADH activity rises from 0.5 to 0.9 while the daily solute load stays at 600 mOsm/day. What do you predict?',
    setup: { adh: 0.9 },
    predict: ['Urine becomes more concentrated and the volume falls', 'Urine becomes more dilute and the volume rises', 'Urine osmolality is unchanged because the solute load is the same'],
    correctPredict: 0,
    check: (d) => d.extra.urineOsm > 1000 && d.extra.urineFlow < 0.7,
    explain: 'In this model urine osmolality = 50 + 1150 x ADH, so ADH 0.9 gives 1085 mOsm/L. The same 600 mOsm of solute needs only 600 / 1085 = 0.55 L of water to carry it out. ADH inserts water channels in the collecting duct, so water is reabsorbed and the urine becomes small and concentrated.'
  },
  {
    id: 'adh_low', title: 'ADH falls (diabetes insipidus pattern)', concepts: ['adh_water_balance'],
    question: 'ADH activity falls from 0.5 to 0.1. What do you predict?',
    setup: { adh: 0.1 },
    predict: ['Urine is dilute and large in volume, with a positive free-water clearance', 'Urine is concentrated and small in volume', 'Nothing changes while the solute load stays the same'],
    correctPredict: 0,
    check: (d) => d.extra.urineOsm < 250 && d.extra.urineFlow > 3 && d.extra.freeWater > 0.5,
    explain: 'At ADH 0.1 the collecting duct is nearly water-impermeable, so urine osmolality drops toward 165 mOsm/L and 600 mOsm/day of solute is carried out in about 3.6 L of water. Free-water clearance (urine flow minus osmolar clearance) becomes positive: the kidney is losing free water. Without drinking, this leads to high plasma sodium and dehydration. In this model the plasma sodium is an input, not a result.'
  },
  {
    id: 'aldo_high', title: 'Aldosterone rises', concepts: ['aldosterone_sodium', 'potassium_homeostasis'],
    question: 'Aldosterone activity rises from 0.5 to 1.0 with GFR, ADH and plasma electrolytes unchanged. What do you predict?',
    setup: { aldo: 1.0 },
    predict: ['Sodium excretion falls and potassium excretion rises', 'Sodium excretion rises and potassium excretion falls', 'Neither excretion changes'],
    correctPredict: 0,
    check: (d) => d.extra.sodiumExcreted < 40 && d.extra.excretedK > 95,
    explain: 'Aldosterone raises sodium reabsorption in the distal nephron, so fractional excretion of sodium falls and sodium excretion drops from about 101 to 20 mmol/day. At the same time it raises potassium secretion, lifting potassium excretion from about 83 to 103 mmol/day. The two effects move in opposite directions and both matter clinically.'
  },
  {
    id: 'gfr_low', title: 'GFR falls (acute kidney injury pattern)', concepts: ['glomerular_filtration'],
    question: 'GFR falls from 100 to 30 mL/min with plasma sodium, potassium and hormones unchanged. What do you predict?',
    setup: { gfr: 30 },
    predict: ['Filtered loads fall, so sodium and potassium excretion fall', 'Filtered loads rise because blood is filtered less', 'Only plasma sodium changes'],
    correctPredict: 0,
    check: (d) => d.extra.filteredNa < 7000 && d.extra.sodiumExcreted < 40 && d.extra.excretedK < 55,
    explain: 'GFR in L/day = GFR x 1.44, so 30 mL/min is 43.2 L/day. Filtered sodium falls from about 20,160 to 6,048 mmol/day and filtered potassium from 576 to 173 mmol/day, so less is excreted. Notice that urine volume is unchanged in this model, because volume is set by solute load and ADH. In real acute kidney injury the solute load excreted usually falls as well.'
  },
  {
    id: 'k_load', title: 'Potassium load rises', concepts: ['potassium_homeostasis'],
    question: 'Plasma potassium rises from 4.0 to 6.0 mmol/L with GFR and hormones unchanged. What happens to potassium handling?',
    setup: { k: 6.0 },
    predict: ['The filtered potassium load rises and the kidneys excrete more potassium', 'Potassium excretion falls', 'Potassium handling does not change'],
    correctPredict: 0,
    check: (d) => d.extra.filteredK > 800 && d.extra.excretedK > 105,
    explain: 'Filtered load = GFR x plasma potassium, so 6.0 mmol/L filters about 864 mmol/day instead of 576. After fixed reabsorption of 90%, secretion also rises because distal potassium secretion rises with plasma potassium in this model. Excretion climbs from about 83 to 116 mmol/day. When GFR is very low, raising the filtered load does not translate into enough excretion, which is why hyperkalaemia is dangerous in kidney failure.'
  },
  {
    id: 'solute_load', title: 'Solute load doubles', concepts: ['adh_water_balance'],
    question: 'Daily solute load doubles from 600 to 1200 mOsm/day while ADH stays at 0.5. What do you predict?',
    setup: { solute: 1200 },
    predict: ['Urine volume rises while urine osmolality stays the same', 'Urine osmolality rises', 'Nothing changes'],
    correctPredict: 0,
    check: (d) => d.extra.urineFlow > 1.8 && Math.abs(d.extra.urineOsm - 625) < 1,
    explain: 'Urine osmolality is set by ADH (50 + 1150 x 0.5 = 625 mOsm/L) and does not change here. To carry twice the solute at the same concentration, the kidneys need twice the water: urine volume rises from about 0.96 to 1.92 L/day. If water is not replaced, the body responds by raising ADH, which is what the next experiment explores.'
  }
];

export const CHALLENGES = [
  {
    id: 'diabetes_insipidus', title: 'The patient who cannot stop passing urine', concepts: ['adh_water_balance'],
    brief: 'A patient has ADH activity of 0.1 and passes about 3.6 L of dilute urine a day. Bring urine volume to 2.0 L/day or less and urine osmolality to 300 mOsm/L or more. You may change ADH activity only. Leave GFR, aldosterone, sodium handling, plasma electrolytes and solute load where they are.',
    setup: { gfr: 100, adh: 0.1, aldo: 0.5, naReabs: 99.5, solute: 600, k: 4, na: 140 },
    check: (d, s) => d.extra.urineFlow <= 2.0 && d.extra.urineOsm >= 300 && s.gfr === 100 && s.aldo === 0.5 && s.solute === 600 && s.k === 4 && s.na === 140 && s.naReabs === 99.5,
    hints: [
      'Urine osmolality in this model rises linearly with ADH: 50 + 1150 x ADH.',
      'At 600 mOsm/day of solute, a urine osmolality of 300 mOsm/L gives a volume of 600 / 300 = 2.0 L/day.',
      'Set ADH activity to about 0.3 (any value from 0.3 upward works; higher also achieves the goal).'
    ],
    explain: 'Urine osmolality = 50 + 1150 x ADH. Raising ADH from 0.1 to 0.3 raises osmolality from 165 to 395 mOsm/L, so 600 mOsm/day needs only 600 / 395 = 1.52 L/day. In real diabetes insipidus the missing hormone is replaced (desmopressin) and the urine concentrates; this model only shows the direction.'
  },
  {
    id: 'low_aldosterone', title: 'Too little aldosterone', concepts: ['aldosterone_sodium', 'potassium_homeostasis'],
    brief: 'A patient has aldosterone activity of 0.1. Bring sodium excretion below 60 mmol/day while keeping potassium excretion between 60 and 95 mmol/day. Change aldosterone activity only; leave GFR, ADH, plasma sodium, plasma potassium and baseline sodium reabsorption unchanged.',
    setup: { gfr: 100, adh: 0.5, aldo: 0.1, naReabs: 99.5, solute: 600, k: 4, na: 140 },
    check: (d, s) => d.extra.sodiumExcreted < 60 && d.extra.excretedK >= 60 && d.extra.excretedK <= 95 && s.gfr === 100 && s.adh === 0.5 && s.k === 4 && s.na === 140 && s.naReabs === 99.5,
    hints: [
      'Aldosterone raises both sodium reabsorption and potassium secretion. Raising it helps the sodium goal and threatens the potassium goal.',
      'Sodium excretion below 60 mmol/day needs about 0.6 or more. Potassium excretion passes 95 mmol/day at very high aldosterone.',
      'Try aldosterone around 0.7 (the window is roughly 0.6 to 0.8).'
    ],
    explain: 'At aldosterone 0.1, sodium reabsorption is low and about 262 mmol/day of sodium is lost, while potassium excretion is about 67 mmol/day. Around 0.7, sodium excretion falls to roughly 40 mmol/day and potassium excretion is near 90 mmol/day: inside both goals. The narrow window is the teaching point: aldosterone replacement in adrenal insufficiency has to be balanced between sodium loss and potassium.'
  },
  {
    id: 'concentrate_urine', title: 'Concentrating the urine', concepts: ['adh_water_balance'],
    brief: 'A patient on a high solute load (1500 mOsm/day) with low ADH (0.2) is passing about 5.4 L of urine a day. Bring urine volume to 3.0 L/day or less. Change ADH activity only; leave the solute load, GFR and everything else unchanged.',
    setup: { gfr: 100, adh: 0.2, aldo: 0.5, naReabs: 99.5, solute: 1500, k: 4, na: 140 },
    check: (d, s) => d.extra.urineFlow <= 3.0 && s.solute === 1500 && s.gfr === 100 && s.aldo === 0.5 && s.k === 4 && s.na === 140 && s.naReabs === 99.5,
    hints: [
      'At 1500 mOsm/day, a urine volume of 3.0 L/day means urine osmolality must be at least 1500 / 3 = 500 mOsm/L.',
      'Urine osmolality = 50 + 1150 x ADH in this model.',
      'ADH needs to be about 0.4 or more (500 - 50 = 450; 450 / 1150 is about 0.39).'
    ],
    explain: 'To excrete 1500 mOsm/day in 3 L or less, the urine must be at least 500 mOsm/L. That needs ADH of about 0.4 or more (50 + 1150 x 0.4 = 510 mOsm/L gives 2.94 L/day). The kidneys cannot concentrate above about 1200 mOsm/L in this model, so a very high solute load forces a large obligatory urine volume no matter how high ADH goes.'
  }
];

export const MASTERY = [
  { id: 'renal.m1', q: 'GFR is 120 mL/min and plasma sodium is 140 mmol/L. What is the filtered sodium load per day? (1 mL/min = 1.44 L/day)', options: ['24,192 mmol/day', '16,800 mmol/day', '201.6 mmol/day', '12,096 mmol/day'], answer: 0, concepts: ['glomerular_filtration'],
    explain: '120 x 1.44 = 172.8 L/day filtered. 172.8 L/day x 140 mmol/L = 24,192 mmol/day. 16,800 is the load at GFR 100; 201.6 is the filtered load per minute (mL) mixed into the units.' },
  { id: 'renal.m2', q: 'Which hormone increases sodium reabsorption and potassium secretion in the distal nephron?', options: ['Aldosterone', 'Antidiuretic hormone (ADH)', 'Erythropoietin', 'Parathyroid hormone'], answer: 0, concepts: ['aldosterone_sodium'],
    explain: 'Aldosterone acts on the distal nephron to increase sodium reabsorption and potassium secretion. ADH acts on water reabsorption in the collecting duct; erythropoietin stimulates red cell production.' },
  { id: 'renal.m3', q: 'Antidiuretic hormone (ADH) lowers urine volume mainly by:', options: ['Inserting water channels in the collecting duct so water is reabsorbed', 'Reabsorbing sodium in the proximal tubule', 'Secreting potassium in the loop of Henle', 'Increasing the glomerular filtration rate'], answer: 0, concepts: ['adh_water_balance'],
    explain: 'ADH makes the collecting duct permeable to water by inserting aquaporin channels. Water is reabsorbed down the medullary gradient, so the urine becomes concentrated and its volume falls. ADH does not meaningfully change GFR.' },
  { id: 'renal.m4', q: 'A patient passes 8 L of dilute urine a day. Which pattern fits this model best?', options: ['Low ADH activity', 'High ADH activity', 'High aldosterone activity', 'Very low GFR'], answer: 0, concepts: ['adh_water_balance'],
    explain: 'Large volumes of dilute urine mean little water is being reabsorbed in the collecting duct: low ADH activity, the pattern of diabetes insipidus. High ADH gives small concentrated urine. Aldosterone mainly moves sodium and potassium, and low GFR lowers filtered loads.' },
  { id: 'renal.m5', q: 'Which relationship describes renal excretion of a substance?', options: ['Excretion = filtration - reabsorption + secretion', 'Excretion = filtration + reabsorption - secretion', 'Excretion = reabsorption - filtration + secretion', 'Excretion = filtration x reabsorption'], answer: 0, concepts: ['glomerular_filtration'],
    explain: 'Everything filtered enters the tubule. What is reabsorbed returns to the blood, and what is secreted is added from the blood to the tubule. Excretion is what remains: filtration minus reabsorption plus secretion.' },
  { id: 'renal.m6', q: 'Plasma potassium rises from 4.0 to 6.0 mmol/L with GFR unchanged. What happens to potassium excretion in this model?', options: ['It rises, because more is filtered and more is secreted', 'It falls, because the kidneys hold on to potassium', 'It stays the same', 'It becomes zero'], answer: 0, concepts: ['potassium_homeostasis'],
    explain: 'Filtered potassium load = GFR x plasma potassium, so a higher plasma potassium filters more. Distal secretion also rises with plasma potassium in this model. In kidney failure the filtered load and secretion cannot rise enough, which is why hyperkalaemia is dangerous then.' }
];

export const ASSUMPTIONS = [
  'Steady-state teaching model: it shows filtered loads, reabsorption, secretion and urine concentration for the values you set. It is not a whole-body fluid balance and must not be used to predict how a patient\'s serum sodium or potassium will change.',
  'Plasma sodium and potassium are inputs. The model does not calculate them and does not include thirst, drinking or extrarenal losses.',
  'GFR in L/day = GFR (mL/min) x 1.44. Filtered load (mmol/day) = GFR (L/day) x plasma concentration (mmol/L). Excretion = filtration - reabsorption + secretion.',
  'Effective sodium reabsorption = baseline reabsorption + (aldosterone activity - 0.5) x 2 percentage points, clamped to 93-99.9%. This is a teaching estimate; the real aldosterone effect depends on flow and sodium delivery.',
  'Potassium: 90% of the filtered load is reabsorbed. Distal secretion = (5 + 40 x aldosterone) x (0.6 + 0.1 x plasma potassium) mmol/day. The plasma potassium term is a teaching addition so the experiment shows a response.',
  'Urine osmolality = 50 + 1150 x ADH activity (mOsm/L). Urine volume = daily solute load / urine osmolality. Free-water clearance = urine volume - osmolar clearance, where osmolar clearance = solute load / plasma osmolality.',
  'Plasma osmolality estimate = 2 x sodium + glucose/18 + BUN/2.8, with glucose fixed at 90 mg/dL and BUN fixed at 14 mg/dL.',
  'Typical adult values for comparison: urine volume 1-2 L/day, urine osmolality 500-800 mOsm/L, sodium excretion 100-200 mmol/day, potassium excretion 40-80 mmol/day, fractional excretion of sodium below 1%.'
];

// ---- animated nephron visual ----
// A schematic tubule from Bowman's capsule to the collecting duct. Sodium (amber), potassium (violet) and
// water (blue) particles are filtered at a rate set by GFR. Along the tubule they peel off into the
// peritubular capillary: most sodium in the proximal tubule (baseline reabsorption), more sodium and
// secreted potassium at the aldosterone site, and water along the whole tubule plus the collecting duct
// in proportion to ADH. What is left falls into the urine jar, at a rate and colour set by urine flow
// and osmolality. Everything is a pure function of the slider state and the clock t.
const TUBULE_RAW = [
  [118, 118], [170, 100], [222, 128], [274, 104], [326, 130], [378, 106],
  [430, 130], [482, 112], [528, 136], [548, 168], [548, 190]
];
const TUBULE_DENSE = sampleSmooth(TUBULE_RAW, 8);
const TUBULE_PATH = buildPath(TUBULE_DENSE);
const CAP_Y = 52;          // underside of the peritubular capillary at the top of the canvas
const Z1 = 0.13;           // proximal tubule reabsorption site
const Z2 = 0.44;           // distal tubule / aldosterone site
const Z3 = 0.84;           // collecting duct / ADH site

function tubuleStroke(ctx, width, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  tracePolyline(ctx, TUBULE_DENSE);
  ctx.stroke();
  ctx.restore();
}

function dot(ctx, px, py, r, color, alpha) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawStream(ctx, t, o) {
  const { n, salt, gate, color, exits, uStart = 0, D = 8, r = 2.7 } = o;
  for (let i = 0; i < n; i++) {
    if ((i + 0.5) / n > gate) continue;
    const rnd = rand01(i, salt);
    const u = uStart + (1 - uStart) * fract(t / D + i / n);
    let handled = false;
    for (const ex of exits) {
      if (rnd >= ex.frac) continue;
      if (u < ex.at) break;                          // still upstream: draw it in the tubule
      const q = clamp01((u - ex.at) / 0.16);
      if (q >= 1) { handled = true; break; }         // already merged back into the blood
      const src = TUBULE_PATH.at(ex.at);
      const py = src.y + (CAP_Y - src.y) * easeOut(q);
      dot(ctx, src.x, py, r, color, (1 - q) * 0.95);
      handled = true;
      break;
    }
    if (handled) continue;
    const pt = TUBULE_PATH.at(u);
    const fade = clamp01(Math.min((u - uStart) / 0.04, (1 - u) / 0.05));
    dot(ctx, pt.x, pt.y, r, color, fade * 0.95);
  }
}

export function drawNephron(ctx, w, h, s, d, t = 0) {
  const p = vizPalette();
  const x = d.extra;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'alphabetic';

  // peritubular capillary along the top
  roundRect(ctx, 44, 26, 520, 26, 13);
  ctx.globalAlpha = 0.4; ctx.fillStyle = p.coralSoft; ctx.fill();
  ctx.globalAlpha = 0.75; ctx.strokeStyle = p.coral; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.font = `600 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = p.coral;
  ctx.fillText('Back to blood', 50, 19);
  ctx.textAlign = 'right';
  ctx.fillStyle = p.text;
  ctx.fillText(`Urine ${x.urineFlow} L/day · ${x.urineOsm} mOsm/L`, w - 14, 19);

  // afferent arteriole with red cells
  roundRect(ctx, 2, 110, 52, 16, 8);
  ctx.globalAlpha = 0.55; ctx.fillStyle = p.coralSoft; ctx.fill();
  ctx.globalAlpha = 0.8; ctx.strokeStyle = p.coral; ctx.lineWidth = 1.3; ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const px = 8 + fract(t * 0.25 + i / 3) * 40;
    dot(ctx, px, 118, 2.6, p.coral, 0.85);
  }
  ctx.globalAlpha = 1;

  // Bowman's capsule and glomerular tuft
  const gx = 86, gy = 118;
  ctx.beginPath(); ctx.arc(gx, gy, 32, 0, Math.PI * 2);
  ctx.globalAlpha = 0.22; ctx.fillStyle = p.amberSoft; ctx.fill();
  ctx.globalAlpha = 0.9; ctx.strokeStyle = p.amber; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = p.coral; ctx.lineWidth = 2;
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + 0.4;
    ctx.beginPath(); ctx.arc(gx + Math.cos(a) * 10, gy + Math.sin(a) * 10, 9, 0, Math.PI * 2); ctx.stroke();
  }
  // link from the glomerulus back to the peritubular capillary
  ctx.strokeStyle = p.coral; ctx.globalAlpha = 0.4; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(gx, gy - 30); ctx.lineTo(gx, CAP_Y + 2); ctx.stroke();
  ctx.globalAlpha = 1;

  // the tubule: soft outline, then a lighter interior
  tubuleStroke(ctx, 21, p.axis, 0.65);
  tubuleStroke(ctx, 16, p.well, 1);

  // particle streams
  const naReabs = x.naReabsEff;                       // % reabsorbed (93-99.9)
  const f1Na = 0.55 + 0.35 * clamp01((naReabs - 93) / 6.9);
  const f2Na = Math.max(0, naReabs / 100 - f1Na);
  const gate = 0.1 + 0.9 * clamp01((s.gfr - 5) / 115);
  const adh = s.adh;
  drawStream(ctx, t, {
    n: 14, salt: 21, gate, color: p.blue, D: 8, r: 2.6,
    exits: [{ at: Z1, frac: 0.55 }, { at: Z2, frac: 0.55 + 0.2 * adh }, { at: Z3, frac: 0.55 + 0.8 * adh }]
  });
  drawStream(ctx, t, {
    n: 18, salt: 17, gate, color: p.amber, D: 8, r: 2.8,
    exits: [{ at: Z1, frac: f1Na }, { at: Z2, frac: f1Na + f2Na }]
  });
  drawStream(ctx, t, {
    n: 10, salt: 29, gate, color: p.violet, D: 8, r: 2.5,
    exits: [{ at: Z1, frac: 0.9 }]
  });
  const secGate = clamp01((x.aldoSecretion - 4) / 36);
  drawStream(ctx, t, {
    n: 6, salt: 31, gate: secGate, color: p.violet, D: 8, r: 2.5, uStart: 0.46, exits: []
  });

  // urine: colour follows osmolality (dilute pale straw to concentrated amber), flow sets speed and volume
  const urineColor = mixHex('#efe6b4', p.amber, clamp01((x.urineOsm - 80) / 1100));
  const endPt = TUBULE_PATH.at(1);
  const jarX = endPt.x - 28, jarY = 214, jarW = 56, jarH = 60;
  const flowGate = clamp01(0.25 + x.urineFlow / 5);
  const speed = 0.6 + Math.min(3.4, x.urineFlow * 0.45);
  for (let i = 0; i < 5; i++) {
    if ((i + 0.5) / 5 > flowGate) continue;
    const q = fract(t * speed + i / 5);
    const dy = endPt.y + 4 + q * (jarY - endPt.y - 6);
    ctx.globalAlpha = 0.9 * Math.sin(Math.PI * q);
    ctx.fillStyle = urineColor;
    ctx.beginPath();
    ctx.ellipse(endPt.x, dy, 2.6, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  roundRect(ctx, jarX, jarY, jarW, jarH, 10);
  ctx.fillStyle = p.glass; ctx.fill();
  ctx.strokeStyle = p.axis; ctx.lineWidth = 1.5; ctx.stroke();
  const lvl = clamp01(x.urineFlow / 5) * 0.82 + 0.06;
  const liqH = (jarH - 8) * lvl;
  const top = jarY + jarH - 4 - liqH + Math.sin(t * 2.4) * 1.2;
  roundRect(ctx, jarX + 4, top, jarW - 8, jarH - 4 - (top - jarY), 7);
  ctx.globalAlpha = 0.55; ctx.fillStyle = urineColor; ctx.fill();
  ctx.globalAlpha = 1;

  // labels and particle legend
  ctx.font = `600 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = p.muted;
  ctx.fillText('Glomerulus', gx, 164);
  ctx.fillText('Proximal tubule', 196, 168);
  ctx.fillStyle = p.amber;
  ctx.fillText('Aldosterone', 328, 168);
  ctx.fillStyle = p.blue;
  ctx.fillText('ADH', 500, 168);
  ctx.fillStyle = p.muted;
  ctx.font = `600 11px ${FONT}`;
  ctx.fillText('Urine', endPt.x, 292);

  ctx.textAlign = 'left';
  ctx.font = `600 11px ${FONT}`;
  let lx = 20;
  for (const [col, label] of [[p.amber, 'Sodium'], [p.violet, 'Potassium'], [p.blue, 'Water']]) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(lx + 4, 274, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.muted;
    ctx.fillText(label, lx + 12, 278);
    lx += 22 + ctx.measureText(label).width;
  }
}

export function nephronCaption(s, d) {
  const x = d.extra;
  return `Filtered sodium ${x.filteredNa} mmol/day; ${x.naReabsEff}% is reabsorbed and ${x.sodiumExcreted} mmol/day is excreted. Urine ${x.urineFlow} L/day at ${x.urineOsm} mOsm/L (free-water clearance ${x.freeWater} L/day).`;
}

export const LAB = {
  id: 'renal', title: 'Renal & Fluid Lab', system: 'renal', resourceId: 'lab:renal',
  inputs: INPUTS, defaults, setInput, derived,
  guided: GUIDED, challenges: CHALLENGES, mastery: MASTERY, assumptions: ASSUMPTIONS,
  keyMetrics: KEY_METRICS,
  canvases: [
    { id: 'labCanvas', title: 'Nephron: filter, reabsorb, excrete', draw: drawNephron, caption: nephronCaption, width: 640, height: 300, ariaLabel: 'Animated nephron showing filtration, reabsorption into the blood, aldosterone-driven potassium handling and urine output' }
  ]
};
