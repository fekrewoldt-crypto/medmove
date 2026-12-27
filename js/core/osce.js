// OSCE Studio data and scoring. Stations come from content/osce/*.json (schema medmove.content/1).
// The simulated patient answers only from the station's predefined facts (deterministic keyword match),
// and scoring uses the published checklist weights, never an AI judgement.

export const STATION_TYPES = {
  history_taking: { id: 'history_taking', name: 'History taking', short: 'History' },
  examination: { id: 'examination', name: 'Physical examination', short: 'Examination' },
  communication: { id: 'communication', name: 'Communication', short: 'Communication' }
};

export const DOMAIN_LABELS = {
  history: 'History', examination: 'Examination', comm: 'Communication', organisation: 'Organisation',
  safety: 'Safety', explanation: 'Explanation'
};

let cache = null;

export async function loadOsce(force = false) {
  if (cache && !force) return cache;
  const mres = await fetch('content/manifest.json');
  if (!mres.ok) throw new Error('Could not load the content manifest (' + mres.status + ')');
  const manifest = await mres.json();
  const files = (((manifest.packages || {}).osce || {}).files) || [];
  const lists = await Promise.all(files.map(async (f) => {
    const res = await fetch('content/' + f);
    if (!res.ok) throw new Error('Could not load ' + f + ' (' + res.status + ')');
    return res.json();
  }));
  cache = { manifest, items: lists.flatMap((e) => e.items || []) };
  return cache;
}

export function filterStations(items, { type = 'all', q = '' } = {}) {
  const tokens = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return (items || []).filter((s) => {
    if (type !== 'all' && s.type !== type) return false;
    if (!tokens.length) return true;
    const hay = [s.id, s.title, s.instructions, s.patientContext, (s.tags || []).join(' '), (STATION_TYPES[s.type] || {}).name || ''].join(' ').toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

export function normalize(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Finds the station fact a typed question asks about: first by trigger phrase, then by the fact's topic word(s).
export function matchFact(station, text) {
  const q = normalize(text);
  if (!q) return null;
  const facts = station.patientFacts || [];
  for (const fact of facts) {
    for (const t of fact.triggers || []) {
      const trig = normalize(t);
      if (trig && q.includes(trig)) return { fact, via: 'trigger', matched: t };
    }
  }
  const words = new Set(q.split(' '));
  for (const fact of facts) {
    const topicWords = normalize(fact.topic || '').split(' ').filter(Boolean);
    if (topicWords.length && topicWords.every((w) => words.has(w))) return { fact, via: 'topic', matched: fact.topic };
  }
  return null;
}

export function patientFallbackText(station) {
  return station.type === 'examination'
    ? "I'm not sure what you would like me to do. Could you say that another way?"
    : "I'm sorry, I don't understand. Could you ask me another way?";
}

// Suggested questions: one per fact, phrased so the fact's topic appears in the message.
export function suggestedQuestion(station, fact) {
  const topic = fact.topic || (fact.triggers && fact.triggers[0]) || '';
  return station.type === 'examination' ? `Let's check: ${topic}.` : `Can you tell me about ${topic}?`;
}

export function checklistIdsForFact(station, factId) {
  return (station.checklist || []).filter((c) => c.auto === 'fact' && (c.factIds || []).includes(factId)).map((c) => c.id);
}

// Deterministic scoring from the published weights. Returns earned/total, domain breakdown, missed critical items and pass state.
export function scoreStation(station, { askedFacts = [], manual = [], tasks = [], criticalErrors = [] } = {}) {
  const asked = new Set(askedFacts), man = new Set(manual), tks = new Set(tasks), cre = new Set(criticalErrors);
  const domains = {};
  const missedCritical = [];
  const doneIds = [];
  let earned = 0, total = 0;
  for (const c of station.checklist || []) {
    const done = c.auto === 'fact' ? (c.factIds || []).some((id) => asked.has(id)) : man.has(c.id);
    const d = domains[c.domain] || (domains[c.domain] = { earned: 0, total: 0 });
    d.total += c.weight;
    total += c.weight;
    if (done) { earned += c.weight; d.earned += c.weight; doneIds.push(c.id); }
    else if (c.critical) missedCritical.push({ id: c.id, domain: c.domain, item: c.item, weight: c.weight });
  }
  const tasksTotal = (station.requiredTasks || []).reduce((a, t) => a + t.weight, 0);
  const tasksEarned = (station.requiredTasks || []).filter((t) => tks.has(t.id)).reduce((a, t) => a + t.weight, 0);
  total += tasksTotal;
  earned += tasksEarned;
  let penalty = 0;
  const recordedErrors = [];
  for (const id of cre) {
    const e = (station.criticalErrors || []).find((x) => x.id === id);
    if (e) { penalty += e.penalty; recordedErrors.push(e); }
  }
  const rawPercent = total ? Math.round((earned / total) * 100) : 0;
  const percent = Math.max(0, rawPercent - penalty * 5);
  const passPercent = (station.rubric && station.rubric.passPercent) || 70;
  const passed = percent >= passPercent && recordedErrors.length === 0;
  return { earned, total, tasksEarned, tasksTotal, rawPercent, penalty, percent, passPercent, passed, domains, missedCritical, doneIds, criticalErrors: recordedErrors };
}

// Maps the percentage onto the station's four-level global rating band. Formative guide only, not an examiner's judgement.
export function ratingBand(station, percent) {
  const levels = (station.rubric && station.rubric.globalRating) || [];
  const pass = (station.rubric && station.rubric.passPercent) || 70;
  const score = percent >= 85 ? 4 : percent >= pass ? 3 : percent >= Math.max(0, pass - 20) ? 2 : 1;
  return levels.find((l) => l.score === score) || null;
}
