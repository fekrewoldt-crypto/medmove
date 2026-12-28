// Navigation catalogue: one source of truth for the five primary areas, every destination, the
// route-to-area mapping, breadcrumbs, area tabs and quick-jump search. Pure data and pure functions
// so the shell, the home page, the views and the Node check scripts all read the same thing.
import { esc, icon } from '../utils.js';

// Primary navigation. The same five links are the desktop top bar and the mobile bottom tab bar.
export const AREAS = [
  { id: 'home', label: 'Home', href: '#/', icon: 'home' },
  { id: 'cases', label: 'Cases', href: '#/cases', icon: 'cases' },
  { id: 'learn', label: 'Learn', href: '#/lounge', icon: 'book' },
  { id: 'practice', label: 'Practise', href: '#/practice', icon: 'bolt' },
  { id: 'plan', label: 'Plan', href: '#/plan', icon: 'chart' }
];

// Which primary area lights up for each route root. Every route in js/app.js ROUTES must appear here.
export const AREA_OF_ROUTE = {
  '': 'home', home: 'home',
  cases: 'cases', case: 'cases', room: 'cases', score: 'cases', learn: 'cases',
  lounge: 'learn', labs: 'learn', lab: 'learn', heart: 'learn',
  practice: 'practice', ward: 'practice', shift: 'practice', drill: 'practice', dose: 'practice',
  diagnostics: 'practice', osce: 'practice', exams: 'practice',
  plan: 'plan', map: 'plan', progress: 'plan'
};

export function areaForRoute(first) {
  const key = String(first || '');
  return Object.prototype.hasOwnProperty.call(AREA_OF_ROUTE, key) ? AREA_OF_ROUTE[key] : 'home';
}

export function areaById(id) {
  return AREAS.find((a) => a.id === id) || AREAS[0];
}

// Practise hub sections, in order.
export const PRACTICE_GROUPS = [
  { id: 'oncall', title: 'On call', eyebrow: 'Under the clock', works: ['ward', 'shift'] },
  { id: 'skills', title: 'Skills', eyebrow: 'Hands and numbers', works: ['drill', 'dose', 'osce'] },
  { id: 'test', title: 'Read and test', eyebrow: 'Know what stuck', works: ['diagnostics', 'exams'] }
];

// Every destination a student can open. `group` links a work into a Practise hub section.
export const WORKS = [
  {
    id: 'cases', title: 'Case Library', href: '#/cases', area: 'cases', icon: 'cases', tag: 'Cases',
    blurb: 'Both live patient cases with their systems, concepts, learning objectives, skills practised, related resources and background sources.'
  },
  {
    id: 'lounge', title: 'Learning Lounge', href: '#/lounge', area: 'learn', icon: 'book', tag: 'Lessons',
    blurb: 'Seven sourced physiology lessons with knowledge checks, 26 original diagrams, a glossary and a learning pathway. Draft content, labelled as such.'
  },
  {
    id: 'labs', title: 'Lab Library', href: '#/labs', area: 'learn', icon: 'activity', tag: 'Labs',
    blurb: 'Heart Lab with four challenges, plus Respiratory and Renal labs with guided experiments, challenges and mastery tests. Three more labs are shown as in development until they work.'
  },
  {
    id: 'heart', title: 'Heart Lab', href: '#/heart', area: 'learn', icon: 'heart', tag: 'Lab',
    blurb: 'Change heart rate, contractility, preload and afterload. Give adrenaline, a beta blocker, fluids or a litre of blood loss, and watch the ECG, the pressure wave and the numbers respond.'
  },
  {
    id: 'map', title: 'Concept Map', href: '#/map', area: 'plan', icon: 'map', tag: 'Mastery',
    blurb: 'All 26 concepts as one constellation, coloured by your mastery, with prerequisite lines and the evidence behind every node.'
  },
  {
    id: 'plan', title: 'Study Planner', href: '#/plan', area: 'plan', icon: 'chart', tag: 'Plan',
    blurb: 'Your next steps built from your own answers and confidence ratings: a spaced review queue, weak-topic recommendations that show their reasons, and mastery by concept.'
  },
  {
    id: 'progress', title: 'Progress', href: '#/progress', area: 'plan', icon: 'activity', tag: 'Progress',
    blurb: 'Case scores, quizzes, Heart Lab challenges and everything saved on this device, online or offline.'
  },
  {
    id: 'ward', title: 'Daily Ward Round', href: '#/ward', area: 'practice', group: 'oncall', icon: 'clock', tag: 'Daily',
    blurb: 'One ward a day: five bedside calls drawn from the question bank, a patient stability meter, a streak and a shareable result.'
  },
  {
    id: 'shift', title: 'Night Shift', href: '#/shift', area: 'practice', group: 'oncall', icon: 'moon', tag: 'On call',
    blurb: 'Four patients, one clock. Read the vital signs, triage the sickest first and settle the ward before the patients deteriorate.'
  },
  {
    id: 'drill', title: 'Skill Drill', href: '#/drill', area: 'practice', group: 'skills', icon: 'list', tag: 'Procedure',
    blurb: 'Eight emergency procedures cut into steps. Tap the next step, avoid the traps, and see the right order with the reason behind each move.'
  },
  {
    id: 'dose', title: 'Dose Doctor', href: '#/dose', area: 'practice', group: 'skills', icon: 'pill', tag: 'Calculations',
    blurb: 'Drip rates, insulin, paediatric doses and infusions. Type the answer, then read the full working step by step.'
  },
  {
    id: 'osce', title: 'OSCE Studio', href: '#/osce', area: 'practice', group: 'skills', icon: 'steth', tag: 'Communication',
    blurb: "Six stations for history taking, examination and communication. A scripted patient who only knows the station's facts, an observable checklist and feedback against the published rubric."
  },
  {
    id: 'diagnostics', title: 'Diagnostic Studio', href: '#/diagnostics', area: 'practice', group: 'test', icon: 'search', tag: 'Interpretation',
    blurb: '15 exercises: blood gases, described ECGs, full blood counts, urea and electrolytes, urinalysis. Spot the abnormality, name the pattern, read the interpretation.'
  },
  {
    id: 'exams', title: 'Assessment Centre', href: '#/exams', area: 'practice', group: 'test', icon: 'check', tag: 'Assessment',
    blurb: '40 original questions across seven systems. Practise with hints, per-option explanations and confidence rating, or sit a timed paper with flagging and a full review report.'
  }
];

export function workById(id) {
  return WORKS.find((w) => w.id === id) || null;
}

// Plan area tabs, shown on Plan, Progress and the Concept Map.
export const PLAN_TABS = [
  { id: 'plan', label: 'Plan', href: '#/plan' },
  { id: 'progress', label: 'Progress', href: '#/progress' },
  { id: 'map', label: 'Concept Map', href: '#/map' }
];

export function areaTabsHtml(active) {
  const tabs = PLAN_TABS.map((t) => {
    const on = t.id === active;
    return `<a class="area-tab${on ? ' active' : ''}" href="${esc(t.href)}"${on ? ' aria-current="page"' : ''}>${esc(t.label)}</a>`;
  }).join('');
  return `<nav class="area-tabs" aria-label="Plan area">${tabs}</nav>`;
}

// Shared breadcrumb bar: the last item is the current page, earlier items are links. `back: true`
// renders the back-arrow style used at the top of every drill-down view.
export function crumbHtml(crumbs = []) {
  const list = (Array.isArray(crumbs) ? crumbs : []).filter((c) => c && c.label);
  if (!list.length) return '';
  const parts = list.map((c, i) => {
    const last = i === list.length - 1;
    const label = esc(c.label);
    if (last && !c.href) return `<span class="crumb-current" aria-current="page">${label}</span>`;
    const back = Boolean(c.back);
    return `<a class="crumb-link${back ? ' crumb-back' : ''}" href="${esc(c.href || '#/')}">${back ? icon('back', 14) : ''}${label}</a>`;
  }).join('<span class="crumb-sep" aria-hidden="true">/</span>');
  return `<nav class="crumbs" aria-label="Breadcrumb">${parts}</nav>`;
}

// Quick-jump search over works and areas. Empty query returns every work in catalogue order.
export function searchWorks(query = '') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return WORKS.slice();
  const terms = q.split(/\s+/).filter(Boolean);
  return WORKS.filter((w) => {
    const area = areaById(w.area).label;
    const hay = [w.title, w.blurb, w.tag, area, w.id].join(' ').toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}
