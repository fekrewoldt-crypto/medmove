// DKA simulation engine - diabetic ketoacidosis in a newly diagnosed adolescent.
// A simplified teaching model, calibrated to real trends, not a clinical calculator.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createDka() {
  return {
    glucose: 486, ketones: 4.2, k: 5.2, na: 131, cl: 100,
    dehydration: 9, gcs: 14, temp: 37.0,
    minutes: 0, steps: 0,
    ivAccess: false, boluses: 0, bolusesFirstHour: 0, bolusGiven: false,
    maintenance: false, insulin: false, kcl: false, dextrose: false,
    bicarbonateGiven: false, insulinBeforeFluids: false, dextrosePremature: false,
    mannitolGiven: false, hssGiven: false, edemaTreated: false, fluidOverload: false, arrhythmiaEver: false, cerebralEdemaEver: false,
    hypoglycemia: false, severeHypoglycemia: false, hypokalemia: false, arrhythmia: false,
    cerebralEdema: false, edemaRisk: 0,
    resolved: false, outcome: 'ongoing',
    history: [], exams: [], tests: [], treatments: []
  };
}

export function derived(s) {
  const hco3 = Math.round(clamp(24 - 3.81 * s.ketones, 4, 24) * 10) / 10;
  const ph = Math.round((7.35 - 0.055 * s.ketones) * 100) / 100;
  const paco2 = Math.round(clamp(hco3 / (0.03 * Math.pow(10, ph - 6.1)), 10, 60));
  const ag = Math.round(s.na - s.cl - hco3);
  const correctedNa = Math.round(s.na + 1.6 * ((s.glucose - 100) / 100));
  let hr = Math.round(78 + 4.5 * s.dehydration + 1.5 * s.ketones);
  let sbp = Math.round(122 - 3.3 * s.dehydration);
  if (s.cerebralEdema) { hr -= 24; sbp += 26; }
  if (s.arrhythmia) hr += 20;
  hr = clamp(hr, 40, 190);
  sbp = clamp(sbp, 50, 180);
  const dbp = Math.round(sbp - 40);
  const rr = Math.round(14 + 3.4 * s.ketones);
  const spo2 = sbp < 80 ? 94 : 98;
  const map = Math.round((sbp + 2 * dbp) / 3);
  return { hr, sbp, dbp, rr, spo2, temp: s.temp, map, gcs: s.gcs, hco3, ph, paco2, ag, correctedNa };
}

export function ecgNote(s) {
  if (s.arrhythmia || s.k < 2.6) return 'Ventricular ectopy and U waves. Dangerous hypokalaemia arrhythmia.';
  if (s.k < 3.3) return 'Flattened T waves and U waves. Sinus tachycardia.';
  if (s.k > 5.5) return 'Tall, peaked T waves. Sinus tachycardia.';
  return 'Sinus tachycardia. No acute ischaemic changes.';
}

function ev(severity, title, text) { return { severity, title, text }; }

export function doAction(state, id) {
  const s = structuredClone(state);
  const events = [];
  const t = { id, at: s.minutes };
  const IV_ACTIONS = ['bolus','maintenance','insulin','kcl','dextrose','bicarbonate','mannitol','hss'];
  if (IV_ACTIONS.includes(id) && !s.ivAccess) {
    return { state: s, events: [ev('warn', 'No IV access', 'Secure IV access first. Nothing can be given intravenously until a cannula is in.')] };
  }
  switch (id) {
    case 'iv_access':
      if (s.ivAccess) return { state: s, events: [ev('info', 'Already done', 'IV access and monitor are already in place.')] };
      s.ivAccess = true; s.treatments.push(t);
      events.push(ev('good', 'IV access secured', 'Two large-bore cannulas and a cardiac monitor. You can now give IV treatment.'));
      break;
    case 'bolus':
      if (s.cerebralEdema) return { state: s, events: [ev('warn', 'Rapid fluids stopped', 'Signs of cerebral oedema are present. Do not give more rapid boluses. Treat the oedema and call the senior.')] };
      s.boluses += 1; s.bolusGiven = true; s.treatments.push(t);
      if (s.dehydration < 3.5) {
        s.fluidOverload = true; s.edemaRisk += 15;
        events.push(ev('warn', 'Fluid overload', 'Dehydration is already corrected. More rapid fluid raises the risk of cerebral and pulmonary oedema for no benefit.'));
      }
      if (s.minutes <= 60) {
        s.bolusesFirstHour += 1;
        if (s.bolusesFirstHour > 2) {
          s.edemaRisk += 25;
          events.push(ev('warn', 'Third rapid bolus', 'More than two boluses in the first hour raises the risk of cerebral oedema in children with DKA.'));
        }
      }
      s.dehydration = Math.max(0, s.dehydration - 1.4);
      s.glucose = Math.max(20, s.glucose - 12);
      events.push(ev('good', 'Fluid bolus given', '0.9% saline 450 mL (10 mL/kg) runs in. Perfusion improves and the heart rate starts to settle.'));
      break;
    case 'maintenance':
      if (s.maintenance) return { state: s, events: [ev('info', 'Already running', 'Maintenance fluids are already running.')] };
      s.maintenance = true; s.treatments.push(t);
      events.push(ev('good', 'IV fluids started', 'Deficit replacement over 48 hours plus maintenance. Slow and steady rehydration begins.'));
      break;
    case 'insulin':
      if (s.insulin) return { state: s, events: [ev('info', 'Already running', 'The insulin infusion is already running.')] };
      s.insulin = true; s.treatments.push(t);
      if (!s.bolusGiven && !s.maintenance) {
        s.insulinBeforeFluids = true;
        s.edemaRisk += 15;
        events.push(ev('warn', 'Insulin before fluids', 'Starting insulin before any fluid resuscitation can drop blood pressure and worsen shock. Always begin with fluids.'));
      } else {
        events.push(ev('good', 'Insulin infusion started', 'Regular insulin 0.05 U/kg/h. Over the next hours it lowers glucose, stops ketone production, and pushes potassium into cells.'));
      }
      break;
    case 'kcl':
      if (s.kcl) return { state: s, events: [ev('info', 'Already added', 'Potassium is already in the IV fluids.')] };
      s.kcl = true; s.treatments.push(t);
      if (s.k > 5.6) events.push(ev('warn', 'Potassium added with K+ ' + s.k.toFixed(1), 'Check potassium and urine output. Do not add potassium if there is anuria or K+ is very high.'));
      else events.push(ev('good', 'Potassium added', 'KCl 40 mEq/L in the IV fluids. Total body potassium is always low in DKA, even when serum K+ looks normal, and insulin will push it into cells.'));
      break;
    case 'dextrose':
      if (s.dextrose) return { state: s, events: [ev('info', 'Already added', 'Dextrose is already in the IV fluids.')] };
      s.dextrose = true; s.treatments.push(t);
      if (s.glucose > 250) s.dextrosePremature = true;
      events.push(ev('good', 'Dextrose added', 'D5 is added to the IV fluids. When glucose falls below 250 mg/dL you keep insulin running but add dextrose so the brain is protected.'));
      break;
    case 'bicarbonate':
      if (s.bicarbonateGiven) return { state: s, events: [ev('info', 'Already given', 'Bicarbonate was already given once. Do not repeat it.')] };
      s.bicarbonateGiven = true; s.treatments.push(t);
      s.edemaRisk += 45;
      s.k = Math.max(1.5, s.k - 0.5);
      events.push(ev('danger', 'Sodium bicarbonate given', 'Bicarbonate is not recommended in DKA. It lowers potassium, does not improve outcomes, and increases the risk of cerebral oedema.'));
      break;
    case 'mannitol':
      if (s.mannitolGiven || s.hssGiven) return { state: s, events: [ev('info', 'Already treated', 'A hyperosmolar agent was already given for cerebral oedema.')] };
      if (!s.cerebralEdema) return { state: s, events: [ev('info', 'Not indicated', 'Mannitol is for cerebral oedema. There are no signs of raised intracranial pressure right now.')] };
      s.mannitolGiven = true; s.treatments.push(t);
      s.cerebralEdema = false; s.edemaTreated = true; s.edemaRisk = 40; s.gcs = 14;
      events.push(ev('good', 'Mannitol given', 'Mannitol 20% 0.5 g/kg over 15 min draws water out of brain cells. The headache eases and Aster wakes up.'));
      break;
    case 'hss':
      if (s.mannitolGiven || s.hssGiven) return { state: s, events: [ev('info', 'Already treated', 'A hyperosmolar agent was already given for cerebral oedema.')] };
      if (!s.cerebralEdema) return { state: s, events: [ev('info', 'Not indicated', 'Hypertonic saline is for cerebral oedema. There are no signs of raised intracranial pressure right now.')] };
      s.hssGiven = true; s.treatments.push(t);
      s.cerebralEdema = false; s.edemaTreated = true; s.edemaRisk = 40; s.gcs = 14;
      events.push(ev('good', 'Hypertonic saline given', '3% saline 5 mL/kg over 15 min raises plasma osmolality and pulls water out of brain cells. The headache eases and Aster wakes up.'));
      break;
    default:
      events.push(ev('info', 'Unknown action', ''));
  }
  return { state: s, events };
}

export function advance(state) {
  const s = structuredClone(state);
  const events = [];
  if (s.resolved) {
    s.steps += 1; s.minutes += 30;
    return { state: s, events: [ev('info', 'Patient stable', 'Aster is stable and recovering. Lock in your decision to get your score, or keep monitoring.')] };
  }
  s.steps += 1;
  s.minutes += 30;

  // Glucose
  if (s.insulin) {
    if (s.glucose > 300) s.glucose -= 75;
    else if (s.glucose > 250) s.glucose -= 55;
    else if (s.dextrose) s.glucose += s.glucose < 190 ? 18 : -20;
    else s.glucose -= 45;
  } else {
    s.glucose += 8;
  }
  s.glucose = clamp(s.glucose, 20, 1000);

  // Ketones
  s.ketones = clamp(s.ketones + (s.insulin ? -0.35 : 0.28), 0.2, 8);

  // Potassium
  let dk = 0;
  if (s.insulin) dk -= 0.30;
  if (s.kcl) dk += s.k < 4.5 ? 0.45 : 0.20;
  if (!s.insulin) dk += 0.02;
  s.k = clamp(s.k + dk, 1.5, 8.5);

  // Hydration
  s.dehydration = clamp(s.dehydration + (s.maintenance ? -0.45 : 0.35), 0, 15);

  // Sodium and chloride
  if (s.maintenance) { s.na += 0.4; s.cl += 0.5; } else { s.na -= 0.2; }
  s.na = Math.round(clamp(s.na, 120, 155) * 10) / 10;
  s.cl = Math.round(clamp(s.cl, 90, 118) * 10) / 10;

  // Mental status
  s.gcs = s.cerebralEdema ? 11 : ((s.dehydration < 7 && s.ketones < 3) ? 15 : 14);

  // Events
  if (!s.cerebralEdema && !s.edemaTreated && s.edemaRisk >= 60 && s.steps >= 1) {
    s.cerebralEdema = true; s.cerebralEdemaEver = true;
    events.push(ev('danger', 'Cerebral oedema suspected', 'Aster complains of a severe headache, becomes drowsy, and her pulse slows while her blood pressure rises. Stop rapid fluids, call the senior, and treat for cerebral oedema (mannitol or hypertonic saline).'));
  }
  if (!s.hypokalemia && s.k < 3.5) {
    s.hypokalemia = true;
    events.push(ev('danger', 'Hypokalaemia', 'Serum K+ is ' + s.k.toFixed(1) + ' mmol/L. Insulin pushed potassium into cells and you have not replaced it. Weakness and arrhythmia risk. Add KCl to the fluids.'));
  }
  if (!s.arrhythmia && s.k < 2.9) {
    s.arrhythmia = true; s.arrhythmiaEver = true; s.outcome = 'critical';
    events.push(ev('danger', 'Arrhythmia', 'K+ ' + s.k.toFixed(1) + ' mmol/L with ventricular ectopy. Resuscitation has started. This complication is preventable with potassium replacement.'));
  }
  if (s.glucose < 70 && !s.severeHypoglycemia) {
    s.hypoglycemia = true; s.severeHypoglycemia = true;
    events.push(ev('danger', 'Hypoglycaemia', 'Glucose ' + Math.round(s.glucose) + ' mg/dL. Sweating, tremor, confusion. Insulin is still running without dextrose. Give dextrose and recheck.'));
  } else if (s.glucose < 85 && !s.hypoglycemia) {
    events.push(ev('warn', 'Glucose falling fast', 'Glucose ' + Math.round(s.glucose) + ' mg/dL. Add dextrose now while you continue insulin.'));
  }
  if (s.arrhythmia && s.k >= 3.5) { s.arrhythmia = false; events.push(ev('good', 'Rhythm restored', 'Potassium is back above 3.5 mmol/L and the ventricular ectopy has stopped.')); }
  const d = derived(s);
  if (d.sbp < 80 && !s.arrhythmia) {
    events.push(ev('warn', 'Hypotension', 'Systolic BP ' + d.sbp + ' mmHg. The child is shocked. Give a fluid bolus and review your fluids.'));
  }

  // Resolution
  if (!s.resolved && s.ketones <= 0.6 && s.glucose >= 70 && s.glucose <= 300 && s.k >= 3.5 && s.dehydration <= 5 && !s.cerebralEdema && !s.arrhythmia) {
    s.resolved = true; s.outcome = 'stabilized';
    events.push(ev('good', 'Ketoacidosis resolved', 'Ketones are clearing, glucose is controlled, potassium is safe, and Aster is alert and breathing normally. Lock in your decision for your score.'));
  }
  return { state: s, events };
}

export function scoreDka(state, decision = {}) {
  const s = state;
  const breakdown = [];
  const add = (label, got, max, note) => breakdown.push({ label, got: Math.round(got * 10) / 10, max, note });

  const dx = decision.diagnosis || '';
  add('Diagnosis', dx === 'dka' ? 20 : 0, 20,
    dx === 'dka' ? 'Correct: diabetic ketoacidosis.' : 'The picture is diabetic ketoacidosis (new-onset type 1 diabetes).');

  const histKeys = ['thirst', 'urination', 'weight', 'vomiting', 'abdominal', 'breathing'];
  const histCount = histKeys.filter((k) => s.history.includes(k)).length;
  add('Key history', Math.round(Math.min(1, histCount / 4) * 10), 10, histCount + ' of 6 key points uncovered (4 needed for full marks).');

  const examKeys = ['look', 'dehydration', 'kussmaul', 'acetone'];
  const examCount = examKeys.filter((k) => s.exams.includes(k)).length;
  add('Focused examination', examCount * 2.5, 10, examCount + ' of 4 key findings examined.');

  const testKeys = ['glucose', 'bloodGas', 'electrolytes', 'ketones'];
  const testCount = testKeys.filter((k) => s.tests.includes(k)).length;
  add('Key investigations', testCount * 3.75, 15, testCount + ' of 4 essential tests ordered.');

  const tr = s.treatments.map((x) => x.id);
  let mgmt = 0; const notes = [];
  if (s.ivAccess) { mgmt += 3; notes.push('IV access'); } else notes.push('missing IV access');
  const firstBolusIdx = tr.indexOf('bolus');
  const firstInsulinIdx = tr.indexOf('insulin');
  const fluidsBeforeInsulin = firstBolusIdx >= 0 && (firstInsulinIdx < 0 || firstBolusIdx < firstInsulinIdx) && !s.insulinBeforeFluids;
  if (fluidsBeforeInsulin) { mgmt += 5; notes.push('fluids before insulin'); } else notes.push('insulin must follow fluids');
  if (s.maintenance) { mgmt += 5; notes.push('maintenance fluids'); } else notes.push('missing maintenance fluids');
  if (s.insulin) { mgmt += 5; notes.push('insulin infusion'); } else notes.push('missing insulin');
  if (s.kcl) { mgmt += 5; notes.push('potassium replacement'); } else notes.push('missing potassium');
  if (s.dextrose && !s.dextrosePremature) { mgmt += 4; notes.push('dextrose when needed'); } else if (s.dextrosePremature) notes.push('dextrose added too early'); else notes.push('dextrose not added');
  if (!s.bicarbonateGiven) { mgmt += 3; notes.push('no bicarbonate'); } else notes.push('bicarbonate given unnecessarily');
  add('Management', mgmt, 30, notes.join(', ') + '.');

  let safety = 0; const sn = [];
  if (s.resolved) { safety += 6; sn.push('patient stabilized'); } else sn.push('patient not yet stable');
  if (!s.severeHypoglycemia) { safety += 3; sn.push('no hypoglycaemia'); } else sn.push('hypoglycaemia occurred');
  if (!s.hypokalemia && !s.arrhythmiaEver) { safety += 3; sn.push('potassium safe'); } else sn.push('hypokalaemia occurred');
  if (!s.cerebralEdemaEver) { safety += 3; sn.push('no cerebral oedema'); } else sn.push('cerebral oedema occurred');
  add('Safety and outcome', safety, 15, sn.join(', ') + '.');

  const total = Math.round(breakdown.reduce((a, b) => a + b.got, 0));
  const grade = total >= 90 ? 'A+' : total >= 80 ? 'A' : total >= 65 ? 'B' : total >= 50 ? 'C' : 'D';
  let outcome;
  if (s.arrhythmiaEver) outcome = 'Aster developed a dangerous arrhythmia from hypokalaemia and needed resuscitation.';
  else if (s.cerebralEdemaEver) outcome = s.resolved ? 'Aster developed cerebral oedema during treatment. It was treated and she recovered, but rapid fluids caused preventable harm.' : 'Aster developed signs of cerebral oedema during treatment. She needs urgent senior review and mannitol or hypertonic saline.';
  else if (s.severeHypoglycemia) outcome = 'Aster became hypoglycaemic because insulin continued without dextrose.';
  else if (s.resolved) outcome = 'Aster is alert, breathing normally, and ketoacidosis has resolved. She is ready for ward care and diabetes education.';
  else outcome = 'Aster is still unwell: ketoacidosis has not resolved yet. The management plan is incomplete.';
  return { total, grade, breakdown, outcome, actions: tr, flags: { hypoglycemia: s.severeHypoglycemia, hypokalemia: s.hypokalemia, cerebralEdema: s.cerebralEdemaEver, arrhythmia: s.arrhythmiaEver } };
}
