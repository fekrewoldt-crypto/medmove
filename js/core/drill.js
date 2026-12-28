// Skill Drill core: order-the-steps procedure trainer. Tiles for every step and every distractor are
// shuffled; the learner taps the next step in order. A right tap locks the step in; a wrong tap costs
// points (an early step stays available, a distractor is eliminated with the reason why not).
// Pure functions over plain data, safe to import in Node.
import { seededShuffle } from './ward.js';

export const DRILL_WRONG_COST = 10;
export const DRILL_PASS = 70;
export const DRILL_STAR_BANDS = [90, 70, 50];

export function isDrill(d) {
  return Boolean(d && typeof d === 'object' && typeof d.id === 'string' && d.id &&
    Array.isArray(d.steps) && d.steps.length >= 2 && d.steps.every((s) => s && typeof s.text === 'string' && s.text) &&
    Array.isArray(d.distractors) && d.distractors.every((s) => s && typeof s.text === 'string' && s.text));
}

// Shuffled tiles: kind 'step' (key s0, s1 ... in the correct order) and kind 'distractor' (key d0, d1 ...).
export function drillPool(drill, seed = 1) {
  const tiles = [];
  (drill.steps || []).forEach((s, i) => tiles.push({ key: 's' + i, kind: 'step', index: i, text: s.text }));
  (drill.distractors || []).forEach((d, i) => tiles.push({ key: 'd' + i, kind: 'distractor', index: i, text: d.text }));
  return seededShuffle(tiles, seed);
}

export function newDrillState() {
  return { placed: 0, wrongKeys: [], eliminated: [], wrongTaps: 0 };
}

// One tap on a tile. Returns the next state plus what happened:
//   'ok'     the next correct step was placed (placed count rises)
//   'done'   that was the last step
//   'wrong'  an early step ('early') or a distractor ('distractor'); why explains it
//   'ignore' an already placed step or an eliminated distractor
export function tapTile(drill, state, key) {
  const cur = state && typeof state === 'object' ? state : newDrillState();
  const s = { placed: cur.placed || 0, wrongKeys: (cur.wrongKeys || []).slice(), eliminated: (cur.eliminated || []).slice(), wrongTaps: cur.wrongTaps || 0 };
  const m = /^([sd])(\d+)$/.exec(String(key || ''));
  if (!m) return { state: s, result: 'ignore', kind: '', why: '' };
  const kind = m[1];
  const index = Number(m[2]);
  const steps = drill && Array.isArray(drill.steps) ? drill.steps : [];
  const distractors = drill && Array.isArray(drill.distractors) ? drill.distractors : [];
  if (kind === 's' && (index < s.placed || index >= steps.length)) return { state: s, result: 'ignore', kind: '', why: '' };
  if (kind === 'd' && (s.eliminated.includes(key) || index >= distractors.length)) return { state: s, result: 'ignore', kind: '', why: '' };
  if (kind === 's' && index === s.placed) {
    s.placed += 1;
    const why = steps[index].why || '';
    return { state: s, result: s.placed >= steps.length ? 'done' : 'ok', kind: 'step', why };
  }
  s.wrongTaps += 1;
  if (!s.wrongKeys.includes(key)) s.wrongKeys.push(key);
  if (kind === 'd') {
    s.eliminated.push(key);
    return { state: s, result: 'wrong', kind: 'distractor', why: distractors[index].why || '' };
  }
  return { state: s, result: 'wrong', kind: 'early', why: steps[index].why || '' };
}

export function drillScore(drill, state) {
  const steps = drill && Array.isArray(drill.steps) ? drill.steps : [];
  const placed = Math.max(0, Math.min(steps.length, Number(state && state.placed) || 0));
  const wrongTaps = Math.max(0, Number(state && state.wrongTaps) || 0);
  const score = Math.max(0, 100 - wrongTaps * DRILL_WRONG_COST);
  const stars = DRILL_STAR_BANDS.filter((b) => score >= b).length;
  return { score, stars, wrongTaps, placed, complete: steps.length > 0 && placed >= steps.length, passed: score >= DRILL_PASS };
}

export function drillLabel(score) {
  if (score >= 90) return { id: 'clean', label: 'Clean pass', tone: 'good' };
  if (score >= DRILL_PASS) return { id: 'passed', label: 'Passed', tone: 'warn' };
  return { id: 'needs_work', label: 'Needs work', tone: 'bad' };
}

// Validated view of store.drill: { best: { [drillId]: score }, done: { [drillId]: count } }.
export function drillRecord(store) {
  const raw = store && typeof store === 'object' ? store.drill : null;
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const clean = (obj, lo, hi) => {
    const out = {};
    const src = obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
    for (const [k, v] of Object.entries(src)) {
      const n = Number(v);
      if (typeof k === 'string' && k && Number.isFinite(n)) out[k] = Math.max(lo, Math.min(hi, Math.round(n)));
    }
    return out;
  };
  return { best: clean(r.best, 0, 100), done: clean(r.done, 0, 1000000) };
}

// Deterministic tile order for a drill run (seed 0 means "pick a stable default").
export function drillSeed(drillId, run = 1) {
  let h = 2166136261;
  for (const ch of String(drillId || '') + ':' + String(run || 1)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) || 1;
}

// Which traps were eliminated and which steps were tapped too early during a run, as drill indices.
export function drillMistakes(drill, state) {
  const steps = drill && Array.isArray(drill.steps) ? drill.steps : [];
  const traps = drill && Array.isArray(drill.distractors) ? drill.distractors : [];
  const keys = state && Array.isArray(state.wrongKeys) ? state.wrongKeys : [];
  const out = { traps: [], early: [] };
  for (const k of keys) {
    const m = /^([sd])(\d+)$/.exec(String(k || ''));
    if (!m) continue;
    const i = Number(m[2]);
    if (m[1] === 'd' && i >= 0 && i < traps.length && !out.traps.includes(i)) out.traps.push(i);
    if (m[1] === 's' && i >= 0 && i < steps.length && !out.early.includes(i)) out.early.push(i);
  }
  out.traps.sort((a, b) => a - b);
  out.early.sort((a, b) => a - b);
  return out;
}

// Validated in-progress drill for store.runs.drill. The tile pool is rebuilt from (drillId, run), so
// only the tap state has to be saved; anything malformed rehydrates as null.
export function cleanDrillRun(raw, drills) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  if (!r || typeof r.drillId !== 'string' || !Array.isArray(drills)) return null;
  const drill = drills.find((d) => d && d.id === r.drillId);
  if (!drill || !isDrill(drill)) return null;
  const int = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d);
  const st = r.state && typeof r.state === 'object' && !Array.isArray(r.state) ? r.state : null;
  if (!st) return null;
  const placed = int(st.placed, 0, drill.steps.length, null);
  const wrongTaps = int(st.wrongTaps, 0, 1000, null);
  if (placed === null || wrongTaps === null) return null;
  const validKey = (k) => {
    const m = /^([sd])(\d+)$/.exec(String(k || ''));
    if (!m) return false;
    const i = Number(m[2]);
    return m[1] === 's' ? i >= 0 && i < drill.steps.length : i >= 0 && i < drill.distractors.length;
  };
  const uniq = (arr) => arr.filter((k, i, a) => a.indexOf(k) === i);
  const wrongKeys = uniq((Array.isArray(st.wrongKeys) ? st.wrongKeys : []).filter(validKey)).slice(0, 40);
  const eliminated = uniq((Array.isArray(st.eliminated) ? st.eliminated : []).filter((k) => /^d\d+$/.test(String(k || '')) && validKey(k))).slice(0, drill.distractors.length);
  const run = int(r.run, 1, 1000000, 1);
  const startedAt = Number.isFinite(Number(r.startedAt)) ? Math.max(0, Number(r.startedAt)) : 0;
  return { v: 1, drillId: drill.id, run, startedAt, state: { placed, wrongKeys, eliminated, wrongTaps } };
}

// Lightweight summary of a saved drill run for status lines.
export function drillRunSummary(run, drills) {
  const r = run && typeof run === 'object' && !Array.isArray(run) ? run : null;
  if (!r || !Array.isArray(drills)) return null;
  const drill = drills.find((d) => d && d.id === r.drillId);
  if (!drill) return null;
  const st = r.state && typeof r.state === 'object' && !Array.isArray(r.state) ? r.state : null;
  if (!st || !Number.isFinite(Number(st.placed))) return null;
  return {
    drillId: drill.id,
    title: drill.title,
    placed: Math.max(0, Math.min(drill.steps.length, Math.round(Number(st.placed)))),
    total: drill.steps.length
  };
}
