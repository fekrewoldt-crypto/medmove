// Learning Lounge data access + search. Content lives as static JSON under content/lounge/ and is cached by the
// service worker, so the lounge works offline after the first visit. Pure search helpers are unit tested.
import { SYSTEM_NAME_TO_ID } from '../data/lounge-map.js';

export const LOUNGE_BASE = 'content/lounge/';
let cache = null;

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return res.json();
}

export async function loadLounge(force = false) {
  if (cache && !force) return cache;
  const manifest = await getJson(LOUNGE_BASE + 'manifest.json');
  const lessons = await Promise.all((manifest.lessons || []).map((e) => getJson(LOUNGE_BASE + e.path)));
  const glossaries = await Promise.all((manifest.glossary || []).map((e) => getJson(LOUNGE_BASE + e.path)));
  const pathways = await Promise.all((manifest.pathways || []).map((e) => getJson(LOUNGE_BASE + e.path)));
  cache = { manifest, lessons, glossary: glossaries.flat(), pathways };
  return cache;
}

export function lessonSystemId(lesson) {
  return SYSTEM_NAME_TO_ID[lesson.system] || null;
}

function lessonText(lesson) {
  const parts = [lesson.title, lesson.summary, lesson.topic, (lesson.tags || []).join(' '), (lesson.learningObjectives || []).map((o) => (typeof o === 'string' ? o : (o && o.text) || '')).join(' ')];
  for (const s of lesson.sections || []) {
    parts.push(s.heading || '');
    for (const b of s.blocks || []) {
      for (const k of ['text', 'term', 'title', 'caption', 'expression']) if (b[k]) parts.push(String(b[k]));
      if (Array.isArray(b.items)) parts.push(b.items.join(' '));
      if (Array.isArray(b.rows)) parts.push(b.rows.flat().join(' '));
    }
  }
  return parts.join(' ').toLowerCase();
}

// Every whitespace-separated token must appear somewhere in the lesson, term or diagram metadata.
export function matchesQuery(haystack, q) {
  const tokens = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const hay = String(haystack || '').toLowerCase();
  return tokens.every((t) => hay.includes(t));
}

export function searchLounge(data, { q = '', system = 'all', level = 'all' } = {}) {
  const lessons = (data.lessons || []).filter((l) => {
    if (system !== 'all' && lessonSystemId(l) !== system) return false;
    if (level !== 'all' && l.level !== level) return false;
    return matchesQuery(lessonText(l), q);
  });
  const glossary = (data.glossary || []).filter((t) => {
    const sys = SYSTEM_NAME_TO_ID[t.system] || null;
    if (system !== 'all' && sys !== system) return false;
    if (level !== 'all') return false;
    return matchesQuery([t.term, t.definition, t.explanation, (t.tags || []).join(' ')].join(' '), q);
  });
  return { lessons, glossary };
}

export function searchDiagrams(list, { q = '', system = 'all' } = {}) {
  return (list || []).filter((d) => {
    if (system !== 'all' && d.system !== system) return false;
    return matchesQuery([d.title, d.caption, (d.concepts || []).join(' ')].join(' '), q);
  });
}

export function uniqueRefs(lessons) {
  const seen = new Map();
  for (const l of lessons || []) {
    for (const r of l.references || []) {
      const key = [r.org, r.title, r.year, r.url || ''].join('|');
      if (!seen.has(key)) seen.set(key, { ...r, lessons: [l.title] });
      else seen.get(key).lessons.push(l.title);
    }
  }
  return Array.from(seen.values()).sort((a, b) => String(a.org).localeCompare(String(b.org)) || String(a.title).localeCompare(String(b.title)));
}

export function pathwaySteps(data, pathwayId = null) {
  const pw = (data.pathways || []).find((p) => !pathwayId || p.id === pathwayId) || null;
  if (!pw) return { pathway: null, steps: [] };
  const byId = new Map((data.lessons || []).map((l) => [l.id, l]));
  return { pathway: pw, steps: (pw.steps || []).map((s) => ({ ...s, lesson: byId.get(s.lessonId) || null })) };
}
