// Assessment Centre: question bank loading, deterministic session building and grading.
// Questions come from content/questions/*.json (schema medmove.content/1). Grading is pure and unit tested.

export const QUESTION_TYPES = {
  single_best_answer: { id: 'single_best_answer', name: 'Single best answer' },
  multiple_select: { id: 'multiple_select', name: 'Multiple select' },
  calculation: { id: 'calculation', name: 'Calculation' },
  short_answer: { id: 'short_answer', name: 'Short answer' }
};

export const EXAM_MODES = {
  practice: { id: 'practice', name: 'Practice', blurb: 'One question at a time with immediate feedback, hints and full explanations.' },
  timed: { id: 'timed', name: 'Timed examination', blurb: 'No feedback until you submit. Flag questions, move freely, then review the whole paper.' }
};

let cache = null;

export async function loadQuestions(force = false) {
  if (cache && !force) return cache;
  const mres = await fetch('content/manifest.json');
  if (!mres.ok) throw new Error('Could not load the content manifest (' + mres.status + ')');
  const manifest = await mres.json();
  const files = (((manifest.packages || {}).questions || {}).files) || [];
  const lists = await Promise.all(files.map(async (f) => {
    const res = await fetch('content/' + f);
    if (!res.ok) throw new Error('Could not load ' + f + ' (' + res.status + ')');
    return res.json();
  }));
  cache = { manifest, items: lists.flatMap((e) => e.items || []) };
  return cache;
}

export function filterQuestions(items, { system = 'all', difficulty = 'all', type = 'all', q = '' } = {}) {
  const tokens = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return (items || []).filter((it) => {
    if (system !== 'all' && it.system !== system) return false;
    if (difficulty !== 'all' && it.difficulty !== Number(difficulty)) return false;
    if (type !== 'all' && it.type !== type) return false;
    if (!tokens.length) return true;
    const hay = [it.id, it.topic, it.question, it.vignette || '', (it.tags || []).join(' ')].join(' ').toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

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

function hashStr(s) {
  let h = 7;
  for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) & 0x7fffffff;
  return (h >>> 0) || 1;
}

// Deterministic option display order per question id, so the correct answer is not tied to its stored position.
export function optionOrderFor(item) {
  const n = (item.options || []).length;
  const order = Array.from({ length: n }, (_, i) => i);
  let s = hashStr(item.id);
  for (let i = n - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
  }
  return order;
}

// Picks the questions for a session: filter by system, shuffle with the seed, take up to count.
export function buildSession(items, { system = 'all', count = 10, seed = 1 } = {}) {
  const pool = (items || []).filter((it) => system === 'all' || it.system === system);
  const ids = seededShuffle(pool.map((it) => it.id), seed);
  return ids.slice(0, Math.min(Math.max(1, count), ids.length));
}

export function timeLimitSeconds(count) { return Math.max(60, count * 60); }

export function normalizeAnswerText(text) {
  return String(text || '').toLowerCase().trim().replace(/[.\s]+$/g, '').replace(/\s+/g, ' ');
}

// Grades one response. Response: option id (single), array of ids (multiple), number/string (calculation), text (short answer).
export function gradeQuestion(item, response) {
  if (!item) return { correct: false, detail: 'missing question' };
  if (item.type === 'single_best_answer') return { correct: response === item.answer, detail: String(response) };
  if (item.type === 'multiple_select') {
    const want = (item.answer || []).slice().sort().join('|');
    const got = (Array.isArray(response) ? response.slice() : []).sort().join('|');
    return { correct: Boolean(want) && want === got, detail: got };
  }
  if (item.type === 'calculation') {
    const num = Number(response);
    const a = item.answer || {};
    const ok = Number.isFinite(num) && Number.isFinite(a.value) && Math.abs(num - a.value) <= Math.abs(Number(a.tolerance) || 0) + 1e-9;
    return { correct: ok, detail: String(response) };
  }
  if (item.type === 'short_answer') {
    const got = normalizeAnswerText(response);
    const accepted = ((item.answer && item.answer.accepted) || []).map(normalizeAnswerText);
    return { correct: got !== '' && accepted.includes(got), detail: got };
  }
  return { correct: false, detail: 'unknown type' };
}

// Text of the correct answer for review screens.
export function correctAnswerText(item) {
  if (!item) return '';
  if (item.type === 'single_best_answer') {
    const o = (item.options || []).find((x) => x.id === item.answer);
    return o ? o.text : String(item.answer);
  }
  if (item.type === 'multiple_select') {
    return (item.options || []).filter((x) => (item.answer || []).includes(x.id)).map((x) => x.text).join(' + ');
  }
  if (item.type === 'calculation') return `${item.answer.value} ${item.answer.unit} (± ${item.answer.tolerance})`;
  if (item.type === 'short_answer') return (item.answer.accepted || []).join(' / ');
  return '';
}

export function answerText(item, response) {
  if (response === undefined || response === null || response === '' || (Array.isArray(response) && !response.length)) return '(no answer)';
  if (item.type === 'single_best_answer') {
    const o = (item.options || []).find((x) => x.id === response);
    return o ? o.text : String(response);
  }
  if (item.type === 'multiple_select') {
    const ids = Array.isArray(response) ? response : [response];
    return (item.options || []).filter((x) => ids.includes(x.id)).map((x) => x.text).join(' + ') || '(no answer)';
  }
  if (item.type === 'calculation') return String(response) + (item.answer && item.answer.unit ? ' ' + item.answer.unit : '');
  return String(response);
}

// Explanations for options after an answer was checked (correct, wrong or missed).
export function optionFeedback(item, response) {
  if (!item || !item.options) return [];
  const chosen = new Set(item.type === 'multiple_select' ? (Array.isArray(response) ? response : []) : [response]);
  const answers = new Set(item.type === 'multiple_select' ? (item.answer || []) : [item.answer]);
  return item.options.map((o) => ({
    id: o.id, text: o.text, explain: o.explain,
    state: answers.has(o.id) ? (chosen.has(o.id) ? 'correct' : 'missed') : (chosen.has(o.id) ? 'wrong' : 'neutral')
  }));
}

// Summarizes a finished session: score, accuracy, by-system breakdown, weak concepts, missed question ids.
export function summarizeSession(itemsById, responses, order) {
  let correct = 0;
  const bySystem = {};
  const conceptWrong = {};
  const conceptSeen = {};
  const missed = [];
  for (const qid of order) {
    const item = itemsById[qid];
    if (!item) continue;
    const r = responses[qid];
    const ok = Boolean(r && r.correct);
    if (ok) correct += 1; else missed.push(qid);
    const sys = bySystem[item.system] || (bySystem[item.system] = { total: 0, correct: 0 });
    sys.total += 1; if (ok) sys.correct += 1;
    for (const c of item.concepts || []) {
      conceptSeen[c] = (conceptSeen[c] || 0) + 1;
      if (!ok) conceptWrong[c] = (conceptWrong[c] || 0) + 1;
    }
  }
  const total = order.length;
  const percent = total ? Math.round((correct / total) * 100) : 0;
  const weakConcepts = Object.keys(conceptWrong).filter((c) => conceptWrong[c] >= 1 && (conceptWrong[c] / Math.max(1, conceptSeen[c])) >= 0.5)
    .sort((a, b) => conceptWrong[b] - conceptWrong[a] || a.localeCompare(b)).slice(0, 6);
  return { total, correct, percent, bySystem, weakConcepts, conceptMisses: conceptWrong, missed };
}
