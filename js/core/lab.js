// Shared lab contract. Every lab model module exports one object named LAB with this shape:
//
//   LAB = {
//     id, title, system, inputs: [{ key, label, min, max, step, unit, hint }],
//     defaults() -> state,
//     setInput(state, key, value) -> new state (clamped to input bounds),
//     derived(state) -> { metrics: [{ key, label, value, unit, note }], flags: [{ tone, text }], extra: {} },
//     guided: [{ id, title, question, prompt, setup (partial state), predict: [options], correctPredict,
//                check(d) -> bool, explain, concepts: [] }],
//     challenges: [{ id, title, brief, setup, check(d, s) -> bool, hints: [], explain, concepts: [] }],
//     mastery: [{ id, q, options, answer, explain, concepts: [] }]
//   }
//
// The model is pure and deterministic; the shell (js/views/labShell.js) only renders and logs events.
// Heart Lab keeps its own view and module; it is described to the hub through js/data/labs.js metadata.

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const round = (v, digits = 0) => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

export function inputDef(lab, key) {
  return (lab.inputs || []).find((i) => i.key === key) || null;
}

// Returns a new state with each provided key clamped to its declared bounds. Unknown keys are ignored.
export function applyInputs(lab, state, changes) {
  const next = structuredClone(state);
  for (const [key, raw] of Object.entries(changes || {})) {
    const def = inputDef(lab, key);
    const num = Number(raw);
    if (!def || !Number.isFinite(num)) continue;
    next[key] = clamp(num, def.min, def.max);
  }
  return next;
}

// State built from defaults plus a partial setup (used by guided experiments and challenges).
export function stateFrom(lab, setup = {}) {
  const base = lab.defaults();
  const next = { ...base, ...setup };
  const out = {};
  for (const def of lab.inputs || []) {
    const v = Number(next[def.key]);
    out[def.key] = clamp(Number.isFinite(v) ? v : def.min, def.min, def.max);
  }
  return out;
}

// A tiny session wrapper: keeps current state plus a bounded history of previous states for before/after reads.
export function createSession(lab, setup = null) {
  const start = setup ? stateFrom(lab, setup) : stateFrom(lab, lab.defaults());
  let state = structuredClone(start);
  const history = [];
  return {
    lab,
    get state() { return structuredClone(state); },
    get history() { return history.slice(); },
    setInputs(changes, label = 'Manual change') {
      const before = structuredClone(state);
      state = applyInputs(lab, state, changes);
      if (JSON.stringify(before) !== JSON.stringify(state)) {
        history.push({ label, state: before, at: Date.now() });
        if (history.length > 20) history.shift();
      }
      return { before, after: structuredClone(state), changed: JSON.stringify(before) !== JSON.stringify(state) };
    },
    setState(next, label = 'Setup') {
      history.push({ label, state: structuredClone(state), at: Date.now() });
      state = stateFrom(lab, next);
      return structuredClone(state);
    },
    reset() {
      state = structuredClone(start);
      history.length = 0;
      return structuredClone(state);
    },
    derived() { return lab.derived(state); }
  };
}

// Deterministic option order for mastery checks, so the correct answer is not always first.
export function optionOrder(seed, n) {
  const order = Array.from({ length: n }, (_, i) => i);
  let s = (Number(seed) || 1) & 0x7fffffff;
  for (let i = n - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
  }
  return order;
}
