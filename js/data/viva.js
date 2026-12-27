// Viva question bank: deterministic, server-owned rubrics. Imported by the score view and by lib/ai-core.js.
// Pure data and pure functions only. No DOM.

export const VIVA_ITEMS = {
  dka: {
    'dka.diagnosis': {
      topic: 'Recognising DKA',
      question: 'Aster has a high glucose and is acidotic. Which three findings together confirm diabetic ketoacidosis rather than hyperosmolar hyperglycaemic state?',
      keyPoints: [
        ['High glucose', /glucose|sugar|hyperglyc|high blood sugar/i],
        ['Ketones in blood or urine', /ketone|ketonaem|ketonem|beta-hydroxy/i],
        ['Metabolic acidosis with high anion gap', /acidosis|low ph|bicarbonate|hco3|anion gap/i]
      ],
      model: 'DKA needs all three: high glucose, ketones in blood or urine, and a high anion gap metabolic acidosis. HHS has very high glucose and osmolarity but little ketosis and no major acidosis.'
    },
    'dka.history': {
      topic: 'Key history',
      question: 'You did not uncover all the key history. Name two questions you would ask Aster and what each answer would tell you.',
      keyPoints: [
        ['Thirst or heavy drinking, or passing lots of urine', /thirst|drink|urin|pee|polyuria|polydipsia/i],
        ['Vomiting or weight loss', /vomit|weight|thin|lost/i],
        ['Deep or fast breathing', /breath|kussmaul|acidosis/i]
      ],
      model: 'Ask about thirst and night-time urination, which point to glucose spilling into urine. Ask about vomiting, weight loss, or deep fast breathing, which point to dehydration and acidosis.'
    },
    'dka.exam': {
      topic: 'Focused examination',
      question: 'Which focused examination findings would you look for in a child with suspected DKA, and what does each tell you?',
      keyPoints: [
        ['Conscious level or drowsiness', /conscious|gcs|drows|sleepy|alert|mental/i],
        ['Dehydration: capillary refill, skin turgor, dry mucous membranes', /dehydrat|capillary|turgor|dry|mucous|sunken/i],
        ['Deep or sighing breathing (Kussmaul)', /kussmaul|deep|sigh|breath/i],
        ['Acetone (fruity) breath', /acetone|fruity|sweet.*breath|breath.*sweet/i]
      ],
      model: 'Check conscious level, deep sighing breathing, hydration with capillary refill and skin turgor, and the fruity smell of acetone on the breath. Together they show acidosis, dehydration, and a brain under stress.'
    },
    'dka.tests': {
      topic: 'Key investigations',
      question: 'Which essential investigations did you miss, and what result would each show in DKA?',
      keyPoints: [
        ['Blood glucose', /glucose|sugar/i],
        ['Venous blood gas or acid-base', /blood gas|venous|ph|bicarbonate|hco3|acid/i],
        ['Electrolytes including potassium', /electrolyte|potassium|sodium|k\+|na\+/i],
        ['Ketones', /ketone|beta-hydroxy/i]
      ],
      model: 'The four essentials are glucose, venous blood gas, electrolytes including potassium, and ketones. DKA shows high glucose, low pH and bicarbonate with a high anion gap, and high ketones.'
    },
    'dka.management.bicarbonate': {
      topic: 'Bicarbonate is not routine',
      question: 'Why is sodium bicarbonate not routine in DKA?',
      keyPoints: [
        ['Does not improve outcomes', /outcome|benefit|improve|no.*evidence|not.*help/i],
        ['Lowers potassium', /potassium|k\+|hypokalaem/i],
        ['May increase cerebral oedema', /cerebral|brain|oedema|edema/i]
      ],
      model: 'Bicarbonate does not improve outcomes in DKA. It lowers potassium and may increase the risk of cerebral oedema. Fluids and insulin reverse the acidosis.'
    },
    'dka.management.kcl': {
      topic: 'Potassium during insulin',
      question: 'Insulin is running and potassium replacement was missed. Explain what happens to serum potassium and why it matters.',
      keyPoints: [
        ['Insulin moves potassium into cells', /insulin.*(shift|move|push|drive|into cells)|into cells.*potassium|potassium.*into cells/i],
        ['Total body potassium is already depleted in DKA', /total body|depleted|deficit|low.*store|low.*total/i],
        ['Hypokalaemia can cause arrhythmia or cardiac arrest', /arrhythm|cardiac|arrest|ecg|fatal|heart/i]
      ],
      model: 'Insulin moves potassium from the blood into cells. Total body potassium is already low in DKA even when serum K looks normal. Without replacement, serum potassium falls and can cause dangerous arrhythmias.'
    },
    'dka.management.order': {
      topic: 'Fluids before insulin',
      question: 'Insulin was started before any saline bolus. Why must fluids come first in DKA?',
      keyPoints: [
        ['Children with DKA are volume depleted', /dehydrat|volume|depleted|dry|shock|hypovol/i],
        ['Insulin can drop blood pressure further', /blood pressure|hypotens|shock|vasodilat|drop.*pressure/i],
        ['Fluids restore circulation and kidney perfusion', /perfus|circulat|kidney|restore|refill/i]
      ],
      model: 'Children with DKA are volume depleted. Insulin can drop blood pressure further by causing vasodilation and shifting fluid into cells. Give fluids first to restore circulation and kidney perfusion.'
    },
    'dka.management.dextrose': {
      topic: 'Dextrose when glucose falls',
      question: 'Glucose fell below 250 mg/dL while ketones were still high. What should change, and why?',
      keyPoints: [
        ['Add dextrose 5% to the fluids', /dextrose|d5|glucose.*fluid|add.*sugar/i],
        ['Continue the insulin infusion', /continue.*insulin|keep.*insulin|do not stop.*insulin|insulin.*continue|insulin.*keep/i],
        ['Insulin is still needed to clear ketones', /ketone|acidosis/i],
        ['Dextrose protects against hypoglycaemia', /hypoglyc|low.*sugar|brain.*protect|protect.*brain/i]
      ],
      model: 'Add dextrose 5% to the IV fluids and continue the insulin infusion. Insulin is still needed to clear ketones, and dextrose protects the brain from hypoglycaemia.'
    },
    'dka.management.maintenance': {
      topic: 'Maintenance and deficit fluids',
      question: 'You missed maintenance fluids. What is the fluid plan after the first saline bolus in paediatric DKA?',
      keyPoints: [
        ['Maintenance fluids plus remaining deficit', /maintenance|deficit|replace/i],
        ['Given evenly over 48 hours', /48|slow|even|steady|over.*hours/i],
        ['Reassess circulation and watch sodium or conscious level', /reassess|sodium|conscious|gcs|neuro|watch/i]
      ],
      model: 'After the 10 mL/kg bolus, give maintenance fluids plus the remaining deficit evenly over 48 hours. Reassess circulation and watch sodium and conscious level.'
    },
    'dka.management.insulin': {
      topic: 'Starting the insulin infusion',
      question: 'Insulin infusion was missing. What does insulin do in DKA, and how is the infusion started?',
      keyPoints: [
        ['Stops the liver making ketones or lowers glucose', /ketone|liver|glucose|sugar/i],
        ['Start after fluids are running', /after.*fluid|once.*fluid|fluid.*first|after.*bolus|after.*resusc/i],
        ['Insulin infusion (for example 0.05 U/kg/h), continued until ketones clear', /infusion|0\.05|drip|continu|until.*clear/i]
      ],
      model: 'Insulin stops the liver making ketones and lowers glucose. Start it at 0.05 U/kg/h after fluids are running, and continue until ketones clear.'
    },
    'dka.safety.hypokalemia': {
      topic: 'Hypokalaemia during treatment',
      question: 'Serum potassium fell during treatment. Explain the mechanism and how you prevent it.',
      keyPoints: [
        ['Insulin moves potassium from blood into cells', /insulin.*(shift|move|push|drive)|into cells/i],
        ['Total body potassium is already low in DKA', /total body|depleted|deficit|low.*store/i],
        ['Add KCl to the fluids and monitor potassium or ECG', /kcl|potassium.*fluid|replace|monitor|ecg/i]
      ],
      model: 'Insulin moves potassium from the blood into cells, and total body potassium is already low in DKA. Add KCl to the fluids and monitor potassium and the ECG.'
    },
    'dka.safety.hypoglycemia': {
      topic: 'Hypoglycaemia during treatment',
      question: 'The patient became hypoglycaemic. What caused it and how should it have been prevented?',
      keyPoints: [
        ['Insulin kept lowering glucose and no dextrose was added', /insulin.*(lower|continu|running)|no dextrose|without dextrose|dextrose.*not/i],
        ['Add dextrose 5% when glucose falls below 250 mg/dL', /dextrose|d5|250|when.*glucose.*fall|below.*250/i],
        ['Keep insulin running and check glucose regularly', /continu.*insulin|keep.*insulin|check.*glucose|monitor.*glucose|hourly/i]
      ],
      model: 'Insulin kept lowering glucose after it fell below 250 mg/dL, and no dextrose was added. Add dextrose 5% at that point, continue insulin to clear ketones, and check glucose hourly.'
    },
    'dka.safety.cerebralEdema': {
      topic: 'Cerebral oedema',
      question: 'What signs suggest cerebral oedema in DKA and why is it dangerous?',
      keyPoints: [
        ['Headache, vomiting, or falling conscious level', /headache|vomit|drows|conscious|gcs|irritab|confus/i],
        ['Falling heart rate with rising blood pressure', /brady|slow.*heart|falling.*heart|heart.*slow|blood pressure.*ris|hypertens|rising.*pressure/i],
        ['Urgent treatment: senior help and mannitol or hypertonic saline', /mannitol|hypertonic|3%|salty|senior|icu|urgent/i]
      ],
      model: 'Headache, vomiting, falling conscious level, irritability, and a falling heart rate with rising blood pressure suggest cerebral oedema. Call senior help and give mannitol or hypertonic saline.'
    },
    'dka.safety.unresolved': {
      topic: 'Why the patient did not stabilise',
      question: 'The patient did not stabilise. Which missing steps kept ketoacidosis going?',
      keyPoints: [
        ['Fluids or insulin missing', /fluid|insulin|missing|bolus|maintenance/i],
        ['Potassium replacement missing or potassium low', /potassium|kcl|k\+/i],
        ['Dextrose not added when glucose fell, or glucose out of range', /dextrose|glucose|dehydrat|cerebral|oedema|arrhythm/i]
      ],
      model: 'Ketoacidosis continues if fluids, insulin, or potassium are missing, or if dextrose is not added when glucose falls. Recheck each step and reassess.'
    },
    'dka.perfect': {
      topic: 'Stretch question',
      question: 'Aster has a glucose of 210 mg/dL, ketones are still 2.5 mmol/L, and she is alert. Explain your next 30 minutes and why you do not stop insulin.',
      keyPoints: [
        ['Continue insulin', /continu.*insulin|keep.*insulin|do not stop.*insulin|insulin.*continu/i],
        ['Dextrose 5% if it is not running', /dextrose|d5/i],
        ['Continue potassium and check glucose', /potassium|kcl|check.*glucose|hourly|monitor/i],
        ['Insulin is needed until ketones and the anion gap clear', /ketone|anion gap|acidosis.*clear|clear.*acidosis/i]
      ],
      model: 'Continue insulin. Add dextrose 5% if it is not running, keep potassium replacement going, and check glucose hourly. Do not stop insulin until ketones and the anion gap clear.'
    },
    'dka.perfect.extra': {
      topic: 'Stretch question',
      question: 'Aster is stable and ready for the ward. What should she and her family be taught before discharge?',
      keyPoints: [
        ['Never stop insulin', /never stop|do not stop|insulin.*lifelong|needs insulin.*life/i],
        ['Check glucose or ketones when unwell', /check.*glucose|monitor.*glucose|ketone.*test|blood sugar.*test|check.*ketone/i],
        ['Sick-day rules and when to seek help', /sick|vomit|emergency|seek.*help|hospital|hydrat/i]
      ],
      model: 'Teach that insulin is lifelong and must never be stopped. Explain home glucose and ketone checks, sick-day rules, and when to come to hospital immediately: vomiting, deep breathing, or drowsiness.'
    }
  },

  ana: {
    'ana.diagnosis': {
      topic: 'Recognising anaphylaxis',
      question: 'What makes this anaphylaxis rather than acute severe asthma?',
      keyPoints: [
        ['Sudden onset minutes after a known trigger (bee sting)', /bee|sting|minutes|rapid|sudden|trigger/i],
        ['Skin or mucosal signs: hives, swollen lips or tongue', /hive|urticar|rash|itch|lip|tongue|swell|mucosa/i],
        ['Airway or breathing involvement: wheeze, stridor, throat tightness', /wheeze|stridor|airway|throat|breath|bronchospasm/i],
        ['Low blood pressure or signs of shock', /blood pressure|hypotens|dizz|faint|shock|collapse|82\/48/i]
      ],
      model: 'Anaphylaxis comes minutes after a trigger and involves more than one system: skin or mucosal swelling, airway or breathing problems, and low blood pressure. Asthma does not cause hives, lip and tongue swelling, or shock.'
    },
    'ana.history': {
      topic: 'Key history',
      question: 'You did not uncover all the key history. Name two questions you would ask Dawit and what each answer would tell you.',
      keyPoints: [
        ['Trigger or exposure', /bee|sting|trigger|exposure|food|drug/i],
        ['Timing or speed of onset', /how long|when|minute|timing|onset/i],
        ['Breathing, throat or swelling', /breath|throat|tongue|swell|wheez/i],
        ['Dizziness or fainting', /dizz|faint|light.?head/i]
      ],
      model: 'Ask what happened and when, because a rapid onset after a bee sting points to anaphylaxis. Ask about breathing, throat swelling, and dizziness, which show airway and blood pressure involvement.'
    },
    'ana.exam': {
      topic: 'Focused examination',
      question: 'Which focused examination findings would you look for in suspected anaphylaxis?',
      keyPoints: [
        ['Airway: swelling of lips, tongue, voice change, stridor', /airway|tongue|lip|stridor|voice|swell|muffl/i],
        ['Lungs: wheeze, respiratory rate, oxygen saturation', /wheeze|lung|chest|breath|respiratory|oxygen|saturat|spo2/i],
        ['Skin: urticaria, flushing, itching', /skin|hive|urticar|rash|flush|itch/i],
        ['Vital signs and perfusion: low blood pressure, fast heart rate, capillary refill', /blood pressure|bp|heart rate|tachy|pulse|perfus|capillary|map/i]
      ],
      model: 'Check the airway for lip and tongue swelling, voice change, or stridor. Listen for wheeze and check oxygen. Look for hives and flushing, and measure blood pressure, heart rate, and capillary refill for shock.'
    },
    'ana.firstline.general': {
      topic: 'First-line treatment',
      question: 'Why is IM adrenaline the first-line treatment for anaphylaxis?',
      keyPoints: [
        ['Alpha-1 raises blood pressure and reduces swelling', /alpha|vasoconstrict|blood pressure|pressure.*up|swelling|oedema|edema/i],
        ['Beta-2 opens the airways and stops mast cells releasing more mediators', /beta.?2|bronchodilat|airway|open|mast cell|mediator/i],
        ['Beta-1 supports the heart', /beta.?1|heart|contract|inotrop|cardiac/i],
        ['It is given early, intramuscularly into the thigh', /early|first|immediate|intramuscular|\bim\b|thigh/i]
      ],
      model: 'Adrenaline acts on three receptors at once. Alpha-1 constricts vessels and reduces swelling. Beta-1 supports the heart. Beta-2 opens the airways and stops mast cells releasing more mediators. Give it early, intramuscularly into the thigh.'
    },
    'ana.firstline.wrong': {
      topic: 'The dangerous IV push',
      question: 'Explain why a 1 mg IV push of undiluted adrenaline is dangerous, and state the correct dose and route.',
      keyPoints: [
        ['Severe hypertension or myocardial ischaemia', /hypertens|blood pressure.*spike|spike|ischaem|chest pain|myocard/i],
        ['Ventricular arrhythmia', /arrhythm|ventricul|tachycardia|v.?tach|ectopy/i],
        ['Correct dose and route: 0.5 mg (1:1000) IM into the anterolateral thigh', /0\.5|1:1000|intramuscular|\bim\b|thigh|anterolateral/i]
      ],
      model: 'A 1 mg undiluted IV push is about 20 times a titrated IV bolus. It causes severe hypertension, myocardial ischaemia, and ventricular arrhythmia. The correct treatment is 0.5 mg of 1:1000 intramuscularly into the anterolateral thigh.'
    },
    'ana.firstline.delay': {
      topic: 'Adrenaline delayed',
      question: 'What changes in the patient in the five minutes before a delayed adrenaline dose?',
      keyPoints: [
        ['Airway swelling worsens; wheeze or stridor increases', /airway|swell|tongue|throat|wheez|stridor|bronchospasm/i],
        ['Blood pressure falls and shock worsens', /blood pressure|bp|pressure|shock|hypotens|collapse/i],
        ['Oxygen falls and the risk of cardiac arrest rises', /oxygen|spo2|saturat|hypox|arrest|cardiac|fatal|death/i]
      ],
      model: 'Airway swelling and wheeze worsen, blood pressure falls further, and oxygen drops. The risk of cardiac arrest and death rises with every minute without IM adrenaline.'
    },
    'ana.supportive': {
      topic: 'Supportive care',
      question: 'After IM adrenaline, which supportive steps matter in anaphylaxis?',
      keyPoints: [
        ['Oxygen', /oxygen|high.?flow|non.?rebreather/i],
        ['IV fluids for hypotension', /fluid|bolus|crystalloid|saline|iv/i],
        ['Lying flat with legs raised', /lie.*flat|legs.*raised|position|supine/i],
        ['Call for senior or emergency help', /call.*help|senior|icu|resus|team|emergency/i]
      ],
      model: 'Give high-flow oxygen, IV fluids for low blood pressure, and lie the patient flat with legs raised. Call senior and emergency help. Reassess and repeat IM adrenaline after five minutes if not improving.'
    },
    'ana.safety.arrest': {
      topic: 'Cardiac arrest in anaphylaxis',
      question: 'A patient with anaphylaxis becomes unresponsive and pulseless. What must happen, and what could have prevented it?',
      keyPoints: [
        ['Start CPR and call the resuscitation team', /cpr|resuscitat|compression|arrest|resus|advanced/i],
        ['Give IM adrenaline early; repeat every five minutes', /adrenaline.*(early|first|immediate|im|intramuscular)|repeat.*5|five minutes/i],
        ['Early recognition and treatment with the right route and dose', /early|recogni|route|dose|intramuscular|\bim\b|delay/i]
      ],
      model: 'Call for help, start CPR, and follow the resuscitation algorithm with adrenaline repeated every five minutes. The arrest is prevented by recognising anaphylaxis early and giving IM adrenaline immediately in the correct dose.'
    },
    'ana.safety.unresolved': {
      topic: 'Why the patient did not stabilise',
      question: 'The patient has not stabilised. Which steps kept the anaphylaxis going?',
      keyPoints: [
        ['IM adrenaline missing or not repeated after five minutes', /adrenaline|epinephrine|repeat|5 min|five min|missing|not given/i],
        ['Oxygen or fluids missing', /oxygen|fluid|bolus|iv/i],
        ['Airway or blood pressure still compromised: call help, reassess', /airway|blood pressure|bp|swell|help|reassess|senior/i]
      ],
      model: 'Anaphylaxis continues if IM adrenaline is missing or not repeated after five minutes, if oxygen or fluids are missing, or if the airway and blood pressure are still not supported. Reassess every step and call for help.'
    },
    'ana.perfect': {
      topic: 'Stretch question',
      question: 'Ten minutes after IM adrenaline and fluids, Dawit is stable. The wheeze returns while he is waiting. What do you do and why?',
      keyPoints: [
        ['Repeat IM adrenaline at the 5-minute mark or sooner if not improving', /repeat.*adrenaline|adrenaline.*again|second dose|im.*again|5 min|five min/i],
        ['Reassess airway, breathing, and blood pressure', /reassess|airway|breath|blood pressure|bp|spo2|oxygen/i],
        ['Observe for a biphasic reaction and keep fluids or oxygen going', /observe|observation|biphasic|monitor|adm|fluid|oxygen/i]
      ],
      model: 'Repeat IM adrenaline 0.5 mg into the other thigh and reassess the airway, breathing, and blood pressure. Keep oxygen and fluids going, call for help, and observe for at least six hours because a biphasic reaction can return.'
    },
    'ana.perfect.extra': {
      topic: 'Stretch question',
      question: 'Dawit is stable and ready for discharge. What must he be told and given before leaving?',
      keyPoints: [
        ['Adrenaline auto-injector and training to use it', /auto.?injector|epipen|adrenaline.*inject|pen|device|train|show.*how/i],
        ['Avoid the trigger and carry allergy information', /avoid|bee|sting|trigger|allergy.*card|alert|medical.*alert/i],
        ['Seek emergency care if symptoms return; risk of biphasic reaction', /return|again|biphasic|emergency|call|help|second/i]
      ],
      model: 'Give Dawit an adrenaline auto-injector and show him how and when to use it. Advise him to avoid the trigger, carry allergy information, and seek emergency care immediately if breathing symptoms return, because a biphasic reaction can occur.'
    }
  }
};

export function getVivaItem(caseId, itemId) {
  if (!Object.prototype.hasOwnProperty.call(VIVA_ITEMS, caseId)) return null;
  const bank = VIVA_ITEMS[caseId];
  if (!Object.prototype.hasOwnProperty.call(bank, itemId)) return null;
  return bank[itemId] || bank[caseId + '.perfect'];
}

function resolveVivaId(caseId, row, flags) {
  const L = row.label || '';
  const note = row.note || '';
  if (/^Diagnosis/i.test(L)) return caseId + '.diagnosis';
  if (/history/i.test(L)) return caseId + '.history';
  if (/examin/i.test(L)) return caseId + '.exam';
  if (/investigat/i.test(L)) return caseId + '.tests';
  if (caseId === 'dka') {
    if (/Management/i.test(L)) {
      if (/bicarbonate given unnecessarily/i.test(note)) return 'dka.management.bicarbonate';
      if (/missing potassium/i.test(note)) return 'dka.management.kcl';
      if (/insulin must follow fluids/i.test(note)) return 'dka.management.order';
      if (/dextrose not added|dextrose added too early/i.test(note)) return 'dka.management.dextrose';
      if (/missing maintenance/i.test(note)) return 'dka.management.maintenance';
      if (/missing insulin/i.test(note)) return 'dka.management.insulin';
      if (/missing iv access/i.test(note)) return 'dka.management.order';
      return 'dka.management.kcl';
    }
    if (/Safety/i.test(L)) {
      if (flags.hypokalemia || flags.arrhythmia) return 'dka.safety.hypokalemia';
      if (flags.hypoglycemia) return 'dka.safety.hypoglycemia';
      if (flags.cerebralEdema) return 'dka.safety.cerebralEdema';
      return 'dka.safety.unresolved';
    }
  } else {
    if (/First-line/i.test(L)) {
      if (flags.wrongEpi) return 'ana.firstline.wrong';
      if (/not given immediately/i.test(note)) return 'ana.firstline.delay';
      return 'ana.firstline.general';
    }
    if (/Supportive/i.test(L)) return 'ana.supportive';
    if (/Safety/i.test(L)) {
      if (flags.arrest) return 'ana.safety.arrest';
      return 'ana.safety.unresolved';
    }
  }
  return caseId + '.perfect';
}

export function pickVivaItem(caseId, report) {
  const bank = VIVA_ITEMS[caseId];
  if (!bank) return null;
  const rows = (report && Array.isArray(report.breakdown) ? report.breakdown : [])
    .map((b, i) => ({ label: String(b.label || ''), got: Number(b.got) || 0, max: Number(b.max) || 0, note: String(b.note || ''), i }));
  let top = null;
  for (const r of rows) {
    r.lost = r.max - r.got;
    if (!top || r.lost > top.lost) top = r; // ties keep the earlier breakdown row
  }
  const perfect = caseId + '.perfect';
  if (!top || top.lost < 2.5) return { id: perfect, item: bank[perfect], stretch: true };
  const id = resolveVivaId(caseId, top, (report && report.flags) || {});
  return { id, item: bank[id] || bank[perfect], stretch: false };
}

export function parseViva(text) {
  const m = String(text || '').match(/^\s*SCORE:\s*([0-2])\s*\nFEEDBACK:\s*([\s\S]+)$/i);
  if (!m) return null;
  return { score: Number(m[1]), feedback: m[2].trim() };
}

export function scriptedViva(item, answer) {
  const text = String(answer || '').toLowerCase();
  const hits = (item.keyPoints || []).filter(([, re]) => re.test(text)).length;
  const score = hits >= 2 ? 2 : hits >= 1 ? 1 : 0;
  return {
    score,
    feedback: 'Scripted keyword check: ' + hits + ' of ' + (item.keyPoints || []).length + ' key ideas found. Read the model answer and judge your own.',
    scripted: true,
    hits
  };
}

export const VIVA_LABELS = { 2: '2 / 2 Strong answer', 1: '1 / 2 Almost there', 0: '0 / 2 Not yet' };
