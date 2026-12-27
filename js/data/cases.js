// Case content for MedMove. Findings and lab results are dynamic: they read the live simulation state.

const css = (v) => String(v);

export const CASES = {
  dka: {
    id: 'dka',
    title: 'The Thirsty Teen',
    short: 'Diabetic ketoacidosis',
    tag: 'Endocrine · Acid-base · Fluids',
    difficulty: 'Core case',
    timeEstimate: '10 min',
    accent: '#3ddc97',
    patient: { name: 'Aster Bekele', age: 15, sex: 'Female', weight: '45 kg', from: 'Gondar', role: 'Grade 9 student', complaint: 'Deep, fast breathing and drowsiness' },
    story: "Aster's mother brought her to the emergency department at dawn. For three days Aster has been drinking water constantly and urinating through the night. For two days she has vomited everything she eats. Last night she became sleepy and her breathing turned deep and fast. She has no known medical history and takes no medicines.",
    objectives: [
      'Recognise diabetic ketoacidosis from the history and focused examination.',
      'Order the four investigations that confirm it.',
      'Run the fluid, insulin, potassium and dextrose sequence safely.',
      'Avoid the classic mistakes: bicarbonate, insulin before fluids, missed potassium.'
    ],
    vitals: ['hr', 'sbp', 'rr', 'spo2', 'temp', 'gcs'],
    tabLabels: { ask: 'Ask & examine', tests: 'Order tests', treat: 'Treat & experiment', tutor: 'Ask the tutor' },
    advanceLabel: 'Let 30 min pass',
    advanceNote: 'The clock only moves when you press it. Think first, then let time pass.',
    historyChips: [
      { key: 'thirst', q: 'How long have you felt thirsty?', a: 'Three days now. I keep drinking water and I am still thirsty.' },
      { key: 'urination', q: 'Are you urinating more than usual?', a: 'Yes, all the time. I wake up many times at night to urinate.' },
      { key: 'weight', q: 'Have you lost weight?', a: 'My clothes feel loose. My mother says my face looks thinner.' },
      { key: 'vomiting', q: 'Have you been vomiting?', a: 'For two days. I cannot keep food or water down.' },
      { key: 'abdominal', q: 'Does your stomach hurt?', a: 'A little, here in the middle. It aches.' },
      { key: 'breathing', q: 'How is your breathing?', a: 'It became deep and fast last night. I cannot slow it down.' }
    ],
    historyKeywords: {
      thirst: /thirst|drink|water|dry/,
      urination: /urin|urine|pee|toilet|night/,
      weight: /weight|thin|lost/,
      vomiting: /vomit|throw up|nausea|sick/,
      abdominal: /stomach|tummy|abdom|belly|pain/,
      breathing: /breath|breathe|hyperventil|fast/,
      headache: /headache|head|drowsy|sleepy/,
      family: /family|brother|sister|mother|father|relative/
    },
    exams: [
      { id: 'look', label: 'General appearance', key: true, finding: (s, d) => 'Drowsy but rousable (GCS ' + d.gcs + '). Deep, sighing breaths. Dry lips. Sunken eyes.' },
      { id: 'dehydration', label: 'Hydration status', key: true, finding: (s, d) => s.dehydration >= 7 ? 'Capillary refill 3 s. Skin turgor reduced. Mucous membranes dry. Cold fingertips.' : 'Capillary refill 2 s. Skin turgor improving. Mucous membranes still a little dry.' },
      { id: 'kussmaul', label: 'Respiratory pattern', key: true, finding: (s, d) => s.ketones >= 1.5 ? 'Deep, rapid, laboured breathing (Kussmaul respiration). Air hunger. No wheeze.' : 'Breathing has slowed and settled as the acidosis clears.' },
      { id: 'acetone', label: 'Breath smell', key: true, finding: (s, d) => s.ketones >= 0.8 ? 'Sweet, fruity smell on the breath.' : 'The fruity smell is fading.' },
      { id: 'neuro', label: 'Neurological exam', key: false, finding: (s, d) => 'GCS ' + d.gcs + '. No neck stiffness. No focal weakness. Moves all four limbs.' },
      { id: 'abdomen', label: 'Abdominal exam', key: false, finding: () => 'Soft, mild diffuse tenderness, no guarding or rebound. Bowel sounds present.' }
    ],
    tests: [
      { id: 'glucose', label: 'Random blood glucose', panel: 'Bedside', key: true, result: (s, d) => Math.round(s.glucose) + ' mg/dL (' + (s.glucose / 18).toFixed(1) + ' mmol/L)' },
      { id: 'bloodGas', label: 'Venous blood gas', panel: 'Acid-base', key: true, result: (s, d) => 'pH ' + d.ph + ' · HCO3- ' + d.hco3 + ' mmol/L · PvCO2 ' + d.paco2 + ' mmHg' },
      { id: 'electrolytes', label: 'Electrolytes (Na, K, Cl)', panel: 'Chemistry', key: true, result: (s, d) => 'Na+ ' + Number(s.na).toFixed(1) + ' · K+ ' + s.k.toFixed(1) + ' · Cl- ' + Number(s.cl).toFixed(1) + ' mmol/L · Anion gap ' + d.ag + ' · Corrected Na ' + d.correctedNa },
      { id: 'ketones', label: 'Blood and urine ketones', panel: 'Chemistry', key: true, result: (s, d) => 'Blood beta-hydroxybutyrate ' + s.ketones.toFixed(1) + ' mmol/L · Urine ketones ' + (s.ketones > 2 ? '3+' : s.ketones > 0.8 ? '2+' : '1+') },
      { id: 'creatinine', label: 'Creatinine and urea', panel: 'Chemistry', key: false, result: (s, d) => 'Creatinine ' + (s.dehydration > 6 ? '1.3' : '0.9') + ' mg/dL · Urea ' + Math.round(16 + s.dehydration * 3) + ' mg/dL (pre-renal, from dehydration)' },
      { id: 'cbc', label: 'Full blood count', panel: 'Haematology', key: false, result: () => 'WBC 14.2 ×10⁹/L · Hb 13.1 g/dL · Platelets 340 ×10⁹/L. Stress leukocytosis, no infection source.' },
      { id: 'urinalysis', label: 'Urinalysis', panel: 'Bedside', key: false, result: (s, d) => 'Glucose ' + (s.glucose > 250 ? '3+' : s.glucose > 150 ? '2+' : '1+') + ' · Ketones ' + (s.ketones > 2 ? '3+' : s.ketones > 0.8 ? '2+' : '1+') + ' · No nitrites or leukocytes' },
      { id: 'ecg', label: 'ECG', panel: 'Bedside', key: false, result: (s, d, ecgNote) => ecgNote(s) }
    ],
    treatments: [
      { id: 'iv_access', label: 'IV access + monitor', sub: 'Two large-bore cannulas, cardiac monitor', tone: 'setup' },
      { id: 'bolus', label: '0.9% saline bolus', sub: '10 mL/kg = 450 mL IV', tone: 'fluid' },
      { id: 'maintenance', label: 'IV fluids: deficit + maintenance', sub: 'Deficit replaced over 48 hours', tone: 'fluid' },
      { id: 'insulin', label: 'Insulin infusion', sub: 'Regular insulin 0.05 U/kg/h IV', tone: 'drug' },
      { id: 'kcl', label: 'Potassium chloride', sub: '40 mEq/L added to IV fluids', tone: 'drug' },
      { id: 'dextrose', label: 'Dextrose 5%', sub: 'Add D5 to IV fluids when glucose < 250', tone: 'fluid' },
      { id: 'bicarbonate', label: 'Sodium bicarbonate', sub: '1 mEq/kg IV', tone: 'caution' },
      { id: 'mannitol', label: 'Mannitol 20%', sub: '0.5 g/kg IV over 15 min — for cerebral oedema', tone: 'drug' },
      { id: 'hss', label: 'Hypertonic saline 3%', sub: '5 mL/kg IV over 15 min — for cerebral oedema', tone: 'drug' }
    ],
    diagnoses: [
      { id: 'dka', label: 'Diabetic ketoacidosis (new-onset type 1 diabetes)' },
      { id: 'hhs', label: 'Hyperosmolar hyperglycaemic state' },
      { id: 'gastro', label: 'Severe gastroenteritis with dehydration' },
      { id: 'lactic', label: 'Lactic acidosis from sepsis' },
      { id: 'starvation', label: 'Starvation ketoacidosis' }
    ],
    vitalsMeta: {
      hr: { label: 'HR', unit: 'bpm', normal: [60, 100] },
      sbp: { label: 'BP', unit: 'mmHg', normal: [100, 140] },
      rr: { label: 'RR', unit: '/min', normal: [12, 20] },
      spo2: { label: 'SpO₂', unit: '%', normal: [94, 100] },
      temp: { label: 'Temp', unit: '°C', normal: [36.2, 37.5] },
      gcs: { label: 'GCS', unit: '/15', normal: [15, 15] }
    },
    body: 'dka',
    learn: {
      title: 'How diabetic ketoacidosis works',
      sub: 'Follow the chain from a missing hormone to a body in crisis, then watch treatment reverse each link.',
      steps: [
        { metrics: ['Insulin 0', 'Glucose rising'], title: 'Insulin is missing', organ: 'pancreas', text: 'Type 1 diabetes destroys the beta cells of the pancreas. The body stops making insulin, the key that lets glucose enter cells.', am: 'ኢንሱሊን አልተመረተም — ስኳር ወደ ሴሎች መግባት አይችልም።' },
        { metrics: ['Glucose 486 mg/dL', 'Cells starving'], title: 'Glucose piles up in the blood', organ: 'blood', text: 'Without insulin, glucose cannot enter muscle and fat. It builds up in the blood (here 486 mg/dL). The cells starve even in a sea of sugar.', am: 'ስኳር በደም ውስጥ ይከማቻል።' },
        { metrics: ['Ketones 4.2 mmol/L', 'Lipolysis on'], title: 'The body burns fat instead', organ: 'liver', text: 'Starving cells switch to burning fat. The liver turns fat into ketone bodies as an emergency fuel.', am: 'ሴሎች ጉልበት ለማግኘት ስብን ያቃጥላሉ፤ ኬቶኖች ይመረታሉ።' },
        { metrics: ['pH 7.12', 'HCO3 8 mmol/L', 'Anion gap 23'], title: 'Ketones turn the blood acidic', organ: 'blood', text: 'Ketones are acids. They consume the bicarbonate buffer, so pH falls to 7.12. This is a high anion gap metabolic acidosis.', am: 'ኬቶኖች የደምን አሲድነት ይጨምራሉ፤ pH ይቀንሳል።' },
        { metrics: ['RR 28/min', 'Kussmaul', 'Acetone breath'], title: 'The lungs try to blow off acid', organ: 'lungs', text: 'The brain drives deep, fast breathing (Kussmaul respiration) to remove carbon dioxide. The breath smells of acetone.', am: 'አዕምሮ አሲዱን ለማስወገድ ጥልቅና ፈጣን አተነፋፈስ እንዲደረግ ያዘዋል (Kussmaul)፤ ትንፋሹ የአሴቶን ሽታ ይኖረዋል።' },
        { metrics: ['Dehydration 9%', 'Urine glucose 3+'], title: 'Sugar drags water out of the body', organ: 'kidneys', text: 'Glucose spills into the urine and pulls water with it (osmotic diuresis). Polyuria, polydipsia, dehydration, falling blood pressure and a racing heart follow.', am: 'ትርፍ ስኳር ከሽንት ጋር ውሃ ይወስዳል — የሽንት መጠን ይጨምራል፣ ሰውነት ይደርቃል።' },
        { metrics: ['K+ 5.2 mmol/L', 'Total body K low'], title: 'Potassium shifts out of cells', organ: 'heart', text: 'Acidosis and insulin lack push potassium out of cells. Serum K+ looks normal or high (5.2), yet total body potassium is badly depleted.', am: 'አሲድነት ፖታሲየምን ከሴሎች ውጭ ያወጣል፤ ጠቅላላ ፖታሲየም ግን ይቀንሳል።' },
        { metrics: ['pH 7.33', 'K+ 4.6', 'Glucose 210'], title: 'Treatment reverses each step', organ: 'heart', text: 'Fluids refill the circulation. Insulin stops ketone production and moves glucose and potassium into cells. KCl replaces the deficit. Dextrose protects the brain when glucose falls. Bicarbonate is avoided.', am: 'ህክምናው እያንዳንዱን ደረጃ ይመልሳል — ፈሳሽ፣ ኢንሱሊን፣ ፖታሲየም፣ ዴክስትሮዝ።' }
      ],
      treatmentMap: [
        { name: 'IV fluids', text: 'Refill the circulation. Blood pressure rises, the heart rate settles, and the kidneys keep working.', tone: 'fluid' },
        { name: 'Insulin infusion', text: 'Stops the liver making ketones and moves glucose and potassium into cells. Give it after fluids.', tone: 'drug' },
        { name: 'Potassium chloride', text: 'Replaces the total body deficit as insulin drives K+ into cells. Prevents dangerous hypokalaemia.', tone: 'drug' },
        { name: 'Dextrose 5%', text: 'Added once glucose falls below 250 mg/dL so insulin can keep clearing ketones without causing hypoglycaemia.', tone: 'fluid' },
        { name: 'Bicarbonate', text: 'Not routine. It lowers potassium and increases cerebral oedema risk without improving outcomes.', tone: 'caution' }
      ]
    },
    quiz: [
      { q: 'A 15-year-old with 3 days of polyuria, vomiting and deep breathing has glucose 486 mg/dL, pH 7.12, HCO3- 8 mmol/L and ketones 4.2 mmol/L. What is the diagnosis?', options: ['Diabetic ketoacidosis', 'Hyperosmolar hyperglycaemic state', 'Severe gastroenteritis', 'Lactic acidosis from sepsis'], answer: 0, why: 'Hyperglycaemia plus ketonaemia plus high anion gap metabolic acidosis equals DKA. HHS has very high glucose and osmolarity but no significant ketosis or acidosis.' },
      { q: 'What is the correct first step in managing paediatric DKA?', options: ['IV saline bolus and fluids first, then insulin infusion', 'Insulin bolus first, then fluids', 'IV sodium bicarbonate first', 'No fluids until glucose falls'], answer: 0, why: 'Children with DKA are volume depleted. Fluids restore perfusion first. Insulin before fluids can cause sudden hypotension; bicarbonate is not routine.' },
      { q: 'Serum K+ is 5.2 mmol/L. Why do you add potassium to the IV fluids once insulin starts?', options: ['Total body potassium is depleted and insulin shifts K+ into cells, causing dangerous hypokalaemia', 'Because potassium is always low in DKA', 'To raise the pH', 'To lower the glucose faster'], answer: 0, why: 'Serum K+ looks normal or high because acidosis pushed it out of cells. Total body stores are low. Insulin drives K+ into cells, so without replacement hypokalaemia and arrhythmia follow.' },
      { q: 'Glucose falls to 210 mg/dL while ketones are still 2.5 mmol/L. What do you do?', options: ['Continue insulin and add dextrose 5% to the fluids', 'Stop the insulin infusion', 'Give sodium bicarbonate', 'Give a second insulin bolus'], answer: 0, why: 'Insulin must keep running to clear ketones. Once glucose is below about 250 mg/dL, add dextrose so the brain is protected from hypoglycaemia.' },
      { q: 'Which treatment is NOT recommended in DKA?', options: ['Sodium bicarbonate', 'Potassium replacement', 'IV fluid resuscitation', 'Insulin infusion'], answer: 0, why: 'Bicarbonate is not routine in DKA. It lowers potassium, risks cerebral oedema, and does not improve outcomes.' }
    ]
  },

  ana: {
    id: 'ana',
    title: 'The Bee Sting',
    short: 'Anaphylaxis',
    tag: 'Emergency · Airway · Allergy',
    difficulty: 'Minutes matter',
    timeEstimate: '6 min',
    accent: '#ffb547',
    patient: { name: 'Dawit Mekonnen', age: 24, sex: 'Male', weight: '70 kg', from: 'Addis Zemen', role: 'Farmer', complaint: 'Swollen face and tongue, wheeze, dizziness' },
    story: 'Dawit was stung by a bee on the right forearm while working on his farm. Ten minutes later a red itchy rash spread across his body. His lips and tongue became swollen and his voice muffled. He is wheezing, feels dizzy and nearly fainted. His brother drove him to the health centre.',
    objectives: [
      'Recognise anaphylaxis from a rapid onset after a known trigger.',
      'Give IM adrenaline at the right dose and route without delay.',
      'Support the circulation and airway, and reject dangerous shortcuts.',
      'Understand why antihistamines and steroids are not first-line.'
    ],
    vitals: ['hr', 'sbp', 'rr', 'spo2', 'temp', 'gcs'],
    advanceLabel: 'Let 5 min pass',
    advanceNote: 'Every press is five minutes. Anaphylaxis can kill in twenty.',
    historyChips: [
      { key: 'trigger', q: 'What happened before this started?', a: 'I was stung by a bee on my right arm while working on the farm.' },
      { key: 'timing', q: 'How long after the sting did you feel unwell?', a: 'About ten minutes later my skin started itching.' },
      { key: 'breathing', q: 'Can you breathe easily?', a: 'No. My chest is tight and it is hard to breathe.' },
      { key: 'throat', q: 'Does your throat feel tight or swollen?', a: 'Yes. My tongue feels big and my throat is closing.' },
      { key: 'dizzy', q: 'Do you feel dizzy?', a: 'Yes. The room is spinning and I feel like I might faint.' },
      { key: 'skin', q: 'Do you have a rash or itching?', a: 'Red bumps all over my body. They itch badly.' },
      { key: 'allergy', q: 'Have you had this before? Any allergies?', a: 'Never. I did not know I was allergic to anything.' }
    ],
    historyKeywords: {
      trigger: /bee|sting|wasp|insect|farm/,
      timing: /how long|when|minutes|ago|onset/,
      breathing: /breath|wheez|chest|short/,
      throat: /throat|tongue|swallow|voice|lip/,
      dizzy: /dizz|faint|light.?head|pass out/,
      skin: /rash|itch|hive|bumps|skin/,
      allergy: /allerg|before|previous|medicine/
    },
    exams: [
      { id: 'airway', label: 'Airway', key: true, finding: (s, d) => s.edema >= 50 ? 'Lips and tongue grossly swollen. Muffled voice. Inspiratory stridor.' : s.edema >= 22 ? 'Lips and tongue swollen. No stridor. Voice slightly muffled.' : 'Swelling of lips and tongue has reduced. Airway is patent.' },
      { id: 'lungs', label: 'Chest and lungs', key: true, finding: (s, d) => 'Lungs: ' + d.wheeze + ' with prolonged expiration. RR ' + d.rr + '.' },
      { id: 'skin', label: 'Skin', key: true, finding: (s, d) => 'Urticarial rash over trunk and arms. Flushing.' },
      { id: 'vitals', label: 'Vital signs and perfusion', key: true, finding: (s, d) => 'HR ' + d.hr + ', BP ' + d.sbp + '/' + d.dbp + ', capillary refill 2 s, cool peripheries. MAP ' + d.map + '.' },
      { id: 'consciousness', label: 'Consciousness', key: false, finding: (s, d) => s.arrested ? 'Unresponsive. Cardiac arrest.' : 'Anxious and frightened. GCS ' + d.gcs + '. No focal deficit.' }
    ],
    tests: [
      { id: 'ecg', label: 'ECG', panel: 'Bedside', key: false, result: (s, d) => s.arrhythmia ? 'Ventricular ectopy with runs of ventricular tachycardia. Drug-induced arrhythmia.' : (d.hr > 100 ? 'Sinus tachycardia ' : 'Sinus rhythm ') + d.hr + ' bpm. No ischaemic changes.' },
      { id: 'abg', label: 'Blood gas', panel: 'Acid-base', key: false, result: (s, d) => 'pH 7.46 · PaCO2 30 mmHg · PaO2 56 mmHg. Mild hypoxaemia with respiratory alkalosis.' },
      { id: 'tryptase', label: 'Serum tryptase', panel: 'Immunology', key: false, result: () => 'Sample sent. Result comes back in hours. Never wait for tryptase before treating anaphylaxis.' },
      { id: 'cbc', label: 'Full blood count', panel: 'Haematology', key: false, result: () => 'Normal. Does not help the diagnosis.' }
    ],
    treatments: [
      { id: 'callHelp', label: 'Call senior + ICU team', sub: 'Get help and the resuscitation trolley', tone: 'setup' },
      { id: 'epiIM', label: 'Adrenaline 0.5 mg IM', sub: '1:1000, anterolateral thigh', tone: 'drug' },
      { id: 'oxygen', label: 'High-flow oxygen', sub: '15 L/min via non-rebreather mask', tone: 'fluid' },
      { id: 'fluids', label: 'IV fluid bolus 1000 mL', sub: 'Crystalloid for hypotension', tone: 'fluid' },
      { id: 'position', label: 'Lie flat, legs raised', sub: 'Improve venous return', tone: 'setup' },
      { id: 'antihistamine', label: 'Chlorpheniramine 10 mg IV', sub: 'Relieves itching and hives', tone: 'caution' },
      { id: 'steroid', label: 'Hydrocortisone 200 mg IV', sub: 'Slow onset; may reduce biphasic reaction', tone: 'caution' },
      { id: 'epiWrong', label: 'Adrenaline 1 mg IV push', sub: 'Undiluted bolus', tone: 'danger' }
    ],
    diagnoses: [
      { id: 'anaphylaxis', label: 'Anaphylaxis' },
      { id: 'asthma', label: 'Acute severe asthma' },
      { id: 'vasovagal', label: 'Vasovagal syncope' },
      { id: 'hae', label: 'Hereditary angioedema' },
      { id: 'sepsis', label: 'Septic shock' }
    ],
    vitalsMeta: {
      hr: { label: 'HR', unit: 'bpm', normal: [60, 100] },
      sbp: { label: 'BP', unit: 'mmHg', normal: [100, 140] },
      rr: { label: 'RR', unit: '/min', normal: [12, 20] },
      spo2: { label: 'SpO₂', unit: '%', normal: [94, 100] },
      temp: { label: 'Temp', unit: '°C', normal: [36.2, 37.5] },
      gcs: { label: 'GCS', unit: '/15', normal: [15, 15] }
    },
    body: 'ana',
    learn: {
      title: 'How anaphylaxis works',
      sub: 'A bee sting turns the immune system against the body in minutes. Watch the chain, then see what adrenaline reverses.',
      steps: [
        { metrics: ['Venom in skin', 'IgE sensitised'], title: 'The allergen enters', organ: 'skin', text: 'Bee venom proteins enter through the skin. In a sensitised person the immune system treats them as a deadly threat.', am: 'የንብ መርዝ በቆዳ በኩል ወደ ሰውነት ይገባል — የመከላከያ ስርዓት እንደ አደጋ ይመለከተዋል።' },
        { metrics: ['IgE on mast cells', 'Primed'], title: 'IgE waits on mast cells', organ: 'blood', text: 'Earlier exposure made IgE antibodies. They coat mast cells in the skin, airways and blood vessels, waiting for the allergen to return.', am: 'IgE በማስት ሴሎች ላይ ይጣበቃል።' },
        { metrics: ['Histamine released', 'Tryptase rising'], title: 'Mast cells release their contents', organ: 'skin', text: 'The venom cross-links IgE. Mast cells release histamine, tryptase and leukotrienes within minutes.', am: 'ማስት ሴሎች ሂስታሚንና ሌሎች ንጥረ ነገሮችን ይለቃሉ።' },
        { metrics: ['BP 82/48', 'Hives', 'Swelling'], title: 'Vessels dilate and leak', organ: 'blood', text: 'Histamine relaxes blood vessels and makes them leaky. Blood pressure falls to 82/48, hives appear, and lips and tongue swell.', am: 'የደም ቧንቧዎች ይሰፋሉ፣ ፈሳሽ ይፈስሳል — የደም ግፊት ይቀንሳል፣ እብጠት ይመጣል።' },
        { metrics: ['SpO2 88%', 'Wheeze', 'Stridor risk'], title: 'Airways squeeze shut', organ: 'lungs', text: 'Smooth muscle in the bronchi contracts and the airway wall swells. Wheeze, stridor, and oxygen falls to 88%.', am: 'የአየር መተላለፊያ ጠባብ ይሆናል — ውዝግትና የኦክስጅን እጥረት።' },
        { metrics: ['HR 132 bpm', 'BP falling'], title: 'The heart races, then fails', organ: 'heart', text: 'The body compensates for falling pressure with tachycardia. Without treatment, blood pressure collapses and cardiac arrest follows within minutes.', am: 'ልብ በፍጥነት ይመታል — የደም ግፊት እየቀነሰ ነው።' },
        { metrics: ['Swelling down', 'BP up', 'SpO2 up'], title: 'Adrenaline reverses everything', organ: 'heart', text: 'Alpha-1 constricts vessels, raises blood pressure and shrinks swelling. Beta-1 supports the heart. Beta-2 opens the airways and stops mast cells releasing more mediators.', am: 'አድሬናሊን ሁሉንም ይመልሳል — ቧንቧ ያጠባል፣ አየር መተላለፊያ ይከፍታል፣ ልብ ይደግፋል።' },
        { metrics: ['Adrenaline first', 'Antihistamine adjunct'], title: 'Antihistamines and steroids are not enough', organ: 'skin', text: 'They act slowly and do not open the airway or restore blood pressure. They are adjuncts. They never replace adrenaline.', am: 'አንቲሂስታሚንና ስቴሮይድ ቀርፋፋ ናቸው — አድሬናሊንን አይተኩም።' }
      ],
      treatmentMap: [
        { name: 'Adrenaline 0.5 mg IM', text: 'Alpha-1 constricts vessels and reduces airway swelling. Beta-1 supports the heart. Beta-2 opens airways and stops further mast cell release. Give it first, into the anterolateral thigh.', tone: 'drug' },
        { name: 'High-flow oxygen', text: 'Supports oxygen saturation while adrenaline works. Does not treat the cause.', tone: 'fluid' },
        { name: 'IV fluid bolus', text: 'Expands the circulation and restores blood pressure in shock.', tone: 'fluid' },
        { name: 'Antihistamine and steroid', text: 'Adjuncts only. They relieve itch and may reduce biphasic reactions, but never replace adrenaline.', tone: 'caution' },
        { name: 'Never: 1 mg IV adrenaline push', text: 'An undiluted bolus causes severe hypertension and arrhythmia. The route is intramuscular, 0.5 mg of 1:1000.', tone: 'danger' }
      ]
    },
    quiz: [
      { q: 'A farmer develops hives, lip swelling, wheeze and BP 82/48 ten minutes after a bee sting. What is the first drug?', options: ['Adrenaline 0.5 mg IM (1:1000) into the anterolateral thigh', 'Chlorpheniramine 10 mg IV', 'Hydrocortisone 200 mg IV', 'Adrenaline 1 mg IV push'], answer: 0, why: 'Intramuscular adrenaline into the anterolateral thigh is the first-line treatment for anaphylaxis. Antihistamines and steroids act slowly and do not reverse airway obstruction or shock.' },
      { q: 'Which adrenaline dose and route is correct for an adult with anaphylaxis?', options: ['0.5 mg IM (1:1000), anterolateral thigh', '1 mg IV push undiluted', '0.1 mg IV slowly', '0.5 mg subcutaneously'], answer: 0, why: 'The standard adult dose is 0.5 mg of 1:1000 (1 mg/mL) intramuscularly, repeated after 5 minutes if needed. Undiluted IV boluses are dangerous.' },
      { q: 'Why are antihistamines and steroids not first-line?', options: ['They do not reverse airway obstruction or shock and act slowly', 'They cause immediate hypertension', 'They are contraindicated in all patients', 'They stop the heart rate from rising'], answer: 0, why: 'They are useful adjuncts for itching and biphasic reactions, but only adrenaline reverses the airway swelling, bronchospasm and hypotension.' },
      { q: 'After IM adrenaline the blood pressure is still 78/45. What is the next step?', options: ['Repeat IM adrenaline after 5 minutes and give an IV fluid bolus', 'Give IV antihistamine and wait 30 minutes', 'Give 1 mg adrenaline IV push', 'Discharge with oral steroids'], answer: 0, why: 'Persistent hypotension needs repeat IM adrenaline after 5 minutes, IV fluids, and airway support. Antihistamines are not a rescue treatment.' }
    ]
  }
};

export function patientFallback(caseId, message, chipKey) {
  const c = CASES[caseId];
  if (chipKey) {
    const chip = c.historyChips.find((h) => h.key === chipKey);
    if (chip) return chip.a;
  }
  const m = (message || '').toLowerCase();
  for (const chip of c.historyChips) {
    if (m.includes(chip.q.toLowerCase().slice(0, 12).toLowerCase())) return chip.a;
  }
  // keyword-based fallback
  if (caseId === 'dka') {
    if (/thirst|drink|water/.test(m)) return 'Three days now. I keep drinking and I am still thirsty.';
    if (/urin|pee|toilet|night/.test(m)) return 'Yes, all the time. I wake up many times at night.';
    if (/weight|thin/.test(m)) return 'My clothes feel loose. I think I lost weight.';
    if (/vomit|sick|nausea/.test(m)) return 'For two days. I cannot keep anything down.';
    if (/breath|wheeze/.test(m)) return 'My breathing became deep and fast last night. I cannot slow it down.';
    if (/stomach|tummy|abdom|pain/.test(m)) return 'A little, in the middle of my stomach.';
    if (/sleep|drowsy|tired|head/.test(m)) return 'I feel sleepy all the time. I just want to rest.';
    if (/diabet|sugar|insulin/.test(m)) return 'I do not know what that is. Nobody in my family has it that I know of.';
    return 'I am not sure... I feel very thirsty and tired, and my breathing is strange.';
  }
  if (/bee|sting|wasp/.test(m)) return 'A bee stung me on my right arm on the farm.';
  if (/how long|when|minutes|long/.test(m)) return 'It started about ten minutes after the sting.';
  if (/breath|chest|wheeze/.test(m)) return 'It is hard to breathe. My chest is tight.';
  if (/throat|tongue|swallow/.test(m)) return 'My throat is closing and my tongue feels big.';
  if (/dizz|faint/.test(m)) return 'Yes, I feel dizzy, like I might pass out.';
  if (/rash|itch|skin|hive/.test(m)) return 'Red itchy bumps are spreading all over me.';
  if (/allerg|before|medicine/.test(m)) return 'Never had this before. I take no medicines.';
  return 'Please help me... I cannot breathe properly and I feel faint.';
}

export function tutorFallback(caseId, s, d, lastEvent, language, opts = {}) {
  const intent = opts.intent || 'explain';
  const deltas = (opts.delta || []).filter((r) => r && r.label && r.from !== undefined);
  const deltaTxt = deltas.length ? ' Changed since the last step: ' + deltas.map((r) => r.label + ' ' + r.from + ' -> ' + r.to).join(', ') + '.' : '';

  if (intent === 'next') {
    if (caseId === 'dka') {
      if (!s.ivAccess) return 'Start with access and the monitor, then reassess hydration and vital signs. What is the first number you want to check after that?';
      if (!s.bolusGiven) return 'The blood pressure is low and the heart rate is high. Reassess the circulation and give the first volume expansion, then recheck the vitals. What do you expect the heart rate to do?';
      if (s.insulin && !s.kcl) return 'Check the potassium and the ECG before the next step. What do you expect to happen to potassium while insulin runs?';
      if (s.glucose < 250 && !s.dextrose) return 'Glucose has fallen below 250 mg/dL. Which fluid should now be added so insulin can keep clearing ketones safely?';
      if (!s.resolved) return 'Review your fluid, insulin, and potassium plan, then let time pass and reassess ketones and glucose. Which number tells you ketoacidosis is clearing?';
      return 'The patient is stable. Lock in your decision when you are ready.';
    }
    if (!s.epiIM) return 'The airway and blood pressure are the priority. Decide which route and dose are safe, then reassess breathing and perfusion. What will you check after the first dose?';
    if (!s.oxygen || !s.fluidsGiven) return 'Treatment has started. Now support oxygen delivery and the circulation, and make sure help is on the way. What should you reassess after five minutes?';
    if (!s.resolved) return 'Reassess the airway, breathing, and blood pressure, then let five minutes pass. Is the patient improving on every measure?';
    return 'The patient is stable. Lock in your decision when you are ready.';
  }

  if (intent === 'vitals') {
    const ab = [];
    if (caseId === 'dka') {
      if (d.hr > 100) ab.push('HR ' + d.hr + ' bpm (high)');
      if (d.sbp < 100) ab.push('BP ' + d.sbp + '/' + d.dbp + ' mmHg (low)');
      if (d.rr > 20) ab.push('RR ' + d.rr + '/min (high)');
      ab.push('glucose ' + Math.round(s.glucose) + ' mg/dL');
      ab.push('ketones ' + s.ketones.toFixed(1) + ' mmol/L');
      ab.push('pH ' + d.ph);
      if (s.k < 3.5 || s.k > 5.5) ab.push('K+ ' + s.k.toFixed(1) + ' mmol/L');
    } else {
      ab.push('SpO2 ' + d.spo2 + '%');
      ab.push('BP ' + d.sbp + '/' + d.dbp + ' mmHg');
      ab.push('HR ' + d.hr + ' bpm');
      ab.push('airway swelling ' + Math.round(s.edema) + '/100');
      if (s.arrhythmia) ab.push('ventricular ectopy on the monitor');
    }
    return 'Abnormal right now: ' + ab.join(', ') + '.' + deltaTxt + ' What will you check next?';
  }

  if (caseId === 'dka') {
    const lines = [];
    lines.push('Right now Aster has: glucose ' + Math.round(s.glucose) + ' mg/dL, ketones ' + s.ketones.toFixed(1) + ' mmol/L, pH ' + d.ph + ', HCO3- ' + d.hco3 + ' mmol/L, K+ ' + s.k.toFixed(1) + ' mmol/L, HR ' + d.hr + ', BP ' + d.sbp + '/' + d.dbp + '.');
    if (s.ketones > 1.5) lines.push('Ketones are still high, so the blood is still acidic and the body is still dehydrated. Insulin shuts off ketone production; fluids refill the circulating volume.');
    if (s.insulin && !s.kcl) lines.push('Insulin is pushing potassium into cells. Without KCl the serum potassium will fall and cause weakness and arrhythmia.');
    if (!s.insulin) lines.push('The missing hormone is insulin. Fluids come first, then an insulin infusion at 0.05 U/kg/h.');
    if (s.dextrose) lines.push('Dextrose keeps glucose safe while insulin continues to clear ketones. Never stop insulin just because glucose falls.');
    if (deltaTxt) lines.push(deltaTxt.trim());
    if (lastEvent) lines.push('Last event: ' + lastEvent + '.');
    lines.push('Remember: fluids, insulin, potassium, dextrose. Avoid bicarbonate.');
    return lines.join(' ');
  }
  const lines = [];
  lines.push('Dawit has airway swelling, wheeze, SpO2 ' + Math.round(s.spo2) + '% and BP ' + Math.round(s.sbp) + '/' + d.dbp + ' mmHg.');
  if (s.epiDoses.length === 0) lines.push('This is anaphylaxis. Adrenaline 0.5 mg IM into the anterolateral thigh is the treatment, right now. Antihistamines and steroids do not reverse airway swelling or shock.');
  else lines.push('Adrenaline has reversed the vasodilation, reduced airway swelling, and opened the bronchi. Keep oxygen and fluids running, and repeat IM adrenaline after five minutes if not improving.');
  if (deltaTxt) lines.push(deltaTxt.trim());
  if (lastEvent) lines.push('Last event: ' + lastEvent + '.');
  return lines.join(' ');
}

export function debriefFallback(caseId, report) {
  const good = report.breakdown.filter((b) => b.got >= b.max * 0.8).map((b) => b.label);
  const weak = report.breakdown.filter((b) => b.got < b.max * 0.6).map((b) => b.label);
  return 'You scored ' + report.total + '/100 (' + report.grade + '). ' + (good.length ? 'Strong work on: ' + good.join(', ') + '. ' : '') + (weak.length ? 'Review: ' + weak.join(', ') + '. ' : '') + report.outcome;
}
