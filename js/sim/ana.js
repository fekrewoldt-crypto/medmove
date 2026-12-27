// Anaphylaxis simulation engine - acute bee-sting anaphylaxis in a young adult farmer.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createAna() {
  return {
    edema: 40, spo2: 88, sbp: 82, hr: 132, rr: 30, gcs: 15,
    minutes: 0, steps: 0,
    actionsLog: [], epiDoses: [], lastEpiAt: null,
    epiIM: false, epiWrong: false, oxygen: false, fluidsGiven: false,
    antihistamine: false, steroids: false, callHelp: false, position: false,
    arrhythmia: false, stableStreak: 0, resolved: false, arrested: false,
    outcome: 'ongoing',
    history: [], exams: [], tests: []
  };
}

export function derived(s) {
  const dbp = Math.max(20, Math.round(s.sbp - 34));
  const map = Math.round((s.sbp + 2 * dbp) / 3);
  let airway = 'Moderate swelling';
  if (s.edema < 25) airway = 'Mild swelling';
  if (s.edema >= 50) airway = 'Severe obstruction';
  if (s.edema >= 75) airway = 'Critical obstruction';
  const wheeze = s.edema < 25 ? 'Mild wheeze' : s.edema < 55 ? 'Diffuse wheeze' : 'Silent chest / severe bronchospasm';
  return { hr: Math.round(s.hr), sbp: Math.round(s.sbp), dbp, map, rr: Math.round(s.rr), spo2: Math.round(s.spo2), temp: 36.8, gcs: s.gcs, airway, wheeze };
}

function ev(severity, title, text) { return { severity, title, text }; }

export function doAction(state, id) {
  const s = structuredClone(state);
  const events = [];
  const log = () => s.actionsLog.push({ id, at: s.minutes });
  switch (id) {
    case 'epiIM': {
      if (s.lastEpiAt !== null && s.minutes - s.lastEpiAt < 5) {
        return { state: s, events: [ev('warn', 'Too soon for another dose', 'IM adrenaline is repeated every 5 minutes if the patient is not improving. The last dose was ' + (s.minutes - s.lastEpiAt) + ' min ago.')] };
      }
      log();
      s.epiIM = true;
      s.epiDoses.push(s.minutes);
      s.lastEpiAt = s.minutes;
      s.edema = Math.max(0, s.edema - 32);
      s.sbp = Math.min(160, s.sbp + 25);
      s.spo2 = Math.min(99, s.spo2 + 9);
      s.hr = Math.min(160, s.hr + 8);
      events.push(ev('good', 'Adrenaline 0.5 mg IM given', 'Into the anterolateral thigh (1:1000). Alpha-1 constricts vessels and shrinks swelling, beta-2 opens the airways and stops mast cells releasing more mediators, beta-1 supports the heart. This is the first-line drug.'));
      break;
    }
    case 'callHelp':
      log();
      if (s.callHelp) return { state: s, events: [ev('info', 'Help already called', 'The senior and ICU team are on their way.')] };
      s.callHelp = true;
      events.push(ev('good', 'Help called', 'Senior clinician and ICU team called. Anaphylaxis needs at least two people and resuscitation equipment.'));
      break;
    case 'oxygen':
      log();
      if (s.oxygen) return { state: s, events: [ev('info', 'Oxygen running', 'High-flow oxygen is already running.')] };
      s.oxygen = true;
      s.spo2 = Math.min(99, s.spo2 + 4);
      events.push(ev('good', 'High-flow oxygen started', 'Oxygen helps the hypoxaemia but does not treat the cause. Adrenaline and the airway come first.'));
      break;
    case 'fluids':
      log();
      if (s.fluidsGiven) return { state: s, events: [ev('info', 'Fluids already given', 'A fluid bolus was already given. Reassess blood pressure before repeating.')] };
      s.fluidsGiven = true;
      s.sbp = Math.min(150, s.sbp + 18);
      s.hr = Math.max(60, s.hr - 8);
      events.push(ev('good', 'IV fluid bolus given', '1000 mL crystalloid expands the circulation and supports blood pressure while adrenaline reverses the leak.'));
      break;
    case 'position':
      log();
      if (s.position) return { state: s, events: [ev('info', 'Already positioned', 'Dawit is already lying flat with legs raised.')] };
      s.position = true;
      s.sbp += 4;
      events.push(ev('good', 'Positioned flat, legs raised', 'Improves venous return and blood pressure. Do not stand the patient up.'));
      break;
    case 'antihistamine':
      log();
      if (s.antihistamine) return { state: s, events: [ev('info', 'Already given', 'Chlorpheniramine was already given.')] };
      s.antihistamine = true;
      events.push(ev('warn', 'Antihistamine given', 'Chlorpheniramine relieves itching and hives only. It does nothing for airway swelling or shock. It is an adjunct, never a substitute for adrenaline.'));
      break;
    case 'steroid':
      log();
      if (s.steroids) return { state: s, events: [ev('info', 'Already given', 'Hydrocortisone was already given.')] };
      s.steroids = true;
      events.push(ev('warn', 'Steroid given', 'Hydrocortisone acts over hours. It may reduce a biphasic reaction but it does not treat the emergency in front of you.'));
      break;
    case 'epiWrong':
      if (s.epiWrong) return { state: s, events: [ev('warn', 'Do not repeat this', 'Never give an undiluted 1 mg IV adrenaline bolus in anaphylaxis.')] };
      log();
      s.epiWrong = true; s.arrhythmia = true; s.outcome = 'critical';
      s.hr = Math.min(190, s.hr + 30);
      events.push(ev('danger', 'Wrong route and dose', '1 mg of undiluted 1:1000 adrenaline IV push is about 20 times a titrated IV bolus. Blood pressure spikes, the myocardium is stunned and ventricular arrhythmia follows. The correct treatment is 0.5 mg (1:1000) IM into the anterolateral thigh.'));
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
    s.steps += 1; s.minutes += 5;
    return { state: s, events: [ev('info', 'Patient stable', 'Dawit is stable. Lock in your decision for your score, or keep observing.')] };
  }
  s.steps += 1;
  s.minutes += 5;
  const sinceEpi = s.lastEpiAt === null ? Infinity : s.minutes - s.lastEpiAt;
  if (sinceEpi <= 10) {
    s.edema += 4;
    s.sbp -= 3;
    s.spo2 -= 1;
    s.hr -= 4;
  } else {
    s.edema += 12;
    s.sbp -= 9;
    s.spo2 -= 5;
    s.hr += 5;
    s.rr += 1;
  }
  if (s.oxygen) s.spo2 += 2;
  if (s.arrhythmia) { s.sbp -= 6; s.spo2 -= 3; s.edema += 4; s.hr += 8; }
  s.edema = clamp(s.edema, 0, 100);
  s.spo2 = clamp(s.spo2, 55, 99);
  s.sbp = clamp(s.sbp, 30, 180);
  s.hr = clamp(s.hr, 40, 190);
  s.rr = clamp(s.rr, 14, 44);

  if (!s.arrested && (s.sbp < 55 || s.edema >= 95)) {
    s.arrested = true; s.outcome = 'critical';
    events.push(ev('danger', 'Cardiac arrest', 'Blood pressure collapsed and the airway closed. Resuscitation has started. Anaphylaxis kills within minutes without IM adrenaline.'));
  }
  if (!s.arrested && s.edema >= 70) {
    events.push(ev('danger', 'Airway closing', 'Tongue and airway swelling is severe. SpO2 ' + Math.round(s.spo2) + '%. Give IM adrenaline now and call for airway help.'));
  }
  if (!s.arrested && s.edema <= 18 && s.spo2 >= 94 && s.sbp >= 95 && s.epiDoses.length > 0) {
    s.stableStreak += 1;
  } else {
    s.stableStreak = 0;
  }
  if (!s.resolved && !s.arrested && !s.arrhythmia && s.stableStreak >= 2) {
    s.resolved = true; s.outcome = 'stabilized';
    events.push(ev('good', 'Patient stabilized', 'Swelling is down, oxygen is normal, and blood pressure is holding. Adrenaline worked. Dawit now needs 6 to 12 hours of observation and advice to avoid the trigger.'));
  }
  return { state: s, events };
}

export function scoreAna(state, decision = {}) {
  const s = state;
  const breakdown = [];
  const add = (label, got, max, note) => breakdown.push({ label, got: Math.round(got * 10) / 10, max, note });

  const dx = decision.diagnosis || '';
  add('Diagnosis', dx === 'anaphylaxis' ? 20 : 0, 20, dx === 'anaphylaxis' ? 'Correct: anaphylaxis.' : 'This is anaphylaxis: acute airway swelling, wheeze, hypotension and urticaria minutes after a sting.');

  const histKeys = ['trigger', 'timing', 'breathing', 'throat', 'dizzy'];
  const hc = histKeys.filter((k) => s.history.includes(k)).length;
  add('Key history', Math.min(10, hc * 2), 10, hc + ' of 5 key points asked.');

  const examKeys = ['airway', 'lungs', 'skin', 'vitals'];
  const ec = examKeys.filter((k) => s.exams.includes(k)).length;
  add('Focused examination', ec * 2.5, 10, ec + ' of 4 key findings examined.');

  const ids = s.actionsLog.map((a) => a.id);
  let tx = 0; const tn = [];
  if (s.epiWrong) { tn.push('dangerous IV adrenaline bolus given'); } else if (s.epiIM) { tx += 15; tn.push('IM adrenaline given'); } else tn.push('IM adrenaline NOT given');
  const firstAdjunct = ids.findIndex((x) => ['antihistamine', 'steroid', 'epiWrong'].includes(x));
  const firstEpi = ids.indexOf('epiIM');
  if (!s.epiWrong && firstEpi >= 0 && (firstAdjunct < 0 || firstEpi < firstAdjunct)) { tx += 10; tn.push('adrenaline was first-line'); } else if (!s.epiWrong) tn.push('adrenaline came too late or not at all');
  if (!s.epiWrong && s.epiDoses.length && s.epiDoses[0] === 0) { tx += 5; tn.push('given immediately'); } else if (!s.epiWrong) tn.push('not given immediately');
  add('First-line treatment', tx, 30, tn.join(', ') + '.');

  let sup = 0; const sn = [];
  if (s.oxygen) { sup += 5; sn.push('oxygen'); }
  if (s.fluidsGiven) { sup += 5; sn.push('IV fluids'); }
  if (s.callHelp) { sup += 5; sn.push('help called'); }
  add('Supportive care', sup, 15, sn.length ? sn.join(', ') + '.' : 'No supportive care given.');

  let safety = 0; const san = [];
  if (s.resolved) { safety += 8; san.push('patient stabilized'); } else san.push('patient not yet stable');
  if (!s.arrested) { safety += 4; san.push('no arrest'); } else san.push('cardiac arrest');
  if (!s.epiWrong) { safety += 3; san.push('no dangerous IV bolus'); } else san.push('wrong IV adrenaline bolus given');
  add('Safety and outcome', safety, 15, san.join(', ') + '.');

  let total = Math.round(breakdown.reduce((a, b) => a + b.got, 0));
  if (s.epiWrong) total = Math.min(total, 49);
  const grade = total >= 90 ? 'A+' : total >= 80 ? 'A' : total >= 65 ? 'B' : total >= 50 ? 'C' : 'D';
  let outcome;
  if (s.epiWrong) outcome = 'Dawit had severe hypertension and a ventricular arrhythmia after an undiluted 1 mg IV adrenaline bolus. The correct route is 0.5 mg (1:1000) intramuscularly into the anterolateral thigh.';
  else if (s.arrested) outcome = 'Dawit went into cardiac arrest. Anaphylaxis is fatal within minutes when IM adrenaline is delayed.';
  else if (s.resolved) outcome = 'Dawit is breathing easily, his swelling is down, and his blood pressure is stable. He needs observation for 6 to 12 hours and a plan to avoid the trigger.';
  else outcome = 'Dawit is still unstable. Airway swelling and shock are not yet controlled.';
  return { total, grade, breakdown, outcome, actions: ids, flags: { arrest: s.arrested, wrongEpi: s.epiWrong, arrhythmia: s.arrhythmia } };
}
