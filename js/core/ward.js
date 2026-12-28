// Daily Ward Round core: one deterministic five-call round per calendar day, drawn from the real
// question bank, plus the stability score, outcome bands, streak maths and share text.
// Pure functions over plain data, safe to import in Node. Selection depends only on the local date,
// so every tab and device builds the same round for the same day.
import { SYSTEMS } from './concepts.js';

// Same linear-congruential shuffle the Assessment Centre uses (kept local so the home page does not
// pull in the exam engine on first load). Shared with the other daily/practice modes.
export function seededShuffle(arr, seed = 1) {
  let s = (Number(seed) >>> 0) || 1;
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
  }
  return out;
}

export const WARD_SIZE = 5;
export const WARD_PENALTY = 15;
export const STABLE_MIN = 95;
export const GUARDED_MIN = 65;
export const WARD_EPOCH = '2026-01-01';
export const WARD_SYSTEM_ORDER = ['cardio', 'resp', 'renal', 'endocrine', 'neuro', 'heme', 'immune'];

export const OUTCOMES = {
  stable: { id: 'stable', label: 'Patient stable', tone: 'good', blurb: 'Every call landed. The ward is calm.' },
  guarded: { id: 'guarded', label: 'Patient guarded', tone: 'warn', blurb: 'The ward is holding. Tighten the gaps.' },
  deteriorating: { id: 'deteriorating', label: 'Patient deteriorating', tone: 'bad', blurb: 'Too many near misses. Read the misses below, then come back tomorrow.' }
};

const DAY_MS = 86400000;
const KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad2 = (n) => String(n).padStart(2, '0');

function keyToUtc(key) {
  if (!KEY_RE.test(String(key || ''))) return null;
  const [y, m, d] = String(key).split('-').map(Number);
  const t = Date.UTC(y, m - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  return t;
}

function utcToKey(t) {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

// Local calendar date as YYYY-MM-DD (the round resets at local midnight, not UTC midnight).
export function localDateKey(now = Date.now()) {
  const d = new Date(Number.isFinite(now) ? now : Date.now());
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function isValidDateKey(key) { return keyToUtc(key) !== null; }

export function prevDateKey(key) {
  const t = keyToUtc(key);
  return t === null ? null : utcToKey(t - DAY_MS);
}

export function nextDateKey(key) {
  const t = keyToUtc(key);
  return t === null ? null : utcToKey(t + DAY_MS);
}

// Round 1 is 1 January 2026; every date has a whole, stable round number.
export function roundNumberOf(dateKey) {
  const t = keyToUtc(dateKey);
  const base = keyToUtc(WARD_EPOCH);
  if (t === null) return 1;
  return Math.max(1, Math.round((t - base) / DAY_MS) + 1);
}

// Today's ward: systems rotate in the shared concept-graph order, one per round.
export function wardTheme(dateKey) {
  const round = roundNumberOf(dateKey);
  const id = WARD_SYSTEM_ORDER[(round - 1) % WARD_SYSTEM_ORDER.length];
  const sys = SYSTEMS[id] || { id, name: id, color: 'var(--blue)' };
  return { id, name: sys.name, color: sys.color, round };
}

export function hashSeed(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) || 1;
}

// Five single-best-answer calls for the day: up to two from today's ward system first, then the rest
// from across the bank, preferring concepts not already in the round. Option order is shuffled per
// day so the stored answer position never shows. Returns items plus optionOrders (question id -> option ids in display order).
export function buildWardRound(items, dateKey) {
  const round = roundNumberOf(dateKey);
  const theme = wardTheme(dateKey);
  const pool = (items || [])
    .filter((it) => it && it.id && it.type === 'single_best_answer' && it.answer && Array.isArray(it.options) && it.options.length >= 3)
    .slice()
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const byId = new Map(pool.map((it) => [it.id, it]));
  const seed = hashSeed('ward:' + dateKey);
  const themeIds = seededShuffle(pool.filter((it) => it.system === theme.id).map((it) => it.id), seed);
  const otherIds = seededShuffle(pool.filter((it) => it.system !== theme.id).map((it) => it.id), seed + 7919);
  const picked = [];
  const usedConcepts = new Set();
  const pickedIds = new Set();
  const isFresh = (it) => (it.concepts || []).every((c) => !usedConcepts.has(c));
  const take = (it) => {
    picked.push(it);
    pickedIds.add(it.id);
    (it.concepts || []).forEach((c) => usedConcepts.add(c));
  };
  // First fill up to two calls from today's ward with new concepts where possible; then fill the
  // remaining calls from across the bank, again preferring concepts the round does not cover yet.
  for (const freshOnly of [true, false]) {
    for (const id of themeIds) {
      if (picked.filter((p) => p.system === theme.id).length >= 2) break;
      const it = byId.get(id);
      if (!it || pickedIds.has(it.id) || (freshOnly && !isFresh(it))) continue;
      take(it);
    }
  }
  for (const freshOnly of [true, false]) {
    for (const id of otherIds) {
      if (picked.length >= WARD_SIZE) break;
      const it = byId.get(id);
      if (!it || pickedIds.has(it.id) || (freshOnly && !isFresh(it))) continue;
      take(it);
    }
  }
  const optionOrders = {};
  for (const it of picked) {
    const order = seededShuffle(Array.from({ length: it.options.length }, (_, i) => i), hashSeed(dateKey + '|' + it.id));
    optionOrders[it.id] = order.map((i) => it.options[i].id);
  }
  return { dateKey, round, theme, items: picked, optionOrders };
}

export function outcomeFor(stability) {
  const v = Math.max(0, Math.min(100, Number(stability) || 0));
  if (v >= STABLE_MIN) return OUTCOMES.stable;
  if (v >= GUARDED_MIN) return OUTCOMES.guarded;
  return OUTCOMES.deteriorating;
}

// Stability starts at 100 and loses WARD_PENALTY for every wrong call. Accepts booleans or {correct} records.
export function stabilityFor(answers = []) {
  const list = Array.from(answers || []);
  const isRight = (a) => a === true || Boolean(a && a.correct === true);
  const correct = list.filter(isRight).length;
  const wrong = list.length - correct;
  const value = Math.max(0, 100 - WARD_PENALTY * wrong);
  return { value, correct, wrong, answered: list.length, outcome: outcomeFor(value) };
}

// Validated view of store.ward.days (unknown or malformed records are dropped, never crash the view).
export function wardDays(store) {
  const w = store && typeof store === 'object' ? store.ward : null;
  if (!w || typeof w !== 'object' || !w.days || typeof w.days !== 'object' || Array.isArray(w.days)) return {};
  const out = {};
  for (const [k, v] of Object.entries(w.days)) {
    if (!isValidDateKey(k) || !v || typeof v !== 'object') continue;
    const total = Math.max(1, Math.round(Number(v.total)) || WARD_SIZE);
    const correct = Math.max(0, Math.min(total, Math.round(Number(v.correct)) || 0));
    out[k] = {
      round: Number.isFinite(Number(v.round)) ? Math.max(1, Math.round(Number(v.round))) : roundNumberOf(k),
      theme: typeof v.theme === 'string' ? v.theme : '',
      correct,
      total,
      percent: Math.round((correct / total) * 100),
      stability: Math.max(0, Math.min(100, Number.isFinite(Number(v.stability)) ? Math.round(Number(v.stability)) : 100 - WARD_PENALTY * (total - correct))),
      outcome: OUTCOMES[v.outcome] ? v.outcome : outcomeFor(100 - WARD_PENALTY * (total - correct)).id,
      answers: Array.isArray(v.answers)
        ? v.answers.filter((a) => a && typeof a === 'object').slice(0, WARD_SIZE).map((a) => ({ qid: String(a.qid || ''), choice: String(a.choice || ''), correct: a.correct === true }))
        : [],
      ts: Number.isFinite(Number(v.ts)) ? Number(v.ts) : 0,
      seconds: Number.isFinite(Number(v.seconds)) ? Math.max(0, Math.round(Number(v.seconds))) : 0
    };
  }
  return out;
}

// Current streak: consecutive completed days ending today, or yesterday if today's round is still open.
export function wardStreak(days = {}, dateKey = localDateKey()) {
  const map = days && typeof days === 'object' ? days : {};
  let key = map[dateKey] ? dateKey : prevDateKey(dateKey);
  let n = 0;
  while (key && map[key]) {
    n += 1;
    key = prevDateKey(key);
  }
  return n;
}

export function bestStreak(days = {}) {
  const keys = Object.keys(days || {}).filter(isValidDateKey).sort();
  let best = 0, run = 0, prev = null;
  for (const k of keys) {
    run = prev && nextDateKey(prev) === k ? run + 1 : 1;
    if (run > best) best = run;
    prev = k;
  }
  return best;
}

export function shareText(result, streak = 0) {
  const r = result || {};
  const squares = (r.answers || []).map((a) => (a && a.correct ? '🟩' : '🟥')).join('');
  const oc = OUTCOMES[r.outcome] || outcomeFor(r.stability);
  const tail = streak > 1 ? ` · ${streak}-day streak` : '';
  return `MedMove Daily Ward Round #${r.round} · ${r.correct}/${r.total}\n${squares}\n${oc.label} · stability ${r.stability}%${tail}`;
}

export function msUntilNextRound(now = Date.now()) {
  const d = new Date(now);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, next.getTime() - d.getTime());
}

export function formatCountdown(ms) {
  const mins = Math.max(0, Math.ceil((Number(ms) || 0) / 60000));
  const h = Math.floor(mins / 60), m = mins % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}
