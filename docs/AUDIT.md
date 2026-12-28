# MedMove — Repository Audit (Phase 0)

Date: 2026-12-27. Scope: the repository as committed at `ac56960`, before the platform expansion.

## 1. What exists today

| Layer | Files | Size | Notes |
|---|---|---|---|
| Shell | `index.html`, `js/app.js`, `css/styles.css` | 21 + 95 + 771 lines | Hash router with 6 routes, top bar with 3 nav links, one stylesheet with CSS custom properties (dark theme, mint/blue/amber/coral/violet accents) |
| Storage | `js/utils.js` | 126 lines | One localStorage key `medmove.v1`: `{ language, cases, quiz, challenges, heartUses, predict, predictOn, lastReport }`. Read-modify-write via `getData()` / `setData(patch)` |
| Cases | `js/data/cases.js`, `js/data/viva.js`, `js/sim/dka.js`, `js/sim/ana.js` | 322 + 371 + 263 + 199 | Two fully hand-built cases. Each has its own `createX()`, `derived()`, `doAction()`, `advance()`, `scoreX()` module. Room view calls them through a 2-entry `getSim(caseId)` switch |
| Heart Lab | `js/sim/heart.js`, `js/views/heart.js` | 113 + 447 | Deterministic algebraic model (HR, contractility, preload, afterload), 11 actions, 4 challenges, predict-first flow, canvas ECG and pressure trace, reduced-motion support, optional AI explainer |
| Views | `js/views/*.js` | 116–862 lines | Home, intro, room (862 lines, the largest file), score, learn (disease decoder), progress. Each renders its own HTML template string |
| UI helpers | `js/ui/body.js`, `js/ui/pwa.js` | 182 + 52 | Organ overlay SVG + report, PWA install/offline pill |
| AI | `js/ai.js`, `lib/ai-core.js`, `lib/ai-guard.js`, `api/ai.js`, `server.mjs` | 28 + 506 + 75 + 41 + 130 | Five modes (`patient`, `tutor`, `debrief`, `heart`, `viva`), NVIDIA NIM `qwen/qwen4-35b-a3b` with thinking off, 11.5 s per attempt in a 24 s budget, two passes, scripted fallback labels, origin + rate + concurrency + body-size guard |
| PWA | `sw.js`, `manifest.webmanifest`, `icons/` | 37 lines | Cache-first `medmove-v3`, 26 explicit assets, no runtime versioning beyond the cache name |
| Tests | `scripts/ui_test.py`, `scripts/heart_check.mjs`, `scripts/ai_core_test.mjs`, `scripts/check_assets.mjs` | 509 + 60 + 120 + 59 | 83 Playwright checks (no-AI and `--live-ai`), Heart Lab invariants, AI core unit checks, asset-to-cache consistency |

Baseline at audit time: `npm run test:unit` passes, `scripts/ui_test.py` 83/83 (54 s, no-AI), `--live-ai` 83/83 (78 s), live AI probe 14/14. Working tree clean on `main`.

## 2. Architecture facts that constrain the expansion

1. **No framework, no build step.** Views are functions `renderX(container, id)` that set `container.innerHTML` and then attach listeners with `querySelector`. New views must follow this.
2. **Router is a flat map** `ROUTES = { case, room, score, learn, heart, progress }` in `js/app.js`. Unknown routes fall through to home. Adding a route means one entry and one nav/hub link.
3. **One storage key, read-modify-write.** `getData()` merges a fixed base object; unknown top-level keys survive because `{ ...base, ...raw }` keeps them. There is no version field and no migration path today.
4. **Simulation modules are pure functions over plain state.** `derived(s)` never touches the DOM and returns display numbers. `doAction` / `advance` return new state objects. This is good: new labs can follow the same shape and reuse `structuredClone`.
5. **Scoring lives inside the case engine** (`scoreDka`, `scoreAna`) and returns `{ total, grade, breakdown, flags, ... }`. `recordCaseResult` stores only `{ best, last, grade, attempts, at }`.
6. **Room view is monolithic.** Anything that changes the case list must not require editing `js/views/room.js` beyond the case registry (today it hard-codes `caseId === 'dka' ? Dka : Ana`).
7. **Home page carries a stale source line** (`sources-note` mentions World Bank and exam figures that the earlier truth pass removed from the cards). It should be corrected or removed in the visual pass.
8. **Service worker caches an explicit list.** Any new module not added to `ASSETS` still works online (runtime cache) but breaks offline first-load. The cache name must bump when the list changes so old clients update.
9. **Learn content is embedded in `CASES[id].learn`** (16 steps per case) and rendered by `js/views/learn.js`. There is no generic lesson content type yet.
10. **No shared UI primitives beyond CSS classes** (`.panel`, `.btn`, `.pill`, `.tabs`, `.chip`, `.eyebrow`, `.muted`). New views should reuse these class names and add only what is missing.

## 3. Gaps against the expansion brief

| Area | Status today | Main gap |
|---|---|---|
| Lab Library | Only Heart Lab, hard-wired route `#/heart` | No hub, no lab metadata, no shared lab lifecycle, no other physiology models |
| Learning Lounge | Per-case decoder (`#/learn/:case`) only | No library, no search, no lesson/note/glossary content type |
| Case Library | 2 cases, each with bespoke engine | No case directory, no reusable case definition; acceptable to keep bespoke engines per the brief |
| OSCE Studio | none | Everything |
| Diagnostic Studio | none | Everything |
| Assessment Centre | per-case quiz inside the decoder | No bank, no modes, no reports, no explanations metadata |
| Study Planner | Progress page only | No events, no scheduler, no recommendations, no concept graph |
| Cross-feature IDs | none | Everything shares nothing today |

## 4. Compatibility requirements (must hold after every phase)

- `medmove.v1` is never deleted or rewritten with a different shape; existing `cases`, `quiz`, `challenges`, `heartUses`, `predict`, `language`, `lastReport` keep their meaning.
- Existing routes `#/`, `#/case/:id`, `#/room/:id`, `#/score/:id`, `#/learn/:id`, `#/heart`, `#/progress` keep working.
- DKA and anaphylaxis simulation numbers, timing, scoring, harm cards and rewind are not touched.
- Heart Lab behaviour and its 4 challenges are not changed (it is wrapped, not rewritten).
- AI endpoints, validation, guards and scripted fallbacks stay as they are; new AI use, if any, goes through `lib/ai-core.js` MODES.
- No new runtime dependency. No external requests beyond the existing AI proxy.
- Every new static file is added to `sw.js` `ASSETS` and the cache name is bumped; `scripts/check_assets.mjs` must pass.
- All four existing test commands pass before each phase is committed.

## 5. Fragile areas to watch

- `scripts/ui_test.py` asserts exact labels and selectors in the room and Heart Lab; adding nav links must not change nav-active expectations or the `.tab` count inside the room.
- The E2E suite waits on `.msg.tutor .msg-name:has-text(...)`; any new chat surface must use distinct containers.
- Adding items to `CASES` changes `home` (hard-coded two case cards) and `progress` (`Object.values(CASES)`), and `sw.js` imports nothing new. New cases must be added deliberately.
- localStorage writes can throw in private mode; all new storage code must keep the existing try/catch pattern.

## 6. Status after Phase 9

Every gap in section 3 is now closed:

| Area | Now |
|---|---|
| Lab Library | Hub with search and filters (`#/labs`); Heart, Respiratory and Renal & Fluid labs on the shared lab contract; three planned labs labelled "in development" and not linked. |
| Learning Lounge | Hub with search, 7 lessons, 26 diagrams, glossary, pathway and references (`#/lounge`); content under `content/lounge/`. |
| Case Library | Directory with metadata, concepts and sources (`#/cases`); case engines and room untouched. |
| OSCE Studio | 6 scripted stations with weighted checklists and rubric feedback (`#/osce`). |
| Diagnostic Studio | 15 exercises over 5 modalities with deterministic step grading (`#/diagnostics`). |
| Assessment Centre | 40-question bank, practice and timed modes, reports and review (`#/exams`). |
| Study Planner | Event-sourced dashboard, recommendations with reasons, spaced review queue, mastery by concept (`#/plan`). |
| Cross-feature IDs | 26 concepts and typed resources shared by every view through `js/core/concepts.js` and `js/core/store.js`. |

Item 7 in section 2 is resolved: the home page source note no longer cites unverifiable figures and now states the draft content governance and disclaimer. Item 8 is enforced by `scripts/check_assets.mjs` on every run (cache `medmove-v18`).
