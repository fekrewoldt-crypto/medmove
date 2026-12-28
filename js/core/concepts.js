// MedMove concept graph. One educational vocabulary shared by labs, lessons, cases, diagnostics, questions and reviews.
// Resource ids are typed: lab:<id>, case:<id>, lesson:<id>, decoder:<id>, dx:<id>, q:<id>, card:<id>, osce:<id>.
// Only resources with available:true are offered to the learner. Later phases add entries here, never duplicate the map.

export const SYSTEMS = {
  cardio: { id: 'cardio', name: 'Cardiovascular', color: 'var(--coral)' },
  resp: { id: 'resp', name: 'Respiratory', color: 'var(--blue)' },
  renal: { id: 'renal', name: 'Renal & fluids', color: 'var(--amber)' },
  endocrine: { id: 'endocrine', name: 'Endocrine', color: 'var(--violet)' },
  neuro: { id: 'neuro', name: 'Neurological', color: 'var(--mint)' },
  heme: { id: 'heme', name: 'Haematology', color: 'var(--heme)' },
  immune: { id: 'immune', name: 'Immunology & allergy', color: 'var(--immune)' }
};

export const SUBJECTS = {
  anatomy: 'Anatomy',
  physiology: 'Physiology',
  biochemistry: 'Biochemistry',
  pathology: 'Pathology',
  pharmacology: 'Pharmacology',
  microbiology: 'Microbiology',
  immunology: 'Immunology',
  clinical: 'Clinical medicine',
  diagnostics: 'Diagnostics',
  skills: 'Clinical skills'
};

// core: true marks high-yield concepts for exam priority scoring in the planner.
export const CONCEPTS = [
  { id: 'frank_starling', title: 'Frank-Starling relationship', system: 'cardio', subject: 'physiology', core: true, prereqs: [],
    summary: 'More filling stretches the ventricle before it contracts, so the next beat ejects a larger stroke volume. The effect plateaus at very high filling pressures.' },
  { id: 'preload_afterload', title: 'Preload and afterload', system: 'cardio', subject: 'physiology', core: true, prereqs: [],
    summary: 'Preload is the filling (stretch) at end diastole. Afterload is the resistance the ventricle pumps against. Stroke volume responds to both.' },
  { id: 'cardiac_output', title: 'Cardiac output and MAP', system: 'cardio', subject: 'physiology', core: true, prereqs: ['frank_starling', 'preload_afterload'],
    summary: 'Cardiac output is heart rate times stroke volume. Mean arterial pressure is set by cardiac output and systemic vascular resistance.' },
  { id: 'shock', title: 'Shock patterns', system: 'cardio', subject: 'clinical', core: true, prereqs: ['cardiac_output'],
    summary: 'Shock is inadequate tissue perfusion. Hypovolaemic, cardiogenic, obstructive and distributive shock differ in filling, pump function and vascular tone.' },
  { id: 'ecg_basics', title: 'ECG basics', system: 'cardio', subject: 'diagnostics', core: true, prereqs: [],
    summary: 'A normal ECG moves through P (atrial depolarisation), QRS (ventricular depolarisation) and T (ventricular repolarisation). Rate, rhythm, axis and intervals are read in that order.' },

  { id: 'pulmonary_ventilation', title: 'Pulmonary ventilation', system: 'resp', subject: 'physiology', core: true, prereqs: [],
    summary: 'Minute ventilation is tidal volume times respiratory rate. Part of every breath fills the conducting airways and never reaches an alveolus.' },
  { id: 'alveolar_ventilation', title: 'Alveolar ventilation', system: 'resp', subject: 'physiology', core: true, prereqs: ['pulmonary_ventilation'],
    summary: 'Alveolar ventilation is (tidal volume minus dead space) times respiratory rate. It is the fresh air that reaches gas-exchanging alveoli and clears carbon dioxide. A fast shallow breath can clear less CO2 than a slower deep one.' },
  { id: 'airway_resistance', title: 'Airway resistance', system: 'resp', subject: 'physiology', core: true, prereqs: ['pulmonary_ventilation'],
    summary: 'Resistance to airflow rises steeply as the airway narrows (for laminar flow it is inversely proportional to the fourth power of the radius). Bronchoconstriction and secretions raise it.' },
  { id: 'lung_compliance', title: 'Lung compliance', system: 'resp', subject: 'physiology', core: true, prereqs: ['pulmonary_ventilation'],
    summary: 'Compliance is the change in lung volume per unit change in pressure. Stiff lungs (fibrosis, oedema, surfactant loss) need more pressure for the same breath.' },
  { id: 'gas_exchange', title: 'Alveolar gas exchange', system: 'resp', subject: 'physiology', core: true, prereqs: ['alveolar_ventilation'],
    summary: 'Oxygen and carbon dioxide diffuse across the alveolar-capillary membrane down their partial-pressure gradients. Thickness, surface area and contact time set how well this works.' },
  { id: 'oxygen_transport', title: 'Oxygen transport', system: 'resp', subject: 'physiology', core: true, prereqs: ['gas_exchange'],
    summary: 'Most oxygen in blood is bound to haemoglobin. The oxygen dissociation curve shifts right with acidosis, high CO2, heat and 2,3-DPG, which unloads oxygen to tissues.' },
  { id: 'acid_base_balance', title: 'Acid-base balance', system: 'renal', subject: 'physiology', core: true, prereqs: ['alveolar_ventilation'],
    summary: 'Blood pH is kept near 7.40 by buffers, by respiratory CO2 removal and by renal bicarbonate handling. Compensation is judged from pH, PaCO2 and HCO3 together.' },

  { id: 'glomerular_filtration', title: 'Glomerular filtration', system: 'renal', subject: 'physiology', core: true, prereqs: [],
    summary: 'GFR is the filtration coefficient times the net filtration pressure (glomerular capillary pressure minus Bowman space pressure and oncotic pressure). Filtered load equals GFR times plasma concentration.' },
  { id: 'adh_water_balance', title: 'ADH and water balance', system: 'renal', subject: 'physiology', core: true, prereqs: ['glomerular_filtration'],
    summary: 'ADH inserts aquaporin water channels in the collecting duct, so water is reabsorbed and urine becomes concentrated. No ADH means large dilute urine.' },
  { id: 'aldosterone_sodium', title: 'Aldosterone, sodium and potassium', system: 'renal', subject: 'physiology', core: true, prereqs: ['glomerular_filtration'],
    summary: 'Aldosterone increases sodium reabsorption and potassium secretion in the distal nephron. Excretion equals filtration minus reabsorption plus secretion.' },
  { id: 'potassium_homeostasis', title: 'Potassium homeostasis', system: 'renal', subject: 'physiology', core: true, prereqs: ['aldosterone_sodium', 'acid_base_balance'],
    summary: 'The kidneys excrete most daily potassium, adjusted by aldosterone and flow. Insulin and acidosis move potassium between cells and plasma: in DKA potassium can look normal or high while total body stores are low.' },

  { id: 'glucose_homeostasis', title: 'Glucose homeostasis', system: 'endocrine', subject: 'physiology', core: true, prereqs: [],
    summary: 'After a meal insulin rises and lowers blood glucose; in fasting glucagon rises and raises it. The two hormones keep glucose in a narrow range.' },
  { id: 'insulin_signalling', title: 'Insulin and ketogenesis', system: 'endocrine', subject: 'physiology', core: true, prereqs: ['glucose_homeostasis'],
    summary: 'Insulin lets glucose enter muscle and fat and stops lipolysis and ketone production. When insulin is absent or ineffective, glucose rises and the liver makes ketoacids.' },
  { id: 'negative_feedback', title: 'Hormonal feedback loops', system: 'endocrine', subject: 'physiology', core: false, prereqs: [],
    summary: 'Hypothalamus and pituitary drive a target gland, and the target hormone feeds back to suppress the drive. Failure of the target gland releases the brake.' },

  { id: 'action_potential', title: 'Action potential', system: 'neuro', subject: 'physiology', core: true, prereqs: [],
    summary: 'Resting neurons stay polarised near -70 mV. Sodium channels open to depolarise, potassium channels repolarise, and a refractory period sets the direction and maximum rate of firing.' },
  { id: 'synaptic_transmission', title: 'Synaptic transmission', system: 'neuro', subject: 'physiology', core: true, prereqs: ['action_potential'],
    summary: 'A nerve impulse opens calcium channels, vesicles release neurotransmitter, and receptors on the next cell respond. Summed signals decide whether the next cell fires.' },
  { id: 'reflex_arc', title: 'Reflex arc', system: 'neuro', subject: 'physiology', core: false, prereqs: ['action_potential'],
    summary: 'A reflex uses a receptor, afferent nerve, central synapse, efferent nerve and effector. It is fast because it does not wait for the cortex.' },

  { id: 'hemoglobin_oxygen', title: 'Haemoglobin and oxygen content', system: 'heme', subject: 'physiology', core: true, prereqs: ['oxygen_transport'],
    summary: 'Oxygen content is about 1.34 mL per gram of haemoglobin times saturation, plus a small amount dissolved in plasma. Anaemia lowers content even when saturation is normal.' },
  { id: 'anemia_patterns', title: 'Anaemia patterns', system: 'heme', subject: 'diagnostics', core: true, prereqs: ['hemoglobin_oxygen'],
    summary: 'MCV sorts anaemia into microcytic, normocytic and macrocytic. Iron deficiency and thalassaemia are microcytic; they differ in red cell count, RDW and iron studies.' },
  { id: 'hemostasis', title: 'Haemostasis', system: 'heme', subject: 'physiology', core: false, prereqs: [],
    summary: 'Platelets form the first plug and the coagulation cascade deposits fibrin to strengthen it. Bleeding time, platelet count and clotting tests probe different steps.' },

  { id: 'anaphylaxis', title: 'Anaphylaxis', system: 'immune', subject: 'clinical', core: true, prereqs: ['shock'],
    summary: 'An IgE-mediated reaction makes mast cells release histamine and other mediators. Airway swelling, bronchospasm and vasodilation follow. Adrenaline 0.5 mg intramuscularly into the outer thigh is first-line; an undiluted IV push causes arrhythmia and hypertension.' }
];

// Resources declared here can be referenced from concepts and recommended by the planner.
// available:false means the resource is planned but must never be linked or recommended yet.
export const RESOURCES = {
  'lab:heart': { kind: 'lab', title: 'Heart Lab', href: '#/heart', available: true,
    concepts: ['cardiac_output', 'frank_starling', 'preload_afterload', 'shock', 'ecg_basics'] },
  'lab:resp': { kind: 'lab', title: 'Respiratory Lab', href: '#/lab/resp', available: true,
    concepts: ['pulmonary_ventilation', 'alveolar_ventilation', 'airway_resistance', 'lung_compliance', 'gas_exchange', 'oxygen_transport', 'acid_base_balance'] },
  'lab:renal': { kind: 'lab', title: 'Renal & Fluid Lab', href: '#/lab/renal', available: true,
    concepts: ['glomerular_filtration', 'adh_water_balance', 'aldosterone_sodium', 'potassium_homeostasis', 'acid_base_balance'] },
  'lab:endocrine': { kind: 'lab', title: 'Endocrine Lab', href: null, available: false,
    concepts: ['glucose_homeostasis', 'insulin_signalling', 'negative_feedback'] },
  'lab:neuro': { kind: 'lab', title: 'Neuron Lab', href: null, available: false,
    concepts: ['action_potential', 'synaptic_transmission', 'reflex_arc'] },
  'lab:heme': { kind: 'lab', title: 'Haematology Lab', href: null, available: false,
    concepts: ['hemoglobin_oxygen', 'anemia_patterns', 'hemostasis'] },
  'case:dka': { kind: 'case', title: 'The Thirsty Teen (DKA)', href: '#/case/dka', available: true,
    concepts: ['glucose_homeostasis', 'insulin_signalling', 'acid_base_balance', 'potassium_homeostasis'] },
  'case:ana': { kind: 'case', title: 'The Bee Sting (Anaphylaxis)', href: '#/case/ana', available: true,
    concepts: ['anaphylaxis', 'shock'] },
  'decoder:dka': { kind: 'decoder', title: 'Disease decoder: DKA', href: '#/learn/dka', available: true,
    concepts: ['glucose_homeostasis', 'insulin_signalling', 'acid_base_balance', 'potassium_homeostasis'] },
  'decoder:ana': { kind: 'decoder', title: 'Disease decoder: Anaphylaxis', href: '#/learn/ana', available: true,
    concepts: ['anaphylaxis', 'shock'] },
  'lesson:resp-alveolar-ventilation': { kind: 'lesson', title: 'Lesson: Alveolar Ventilation', href: '#/lounge/lesson/resp-alveolar-ventilation', available: true,
    concepts: ['pulmonary_ventilation', 'alveolar_ventilation'] },
  'lesson:resp-gas-exchange': { kind: 'lesson', title: 'Lesson: Pulmonary Gas Exchange', href: '#/lounge/lesson/resp-gas-exchange', available: true,
    concepts: ['gas_exchange', 'oxygen_transport'] },
  'lesson:renal-nephron': { kind: 'lesson', title: 'Lesson: The Nephron', href: '#/lounge/lesson/renal-nephron', available: true,
    concepts: ['glomerular_filtration', 'adh_water_balance', 'aldosterone_sodium'] },
  'lesson:renal-gfr': { kind: 'lesson', title: 'Lesson: Glomerular Filtration Rate', href: '#/lounge/lesson/renal-gfr', available: true,
    concepts: ['glomerular_filtration'] },
  'lesson:endo-glucose-homeostasis': { kind: 'lesson', title: 'Lesson: Glucose Homeostasis', href: '#/lounge/lesson/endo-glucose-homeostasis', available: true,
    concepts: ['glucose_homeostasis', 'insulin_signalling', 'negative_feedback'] },
  'lesson:neuro-action-potential': { kind: 'lesson', title: 'Lesson: The Action Potential', href: '#/lounge/lesson/neuro-action-potential', available: true,
    concepts: ['action_potential', 'synaptic_transmission'] },
  'lesson:cardiac-output-basics': { kind: 'lesson', title: 'Lesson: Cardiac Output Basics', href: '#/lounge/lesson/cardiac-output-basics', available: true,
    concepts: ['frank_starling', 'preload_afterload', 'cardiac_output'] },
  'dx:abg.001': { kind: 'dx', title: 'Low pH with reduced bicarbonate', href: '#/diagnostics/dx.abg.001', available: true,
    concepts: ['acid_base_balance', 'alveolar_ventilation'] },
  'dx:abg.002': { kind: 'dx', title: 'Elevated carbon dioxide with acidemia', href: '#/diagnostics/dx.abg.002', available: true,
    concepts: ['acid_base_balance', 'pulmonary_ventilation'] },
  'dx:abg.003': { kind: 'dx', title: 'High bicarbonate with alkalemia', href: '#/diagnostics/dx.abg.003', available: true,
    concepts: ['acid_base_balance', 'adh_water_balance'] },
  'dx:abg.004': { kind: 'dx', title: 'Low carbon dioxide with alkalemia', href: '#/diagnostics/dx.abg.004', available: true,
    concepts: ['acid_base_balance', 'alveolar_ventilation'] },
  'dx:abg.005': { kind: 'dx', title: 'Alkalemic pH with two primary processes', href: '#/diagnostics/dx.abg.005', available: true,
    concepts: ['acid_base_balance', 'alveolar_ventilation'] },
  'dx:cbc.001': { kind: 'dx', title: 'Low haemoglobin with small red cells', href: '#/diagnostics/dx.cbc.001', available: true,
    concepts: ['anemia_patterns', 'hemoglobin_oxygen'] },
  'dx:cbc.002': { kind: 'dx', title: 'Low haemoglobin with normocytic indices', href: '#/diagnostics/dx.cbc.002', available: true,
    concepts: ['anemia_patterns', 'hemoglobin_oxygen'] },
  'dx:cbc.003': { kind: 'dx', title: 'Low haemoglobin with large red cells', href: '#/diagnostics/dx.cbc.003', available: true,
    concepts: ['anemia_patterns', 'hemoglobin_oxygen'] },
  'dx:ecg.001': { kind: 'dx', title: 'Sudden regular narrow-complex tachycardia', href: '#/diagnostics/dx.ecg.001', available: true,
    concepts: ['ecg_basics', 'cardiac_output'] },
  'dx:ecg.002': { kind: 'dx', title: 'Independent atrial and ventricular activity', href: '#/diagnostics/dx.ecg.002', available: true,
    concepts: ['ecg_basics', 'cardiac_output'] },
  'dx:ecg.003': { kind: 'dx', title: 'Irregularly irregular rhythm without visible P waves', href: '#/diagnostics/dx.ecg.003', available: true,
    concepts: ['ecg_basics', 'cardiac_output'] },
  'dx:electrolytes.001': { kind: 'dx', title: 'Elevated potassium with a near-normal sodium', href: '#/diagnostics/dx.electrolytes.001', available: true,
    concepts: ['potassium_homeostasis', 'aldosterone_sodium'] },
  'dx:electrolytes.002': { kind: 'dx', title: 'Low sodium with otherwise interpretable chemistry', href: '#/diagnostics/dx.electrolytes.002', available: true,
    concepts: ['adh_water_balance', 'aldosterone_sodium'] },
  'dx:urinalysis.001': { kind: 'dx', title: 'Glucose and ketones on a urine dipstick', href: '#/diagnostics/dx.urinalysis.001', available: true,
    concepts: ['glucose_homeostasis', 'insulin_signalling', 'acid_base_balance'] },
  'dx:urinalysis.002': { kind: 'dx', title: 'Very dilute urine in a water-balance exercise', href: '#/diagnostics/dx.urinalysis.002', available: true,
    concepts: ['adh_water_balance'] },
  'osce:communication.001': { kind: 'osce', title: 'Explaining an unexpected blood-count result', href: '#/osce/osce.communication.001', available: true,
    concepts: ['anemia_patterns', 'hemoglobin_oxygen'] },
  'osce:communication.002': { kind: 'osce', title: 'Obtaining consent for a blood sample', href: '#/osce/osce.communication.002', available: true,
    concepts: ['hemostasis', 'hemoglobin_oxygen'] },
  'osce:examination.001': { kind: 'osce', title: 'Focused respiratory examination', href: '#/osce/osce.examination.001', available: true,
    concepts: ['pulmonary_ventilation', 'airway_resistance', 'gas_exchange'] },
  'osce:examination.002': { kind: 'osce', title: 'Focused abdominal examination', href: '#/osce/osce.examination.002', available: true,
    concepts: ['glomerular_filtration', 'adh_water_balance'] },
  'osce:history.001': { kind: 'osce', title: 'Focused history: an adolescent with thirst and vomiting', href: '#/osce/osce.history.001', available: true,
    concepts: ['glucose_homeostasis', 'insulin_signalling'] },
  'osce:history.002': { kind: 'osce', title: 'Focused history: urinary symptoms and flank discomfort', href: '#/osce/osce.history.002', available: true,
    concepts: ['glomerular_filtration', 'adh_water_balance'] }
};

const CONCEPT_MAP = new Map(CONCEPTS.map((c) => [c.id, c]));

export function getConcept(id) { return CONCEPT_MAP.get(id) || null; }
export function conceptTitle(id) { const c = CONCEPT_MAP.get(id); return c ? c.title : id; }

export function resourcesForConcept(conceptId, onlyAvailable = true) {
  return Object.entries(RESOURCES)
    .filter(([, r]) => (!onlyAvailable || r.available) && r.concepts.includes(conceptId))
    .map(([id, r]) => ({ id, ...r }));
}

export function conceptsForResource(resourceId) {
  const r = RESOURCES[resourceId];
  return r ? r.concepts.slice() : [];
}

export function dependantsOf(conceptId) {
  return CONCEPTS.filter((c) => c.prereqs.includes(conceptId)).map((c) => c.id);
}

// Integrity check used by unit tests and by the content validator. Returns a list of problems (empty = valid).
export function validateConceptGraph() {
  const problems = [];
  const seen = new Set();
  for (const c of CONCEPTS) {
    if (seen.has(c.id)) problems.push('duplicate concept id: ' + c.id);
    seen.add(c.id);
    if (!SYSTEMS[c.system]) problems.push(`${c.id}: unknown system ${c.system}`);
    if (!SUBJECTS[c.subject]) problems.push(`${c.id}: unknown subject ${c.subject}`);
    if (!c.title || !c.summary) problems.push(`${c.id}: missing title or summary`);
  }
  for (const c of CONCEPTS) {
    for (const p of c.prereqs) if (!seen.has(p)) problems.push(`${c.id}: unknown prerequisite ${p}`);
  }
  for (const [rid, r] of Object.entries(RESOURCES)) {
    if (!/^(lab|case|lesson|decoder|dx|q|card|osce):/.test(rid)) problems.push(`${rid}: bad resource id prefix`);
    if (!r.title) problems.push(`${rid}: missing title`);
    if (r.available && !r.href) problems.push(`${rid}: available resource needs an href`);
    if (!r.available && r.href) problems.push(`${rid}: planned resource must not link anywhere`);
    for (const cid of r.concepts) if (!seen.has(cid)) problems.push(`${rid}: unknown concept ${cid}`);
  }
  return problems;
}
