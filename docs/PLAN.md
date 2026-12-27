# MedMove — Platform Expansion Plan

Companion to `docs/AUDIT.md`. This document is the contract for the new modules. It is updated as phases land.

## 1. Design rule

Seven areas, one learning model. Every feature reads and writes the same shared layers:

```
js/core/concepts.js   concept graph: systems, subjects, concepts, relationships to resources
js/core/store.js      medmove.v2 store: learning events, per-feature state, versioned + migrated
js/core/srs.js        review scheduler (SM-2 style, replaceable)
js/core/mastery.js    pure functions: accuracy, mastery levels, weakness per concept
js/core/recommend.js  pure functions: recommendations with reasons and transparent priorities
js/core/lab.js        shared lab contract helpers: input clamping, history, experiment runner
```

Feature views never compute mastery themselves. They log events through `store.logEvent` and render what `core/*` returns.

## 2. Identifiers

- Systems: `cardio`, `resp`, `renal`, `endocrine`, `neuro`, `heme`, `acidbase`, `immune`, `infect`, `gi`, `skills`.
- Subjects: `anatomy`, `physiology`, `biochemistry`, `pathology`, `pharmacology`, `microbiology`, `immunology`, `clinical`, `skills`, `diagnostics`.
- Concept ids: `snake_case`, stable, topic level (for example `alveolar_ventilation`, `acid_base_balance`, `potassium_homeostasis`, `frank_starling`).
- Resource ids: labs `lab:<labId>` (for example `lab:resp`), cases `case:dka`, lessons `lesson:<id>`, diagnostic exercises `dx:<id>`, questions `q:<id>`, OSCE stations `osce:<id>`, revision cards `card:<id>`.
- Each concept lists `resources` of those typed ids and `prereqs` (concept ids). Each resource lists `concepts` (concept ids) and `objectives` (short strings used for reporting).

## 3. Storage

Existing key `medmove.v1` stays untouched. New key `medmove.v2`:

```json
{
  "version": 2,
  "events": [
    { "id": "e17", "type": "question_answered", "ts": 1766830, "objectId": "q:resp.av.1",
      "concepts": ["alveolar_ventilation"], "objectives": ["va_calc"], "correct": true, "confidence": 3,
      "difficulty": 1, "seconds": 24, "meta": {} }
  ],
  "reviews": { "cardId": { "ease": 2.5, "interval": 3, "due": 1767090, "reps": 2, "lapses": 0 } },
  "labs": { "resp": { "guided": ["deadspace"], "challenges": ["hypovent"], "mastery": 4, "uses": 7 } },
  "lessons": { "lessonId": { "started": true, "done": false, "checks": { "c1": true } } },
  "exams": { "sessions": [] },
  "osce": { "stationId": { "attempts": 1, "best": 72, "last": 72 } },
  "dx": { "exerciseId": { "attempts": 1, "correct": true } },
  "seq": 0
}
```

Rules: events are append-only and trimmed to the most recent 1500. Every write is a read-modify-write with try/catch. `store.migrate()` runs on load, fills missing top-level keys, and never overwrites existing v2 data. If a v1 store exists, `store.importV1()` adds one baseline event per recorded case/quiz/challenge (idempotent via `meta.migrated`), so the planner has history from the first session.

## 4. Lab contract (`js/core/lab.js`)

A lab model module exports:

```js
export const LAB = { id, inputs: [{ key, label, min, max, step, unit, hint }], defaults() };
export function setInput(state, key, value) -> new state (clamped)
export function derived(state) -> { metrics: { key: { label, value, unit, note } }, flags: [...] }
export function experimentCheck(id, state)
```

Guided experiments and challenges live beside the model as data: `{ id, title, question, predict: [...], setup: {...}, check(d), hint, hints: [...], explain }`. The shared page shell `js/views/labShell.js` provides tabs (Explore / Guided / Challenge / Mastery), prediction capture, result banner, explanation, event logging and progress storage. It is written so the Heart Lab keeps its bespoke view; the shell starts with the Respiratory Lab and is reused by Renal and later labs.

## 5. Mastery model

Levels per concept, from events only:

- `not_started`: no events for the concept.
- `in_progress`: some activity in the last 14 days, fewer than 3 answered items or no evidence of correctness.
- `practised`: at least 3 answered items and accuracy >= 0.5, or a completed lab guided experiment for the concept.
- `provisional`: at least 5 answered items, accuracy >= 0.75, at least one correct answer in two different sessions (different days), and no open "confident but wrong" flag.
- `review_due`: provisional mastery whose review item is due.

Thresholds are exported as constants so they can be tuned after student testing.

## 6. Review scheduler (`js/core/srs.js`)

SM-2 style, deterministic given inputs: quality `q` in 0..3 (0 wrong, 1 hard, 2 good, 3 easy). First pass: interval 1 day (q<2) or 1 day/3 day (q=2/3). Ease starts at 2.5, floor 1.3. `schedule(prev, q, now)` returns the next review record. `dueQueue(reviews, now)` returns due cards sorted by due date then weakness. The scheduler is a pure module with no storage access, so it can be swapped.

## 7. Recommendation rules (`js/core/recommend.js`)

Inputs: events, reviews, resource registries (which resources exist). Output: up to 8 `{ type, id, title, href, reason, priority }`.

- Weakness: 1 - accuracy over the last 10 answers for the concept; empty history gives 0.
- Overdue: `min(1, daysOverdue / 7)` for the most overdue review card of a concept.
- Prereq importance: 1 if a known weak concept has this as an unmastered prereq, else 0.5 if the concept has dependants, else 0.
- Confidence mismatch: 1 if any "confident but wrong" answer in the last 14 days, 0.5 if fragile (correct, low confidence), else 0.
- Goal relevance: 1 for concepts tagged `core` (exam priority), else 0.3.

Priority = 0.30 weakness + 0.25 overdue + 0.20 prereq + 0.15 confidence + 0.10 goal. Weights are exported and documented as engineering starting points. Every recommendation carries a human reason built from the numbers that produced it.

## 8. Phases and exit criteria

| Phase | Content | Exit criteria | Status |
|---|---|---|---|
| 0 | Audit + plan (this document) | Committed, baseline tests green | Done |
| 1 | concepts, store, srs, mastery, recommend, lab contract; unit tests; router/nav hooks | Unit tests for pure logic; existing E2E unchanged and green | Done (`74bd0b3`) |
| 2 | Labs hub, Heart integration, Respiratory Lab, Renal Lab | New E2E blocks for hub + both labs; offline verified; assets cached | Done (`74bd0b3`, `63cec7e`) |
| 3 | Learning Lounge: knowledge library, lessons, glossary, search, offline packs | Lounge E2E; search works offline; content has metadata + references | Done (`70152fc`) |
| 4 | Case Library directory + case-definition metadata over existing engine | Case directory E2E; existing room untouched | Done (`547b6f3`) |
| 5 | Diagnostic Studio: ABG, ECG, CBC, electrolytes, urinalysis (imaging deferred, labelled) | Diagnostic E2E per interpreter; deterministic grading | Done (`b998bb6`) |
| 6 | OSCE Studio (history-taking + examination stations with checklist rubrics) | OSCE E2E: station flow, rubric scoring, feedback, retry | Done (`dfae805`) |
| 7 | Assessment Centre: question bank, practice + timed exams, reports | Exam E2E: navigate, flag, submit, report | Done (`73f124a`) |
| 8 | Study Planner: dashboard, reviews, recommendations, mastery | Planner E2E; recommendations cite real events | Done (`a853e3b`) |
| 9 | Visual refinement, final regression, docs | Full suite green, README + technical docs updated | Done |

Content governance: every content item carries `review: { status: 'draft' | 'awaiting_review' | 'clinically_reviewed' | 'needs_updating' | 'retired', reviewer: null, date: null }` and `refs: [{ org, title, year, url }]`. No item is marked reviewed without a named reviewer and date. Reference ranges in new content cite the source used in our own words; no copied textbook or question-bank text.
