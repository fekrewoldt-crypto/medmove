// Clinical Case Library metadata. Built on top of the existing case definitions (js/data/cases.js);
// the simulation engines and the patient room are untouched. Only cases whose simulation fully works
// are listed here. Every entry carries draft review status and cited background sources.
import { CASES } from './cases.js';
import { RESOURCES, SYSTEMS, conceptTitle } from '../core/concepts.js';

const REVIEW_DRAFT = { status: 'draft', reviewer: null, date: null, notes: 'Educational draft. Not clinically reviewed.' };

const LIBRARY_META = {
  dka: {
    systems: ['endocrine', 'renal'],
    difficulty: 2,
    setting: 'Emergency department, before dawn',
    overview: 'A 15-year-old girl arrives drowsy with deep, fast breathing after three days of thirst, heavy urination and two days of vomiting. Her glucose and ketones are high and her blood is acidotic. Fluids, insulin and potassium must be sequenced safely: the wrong order or a missed potassium dose hurts her.',
    skills: ['Take a focused history of thirst, urination, weight loss and vomiting', 'Examine hydration, breathing pattern and ketone breath', 'Order and interpret glucose, blood gas, electrolytes and ketones', 'Sequence fluids, insulin, potassium and dextrose safely', 'Avoid bicarbonate and other classic pitfalls', 'Lock in the diagnosis and review your score'],
    refs: [
      { org: 'World Health Organization', title: 'Pocket book of hospital care for children: Guidelines for the management of common childhood illnesses', year: 2013, url: 'https://www.who.int/publications/i/item/9789241548373', note: 'Emergency triage assessment and treatment, including dehydration and diabetic ketoacidosis.' },
      { org: 'OpenStax', title: 'Anatomy and Physiology 2e, Section 26.3: Electrolyte Balance', year: 2022, url: 'https://openstax.org/books/anatomy-and-physiology-2e/pages/26-3-electrolyte-balance', note: 'Background on electrolyte balance.' },
      { org: 'MSD Manual Professional Edition', title: 'Acid-Base Disorders', year: 2026, url: 'https://www.msdmanuals.com/professional/nephrology/acid-base-regulation-and-disorders/acid-base-disorders', note: 'Background on metabolic acidosis.' }
    ],
    related: [
      { label: 'Disease decoder: DKA', href: '#/learn/dka' },
      { label: 'Lesson: Glucose homeostasis', href: '#/lounge/lesson/endo-glucose-homeostasis' },
      { label: 'Respiratory Lab', href: '#/lab/resp' },
      { label: 'Renal & Fluid Lab', href: '#/lab/renal' }
    ]
  },
  ana: {
    systems: ['immune', 'cardio'],
    difficulty: 3,
    setting: 'Rural health centre, minutes after a bee sting',
    overview: 'A 24-year-old farmer is stung on the forearm and within minutes has a spreading rash, swollen lips and tongue, a muffled voice, wheeze and dizziness from hypotension. Adrenaline into the outer thigh comes first. Antihistamines and steroids must not delay it.',
    skills: ['Recognise anaphylaxis from rapid onset after a trigger', 'Give intramuscular adrenaline at the right dose and site', 'Support airway, breathing and circulation at the same time', 'Avoid dangerous shortcuts such as an undiluted IV adrenaline push', 'Resist using antihistamines or steroids as first-line treatment', 'Review your decisions against the scoring rubric'],
    refs: [
      { org: 'World Allergy Organization', title: 'World Allergy Organization Anaphylaxis Guidance 2020', year: 2020, url: 'https://www.worldallergyorganizationjournal.org/article/S1939455120303756/fulltext', note: 'Diagnosis and first-line management of anaphylaxis.' },
      { org: 'Merck Manual Professional Edition', title: 'Shock', year: 2026, url: 'https://www.merckmanuals.com/professional/critical-care-medicine/shock-and-fluid-resuscitation/shock', note: 'Background on distributive shock.' }
    ],
    related: [
      { label: 'Disease decoder: Anaphylaxis', href: '#/learn/ana' },
      { label: 'Heart Lab', href: '#/heart' },
      { label: 'OSCE Studio', href: '#/osce' }
    ]
  }
};

export const DIFFICULTY_LABELS = { 1: 'Foundation', 2: 'Intermediate', 3: 'Advanced' };

function buildEntry(caseId) {
  const c = CASES[caseId];
  const m = LIBRARY_META[caseId];
  if (!c || !m) return null;
  const res = RESOURCES['case:' + caseId];
  const conceptIds = res && res.available && res.href === '#/case/' + caseId ? res.concepts : [];
  return {
    id: caseId,
    title: c.title,
    subtitle: c.short,
    tag: c.tag,
    accent: c.accent,
    difficulty: m.difficulty,
    difficultyLabel: c.difficulty,
    timeEstimate: c.timeEstimate,
    setting: m.setting,
    patient: c.patient,
    overview: m.overview,
    objectives: c.objectives.slice(),
    skills: m.skills.slice(),
    systems: m.systems.slice(),
    systemNames: m.systems.map((s) => (SYSTEMS[s] || {}).name || s),
    concepts: conceptIds.map((id) => ({ id, title: conceptTitle(id) })),
    related: m.related.slice(),
    refs: m.refs.slice(),
    review: REVIEW_DRAFT,
    href: '#/case/' + caseId,
    decoderHref: '#/learn/' + caseId,
    status: 'available'
  };
}

export const CASE_LIBRARY = Object.keys(CASES).map(buildEntry).filter(Boolean);

export function getCaseMeta(id) { return CASE_LIBRARY.find((c) => c.id === id) || null; }

export function caseSystems(list = CASE_LIBRARY) {
  const order = Object.keys(SYSTEMS);
  const present = new Set();
  for (const c of list) for (const s of c.systems) present.add(s);
  return order.filter((s) => present.has(s));
}

// Filter by system, difficulty and free text (title, complaint, overview, objectives, skills, concepts).
export function filterCases(list, { system = 'all', difficulty = 'all', q = '' } = {}) {
  const tokens = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return (list || []).filter((c) => {
    if (system !== 'all' && !c.systems.includes(system)) return false;
    if (difficulty !== 'all' && c.difficulty !== Number(difficulty)) return false;
    if (!tokens.length) return true;
    const hay = [c.id, c.title, c.subtitle, c.tag, c.setting, c.overview, c.patient.complaint, c.patient.name,
      c.objectives.join(' '), c.skills.join(' '), c.concepts.map((x) => x.title).join(' '), c.systemNames.join(' ')].join(' ').toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}
