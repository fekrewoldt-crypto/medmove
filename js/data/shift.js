// Night Shift patients: fourteen hand-written ward presentations, two per system, each with a set of
// vital signs. The acuity score in js/core/shift.js is a simplified NEWS-style aggregate over these
// numbers for triage practice. It is not NEWS2, every value is illustrative draft teaching content,
// and nothing here is for clinical use. Sources are listed below the data.
export const SHIFT_PATIENTS = [
  { id: 'cardio-bekele', name: 'Bekele', age: 58, sex: 'M', system: 'cardio', complaint: 'Chest tightness and sweating during the ward round',
    vitals: { rr: 22, hr: 118, sbp: 94, spo2: 94, avpu: 'A' } },
  { id: 'cardio-etenesh', name: 'Etenesh', age: 46, sex: 'F', system: 'cardio', complaint: 'Palpitations and breathless on the stairs',
    vitals: { rr: 18, hr: 136, sbp: 128, spo2: 97, avpu: 'A' } },

  { id: 'resp-chala', name: 'Chala', age: 34, sex: 'M', system: 'resp', complaint: 'Sudden breathlessness, blue lips',
    vitals: { rr: 30, hr: 124, sbp: 102, spo2: 86, avpu: 'A' } },
  { id: 'resp-genet', name: 'Genet', age: 52, sex: 'F', system: 'resp', complaint: 'Cough and fever for two days',
    vitals: { rr: 22, hr: 98, sbp: 124, spo2: 95, avpu: 'A' } },

  { id: 'renal-fikadu', name: 'Fikadu', age: 63, sex: 'M', system: 'renal', complaint: 'No urine for a day, swollen ankles',
    vitals: { rr: 18, hr: 92, sbp: 108, spo2: 96, avpu: 'A' } },
  { id: 'renal-mesfin', name: 'Mesfin', age: 55, sex: 'M', system: 'renal', complaint: 'Vomiting and weakness, missed dialysis',
    vitals: { rr: 20, hr: 112, sbp: 96, spo2: 96, avpu: 'V' } },

  { id: 'endocrine-alem', name: 'Alem', age: 19, sex: 'F', system: 'endocrine', complaint: 'Drowsy and thirsty, fruity breath',
    vitals: { rr: 26, hr: 116, sbp: 98, spo2: 97, avpu: 'A' } },
  { id: 'endocrine-lulit', name: 'Lulit', age: 48, sex: 'F', system: 'endocrine', complaint: 'Sweating and confused after insulin',
    vitals: { rr: 16, hr: 104, sbp: 132, spo2: 97, avpu: 'V' } },

  { id: 'neuro-negasi', name: 'Negasi', age: 28, sex: 'M', system: 'neuro', complaint: 'Seizure on the ward, still jerking',
    vitals: { rr: 24, hr: 128, sbp: 108, spo2: 95, avpu: 'V' } },
  { id: 'neuro-iman', name: 'Iman', age: 36, sex: 'F', system: 'neuro', complaint: 'Confusion and fever, neck stiff',
    vitals: { rr: 22, hr: 106, sbp: 112, spo2: 96, avpu: 'A' } },

  { id: 'heme-desta', name: 'Desta', age: 40, sex: 'M', system: 'heme', complaint: 'Pale and breathless, black stool',
    vitals: { rr: 22, hr: 122, sbp: 92, spo2: 95, avpu: 'A' } },
  { id: 'heme-meron', name: 'Meron', age: 32, sex: 'F', system: 'heme', complaint: 'Tired for weeks, heavy periods',
    vitals: { rr: 18, hr: 96, sbp: 118, spo2: 97, avpu: 'A' } },

  { id: 'immune-dawit', name: 'Dawit', age: 24, sex: 'M', system: 'immune', complaint: 'Swollen lips and wheeze after food',
    vitals: { rr: 28, hr: 118, sbp: 88, spo2: 92, avpu: 'A' } },
  { id: 'immune-rahel', name: 'Rahel', age: 30, sex: 'F', system: 'immune', complaint: 'Rash and itching after a new drug',
    vitals: { rr: 18, hr: 94, sbp: 116, spo2: 97, avpu: 'A' } }
];

export const SHIFT_SOURCES = [
  { org: 'Royal College of Physicians', title: 'National Early Warning Score (NEWS) 2', year: 2017, link: 'https://www.rcp.ac.uk/improving-care/resources/national-early-warning-score-news-2/' }
];
