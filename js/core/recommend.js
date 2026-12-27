// Recommendation engine. Deterministic and transparent: every recommendation is computed from
// learning events and review records, and carries the numbers that produced it.
// Weights are engineering starting points (see docs/PLAN.md), not validated educational constants.
import { CONCEPTS, RESOURCES, getConcept, conceptTitle, dependantsOf } from './concepts.js';
import { conceptStats, weaknessOf, hasDueReview, THRESHOLDS, DAY_MS } from './mastery.js';
import { dueQueue } from './srs.js';

export const WEIGHTS = { weakness: 0.30, overdue: 0.25, prereq: 0.20, confidence: 0.15, goal: 0.10 };

// When a concept is weak, prefer the explanation, then a lab, then a diagnostic exercise, then a case.
const RESOURCE_PREFERENCE = ['lesson', 'lab', 'dx', 'decoder', 'case', 'card', 'osce', 'q'];

export function priorityOf(signals) {
  return Math.round((
    WEIGHTS.weakness * signals.weakness +
    WEIGHTS.overdue * signals.overdue +
    WEIGHTS.prereq * signals.prereq +
    WEIGHTS.confidence * signals.confidence +
    WEIGHTS.goal * signals.goal
  ) * 1000) / 1000;
}

function pickResource(conceptId) {
  const list = Object.entries(RESOURCES)
    .filter(([, r]) => r.available && r.concepts.includes(conceptId))
    .map(([id, r]) => ({ id, ...r }));
  if (!list.length) return null;
  for (const kind of RESOURCE_PREFERENCE) {
    const hit = list.find((r) => r.kind === kind);
    if (hit) return hit;
  }
  return list[0];
}

// Days overdue for the most overdue review of a concept (0 when nothing is due).
export function overdueDaysFor(conceptId, reviews, now) {
  let worst = 0;
  for (const r of Object.values(reviews || {})) {
    if (!r || !Array.isArray(r.concepts) || !r.concepts.includes(conceptId)) continue;
    if (!Number.isFinite(r.due) || r.due > now) continue;
    worst = Math.max(worst, (now - r.due) / DAY_MS);
  }
  return worst;
}

// The most overdue review for a concept, normalized to 0..1 (1 = a week or more overdue).
export function overdueFactor(conceptId, reviews, now) {
  return Math.min(1, overdueDaysFor(conceptId, reviews, now) / 7);
}

function prereqFactor(conceptId, events, now) {
  const deps = dependantsOf(conceptId);
  if (!deps.length) return 0;
  const weakDependant = deps.some((d) => weaknessOf(d, events, now) >= 0.4);
  return weakDependant ? 1 : 0.5;
}

function reasonFor(concept, stats, signals, overdueDays) {
  const bits = [];
  if (stats.confidentWrong > 0) {
    bits.push(`You answered confidently and wrongly on ${concept.title.toLowerCase()} (${stats.confidentWrong} time${stats.confidentWrong === 1 ? '' : 's'}). Revisit the explanation before repeating questions.`);
  }
  const recentN = Math.min(stats.answered, THRESHOLDS.recentN);
  const recentWrong = recentN - Math.round((stats.recentAccuracy || 0) * recentN);
  if (recentN > 0 && recentWrong > 0 && signals.weakness >= 0.25) {
    bits.push(`You missed ${recentWrong} of your last ${recentN} answers on ${concept.title.toLowerCase()}.`);
  }
  if (signals.overdue > 0) {
    const days = Math.max(1, Math.round(overdueDays));
    bits.push(`Your review of ${concept.title.toLowerCase()} is about ${days} day${days === 1 ? '' : 's'} overdue.`);
  }
  if (stats.fragile > 0) bits.push('You answered correctly but were unsure, so this needs a short review to make it stick.');
  if (signals.prereq >= 1) bits.push('This concept underpins a topic you found hard.');
  if (!bits.length) bits.push(concept.core ? 'A core concept worth keeping fresh.' : 'A good next step to keep your knowledge growing.');
  return bits.join(' ');
}

export function recommend({ events = [], reviews = {}, cards = {}, now = Date.now(), limit = 8, conceptIds } = {}) {
  const ids = conceptIds || CONCEPTS.map((c) => c.id);
  const out = [];

  // 1. Overdue revision items (only when a card registry entry exists to show).
  for (const r of dueQueue(reviews, now)) {
    const card = cards[r.cardId];
    if (!card) continue;
    const overdue = Math.min(1, r.overdueMs / (7 * DAY_MS));
    const signals = { weakness: 0.4, overdue, prereq: 0, confidence: 0, goal: 0.5 };
    out.push({
      type: 'review', cardId: r.cardId, conceptId: card.conceptId || null,
      title: card.title, href: card.href || '#/plan/review',
      reason: `Revision due: ${r.overdueMs >= DAY_MS ? Math.floor(r.overdueMs / DAY_MS) + ' day(s) overdue' : 'due now'}.`,
      priority: priorityOf(signals), signals
    });
  }

  // 2. Concepts with evidence of struggle, fragility, or an overdue review.
  for (const id of ids) {
    const concept = getConcept(id);
    if (!concept) continue;
    const stats = conceptStats(events, id, now);
    if (!stats.answered && !stats.confidentWrong) continue;
    const weakness = weaknessOf(id, events, now);
    const overdue = overdueFactor(id, reviews, now);
    const due = hasDueReview(id, reviews, now);
    const signals = {
      weakness,
      overdue,
      prereq: prereqFactor(id, events, now),
      confidence: stats.confidentWrong > 0 ? 1 : stats.fragile > 0 ? 0.5 : 0,
      goal: concept.core ? 1 : 0.3
    };
    const priority = priorityOf(signals);
    if (priority < 0.12 && !due) continue;
    const res = pickResource(id);
    out.push({
      type: 'concept', conceptId: id, conceptTitle: concept.title,
      title: res ? res.title : concept.title,
      resourceId: res ? res.id : null,
      href: res ? res.href : null,
      reason: reasonFor(concept, stats, signals, overdueDaysFor(id, reviews, now)),
      priority, signals
    });
  }

  return out.sort((a, b) => b.priority - a.priority || String(a.conceptId).localeCompare(String(b.conceptId))).slice(0, limit);
}

export function explainPriority(signals) {
  return `0.30 x weakness ${signals.weakness.toFixed(2)} + 0.25 x overdue ${signals.overdue.toFixed(2)} + 0.20 x prerequisite ${signals.prereq.toFixed(2)} + 0.15 x confidence ${signals.confidence.toFixed(2)} + 0.10 x goal ${signals.goal.toFixed(2)} = ${priorityOf(signals).toFixed(3)}`;
}

export { conceptTitle };
