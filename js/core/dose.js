// Dose Doctor core: clinical calculations trainer. Eight templates generate endless clean variants
// (drip rates, infusion rates, insulin, paediatric paracetamol, fluid deficit, 4-2-1 maintenance,
// paediatric IM adrenaline, noradrenaline infusion). Every question carries a hint and step-by-step
// working; grading is numeric with a small rounding tolerance.
// Pure functions over plain data, safe to import in Node.
import { seededShuffle, hashSeed } from './ward.js';

export const DOSE_SET_SIZE = 5;

export function lcg(seed) {
  let s = (Number(seed) >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

const pick = (rng, arr) => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
const fmt = (n) => String(Math.round(n * 100) / 100);
const fmt1 = (n) => String(Math.round(n * 10) / 10);

export const DOSE_TEMPLATES = [
  {
    id: 'drip', title: 'Drip rate', topic: 'IV fluids', concepts: [],
    gen(rng) {
      const V = pick(rng, [500, 1000]);
      const h = pick(rng, [4, 5, 6, 8, 10, 12]);
      const df = pick(rng, [15, 20, 60]);
      const minutes = h * 60;
      const drops = V * df;
      const exact = drops / minutes;
      const rounded = Math.round(exact);
      return {
        prompt: `${V} mL of 0.9% sodium chloride is prescribed to run over ${h} hours. The giving set delivers ${df} drops per mL. What is the drip rate in drops per minute?`,
        unit: 'drops/min', answer: exact, tolerance: 0.5, display: String(rounded),
        hint: 'Convert the volume to drops, convert the hours to minutes, then divide.',
        steps: [
          `Convert the volume to drops: ${V} mL × ${df} drops/mL = ${drops} drops`,
          `Convert the time to minutes: ${h} h × 60 = ${minutes} min`,
          `Divide: ${drops} ÷ ${minutes} = ${fmt1(exact)} → round to ${rounded} drops/min`
        ]
      };
    }
  },
  {
    id: 'rate', title: 'Infusion rate', topic: 'IV fluids', concepts: [],
    gen(rng) {
      const V = pick(rng, [500, 1000]);
      const h = pick(rng, [4, 5, 8, 10, 20]);
      const answer = V / h;
      return {
        prompt: `${V} mL of fluid is to be given over ${h} hours. What rate should the pump be set to in mL per hour?`,
        unit: 'mL/h', answer, tolerance: 0.5, display: fmt(answer),
        hint: 'The pump rate is the volume divided by the time in hours.',
        steps: [`Divide the volume by the time: ${V} mL ÷ ${h} h = ${fmt(answer)} mL/h`]
      };
    }
  },
  {
    id: 'insulin', title: 'Insulin infusion', topic: 'Endocrine', concepts: ['insulin_signalling'],
    gen(rng) {
      const w = pick(rng, [40, 50, 60, 70, 80, 90]);
      const answer = w / 10;
      return {
        prompt: `A fixed-rate insulin infusion is made as 50 units of soluble insulin in 50 mL of 0.9% sodium chloride. A patient weighs ${w} kg and the prescription is 0.1 units/kg/h. What rate should the pump be set to in mL per hour?`,
        unit: 'mL/h', answer, tolerance: 0.05, display: fmt(answer),
        hint: 'First find the concentration of the syringe, then the dose per hour.',
        steps: [
          'The syringe holds 50 units in 50 mL, so the concentration is 1 unit/mL',
          `Dose per hour: 0.1 units/kg/h × ${w} kg = ${fmt(answer)} units/h`,
          `Rate: ${fmt(answer)} units/h ÷ 1 unit/mL = ${fmt(answer)} mL/h`
        ]
      };
    }
  },
  {
    id: 'paracetamol', title: 'Paediatric paracetamol', topic: 'Paediatrics', concepts: [],
    gen(rng) {
      const w = pick(rng, [8, 10, 12, 14, 16, 18, 20]);
      const dose = 15 * w;
      const vol = (dose / 120) * 5;
      return {
        prompt: `A child weighs ${w} kg and is prescribed oral paracetamol at 15 mg/kg. The syrup contains 120 mg in 5 mL. What volume in mL should you give?`,
        unit: 'mL', answer: vol, tolerance: 0.1, display: fmt(vol),
        hint: 'Find the dose in mg, the strength of the syrup in mg/mL, then divide.',
        steps: [
          `Dose: 15 mg/kg × ${w} kg = ${dose} mg`,
          'Concentration: 120 mg ÷ 5 mL = 24 mg/mL',
          `Volume: ${dose} mg ÷ 24 mg/mL = ${fmt(vol)} mL`
        ]
      };
    }
  },
  {
    id: 'deficit', title: 'Fluid deficit', topic: 'Paediatrics', concepts: [],
    gen(rng) {
      const w = pick(rng, [8, 10, 12, 14, 16, 20]);
      const pct = pick(rng, [5, 8, 10]);
      const kg = (w * pct) / 100;
      const answer = kg * 1000;
      return {
        prompt: `A child weighs ${w} kg and is clinically ${pct}% dehydrated. What is the fluid deficit in mL?`,
        unit: 'mL', answer, tolerance: 1, display: fmt(answer),
        hint: 'Dehydration percent is a percentage of body weight; 1 kg of lost fluid is 1000 mL.',
        steps: [
          `${pct}% of body weight = ${pct / 100} × ${w} kg = ${fmt(kg)} kg`,
          `Convert to mL (1 kg = 1000 mL): ${fmt(kg)} × 1000 = ${fmt(answer)} mL`,
          `The deficit is ${fmt(answer)} mL. Boluses and maintenance are planned separately.`
        ]
      };
    }
  },
  {
    id: 'maintenance', title: 'Maintenance fluids (4-2-1)', topic: 'Paediatrics', concepts: [],
    gen(rng) {
      const w = pick(rng, [8, 12, 15, 18, 24, 28, 32]);
      let rate, steps;
      if (w <= 10) {
        rate = 4 * w;
        steps = [`For the first 10 kg: 4 mL/kg/h × ${w} kg = ${rate} mL/h`];
      } else if (w <= 20) {
        rate = 40 + 2 * (w - 10);
        steps = [
          'First 10 kg: 4 mL/kg/h × 10 kg = 40 mL/h',
          `Next ${w - 10} kg: 2 mL/kg/h × ${w - 10} kg = ${2 * (w - 10)} mL/h`,
          `Total: 40 + ${2 * (w - 10)} = ${rate} mL/h`
        ];
      } else {
        rate = 60 + (w - 20);
        steps = [
          'First 10 kg: 4 mL/kg/h × 10 kg = 40 mL/h',
          'Next 10 kg: 2 mL/kg/h × 10 kg = 20 mL/h',
          `Remaining ${w - 20} kg: 1 mL/kg/h × ${w - 20} kg = ${w - 20} mL/h`,
          `Total: 40 + 20 + ${w - 20} = ${rate} mL/h`
        ];
      }
      return {
        prompt: `Using the 4-2-1 rule, what maintenance fluid rate in mL per hour would you prescribe for a child weighing ${w} kg?`,
        unit: 'mL/h', answer: rate, tolerance: 0.5, display: fmt(rate),
        hint: '4 mL/kg/h for the first 10 kg, 2 mL/kg/h for the next 10 kg, then 1 mL/kg/h for the rest.',
        steps
      };
    }
  },
  {
    id: 'adrenaline', title: 'IM adrenaline (child)', topic: 'Allergy', concepts: ['anaphylaxis'],
    gen(rng) {
      const w = pick(rng, [15, 20, 25, 30, 40, 50]);
      const mcg = 10 * w;
      const mg = mcg / 1000;
      const vol = mg; // 1 mg/mL ampoule
      return {
        prompt: `A child weighing ${w} kg has anaphylaxis. The protocol is adrenaline 10 micrograms/kg intramuscularly, up to a maximum of 0.5 mg. The ampoule is 1 mg in 1 mL (1:1000). What volume in mL should you draw up?`,
        unit: 'mL', answer: vol, tolerance: 0.01, display: fmt(vol),
        hint: 'The dose is in micrograms; the ampoule is 1 mg per mL. Convert the units first.',
        steps: [
          `Dose: 10 micrograms/kg × ${w} kg = ${mcg} micrograms`,
          `Convert to mg: ${mcg} micrograms ÷ 1000 = ${fmt(mg)} mg (within the 0.5 mg maximum)`,
          `Volume: ${fmt(mg)} mg ÷ 1 mg/mL = ${fmt(vol)} mL`
        ]
      };
    }
  },
  {
    id: 'noradrenaline', title: 'Noradrenaline infusion', topic: 'Critical care', concepts: [],
    gen(rng) {
      const w = pick(rng, [40, 48, 56, 64, 72, 80]);
      const conc = 80; // 4000 micrograms in 50 mL
      const perMin = 0.05 * w;
      const perHour = perMin * 60;
      const rate = perHour / conc;
      return {
        prompt: `Noradrenaline 4 mg is diluted to 50 mL with 5% dextrose. A patient weighing ${w} kg is prescribed 0.05 micrograms/kg/min. What rate should the pump be set to in mL per hour?`,
        unit: 'mL/h', answer: rate, tolerance: 0.05, display: fmt(rate),
        hint: 'Find micrograms per mL in the syringe, the dose per minute, then convert to mL per hour.',
        steps: [
          'Concentration: 4 mg = 4000 micrograms; 4000 ÷ 50 mL = 80 micrograms/mL',
          `Dose per minute: 0.05 micrograms/kg/min × ${w} kg = ${fmt(perMin)} micrograms/min`,
          `Dose per hour: ${fmt(perMin)} × 60 = ${fmt(perHour)} micrograms/h`,
          `Divide by the concentration: ${fmt(perHour)} ÷ 80 = ${fmt(rate)} mL/h`
        ]
      };
    }
  }
];

export function isDoseQuestion(q) {
  return Boolean(q && typeof q === 'object' && typeof q.prompt === 'string' && q.prompt &&
    Number.isFinite(q.answer) && Number.isFinite(q.tolerance) && q.tolerance > 0 &&
    typeof q.unit === 'string' && Array.isArray(q.steps) && q.steps.length >= 1);
}

// Deterministic question for a template id (or index) and a seed.
export function makeDoseQuestion(template, seed = 1) {
  const t = typeof template === 'number' ? DOSE_TEMPLATES[template] : DOSE_TEMPLATES.find((x) => x.id === template);
  if (!t) return null;
  const rng = lcg(hashSeed('dose:' + t.id + ':' + seed));
  const q = t.gen(rng);
  return { ...q, id: t.id, title: t.title, topic: t.topic, concepts: t.concepts.slice() };
}

// A set of distinct questions (default five, one per template) seeded by a number.
export function buildDoseSet(seed = 1, count = DOSE_SET_SIZE) {
  const s = Math.abs(Math.round(Number(seed) || 1)) || 1;
  const order = seededShuffle(DOSE_TEMPLATES.map((t) => t.id), hashSeed('dose-set:' + s));
  const rawCount = count === undefined || count === null ? DOSE_SET_SIZE : Number(count);
  const n = Math.max(1, Math.min(Number.isFinite(rawCount) ? Math.round(rawCount) : DOSE_SET_SIZE, order.length));
  const questions = order.slice(0, n).map((id, i) => makeDoseQuestion(id, hashSeed('dose-q:' + s + ':' + i)));
  return { seed: s, questions };
}

// Reference sheet: one line per template with the formula and a worked example. Kept beside the
// generators so the lobby sheet and the questions can never drift apart.
export const DOSE_FORMULAS = [
  { id: 'drip', title: 'Drip rate', topic: 'IV fluids', formula: 'Drops/min = (volume mL × drops per mL) ÷ (hours × 60)', example: '1000 mL over 8 h with a 20 drops/mL set: (1000 × 20) ÷ 480 = 42 drops/min' },
  { id: 'rate', title: 'Infusion rate', topic: 'IV fluids', formula: 'mL/h = volume (mL) ÷ time (h)', example: '500 mL over 5 h = 100 mL/h' },
  { id: 'insulin', title: 'Insulin infusion', topic: 'Endocrine', formula: 'mL/h = (0.1 units/kg/h × weight kg) ÷ units per mL', example: '60 kg with 50 units in 50 mL (1 unit/mL): 6 units/h = 6 mL/h' },
  { id: 'paracetamol', title: 'Paediatric paracetamol', topic: 'Paediatrics', formula: 'mL = (15 mg/kg × weight kg) ÷ mg per mL of syrup', example: '12 kg with 120 mg in 5 mL (24 mg/mL): 180 mg ÷ 24 = 7.5 mL' },
  { id: 'deficit', title: 'Fluid deficit', topic: 'Paediatrics', formula: 'Deficit (mL) = % dehydration × weight (kg) × 10', example: '10 kg at 5% dehydrated: 5 × 10 × 10 = 500 mL' },
  { id: 'maintenance', title: 'Maintenance fluids (4-2-1)', topic: 'Paediatrics', formula: '4 mL/kg/h for the first 10 kg + 2 mL/kg/h for the next 10 kg + 1 mL/kg/h for every kg after', example: '24 kg: 40 + 20 + 4 = 64 mL/h' },
  { id: 'adrenaline', title: 'IM adrenaline (child)', topic: 'Allergy', formula: 'mL = (10 micrograms/kg × weight kg) ÷ 1000 (1 mg/mL = 1000 micrograms/mL), max 0.5 mg', example: '20 kg: 200 micrograms = 0.2 mg = 0.2 mL' },
  { id: 'noradrenaline', title: 'Noradrenaline infusion', topic: 'Critical care', formula: 'mL/h = (0.05 micrograms/kg/min × weight kg × 60) ÷ micrograms per mL', example: '60 kg with 4 mg in 50 mL (80 micrograms/mL): 180 ÷ 80 = 2.25 mL/h' }
];

// Normalises a focus specification (one template id or a comma-joined / array list) to known ids.
export function focusIds(input) {
  const arr = Array.isArray(input) ? input : String(input == null ? '' : input).split(',');
  const ids = [];
  for (const raw of arr) {
    const id = String(raw || '').trim();
    if (DOSE_TEMPLATES.some((t) => t.id === id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

// A focused set: every question comes from the chosen template (or cycles through a list of templates
// when several are given), with a fresh variant each time.
export function buildFocusSet(templateId, seed = 1, count = DOSE_SET_SIZE) {
  const s = Math.abs(Math.round(Number(seed) || 1)) || 1;
  const ids = focusIds(templateId);
  if (!ids.length) return { seed: s, focus: '', questions: [] };
  const rawCount = count === undefined || count === null ? DOSE_SET_SIZE : Number(count);
  const n = Math.max(1, Math.min(Number.isFinite(rawCount) ? Math.round(rawCount) : DOSE_SET_SIZE, DOSE_SET_SIZE));
  const key = ids.join('+');
  const questions = Array.from({ length: n }, (_, i) => makeDoseQuestion(ids[i % ids.length], hashSeed('dose-focus:' + key + ':' + s + ':' + i)));
  return { seed: s, focus: ids.join(','), questions };
}

// Per-template mastery saved in store.dose.topics: { [templateId]: { correct, asked } }.
export function doseTopics(store) {
  const raw = store && typeof store === 'object' ? store.dose : null;
  const t = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw.topics : null;
  const src = t && typeof t === 'object' && !Array.isArray(t) ? t : {};
  const out = {};
  for (const tpl of DOSE_TEMPLATES) {
    const v = src[tpl.id];
    if (!v || typeof v !== 'object') continue;
    const asked = Math.max(0, Math.min(10000000, Math.round(Number(v.asked) || 0)));
    if (!asked) continue;
    const correct = Math.max(0, Math.min(asked, Math.round(Number(v.correct) || 0)));
    out[tpl.id] = { correct, asked };
  }
  return out;
}

// Validated in-progress set for store.runs.dose. The questions are rebuilt from (seed, focus), so only
// the answers and the cursor are saved; malformed runs rehydrate as null.
export function cleanDoseRun(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  if (!r) return null;
  const int = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d);
  const seed = int(r.seed, 1, 2000000000, null);
  if (seed === null) return null;
  const fids = focusIds(typeof r.focus === 'string' ? r.focus : '');
  const focus = fids.length ? fids.join(',') : null;
  const set = focus ? buildFocusSet(focus, seed) : buildDoseSet(seed);
  const total = set.questions.length;
  if (!total) return null;
  const rawIdx = Number(r.idx);
  if (!Number.isFinite(rawIdx) || rawIdx < 0 || rawIdx > total - 1) return null;
  const idx = Math.round(rawIdx);
  const locked = r.locked === true;
  const rawResults = Array.isArray(r.results) ? r.results : [];
  const pickResult = (x) => {
    const q = x && typeof x === 'object' ? x : {};
    return { correct: q.correct === true, shown: q.shown === true, raw: typeof q.raw === 'string' ? q.raw.slice(0, 40) : '' };
  };
  const results = [];
  for (let i = 0; i < total; i++) {
    if (i < idx || (i === idx && locked)) results.push(pickResult(rawResults[i]));
    else break;
  }
  const current = locked ? { ...results[idx] } : null;
  const startedAt = Number.isFinite(Number(r.startedAt)) ? Math.max(0, Number(r.startedAt)) : 0;
  return {
    v: 1, seed, focus, idx, startedAt,
    inputText: typeof r.inputText === 'string' ? r.inputText.slice(0, 40) : '',
    hintShown: r.hintShown === true,
    wrongOnce: r.wrongOnce === true,
    locked, current, results
  };
}

// Lightweight summary of a saved dose run for status lines.
export function doseRunSummary(run) {
  const r = run && typeof run === 'object' && !Array.isArray(run) ? run : null;
  if (!r) return null;
  const seed = Number(r.seed);
  if (!Number.isFinite(seed) || seed < 1) return null;
  const ids = focusIds(typeof r.focus === 'string' ? r.focus : '');
  const focus = ids.length ? ids.join(',') : null;
  const total = DOSE_SET_SIZE;
  const idx = Number.isFinite(Number(r.idx)) ? Math.max(0, Math.min(total - 1, Math.round(Number(r.idx)))) : 0;
  const tpl = ids.length === 1 ? DOSE_TEMPLATES.find((t) => t.id === ids[0]) : null;
  return { idx, total, focus, focusCount: ids.length, title: tpl ? tpl.title : '' };
}

export function parseDose(raw) {
  const s = String(raw == null ? '' : raw).trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function gradeDose(q, raw) {
  const blank = String(raw == null ? '' : raw).trim() === '';
  const value = parseDose(raw);
  if (value === null) return { ok: false, value: null, blank };
  const ok = Math.abs(value - Number(q.answer)) <= Number(q.tolerance) + 1e-9;
  return { ok, value, blank: false };
}

export function formatDoseAnswer(q) {
  return `${q.display} ${q.unit}`;
}

export function doseSetResult(results) {
  const list = Array.from(results || []);
  const correct = list.filter((r) => (r === true || Boolean(r && (r.ok === true || r.correct === true)))).length;
  const total = list.length;
  return { correct, total, percent: total ? Math.round((correct / total) * 100) : 0 };
}

// Validated view of store.dose.
export function doseRecord(store) {
  const raw = store && typeof store === 'object' ? store.dose : null;
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const int = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d);
  return {
    sets: int(r.sets, 0, 1000000, 0),
    best: int(r.best, 0, 100, 0),
    correct: int(r.correct, 0, 10000000, 0),
    asked: int(r.asked, 0, 10000000, 0)
  };
}
