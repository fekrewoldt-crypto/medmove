// Skill Drill content: eight core emergency procedures, each as an ordered list of steps with a
// one-line reason, plus common wrong moves (distractors) with the reason they are wrong.
// Draft teaching content aligned with the cited guidance below. Not clinically reviewed; not for
// patient care. Each drill links to the concept ids in js/core/concepts.js it practises.
export const DRILLS = [
  {
    id: 'anaphylaxis', title: 'Anaphylaxis in an adult', system: 'immune', concepts: ['anaphylaxis'],
    blurb: 'Swollen lips, wheeze and falling blood pressure after a trigger. Get the order right under pressure.',
    steps: [
      { text: 'Recognise the reaction and call for help', why: 'Sudden airway swelling, wheeze or hypotension after a trigger is an emergency. Say it out loud and get more hands.' },
      { text: 'Remove the trigger if it is still present', why: 'Stopping further exposure, such as removing the sting or stopping the infusion, limits the reaction.' },
      { text: 'Give adrenaline 0.5 mg IM into the mid-outer thigh', why: 'IM adrenaline is the first-line drug and works within minutes; the thigh gives the fastest absorption.' },
      { text: 'Lay the patient flat and raise the legs', why: 'Lying flat keeps blood returning to the heart; standing a patient up can cause sudden cardiac arrest.' },
      { text: 'Give high-flow oxygen', why: 'Oxygen supports the tissues while adrenaline takes effect.' },
      { text: 'Give a rapid IV crystalloid bolus if hypotensive', why: 'A fluid bolus treats the vasodilation and capillary leak of anaphylactic shock.' },
      { text: 'Repeat IM adrenaline after 5 minutes if there is no improvement', why: 'Adrenaline is repeated every 5 minutes while the patient stays unstable.' },
      { text: 'Add antihistamine and corticosteroid only after adrenaline', why: 'They help itching and wheeze but do not treat airway obstruction or shock, and must never delay adrenaline.' }
    ],
    distractors: [
      { text: 'Give undiluted IV adrenaline 1 mg as a bolus', why: 'An IV bolus of 1:1000 adrenaline causes arrhythmia and dangerous hypertension. It is never the first move.' },
      { text: 'Give an oral antihistamine first and observe', why: 'Antihistamines do not treat airway swelling or shock, and they delay the drug that saves life.' },
      { text: 'Sit the patient upright and wait for an allergy test', why: 'Sitting upright worsens hypotension, and an allergy test has no place in acute treatment.' }
    ],
    refs: [{ org: 'Resuscitation Council UK', title: 'Anaphylaxis: Guidelines for healthcare providers', year: 2021, link: 'https://www.resus.org.uk/library/additional-guidance/guidance-anaphylaxis' }]
  },
  {
    id: 'dka', title: 'Diabetic ketoacidosis: the first hour', system: 'endocrine', concepts: ['insulin_signalling', 'potassium_homeostasis', 'acid_base_balance'],
    blurb: 'Drowsy, thirsty, deep fast breathing and ketones. Fluids, potassium and insulin, in that order.',
    steps: [
      { text: 'Assess airway, breathing and circulation, and get IV access', why: 'The ABC assessment comes before any drug, with cardiac monitoring and IV access.' },
      { text: 'Confirm DKA: glucose, blood ketones, blood gas, urea and electrolytes', why: 'DKA needs hyperglycaemia, ketonaemia and acidosis documented together.' },
      { text: 'Start 0.9% sodium chloride to restore circulation', why: 'Volume depletion is the first problem to correct. Crystalloid restores perfusion and renal clearance.' },
      { text: 'Check potassium and add it to the fluid when it is below 5.5 mmol/L', why: 'Insulin drives potassium into cells, and total body potassium is already low even when the plasma level looks normal.' },
      { text: 'Start a fixed-rate IV insulin infusion at 0.1 units/kg/h', why: 'Start insulin only when potassium is above 3.3 mmol/L and fluid is running.' },
      { text: 'Add 10% dextrose when glucose falls below about 14 mmol/L (250 mg/dL)', why: 'Dextrose lets insulin keep clearing ketones without risking hypoglycaemia.' },
      { text: 'Check glucose and ketones hourly', why: 'The infusion is adjusted from the ketone and glucose trend, not from one reading.' },
      { text: 'Continue insulin until ketones clear, then treat the precipitant', why: 'Ketoacidosis is over when ketones clear and the patient can eat. The trigger (infection, missed insulin) needs its own treatment.' }
    ],
    distractors: [
      { text: 'Start insulin before checking potassium', why: 'A normal or high plasma potassium hides low body stores. Insulin then drops it dangerously.' },
      { text: 'Give sodium bicarbonate routinely', why: 'Bicarbonate adds risk of hypokalaemia, cerebral oedema and tissue hypoxia. It is not routine in DKA.' },
      { text: 'Stop insulin once the glucose is normal', why: 'Ketones are cleared by insulin. Stopping it early lets ketoacidosis return.' }
    ],
    refs: [{ org: 'Joint British Diabetes Societies for Inpatient Care', title: 'The management of diabetic ketoacidosis in adults', year: 2023, link: 'https://jbds.ipc.ac.uk/' }]
  },
  {
    id: 'bls', title: 'Adult basic life support: cardiac arrest', system: 'cardio', concepts: ['cardiac_output', 'shock'],
    blurb: 'A collapsed adult who is not breathing normally. Recognise, call, compress, defibrillate.',
    steps: [
      { text: 'Check for a response and shout for help', why: 'The first step is recognising arrest and summoning the team.' },
      { text: 'Open the airway and check for normal breathing for 10 seconds', why: 'Agonal gasps are not normal breathing. Treat them as cardiac arrest.' },
      { text: 'Call the emergency number and ask for the automated defibrillator', why: 'Call for help and the AED early, without leaving the patient alone if you can.' },
      { text: 'Start chest compressions: 30 in a row, 5 to 6 cm deep, 100 to 120 per minute', why: 'Early, deep, fast compressions keep blood going to the brain and heart.' },
      { text: 'Give 2 rescue breaths, then continue 30 compressions to 2 breaths', why: 'Compressions and ventilations alternate at 30:2 when there is no advanced airway.' },
      { text: 'Attach the defibrillator and follow its voice prompts', why: 'The AED analyses the rhythm and tells you when to shock and when to stand clear.' },
      { text: 'Continue CPR until the team takes over or the patient shows signs of life', why: 'Do not pause for extra checks. Minimise every interruption in compressions.' }
    ],
    distractors: [
      { text: 'Give 5 abdominal thrusts', why: 'Abdominal thrusts treat choking, not cardiac arrest.' },
      { text: 'Pause compressions for a full minute to feel for a pulse', why: 'Long pauses reduce survival. Any pulse check stays under 10 seconds.' },
      { text: 'Give rescue breaths only and skip compressions', why: 'Compressions circulate oxygenated blood. They are never skipped in cardiac arrest.' }
    ],
    refs: [{ org: 'Resuscitation Council UK', title: 'Adult basic life support guidelines', year: 2021, link: 'https://www.resus.org.uk/library/2021-resuscitation-guidelines/adult-basic-life-support-guidelines' }]
  },
  {
    id: 'sepsis', title: 'Sepsis: the first hour', system: 'immune', concepts: ['shock'],
    blurb: 'Fever, fast breathing and confusion from an infection. The hour-one bundle, in order.',
    steps: [
      { text: 'Recognise sepsis: infection with new organ dysfunction', why: 'A suspected infection that makes the patient acutely unwell is time-critical.' },
      { text: 'Measure serum lactate', why: 'Lactate marks hypoperfusion and tracks the response to fluids.' },
      { text: 'Take blood cultures before antibiotics', why: 'Cultures taken before the first dose identify the organism without delaying treatment.' },
      { text: 'Give broad-spectrum IV antibiotics within one hour', why: 'Every hour of delay in septic shock increases mortality.' },
      { text: 'Give IV crystalloid 30 mL/kg if hypotensive or lactate is 4 mmol/L or more', why: 'Fluids restore circulating volume in the first hour.' },
      { text: 'Start noradrenaline if MAP stays below 65 after fluids', why: 'Vasopressors restore perfusion pressure when fluids alone are not enough.' },
      { text: 'Reassess fluid status and perfusion, and control the source', why: 'The response guides further fluids. Drains and devices remove the source.' }
    ],
    distractors: [
      { text: 'Wait for blood culture results before starting antibiotics', why: 'Waiting for cultures costs lives. Give antibiotics within the hour.' },
      { text: 'Give antihistamines and observe', why: 'That is allergy management. Sepsis needs cultures, antibiotics, fluids and source control.' },
      { text: 'Start vasopressors before any fluids in hypotensive sepsis', why: 'Fluids come first for hypotension. Vasopressors are added if the MAP stays low.' }
    ],
    refs: [{ org: 'Surviving Sepsis Campaign', title: 'Hour-1 Bundle', year: 2018, link: 'https://www.sccm.org/survivingsepsis/hour-1-bundle' }]
  },
  {
    id: 'hypoglycaemia', title: 'Hypoglycaemia in a conscious adult', system: 'endocrine', concepts: ['glucose_homeostasis', 'insulin_signalling'],
    blurb: 'Sweating, shaking and confusion in a patient on insulin. The treat, recheck, protect sequence.',
    steps: [
      { text: 'Check a capillary blood glucose', why: 'Confirm low glucose before treating, and measure the level to know the severity.' },
      { text: 'Give 15 to 20 g of fast-acting oral carbohydrate if the patient can swallow', why: 'Conscious patients are treated with rapid glucose: juice, glucose tablets or 3 to 4 teaspoons of sugar.' },
      { text: 'Recheck the glucose after 15 minutes', why: 'Treatment is repeated until glucose is above 4 mmol/L (72 mg/dL).' },
      { text: 'Repeat the fast-acting carbohydrate if the glucose is still low', why: 'Another dose of rapid glucose is the right next step.' },
      { text: 'Give a long-acting carbohydrate snack once glucose recovers', why: 'A snack such as a slice of bread stops the glucose falling again.' },
      { text: 'Find and treat the cause, and review the insulin or tablet doses', why: 'Too much insulin, missed meals and kidney failure are common causes. The dose or plan needs review.' }
    ],
    distractors: [
      { text: 'Give a long-acting starchy carbohydrate first', why: 'Starches are absorbed slowly and will not raise low glucose quickly.' },
      { text: 'Give extra insulin for the confusion', why: 'Insulin lowers glucose further. It is never used for hypoglycaemia.' },
      { text: 'Give oral glucose to an unconscious patient', why: 'Unresponsive patients cannot swallow safely and risk aspiration. They need IV glucose or IM glucagon.' }
    ],
    refs: [{ org: 'Joint British Diabetes Societies for Inpatient Care', title: 'The management of hypoglycaemia in adults with diabetes mellitus', year: 2023, link: 'https://jbds.ipc.ac.uk/' }]
  },
  {
    id: 'status', title: 'Convulsive status epilepticus', system: 'neuro', concepts: ['synaptic_transmission', 'action_potential'],
    blurb: 'A seizure that will not stop after 5 minutes. Protect, give the first drug, then escalate.',
    steps: [
      { text: 'Protect the airway, position the patient and give oxygen', why: 'Safe positioning and oxygen come first while the seizure continues.' },
      { text: 'Check a capillary blood glucose', why: 'Hypoglycaemia causes and worsens seizures and needs immediate correction.' },
      { text: 'Get IV access and note the time the seizure started', why: 'The clock decides the next drug choice, and time is running.' },
      { text: 'Give a benzodiazepine: IV lorazepam or IM midazolam', why: 'A benzodiazepine is first-line for ongoing convulsive seizures.' },
      { text: 'Repeat the benzodiazepine once if the seizure continues after 5 minutes', why: 'A single repeat is allowed. Beyond that, escalation is needed.' },
      { text: 'Load an IV anti-epileptic drug such as levetiracetam or phenytoin', why: 'Second-line treatment stops seizures that continue after the benzodiazepines.' },
      { text: 'Call the anaesthetic team for anaesthesia and ventilation if seizures continue', why: 'Refractory status needs airway protection, anaesthesia and critical care.' },
      { text: 'Treat the cause: infection, metabolic disturbance or raised pressure', why: 'The seizure may stop. The cause is what brings it back.' }
    ],
    distractors: [
      { text: 'Give three doses of benzodiazepine in a row', why: 'Beyond one repeat, respiratory depression and hypotension rise. Escalate to an anti-epileptic drug.' },
      { text: 'Force the mouth open and restrain the limbs', why: 'This causes injuries. Airway protection and oxygen are what is needed.' },
      { text: 'Wait for 30 minutes of seizure before treating', why: 'Treatment starts at 5 minutes. The longer a seizure lasts, the harder it is to stop.' }
    ],
    refs: [{ org: 'National Institute for Health and Care Excellence', title: 'Epilepsies in children, young people and adults (NG217)', year: 2022, link: 'https://www.nice.org.uk/guidance/ng217' }]
  },
  {
    id: 'asthma', title: 'Acute severe asthma in an adult', system: 'resp', concepts: ['airway_resistance', 'alveolar_ventilation'],
    blurb: 'Tight chest, wheeze, cannot finish a sentence. Oxygen, bronchodilators, steroids, then escalate.',
    steps: [
      { text: 'Assess severity and sit the patient upright', why: 'Breathlessness, a tight chest and exhaustion mark a severe attack. Upright lets the diaphragm move.' },
      { text: 'Give high-flow oxygen to target 94 to 98%', why: 'Hypoxia drives arrhythmia and cardiac arrest.' },
      { text: 'Give inhaled salbutamol by nebuliser or spacer', why: 'A short-acting beta-2 agonist relieves bronchoconstriction.' },
      { text: 'Add inhaled ipratropium', why: 'Ipratropium adds bronchodilation in a severe attack.' },
      { text: 'Give oral or IV corticosteroid', why: 'Steroids reduce the airway inflammation. They act over hours, so give them early.' },
      { text: 'Reassess the response to treatment', why: 'The decision to escalate depends on how the patient responds.' },
      { text: 'Give IV magnesium sulfate if the response is poor', why: 'Magnesium relaxes airway muscle in severe attacks not responding to first-line treatment.' },
      { text: 'Call critical care for exhaustion or rising carbon dioxide', why: 'Fatigue and a rising CO2 mean impending respiratory arrest, which needs ventilation.' }
    ],
    distractors: [
      { text: 'Give a beta-blocker to slow the heart', why: 'Beta-blockers cause bronchospasm and are dangerous in asthma.' },
      { text: 'Sedate the patient to reduce breathlessness', why: 'Sedation depresses breathing and can cause arrest. It is unsafe.' },
      { text: 'Give oral antibiotics routinely', why: 'Most attacks are not bacterial. Antibiotics do not treat bronchospasm.' }
    ],
    refs: [{ org: 'BTS and SIGN', title: 'British guideline on the management of asthma', year: 2019, link: 'https://www.brit-thoracic.org.uk/quality-improvement/guidelines/asthma/' }]
  },
  {
    id: 'choking', title: 'Choking adult: foreign body airway obstruction', system: 'resp', concepts: ['pulmonary_ventilation', 'gas_exchange'],
    blurb: 'A patient who cannot speak, cough or breathe after a meal. Back blows, then abdominal thrusts.',
    steps: [
      { text: 'Encourage coughing', why: 'An effective cough is better than any thrust. Watch, and let them cough.' },
      { text: 'Call for help if the cough becomes ineffective', why: 'A weak cough and an inability to speak mean the airway is obstructed.' },
      { text: 'Give up to 5 back blows between the shoulder blades', why: 'Back blows raise intrathoracic pressure to dislodge the object.' },
      { text: 'Give up to 5 abdominal thrusts if back blows fail', why: 'Abdominal thrusts force air from the lungs up the airway.' },
      { text: 'Alternate back blows and abdominal thrusts', why: 'Cycle the two manoeuvres while waiting for help.' },
      { text: 'Start CPR if the patient becomes unresponsive', why: 'Lower an unconscious choking patient to the floor and start CPR, looking in the mouth at compressions.' }
    ],
    distractors: [
      { text: 'Sweep the mouth with a finger to find the object', why: 'A blind finger sweep can push the object deeper. Look only if you can see it.' },
      { text: 'Give water to wash the food down', why: 'Drinking causes aspiration. The airway is obstructed.' },
      { text: 'Lie the patient flat and wait', why: 'Waiting wastes the air still in the lungs. Act now.' }
    ],
    refs: [{ org: 'Resuscitation Council UK', title: 'Adult basic life support guidelines', year: 2021, link: 'https://www.resus.org.uk/library/2021-resuscitation-guidelines/adult-basic-life-support-guidelines' }]
  }
];
