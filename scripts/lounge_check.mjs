// Validates Learning Lounge content (content/lounge) and its mapping to MedMove's concept graph.
// Run: node scripts/lounge_check.mjs   (exits 1 on any problem)
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SYSTEMS, SUBJECTS, CONCEPTS, RESOURCES, validateConceptGraph } from '../js/core/concepts.js';
import { DIAGRAMS, LESSON_MAP, SYSTEM_NAME_TO_ID, LEVEL_LABELS, lessonConcepts, lessonResources } from '../js/data/lounge-map.js';
import { matchesQuery, searchLounge, searchDiagrams, uniqueRefs, pathwaySteps, lessonSystemId } from '../js/core/lounge.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LOUNGE = join(ROOT, 'content/lounge');
let n = 0;
const ok = (name, cond) => { assert.ok(cond, name); n += 1; };

const read = (rel) => JSON.parse(readFileSync(join(LOUNGE, rel), 'utf8'));
const manifest = read('manifest.json');
const lessons = manifest.lessons.map((e) => read(e.path));
const glossary = manifest.glossary.flatMap((e) => read(e.path));
const pathways = manifest.pathways.map((e) => read(e.path));

// ---------- graph ----------
ok('concept graph is valid', validateConceptGraph().length === 0);

// ---------- lessons ----------
const BLOCK_TYPES = {
  paragraph: (b) => typeof b.text === 'string' && b.text.length > 10,
  definition: (b) => b.term && typeof b.text === 'string' && b.text.length > 10,
  equation: (b) => typeof b.expression === 'string' && b.expression.length > 2,
  callout: (b) => typeof b.text === 'string' && b.text.length > 10 && ['info', 'warning', 'success'].includes(b.tone || 'info'),
  list: (b) => Array.isArray(b.items) && b.items.length > 0,
  table: (b) => Array.isArray(b.headers) && Array.isArray(b.rows) && b.rows.every((r) => r.length === b.headers.length)
};
const lessonIds = new Set();
const checkIds = new Set();
for (const l of lessons) {
  const w = 'lesson ' + l.id;
  ok(`${w}: id pattern`, /^[a-z0-9-]+$/.test(l.id));
  ok(`${w}: id is unique`, !lessonIds.has(l.id)); lessonIds.add(l.id);
  ok(`${w}: title, summary, subject, topic`, l.title && l.summary && SUBJECTS[l.subject.toLowerCase()] && l.topic);
  ok(`${w}: maps to a known system id`, Boolean(SYSTEM_NAME_TO_ID[l.system]));
  ok(`${w}: level and minutes valid`, LEVEL_LABELS[l.level] && Number.isFinite(l.estimatedMinutes) && l.estimatedMinutes >= 5 && l.estimatedMinutes <= 60);
  ok(`${w}: learning objectives present with text`, Array.isArray(l.learningObjectives) && l.learningObjectives.length >= 2 && l.learningObjectives.every((o) => o && typeof o.text === 'string' && o.text.length > 10));
  ok(`${w}: is in LESSON_MAP and every concept exists`, Boolean(LESSON_MAP[l.id]) && lessonConcepts(l.id).length > 0 && lessonConcepts(l.id).every((c) => CONCEPTS.some((x) => x.id === c)));
  ok(`${w}: mapped resources exist and are available`, lessonResources(l.id).every((r) => RESOURCES[r] && RESOURCES[r].available && RESOURCES[r].href));
  ok(`${w}: at least 3 sections with valid blocks`, l.sections.length >= 3 && l.sections.every((s) => s.id && s.heading && Array.isArray(s.blocks) && s.blocks.every((b) => BLOCK_TYPES[b.type] && BLOCK_TYPES[b.type](b))));
  ok(`${w}: at least one knowledge check`, l.knowledgeChecks.length >= 1);
  for (const c of l.knowledgeChecks) {
    ok(`${w}: check ${c.id} unique and well formed`, typeof c.id === 'string' && !checkIds.has(c.id) && c.type === 'single-best-answer' && c.prompt && Array.isArray(c.options) && c.options.length >= 3 && new Set(c.options.map((o) => o.id)).size === c.options.length && c.options.some((o) => o.id === c.correctOptionId) && c.explanation);
    checkIds.add(c.id);
    const wrong = c.options.filter((o) => o.id !== c.correctOptionId).map((o) => o.id);
    ok(`${w}: check ${c.id} explains every distractor`, wrong.every((id) => c.distractorExplanations && typeof c.distractorExplanations[id] === 'string' && c.distractorExplanations[id].length > 5));
  }
  ok(`${w}: has references with org, title, year and https link`, Array.isArray(l.references) && l.references.length >= 1 && l.references.every((r) => r.org && r.title && Number.isFinite(r.year) && /^https:\/\//.test(r.url || '')));
  ok(`${w}: review metadata is honest (draft, no reviewer)`, l.review && l.review.status === 'draft' && l.review.reviewer === null);
  ok(`${w}: related lesson ids resolve`, (l.relatedLessonIds || []).every((id) => lessons.some((x) => x.id === id)));
}
ok('at least 7 lessons', lessons.length >= 7);
ok('every LESSON_MAP entry points to a real lesson', Object.keys(LESSON_MAP).every((id) => lessonIds.has(id)));
ok('lesson resources are declared in the concept graph', Object.values(LESSON_MAP).flatMap((m) => m.resources).every((r) => RESOURCES[r] && RESOURCES[r].available));

// ---------- glossary ----------
ok('glossary has at least 20 terms', glossary.length >= 20);
ok('glossary ids unique, term and definition present', new Set(glossary.map((t) => t.id)).size === glossary.length && glossary.every((t) => t.id && t.term && t.definition && SYSTEM_NAME_TO_ID[t.system]));
ok('glossary terms are indexed by search', matchesQuery([glossary[0].term, glossary[0].definition].join(' '), glossary[0].term.split(' ')[0]));

// ---------- pathways ----------
ok('at least one pathway with resolvable steps', pathways.length >= 1 && pathways[0].steps.length >= 5 && pathways[0].steps.every((s) => lessonIds.has(s.lessonId)));
const pdata = pathwaySteps({ pathways, lessons });
ok('pathwaySteps resolves lessons in order', pdata.steps.length === pathways[0].steps.length && pdata.steps.every((s) => s.lesson));

// ---------- diagrams ----------
ok('at least 24 diagrams catalogued', DIAGRAMS.length >= 24);
const files = readdirSync(join(ROOT, 'assets/diagrams')).filter((f) => f.endsWith('.svg'));
ok('every catalogued diagram exists on disk', DIAGRAMS.every((d) => existsSync(join(ROOT, 'assets/diagrams', d.file))));
ok('every diagram file on disk is catalogued', files.every((f) => DIAGRAMS.some((d) => d.file === f)));
ok('diagrams carry system, concepts, title and caption', DIAGRAMS.every((d) => SYSTEMS[d.system] && d.title && d.caption && d.concepts.length > 0 && d.concepts.every((c) => CONCEPTS.some((x) => x.id === c))));
ok('diagram files are original SVG with no external references', DIAGRAMS.every((d) => {
  const svg = readFileSync(join(ROOT, 'assets/diagrams', d.file), 'utf8');
  return /^<svg[\s>]/.test(svg.trim()) && !/href="http/.test(svg) && !/<script/i.test(svg) && !/\son\w+=/.test(svg);
}));

// ---------- search helpers (pure) ----------
const data = { lessons, glossary, pathways };
ok('empty query returns everything', searchLounge(data, {}).lessons.length === lessons.length && searchLounge(data, {}).glossary.length === glossary.length);
const q1 = searchLounge(data, { q: 'alveolar ventilation' });
ok('multi-word search requires every token', q1.lessons.length >= 1 && q1.lessons.every((l) => matchesQuery(JSON.stringify(l), 'alveolar') && matchesQuery(JSON.stringify(l), 'ventilation')));
ok('system filter uses system ids', searchLounge(data, { system: 'renal' }).lessons.every((l) => lessonSystemId(l) === 'renal') && searchLounge(data, { system: 'renal' }).lessons.length === 2);
ok('level filter applies to lessons only', searchLounge(data, { level: 'intermediate' }).lessons.every((l) => l.level === 'intermediate') && searchLounge(data, { level: 'intermediate' }).glossary.length === 0);
ok('nonsense query returns nothing', searchLounge(data, { q: 'zzzzqqq' }).lessons.length === 0);
ok('diagram search filters by system and text', searchDiagrams(DIAGRAMS, { system: 'renal' }).length === 5 && searchDiagrams(DIAGRAMS, { q: 'nephron' }).length >= 1);
const refs = uniqueRefs(lessons);
ok('references are deduplicated and carry their lessons', refs.length >= 5 && refs.every((r) => r.org && r.title && r.url && r.lessons.length >= 1) && new Set(refs.map((r) => r.url)).size === refs.length);

console.log(`ALL LOUNGE CHECKS PASSED (${n} checks)`);
