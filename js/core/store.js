// MedMove v2 learning store. Lives beside medmove.v1 (which stays untouched for the existing features).
// Everything new (learning events, reviews, lab/lesson/exam progress) is stored here, versioned and migrated.
import { conceptsForResource } from './concepts.js';

export const V1_KEY = 'medmove.v1';
export const V2_KEY = 'medmove.v2';
export const VERSION = 2;
export const MAX_EVENTS = 1500;

export const EVENT_TYPES = [
  'lesson_started', 'lesson_completed', 'concept_reviewed', 'question_answered', 'quiz_completed',
  'lab_experiment_completed', 'lab_challenge_completed', 'lab_mastery_completed',
  'case_completed', 'osce_attempted', 'dx_completed', 'review_scheduled', 'review_completed'
];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

export function blankStore() {
  return {
    version: VERSION, seq: 0, events: [], reviews: {}, labs: {}, lessons: {},
    exams: { sessions: [] }, osce: {}, dx: {}, migratedV1: false
  };
}

// Normalizes any stored shape into a valid store. Unknown top-level keys survive so future phases can add freely.
export function normalizeStore(raw) {
  const base = blankStore();
  if (!isObj(raw)) return base;
  const s = { ...base, ...raw };
  s.version = VERSION;
  s.seq = Number.isFinite(raw.seq) ? raw.seq : (Array.isArray(raw.events) ? raw.events.length : 0);
  s.events = Array.isArray(raw.events) ? raw.events.filter(isObj).slice(-MAX_EVENTS) : [];
  for (const k of ['reviews', 'labs', 'lessons', 'osce', 'dx']) if (!isObj(s[k])) s[k] = {};
  if (!isObj(s.exams) || !Array.isArray(s.exams.sessions)) s.exams = { sessions: [] };
  else s.exams.sessions = s.exams.sessions.filter(isObj).slice(-50);
  s.migratedV1 = Boolean(raw.migratedV1);
  return s;
}

function defaultStorage() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function getStore(storage = defaultStorage()) {
  if (!storage) return blankStore();
  try { return normalizeStore(JSON.parse(storage.getItem(V2_KEY) || 'null')); }
  catch { return blankStore(); }
}

export function saveStore(store, storage = defaultStorage()) {
  if (!storage) return store;
  try { storage.setItem(V2_KEY, JSON.stringify(store)); } catch { /* private mode or quota */ }
  return store;
}

export function updateStore(mutator, storage = defaultStorage()) {
  const draft = structuredClone(getStore(storage));
  mutator(draft);
  return saveStore(draft, storage);
}

// In-progress practice runs (Night Shift, Skill Drill, Dose Doctor) live under store.runs, one plain
// object per mode, saved on every step so a student can leave and pick the run up again. Mode-specific
// validation happens in each core module (cleanShiftRun, cleanDrillRun, cleanDoseRun).
export const RUN_MODES = ['shift', 'drill', 'dose'];

export function getRuns(store) {
  const raw = store && typeof store === 'object' ? store.runs : null;
  const r = isObj(raw) ? raw : {};
  const out = {};
  for (const m of RUN_MODES) if (isObj(r[m])) out[m] = r[m];
  return out;
}

export function saveRun(mode, data, storage = defaultStorage()) {
  if (!RUN_MODES.includes(mode)) return getRuns(getStore(storage));
  updateStore((s) => {
    const cur = getRuns(s);
    if (isObj(data)) cur[mode] = data; else delete cur[mode];
    if (Object.keys(cur).length) s.runs = cur; else delete s.runs;
  }, storage);
  return getRuns(getStore(storage));
}

export function clearRun(mode, storage = defaultStorage()) {
  if (!RUN_MODES.includes(mode)) return getRuns(getStore(storage));
  updateStore((s) => {
    const cur = getRuns(s);
    delete cur[mode];
    if (Object.keys(cur).length) s.runs = cur; else delete s.runs;
  }, storage);
  return getRuns(getStore(storage));
}

// Adds one baseline event per record that already exists in medmove.v1. Idempotent through store.migratedV1.
export function importV1(v1, draft) {
  if (!isObj(v1) || draft.migratedV1) return 0;
  let added = 0;
  const push = (type, objectId, extra, conceptIds) => {
    draft.seq += 1;
    draft.events.push({ id: 'e' + draft.seq, type, ts: 0, objectId, concepts: conceptIds || conceptsForResource(objectId), objectives: [], meta: { legacy: true }, ...extra });
    added += 1;
  };
  const cases = isObj(v1.cases) ? v1.cases : {};
  for (const [id, rec] of Object.entries(cases)) {
    if (!isObj(rec)) continue;
    push('case_completed', 'case:' + id, { ts: Number(rec.at) || 0, meta: { legacy: true, best: rec.best || 0, last: rec.last || 0, grade: rec.grade || '', attempts: rec.attempts || 0 } });
  }
  const quiz = isObj(v1.quiz) ? v1.quiz : {};
  for (const [id, rec] of Object.entries(quiz)) {
    if (!isObj(rec) || !rec.total) continue;
    push('quiz_completed', 'decoder:' + id, { ts: 0, meta: { legacy: true, best: rec.best || 0, total: rec.total || 0 } });
  }
  const challenges = isObj(v1.challenges) ? v1.challenges : {};
  for (const [id, done] of Object.entries(challenges)) {
    if (!done) continue;
    push('lab_challenge_completed', 'lab:heart#' + id, { ts: 0, meta: { legacy: true, challenge: id } }, conceptsForResource('lab:heart'));
  }
  draft.migratedV1 = true;
  return added;
}

export function migrate(storage = defaultStorage()) {
  if (!storage) return blankStore();
  let v1 = null;
  try { v1 = JSON.parse(storage.getItem(V1_KEY) || 'null'); } catch { v1 = null; }
  const existed = (() => { try { return Boolean(storage.getItem(V2_KEY)); } catch { return false; } })();
  const draft = getStore(storage);
  const added = importV1(v1, draft);
  if (!existed || added > 0 || draft.version !== VERSION) saveStore(draft, storage);
  return draft;
}

// Appends a learning event. Returns the stored event with its id and timestamp.
export function logEvent(evt, storage = defaultStorage()) {
  const e = isObj(evt) ? evt : {};
  const type = EVENT_TYPES.includes(e.type) ? e.type : null;
  if (!type) return null;
  const record = {
    id: '', type, ts: Number.isFinite(e.ts) ? e.ts : Date.now(),
    objectId: typeof e.objectId === 'string' ? e.objectId.slice(0, 80) : '',
    concepts: Array.isArray(e.concepts) ? e.concepts.filter((c) => typeof c === 'string').slice(0, 12) : [],
    objectives: Array.isArray(e.objectives) ? e.objectives.filter((c) => typeof c === 'string').slice(0, 8) : [],
    meta: isObj(e.meta) ? e.meta : {}
  };
  if (typeof e.correct === 'boolean') record.correct = e.correct;
  if (Number.isFinite(e.confidence)) record.confidence = Math.max(1, Math.min(4, Math.round(e.confidence)));
  if (Number.isFinite(e.difficulty)) record.difficulty = e.difficulty;
  if (Number.isFinite(e.seconds)) record.seconds = Math.max(0, Math.round(e.seconds));
  updateStore((s) => {
    s.seq += 1;
    record.id = 'e' + s.seq;
    s.events.push(record);
    if (s.events.length > MAX_EVENTS) s.events = s.events.slice(-MAX_EVENTS);
  }, storage);
  return record;
}

export function getEvents(filter = {}, storage = defaultStorage()) {
  const all = getStore(storage).events;
  return all.filter((e) => {
    if (filter.type && e.type !== filter.type) return false;
    if (filter.types && !filter.types.includes(e.type)) return false;
    if (filter.concept && !(e.concepts || []).includes(filter.concept)) return false;
    if (filter.since && !(e.ts >= filter.since)) return false;
    return true;
  });
}
