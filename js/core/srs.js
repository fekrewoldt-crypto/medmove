// Spaced-repetition scheduler. A small, documented SM-2 variant. Pure functions, no storage access,
// so the algorithm can be replaced without touching views or the store.
//
// Quality (q): 0 = wrong, 1 = correct but unsure, 2 = correct with fair confidence, 3 = correct and very confident.
// Wrong answers come back after 10 minutes; hard answers grow slowly; good answers multiply by the ease factor;
// easy answers multiply by ease x 1.3. Ease falls on lapses and hard answers, with a floor of 1.3.
// These are engineering defaults, not validated learning science.

export const DAY_MS = 24 * 60 * 60 * 1000;
export const RELEARN_MS = 10 * 60 * 1000;
export const DEFAULT_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_EASE = 3.2;

export const QUALITY = { wrong: 0, hard: 1, good: 2, easy: 3 };

// Confidence scale used by the UI: 1 = completely unsure, 2 = somewhat unsure, 3 = fairly confident, 4 = very confident.
export function qualityFromAnswer(correct, confidence) {
  if (!correct) return QUALITY.wrong;
  if (!Number.isFinite(confidence)) return QUALITY.good;
  if (confidence <= 2) return QUALITY.hard;
  if (confidence >= 4) return QUALITY.easy;
  return QUALITY.good;
}

const round2 = (v) => Math.round(v * 100) / 100;

export function schedule(prev, q, now = Date.now()) {
  const quality = Math.max(0, Math.min(3, Math.round(q)));
  const p = prev || { ease: DEFAULT_EASE, interval: 0, due: now, reps: 0, lapses: 0 };
  let ease = Number.isFinite(p.ease) ? p.ease : DEFAULT_EASE;
  const reps = (p.reps || 0) + 1;
  let lapses = p.lapses || 0;
  let interval = Number.isFinite(p.interval) ? p.interval : 0;
  let due;

  if (quality === QUALITY.wrong) {
    lapses += 1;
    ease = Math.max(MIN_EASE, ease - 0.2);
    interval = 0;
    due = now + RELEARN_MS;
  } else if (quality === QUALITY.hard) {
    ease = Math.max(MIN_EASE, ease - 0.15);
    interval = interval > 0 ? Math.max(interval + 1, Math.round(interval * 1.2)) : 1;
    due = now + interval * DAY_MS;
  } else if (quality === QUALITY.good) {
    interval = interval > 0 ? Math.max(1, Math.round(interval * ease)) : 1;
    due = now + interval * DAY_MS;
  } else {
    ease = Math.min(MAX_EASE, ease + 0.15);
    interval = interval > 0 ? Math.max(interval + 2, Math.round(interval * ease * 1.3)) : 3;
    due = now + interval * DAY_MS;
  }
  return { ease: round2(ease), interval, due, reps, lapses, last: now, lastQ: quality };
}

// Reviews that are due at `now`, most overdue first.
export function dueQueue(reviews, now = Date.now()) {
  const out = [];
  for (const [cardId, r] of Object.entries(reviews || {})) {
    if (!r || !Number.isFinite(r.due) || r.due > now) continue;
    out.push({ cardId, ...r, overdueMs: now - r.due });
  }
  return out.sort((a, b) => a.due - b.due || a.cardId.localeCompare(b.cardId));
}

export function describeInterval(ms) {
  if (ms < 60 * 60 * 1000) return Math.max(1, Math.round(ms / 60000)) + ' min';
  if (ms < DAY_MS) return Math.round(ms / (60 * 60 * 1000)) + ' h';
  const days = Math.round(ms / DAY_MS);
  return days + (days === 1 ? ' day' : ' days');
}
