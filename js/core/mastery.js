// Mastery model. Pure functions over learning events. Views never compute mastery themselves.
// Answer accuracy and weakness come only from real answers (question_answered events).
// Labs, lessons, cases, OSCE stations, diagnostic exercises, review cards and quizzes are separate
// evidence counters, so an OSCE failure is never reported as a wrong answer.
// Thresholds are engineering defaults (see docs/PLAN.md) and can be tuned after student testing.

export const DAY_MS = 24 * 60 * 60 * 1000;
export const ANSWER_TYPES = ['question_answered'];

export const THRESHOLDS = {
  recentN: 10,          // answers used for the recent-accuracy signal
  windowDays: 14,       // confidence flags and "recent activity" look-back
  practisedMin: 3,      // answers needed before accuracy counts
  practisedAcc: 0.5,
  provisionalMin: 5,
  provisionalAcc: 0.75,
  provisionalSessions: 2 // distinct days with a correct answer
};

export const LEVELS = ['not_started', 'in_progress', 'practised', 'provisional', 'review_due'];
export const LEVEL_LABELS = {
  not_started: 'Not started',
  in_progress: 'In progress',
  practised: 'Practised',
  provisional: 'Provisional mastery',
  review_due: 'Review due'
};

const dayOf = (ts) => Math.floor(ts / DAY_MS);
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// Aggregates every event that carries this concept id.
export function conceptStats(events, conceptId, now = Date.now()) {
  const since = now - THRESHOLDS.windowDays * DAY_MS;
  const answeredEvents = [];
  let touched = false, guided = 0, challenges = 0, masteryDone = 0, masteredCorrect = 0;
  let lessons = 0, lessonsStarted = 0, cases = 0, dx = 0, osce = 0, oscePassed = 0, reviews = 0, reviewsCorrect = 0, quizzes = 0;
  let confidentWrong = 0, fragile = 0, lastTs = 0;
  const correctDays = new Set();

  for (const e of events || []) {
    if (!e || !Array.isArray(e.concepts) || !e.concepts.includes(conceptId)) continue;
    touched = true;
    const ts = Number.isFinite(e.ts) ? e.ts : 0;
    if (ts > lastTs) lastTs = ts;
    if (ANSWER_TYPES.includes(e.type) && typeof e.correct === 'boolean') {
      answeredEvents.push(e);
      if (e.correct && ts > 0) correctDays.add(dayOf(ts));
      if (typeof e.confidence === 'number' && ts >= since) {
        if (!e.correct && e.confidence >= 4) confidentWrong += 1;
        if (e.correct && e.confidence <= 2) fragile += 1;
      }
    }
    if (e.type === 'lab_experiment_completed') guided += 1;
    else if (e.type === 'lab_challenge_completed') challenges += 1;
    else if (e.type === 'lab_mastery_completed') { masteryDone += 1; if (e.correct) masteredCorrect += 1; }
    else if (e.type === 'lesson_completed') lessons += 1;
    else if (e.type === 'lesson_started') lessonsStarted += 1;
    else if (e.type === 'case_completed') cases += 1;
    else if (e.type === 'dx_completed') dx += 1;
    else if (e.type === 'osce_attempted') { osce += 1; if (e.correct) oscePassed += 1; }
    else if (e.type === 'review_completed') { reviews += 1; if (e.correct) reviewsCorrect += 1; }
    else if (e.type === 'quiz_completed') quizzes += 1;
  }

  const answered = answeredEvents.length;
  const correct = answeredEvents.filter((e) => e.correct === true).length;
  const recent = answeredEvents.slice(-THRESHOLDS.recentN);
  const recentCorrect = recent.filter((e) => e.correct === true).length;
  const sessions = new Set(answeredEvents.map((e) => dayOf(Number.isFinite(e.ts) ? e.ts : 0))).size;

  return {
    answered, correct,
    accuracy: answered ? correct / answered : null,
    recentAccuracy: recent.length ? recentCorrect / recent.length : null,
    sessions, correctDays: correctDays.size,
    confidentWrong, fragile,
    guided, challenges, masteryDone, masteredCorrect,
    lessons, lessonsStarted, cases, dx, osce, oscePassed, reviews, reviewsCorrect, quizzes,
    touched, lastTs
  };
}

export function hasDueReview(conceptId, reviews, now = Date.now()) {
  for (const r of Object.values(reviews || {})) {
    if (r && Array.isArray(r.concepts) && r.concepts.includes(conceptId) && Number.isFinite(r.due) && r.due <= now) return true;
  }
  return false;
}

export function masteryLevel(conceptId, events, reviews = {}, now = Date.now()) {
  const st = conceptStats(events, conceptId, now);
  if (!st.touched) return 'not_started';
  const provisional = st.answered >= THRESHOLDS.provisionalMin
    && (st.accuracy || 0) >= THRESHOLDS.provisionalAcc
    && st.correctDays >= THRESHOLDS.provisionalSessions
    && st.confidentWrong === 0;
  if (provisional) return hasDueReview(conceptId, reviews, now) ? 'review_due' : 'provisional';
  const practised = (st.answered >= THRESHOLDS.practisedMin && (st.accuracy || 0) >= THRESHOLDS.practisedAcc)
    || st.guided > 0
    || st.masteredCorrect > 0
    || st.challenges > 0
    || st.cases > 0
    || st.oscePassed > 0
    || st.reviewsCorrect > 0;
  if (practised) return 'practised';
  return 'in_progress';
}

// Weakness in 0..1 from the last N answers, with a penalty for confident wrong answers.
export function weaknessOf(conceptId, events, now = Date.now()) {
  const st = conceptStats(events, conceptId, now);
  if (!st.answered) return 0;
  const base = 1 - (st.recentAccuracy || 0);
  const penalty = st.confidentWrong > 0 ? 0.25 * Math.min(1, st.confidentWrong) : 0;
  return clamp01(base + penalty);
}

export function masteryReport(conceptIds, events, reviews = {}, now = Date.now()) {
  return conceptIds.map((id) => ({ conceptId: id, level: masteryLevel(id, events, reviews, now), stats: conceptStats(events, id, now) }));
}

export function weakConcepts(conceptIds, events, now = Date.now(), limit = 5) {
  return conceptIds
    .map((id) => ({ conceptId: id, weakness: weaknessOf(id, events, now), stats: conceptStats(events, id, now) }))
    .filter((x) => x.stats.answered > 0 && x.weakness > 0)
    .sort((a, b) => b.weakness - a.weakness || a.conceptId.localeCompare(b.conceptId))
    .slice(0, limit);
}

// One-line summary of the evidence for a concept, used in reasons and on the planner page.
export function evidenceLine(stats) {
  const parts = [];
  if (stats.answered) parts.push(`${stats.correct} of ${stats.answered} answers correct`);
  if (stats.guided) parts.push(`${stats.guided} guided experiment${stats.guided === 1 ? '' : 's'}`);
  if (stats.challenges) parts.push(`${stats.challenges} challenge${stats.challenges === 1 ? '' : 's'} solved`);
  if (stats.masteryDone) parts.push(`mastery test ${stats.masteredCorrect}/${stats.masteryDone}`);
  if (stats.osce) parts.push(`${stats.osce} OSCE station${stats.osce === 1 ? '' : 's'} attempted${stats.oscePassed ? ` (${stats.oscePassed} passed)` : ''}`);
  if (stats.reviews) parts.push(`${stats.reviews} review card${stats.reviews === 1 ? '' : 's'} recalled${stats.reviewsCorrect ? ` (${stats.reviewsCorrect} correct)` : ''}`);
  if (stats.dx) parts.push(`${stats.dx} diagnostic exercise${stats.dx === 1 ? '' : 's'} solved`);
  if (stats.cases) parts.push(`${stats.cases} case${stats.cases === 1 ? '' : 's'} completed`);
  if (stats.lessons) parts.push(`${stats.lessons} lesson${stats.lessons === 1 ? '' : 's'} completed`);
  else if (stats.lessonsStarted) parts.push(`${stats.lessonsStarted} lesson${stats.lessonsStarted === 1 ? '' : 's'} started`);
  if (stats.quizzes) parts.push(`${stats.quizzes} quiz${stats.quizzes === 1 ? '' : 'zes'} completed`);
  return parts.join(', ');
}
