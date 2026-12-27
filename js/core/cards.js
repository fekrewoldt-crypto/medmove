// Study Planner core: review cards built from the assessment question bank, plus spaced-repetition scheduling.
// A question missed in the Assessment Centre becomes a review card due now. Self-ratings reschedule it
// with the SRS scheduler in srs.js. All state lives in medmove.v2 (reviews map) and the event log.
import { schedule, dueQueue, describeInterval } from './srs.js';
import { getConcept, conceptTitle } from './concepts.js';
import { updateStore, logEvent } from './store.js';

export function cardIdForQuestion(item) { return 'q:' + (item && item.id ? item.id : ''); }

const humanTopic = (s) => String(s || '').replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim();

// Card title: the concept's readable title, falling back to a humanised topic, then the question text.
export function cardTitle(item) {
  const cid = (item.concepts || [])[0];
  return (cid && getConcept(cid) ? conceptTitle(cid) : '') || humanTopic(item.topic) || String(item.question || '').slice(0, 60);
}

// Card registry entry: the fields the planner and recommender need, independent of the bank file format.
export function cardFromQuestion(item) {
  return {
    cardId: cardIdForQuestion(item), kind: 'question', refId: item.id,
    title: cardTitle(item),
    conceptId: (item.concepts || [])[0] || null,
    concepts: (item.concepts || []).slice(),
    href: '#/plan/review'
  };
}

export function buildCardRegistry(items) {
  const out = {};
  for (const it of items || []) { if (it && it.id) { const c = cardFromQuestion(it); out[c.cardId] = c; } }
  return out;
}

// A missed question joins the review queue due now. First time it is also logged as review_scheduled.
export function scheduleMissedQuestion(item, now = Date.now(), storage) {
  if (!item || !item.id) return null;
  const card = cardFromQuestion(item);
  let created = false;
  updateStore((s) => {
    const cur = s.reviews[card.cardId];
    if (!cur) {
      created = true;
      s.reviews[card.cardId] = { ...card, due: now, interval: 0, ease: 2.5, reps: 0, lapses: 0, last: now, lastQ: 0, created: now };
    } else {
      s.reviews[card.cardId] = { ...cur, ...card, due: now };
    }
  }, storage);
  if (created) logEvent({ type: 'review_scheduled', objectId: 'card:' + card.cardId, concepts: card.concepts, meta: { reason: 'missed_question', questionId: item.id } }, storage);
  return card;
}

// Records one self-rated review. quality: 0 again, 1 hard, 2 good, 3 easy. Returns the rescheduled record.
export function applyReview(review, quality, now = Date.now(), storage) {
  if (!review || !review.cardId) return null;
  const q = Math.max(0, Math.min(3, Math.round(Number(quality) || 0)));
  const next = schedule({ ease: review.ease, interval: review.interval, due: review.due, reps: review.reps, lapses: review.lapses }, q, now);
  const record = { ...review, ...next };
  updateStore((s) => { s.reviews[review.cardId] = record; }, storage);
  logEvent({ type: 'review_completed', objectId: 'card:' + review.cardId, concepts: review.concepts || [], correct: q > 0, meta: { quality: q, interval: next.interval, due: next.due } }, storage);
  return record;
}

export function upcomingReviews(reviews, now = Date.now()) {
  return Object.values(reviews || {})
    .filter((r) => r && Number.isFinite(r.due) && r.due > now)
    .sort((a, b) => a.due - b.due || String(a.cardId).localeCompare(String(b.cardId)));
}

export function reviewSummary(reviews, now = Date.now()) {
  const due = dueQueue(reviews, now).length;
  const upcoming = upcomingReviews(reviews, now).length;
  return { due, upcoming, total: due + upcoming };
}

// Human label for a due timestamp: "due now" or "in 3 days" / "in 4 h" / "in 10 min".
export function dueLabel(ts, now = Date.now()) {
  if (!Number.isFinite(ts)) return '';
  const diff = ts - now;
  if (diff <= 0) return 'due now';
  return 'in ' + describeInterval(diff);
}
