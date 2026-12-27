// Lab Library catalogue. Pure metadata: the hub (js/views/labs.js) reads this, the shell (js/views/labShell.js)
// receives the model module for each available lab. Concepts come from the shared graph (js/core/concepts.js).
// status: 'available' labs are fully functional; 'planned' labs are shown honestly as not built yet.

export const LABS = [
  {
    id: 'heart', resourceId: 'lab:heart', title: 'Heart Lab', system: 'cardio',
    blurb: 'Change heart rate, contractility, preload and afterload. Give drugs or lose blood, and watch cardiac output, MAP, the ECG and the pressure wave answer.',
    objectives: [
      'Predict how heart rate, contractility, preload and afterload change stroke volume and cardiac output.',
      'Use MAP = cardiac output x systemic vascular resistance to explain blood pressure.',
      'Recognise hypovolaemic, cardiogenic, obstructive-like and distributive patterns in the numbers.'
    ],
    difficulty: 'Intermediate', minutes: 20, status: 'available', href: '#/heart',
    guidedCount: 0, challengeCount: 4, shell: false
  },
  {
    id: 'resp', resourceId: 'lab:resp', title: 'Respiratory Lab', system: 'resp',
    blurb: 'Set the breathing pattern, dead space, airway resistance, lung compliance, oxygen and shunt. See alveolar ventilation, blood gases and oxygen saturation update live.',
    objectives: [
      'Calculate minute and alveolar ventilation and explain why dead space matters.',
      'Explain how rate, tidal volume, resistance and compliance change the work of breathing.',
      'Separate a ventilation problem (high CO2) from an oxygenation problem (wide A-a gradient).',
      'Read an oxygen dissociation curve and the effect of pH on oxygen unloading.'
    ],
    difficulty: 'Intermediate', minutes: 25, status: 'available', href: '#/lab/resp',
    guidedCount: 6, challengeCount: 3, shell: true
  },
  {
    id: 'renal', resourceId: 'lab:renal', title: 'Renal & Fluid Lab', system: 'renal',
    blurb: 'Adjust GFR, ADH, aldosterone, sodium reabsorption, solute load and plasma electrolytes. Follow filtered, reabsorbed and excreted loads for sodium, potassium and water.',
    objectives: [
      'Apply excretion = filtration - reabsorption + secretion to sodium, potassium and water.',
      'Predict how ADH changes urine volume and concentration.',
      'Predict how aldosterone moves sodium and potassium in opposite directions.',
      'Explain why this steady-state model is not a predictor of serum sodium.'
    ],
    difficulty: 'Intermediate', minutes: 25, status: 'available', href: '#/lab/renal',
    guidedCount: 6, challengeCount: 3, shell: true
  },
  {
    id: 'endocrine', resourceId: 'lab:endocrine', title: 'Endocrine Lab', system: 'endocrine',
    blurb: 'Meals, exercise, insulin and glucagon. Follow glucose over time through the feedback loop that DKA breaks.',
    objectives: [
      'Explain how insulin and glucagon keep glucose in a narrow range after a meal and in fasting.',
      'Predict what happens when insulin activity falls or glucagon stays high.',
      'Connect the model to the DKA patient case.'
    ],
    difficulty: 'Intermediate', minutes: 20, status: 'planned', href: null,
    guidedCount: 0, challengeCount: 0, shell: true
  },
  {
    id: 'neuro', resourceId: 'lab:neuro', title: 'Neuron Lab', system: 'neuro',
    blurb: 'Stimulate a simplified neuron: resting potential, threshold, action potential, refractory period and synaptic transmission.',
    objectives: [
      'Describe the ionic basis of the resting membrane potential and the action potential.',
      'Explain the all-or-none threshold and the refractory period.',
      'Explain how myelination changes conduction.'
    ],
    difficulty: 'Advanced', minutes: 20, status: 'planned', href: null,
    guidedCount: 0, challengeCount: 0, shell: true
  },
  {
    id: 'heme', resourceId: 'lab:heme', title: 'Haematology Lab', system: 'heme',
    blurb: 'Red cell production, haemoglobin, oxygen-carrying capacity and anaemia patterns in a full blood count.',
    objectives: [
      'Calculate oxygen content from haemoglobin and saturation.',
      'Classify anaemia by MCV and use red cell indices to narrow the cause.',
      'Explain how anaemia changes oxygen delivery.'
    ],
    difficulty: 'Foundation', minutes: 15, status: 'planned', href: null,
    guidedCount: 0, challengeCount: 0, shell: true
  }
];

export function getLabMeta(id) {
  return LABS.find((l) => l.id === id) || null;
}
