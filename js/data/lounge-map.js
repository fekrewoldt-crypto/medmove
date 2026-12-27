// Mapping from Learning Lounge content (display names, lesson ids) to MedMove's shared vocabulary:
// system ids, concept ids, and related resources (labs, cases, decoders). Also the diagram catalogue.
// The lounge JSON files stay plain content; everything that connects to labs, cases and the planner lives here.

export const SYSTEM_NAME_TO_ID = {
  Cardiovascular: 'cardio', Respiratory: 'resp', Renal: 'renal', Endocrine: 'endocrine',
  Neurological: 'neuro', Hematology: 'heme', 'Immunology & allergy': 'immune', Immunology: 'immune'
};

export const LEVEL_TO_DIFFICULTY = { introductory: 1, intermediate: 2, advanced: 3 };
export const LEVEL_LABELS = { introductory: 'Introductory', intermediate: 'Intermediate', advanced: 'Advanced' };

// concepts: concept ids from js/core/concepts.js; resources: typed resource ids in js/core/concepts.js.
export const LESSON_MAP = {
  'resp-alveolar-ventilation': { concepts: ['pulmonary_ventilation', 'alveolar_ventilation'], resources: ['lab:resp'] },
  'resp-gas-exchange': { concepts: ['gas_exchange', 'oxygen_transport'], resources: ['lab:resp'] },
  'renal-nephron': { concepts: ['glomerular_filtration', 'adh_water_balance', 'aldosterone_sodium'], resources: ['lab:renal'] },
  'renal-gfr': { concepts: ['glomerular_filtration'], resources: ['lab:renal'] },
  'endo-glucose-homeostasis': { concepts: ['glucose_homeostasis', 'insulin_signalling', 'negative_feedback'], resources: ['case:dka', 'decoder:dka'] },
  'neuro-action-potential': { concepts: ['action_potential', 'synaptic_transmission'], resources: [] },
  'cardiac-output-basics': { concepts: ['frank_starling', 'preload_afterload', 'cardiac_output'], resources: ['lab:heart'] }
};

export function lessonConcepts(id) { return (LESSON_MAP[id] && LESSON_MAP[id].concepts) || []; }
export function lessonResources(id) { return (LESSON_MAP[id] && LESSON_MAP[id].resources) || []; }

// Original static SVG diagrams from the lab content handoff (assets/diagrams/*.svg).
// Each carries the system, the concepts it supports, and a short honest caption.
export const DIAGRAMS = [
  { file: 'cardio-cardiac-cycle.svg', title: 'The cardiac cycle', system: 'cardio', concepts: ['cardiac_output'], caption: 'Pressure and volume events through one heartbeat: filling, contraction and ejection.' },
  { file: 'cardio-conduction.svg', title: 'The conduction system', system: 'cardio', concepts: ['ecg_basics'], caption: 'Where the impulse starts and how it spreads from atria to ventricles.' },
  { file: 'cardio-frank-starling.svg', title: 'Frank-Starling relationship', system: 'cardio', concepts: ['frank_starling'], caption: 'More filling stretch gives a stronger contraction and a larger stroke volume, up to a plateau.' },
  { file: 'cardio-hemodynamics.svg', title: 'Haemodynamics: pressure, flow, resistance', system: 'cardio', concepts: ['cardiac_output', 'preload_afterload'], caption: 'Mean arterial pressure as the product of cardiac output and systemic vascular resistance.' },
  { file: 'resp-ventilation.svg', title: 'Breathing mechanics', system: 'resp', concepts: ['pulmonary_ventilation'], caption: 'Pressure changes that move air in and out of the lungs.' },
  { file: 'resp-alveolar-exchange.svg', title: 'Alveolar gas exchange', system: 'resp', concepts: ['gas_exchange'], caption: 'Oxygen and carbon dioxide crossing the alveolar-capillary membrane down their gradients.' },
  { file: 'resp-vq.svg', title: 'Ventilation and perfusion', system: 'resp', concepts: ['gas_exchange'], caption: 'How matching of airflow and blood flow decides gas exchange.' },
  { file: 'resp-oxygen-curve.svg', title: 'Oxygen dissociation curve', system: 'resp', concepts: ['oxygen_transport'], caption: 'Haemoglobin saturation against partial pressure of oxygen, and what shifts it.' },
  { file: 'renal-nephron.svg', title: 'The nephron', system: 'renal', concepts: ['glomerular_filtration'], caption: 'From glomerulus to collecting duct: filtration, reabsorption, secretion, excretion.' },
  { file: 'renal-glomerular.svg', title: 'Glomerular filtration', system: 'renal', concepts: ['glomerular_filtration'], caption: 'Forces that favour filtration and those that oppose it.' },
  { file: 'renal-tubular.svg', title: 'Tubular transport', system: 'renal', concepts: ['glomerular_filtration'], caption: 'Segments where solutes are reabsorbed or secreted.' },
  { file: 'renal-adh.svg', title: 'ADH and water reabsorption', system: 'renal', concepts: ['adh_water_balance'], caption: 'ADH inserts water channels in the collecting duct so water is reabsorbed.' },
  { file: 'renal-aldosterone.svg', title: 'Aldosterone in the distal nephron', system: 'renal', concepts: ['aldosterone_sodium'], caption: 'Sodium reabsorption up, potassium secretion up.' },
  { file: 'endo-islets.svg', title: 'Islets of the pancreas', system: 'endocrine', concepts: ['glucose_homeostasis'], caption: 'Beta and alpha cells and the hormones they release.' },
  { file: 'endo-glucose-feedback.svg', title: 'Glucose feedback loop', system: 'endocrine', concepts: ['glucose_homeostasis', 'negative_feedback'], caption: 'Insulin and glucagon answering to blood glucose, and blood glucose answering to them.' },
  { file: 'endo-insulin.svg', title: 'Insulin signalling', system: 'endocrine', concepts: ['insulin_signalling'], caption: 'How insulin lets glucose into cells and restrains ketone production.' },
  { file: 'neuro-action-potential.svg', title: 'The action potential', system: 'neuro', concepts: ['action_potential'], caption: 'Resting potential, threshold, depolarisation, repolarisation and refractory period.' },
  { file: 'neuro-propagation.svg', title: 'Action potential propagation', system: 'neuro', concepts: ['action_potential'], caption: 'How one segment of axon triggers the next, and where myelin changes the speed.' },
  { file: 'neuro-synapse.svg', title: 'The synapse', system: 'neuro', concepts: ['synaptic_transmission'], caption: 'Calcium entry, vesicle release, receptor binding on the next cell.' },
  { file: 'neuro-reflex.svg', title: 'The reflex arc', system: 'neuro', concepts: ['reflex_arc'], caption: 'Receptor, afferent nerve, central synapse, efferent nerve, effector.' },
  { file: 'heme-components.svg', title: 'Blood components', system: 'heme', concepts: ['hemoglobin_oxygen'], caption: 'Plasma and formed elements, and what each one does.' },
  { file: 'heme-lineage.svg', title: 'Blood cell formation', system: 'heme', concepts: ['hemoglobin_oxygen'], caption: 'The marrow cell lineages and the signals that steer them.' },
  { file: 'heme-rbc-indices.svg', title: 'Red cell indices', system: 'heme', concepts: ['anemia_patterns'], caption: 'MCV, MCH and MCHC: how the three indices are calculated.' },
  { file: 'heme-indices.svg', title: 'Anaemia patterns by MCV', system: 'heme', concepts: ['anemia_patterns'], caption: 'Microcytic, normocytic and macrocytic patterns and common causes.' },
  { file: 'heme-oxygen.svg', title: 'Oxygen content and delivery', system: 'heme', concepts: ['hemoglobin_oxygen'], caption: 'Bound and dissolved oxygen, and how cardiac output turns content into delivery.' },
  { file: 'heme-hemostasis.svg', title: 'Haemostasis', system: 'heme', concepts: ['hemostasis'], caption: 'Platelet plug, coagulation and the balance that keeps blood fluid.' }
];

export function getDiagram(file) { return DIAGRAMS.find((d) => d.file === file) || null; }
