# MedMove — Testing Report

Last full regression: 28 December 2026, the AIGEN Hackathon submission deadline (section 13).

## 1. Strategy

MedMove is tested at three layers. Every phase of the platform expansion had to pass all three before it was committed, and the original DKA, anaphylaxis and Heart Lab suites were kept unchanged throughout.

1. **Pure unit tests (Node, no browser).** The learning core is plain functions: concept graph, event store, SRS scheduler, mastery levels, recommender, lab physics, diagnostic grading, OSCE scoring, assessment grading, review cards, case library. These are tested directly with fixed timestamps and seeds.
2. **Content validators (Node).** Every JSON package under `content/` is checked for structure, question-type rules, answer keys, references and review metadata. The offline cache list is checked against the modules the app actually imports.
3. **Browser end-to-end (Playwright, Chromium).** The app is served locally by `node server.mjs`. The default run aborts `/api/ai` on purpose so every assertion is deterministic and runs offline-safe; a separate `--live-ai` run exercises the real AI proxy. Every console error or page error fails the run.

## 2. How to run

```
# terminal 1
node server.mjs

# terminal 2
npm run test:unit                                 # every unit and content suite
TMPDIR=/tmp python3 scripts/ui_test.py            # full Playwright suite, AI aborted (about 265 s)
TMPDIR=/tmp python3 scripts/ui_test.py --live-ai  # same flow against the real AI proxy (server needs a key)
MEDMOVE_URL=https://<deployment> TMPDIR=/tmp python3 scripts/ui_test.py   # same suite against a deployed URL
```

`TMPDIR=/tmp` is needed on macOS because the default temp path is long and Playwright's socket path has a length limit.

## 3. Unit and content suites

| Suite | Checks | What it covers |
|---|---|---|
| `scripts/heart_check.mjs` | pass | No Heart Lab challenge is pre-solved or solved by one action; 16 slider-extreme states stay physiologically plausible. |
| `scripts/ai_core_test.mjs` | pass | AI gateway validation, language rules, prompt grounding, viva grading and output normalisation, retry after an upstream error, timeout budget, tutor next-step leak guard. |
| `scripts/core_test.mjs` | 141 | Concept graph integrity (26 concepts, typed resources, planned resources never linked); v2 store normalisation, event clamping, v1 migration and idempotence; SRS intervals, ease floor, due queue; mastery levels and weakness; recommender weights, reasons, priority arithmetic, review recommendations; lab contract helpers; diagnostic grading and data rows; OSCE trigger matching, scoring, penalties and rating bands; assessment shuffling, grading for all four types, summaries, and self-grading of the real 40-question bank; review cards, scheduling and due labels; case library metadata, filters and sources; bug-sweep regressions (SRS hard intervals, lab option shuffle, answer-only mastery stats, legacy import, malformed sessions, microscopy rows). |
| `scripts/ward_check.mjs` | 46 | Date keys (leap days, month and year boundaries, invalid keys), round numbers against the epoch, the seven-system theme cycle, and a whole year of daily rounds drawn from the real question bank: five calls every day, more than half the SBA pool used across the year, at least four distinct concepts per round, concept-fresh picks wherever the pool allows, and correct answers landing in all four option slots across the year. Stability and outcome bands at 95 and 65, malformed store records dropped, streak maths (today, yesterday, gaps, month boundary, best streak), share text and countdown. |
| `scripts/labs_check.mjs` | 185 | Respiratory and Renal lab physics against hand-computed values, guided experiment checks and predicted answers, challenge solutions and windows, mastery answer keys. |
| `scripts/content_check.mjs` | 40 questions, 15 diagnostics, 6 OSCE stations | Package schema, ids, answer keys, option explanations, refs (org, title, year, link) and draft review metadata. One warning (see section 6). |
| `scripts/lounge_check.mjs` | 128 | Lesson structure, section ids, knowledge checks and distractor explanations, glossary, pathway steps, diagram index against files on disk, references. |
| `scripts/check_assets.mjs` | 109 cached entries, 46 app modules | Every module reachable from `js/app.js` through static imports is listed in `sw.js`, and every listed asset exists. Fails if a new module is missing from the cache list. |

## 4. Browser suite (20 blocks)

| Block | Checks | What it covers |
|---|---|---|
| 1. DKA loop | 26 | Chip question, exams, tests, body overlay, harm card and rewind, delta panel, stabilisation, decision modal keyboard behaviour, score, viva, quiz. |
| 2. Persistence | 2 | Score card survives a reload in a new tab; empty state on a fresh device. |
| 3. Anaphylaxis | 6 | Wrong-route versus correct-path runs and their outcomes. |
| 4. Heart Lab | 9 | Predict-first counters, challenges, explainer, reduced motion. |
| 5. Mobile layout | 34 | 390x844 and 360x800: headline and CTAs above the fold, room tabs and sticky vitals strip, body overlay, horizontal-scroll checks on room, decoder, Heart Lab, Progress and score; Heart Lab controls collapsed below the stage. |
| 6. Offline | 16 | Service worker controls the page and fills the cache; with the network cut: room loads, scripted reply, time advances, Respiratory Lab, Lab Library, Lounge, diagrams, lesson, Diagnostic Studio, OSCE Studio, Assessment Centre, Study Planner and Case Library all load; offline pill shows and hides. |
| 7. Lab Library and Respiratory Lab | 26 | Hub search, system chips and status filter; guided experiment with prediction, challenges with hints, mastery test, reset; event logging. |
| 8. Learning Lounge | 18 | Search, system and level filters, tabs (lessons, visuals, glossary, references, pathway), lesson checks, completion, related resources. |
| 9. Diagnostic Studio | 14 | Modality filter, search, structured report, wrong-step feedback, final score, progress store, logged events, retry, hub state. |
| 10. OSCE Studio | 18 | Station listing and filters, brief, opening line, suggested and typed questions, auto-ticked checklist, fallback reply, scoring, domain feedback, critical steps, model approach, sources, retry, attempt saved. |
| 11. Assessment Centre | 48-50 | Hub stats and question-type counts, mode and pool limits, practice flow for every question type with hint, confidence logging, feedback and explanations, report with score, by-system rows, review items; session and events saved; timed exam countdown, no feedback controls, submit confirmation, flagging, navigation, state restore, report; 390 px layout on hub, practice and timed runner. |
| 12. Study Planner | 38 | Empty states, creating review cards by missing 10 exam questions, recommendations with reasons and priority arithmetic, ranking order, queue rows, mastery levels and evidence, level and system filters, full review session (reveal, four ratings, reschedule, logged events), next-due labels, planner refresh, Progress link, 390 px layout. |
| 13. Case Library | 17 | Both live cases with metadata, objectives, skills, concepts, draft labels, system filter, search, empty state, sources panel, opening the intro and entering the room from the library, 390 px layout with sources open. |
| 14. Bug sweep regressions | 41 | Hidden Install button until installable; header fits 390/360/320 px with a visible brand; active nav and aria-current; draft labels on Heart, Labs, timed exams and report; room send button name; slow view load cannot overwrite the current route; Try again reloads exams, diagnostics and OSCE after failed content loads; a failed OSCE station is not counted as an answer; Clear saved progress removes v2; malformed saved sessions are ignored; double-click on End practice stays on the hub; lounge filters match their tabs; lesson completion records the real result; 320-390 px overflow checks on five routes. |
| 15. Polish round 1 | 34 | Skip link and per-route titles; route focus moves to the page heading; heading hierarchy on home, hubs, exam runner/report; complete Lounge and Lab tab ARIA with arrow keys; aria-pressed on every chip group; labelled search landmarks; one name per surface; focus following options, Check, Next, timed navigation, flag, diagnostics, lesson checks, planner filters and review reveal/rating/summary. |
| 16. Polish round 2 | 9 | 390 px touch targets for timed question buttons, language select, planner select and summary rows, case summary and links, lesson TOC, lab sliders; immediate 2 px focus rings on exam and diagnostic options; lab guided scroll uses smooth motion only when the user has not asked for reduced motion. |
| 17. Polish round 3 | 11 | First load is 14 resources or fewer and 260 KB or less transferred, including the two self-hosted fonts (the local server gzips text assets the same way Vercel does in production); room, exams and lab engines are not downloaded on first load and load on demand; lazy lesson, plan and case routes render; manifest has id, lang, dir and categories; head has colour-scheme and link preview metadata; an offline cold start to a deep link boots from the cached shell, shows the offline pill and runs an assessment. |
| 18. Day mode and animated labs | 22 | Night mode is the default; the header sun/moon toggle switches to a light theme, updates the button state, theme-colour meta and `localStorage` (`medmove.theme`), and survives a reload; day mode paints a light body with dark heading and readable subtitle contrast; Respiratory Lab shows the breathing and gas-exchange canvas (640x290) and the ODC canvas (640x260), both with real content, both animating and both redrawing when a control changes; Renal Lab shows the animated nephron (640x300), animating and redrawing on control change; toggling back to night mode repaints the lab canvas in the dark palette; Heart Lab monitors repaint in the light palette; at 390, 360 and 320 px the header fits with the theme toggle, day mode toggles on touch, and the sticky room vitals strip stays below the header with no sideways scroll. |
| 19. Concept Map | 18 | The map draws all 26 concepts and 19 prerequisite lines from the shared graph; header, legend and summary render; a fresh profile shows every node not started and offers suggested starts; clicking a node opens its detail panel with evidence, prerequisites and unlocks; selection highlights the concept's prerequisite lines (3 on, 16 dimmed) and dims unrelated nodes; the detail panel links only built resources and never planned ones; prerequisite chips jump to the linked concept; nodes work from the keyboard (Enter); node colours follow the real mastery model; a seeded store updates the summary and node evidence counts, shows the evidence line and the provisional pill; the map renders all 26 labels in day mode; at 390 and 320 px it uses the list layout with no horizontal scroll and tapping a concept opens its detail panel; the Study Planner links to the map and the map keeps Plan highlighted in the nav. |
| 20. Daily Ward Round | 22 | The home banner announces today's round with its number, today's ward and a start button and opens `#/ward` with Home still highlighted; the lobby shows the round, the five-call mix and a full 100% stability meter; starting focuses the first question and the step heading; four right calls hold 100% and move focus to Next; a wrong fifth call drops stability to 85%, shows Patient guarded and a Near miss with the correct and wrong options marked and the other options faded; the round is five distinct single-best-answer questions; the result shows 4/5, stability 85%, accuracy 80%, streak 1 day, the exact share text and a five-item review with only the miss expanded; the store saves today's record and the events are five ward question answers plus one ward quiz; a reload keeps the result and hides the start button; the home banner flips to the done state with the score and pips; a seeded yesterday gives a 2-day streak and best 2; day mode keeps dark title text on a light meter track; a fresh profile gets the same round; at 390 and 320 px there is no horizontal scroll, options are at least 44 px tall, and a perfect round reads Patient stable, 100%, five green squares. |

## 5. Latest results

| Run | Result |
|---|---|
| `npm run test:unit` | All suites pass. Core 141 checks, ward 46, labs 185, lounge 128, heart, AI core, content OK (40 questions, 15 diagnostics, 6 OSCE; 1 warning), assets OK (109 entries, 46 modules). |
| `TMPDIR=/tmp python3 scripts/ui_test.py` | 430/430 checks passed in 263.9 s. Console errors: none. Exit code 0. The total varies slightly (a few practice-paper checks only run when the randomly drawn paper happens to put an option-based question in that slot). |
| `TMPDIR=/tmp python3 scripts/ui_test.py --live-ai` | 432/432 checks passed in 301.6 s on the final tree, zero console errors, exit code 0. The NVIDIA NIM upstream had recovered since the earlier degraded runs (section 12); every live-reply check passed with real AI replies and no AI code changed in this commit. See sections 7 and 13. |

## 6. Known warnings and gaps

- **One content warning is expected and kept.** In `content/questions/immune-clinical.json`, `q.anaphylaxismonitoring.008` has its correct answer in position a four times in a row within its file. The Assessment Centre shuffles the display order of options deterministically per question id (`optionOrderFor`), so the stored position is never shown to the student. The warning stays visible so the content file can be reordered when it is next reviewed.
- **No clinical review yet.** Every item is `review.status: "draft"` with no reviewer. This is asserted in the content validators and shown in the interface; it is not a bug to be silenced.
- **No student user testing yet.** Mastery thresholds and recommendation weights are documented engineering defaults; they have not been validated in a learning study.
- **Live AI is best-effort.** Timeouts, rate limits and model failures are handled by one retry and a labelled scripted fallback; the live run cannot assert exact wording, only that a reply arrives, is labelled, and the mode guards hold.
- **No automated accessibility audit.** Focus outlines, focus-trapped dialogs, Escape to close, live regions and 40 px touch targets are covered by targeted checks and manual review, not by a full WCAG audit.
- **Screenshots are not committed.** `scripts/ui_test.py` writes them to `/tmp/medmove`.

## 7. Live AI run

The server reads `NVIDIA_API_KEY` from its environment (or `~/.hermes/.env`); the key is never present in the repository, the client bundle, or this report. The `--live-ai` run repeats the same 20 blocks with the real proxy enabled; its result is recorded here after the final pre-submission run:

- Result (after the bug sweep, three polish rounds, the design renovation, day mode and the animated lab visuals; commit `ea2d706`): 391/391 checks passed in 200.0 s against the real NVIDIA NIM proxy (local server, key read from the server environment only). Console errors: none. Exit code 0. The AI modes (patient role-play, tutor, debrief, viva, Heart Lab explainer) answered within the timeout budget, and guarded or failed calls fell back to labelled scripted replies. The suite ignores `net::ERR_FAILED` only where the test itself aborts a request on purpose (the /api/ai abort in no-AI mode, the offline block, the deliberately failed content loads in the sweep block, and a client-side /api/ai timeout abort in live mode) and logs the URL of anything else.
- Result on the concept map commit (28 December 2026): 380/382 checks passed in 298.4 s. The two failures were the waits for a "Live AI" reply in block 1 (DKA patient) and block 4 (Heart Lab explainer). The NVIDIA NIM upstream was degraded at the time: a direct completion with thinking off took about 55 s for 157 tokens, and two isolated `handleAI` calls (tutor and patient) both hit the 24 s budget and threw a timeout. With no reply inside the budget the app showed its labelled scripted fallback and the `/api/ai` calls returned 500, which is the designed failure path. No AI code changed between `ea2d706` (where the live suite passed 391/391) and that commit; the only changes are the concept map view, its route, link, styles, cache entry, test block and documentation.
- Result on the final tree (daily ward round commit, 28 December 2026): 432/432 checks passed in 301.6 s, zero console errors, exit code 0. The upstream had recovered: every live-reply wait passed with a real AI reply, and no AI code changed in this commit either (the diff touches the ward core and view, the home banner, the router, styles, the service worker, tests and docs).

## 8. Final regression log

Recorded on 28 December 2026 immediately before the deploy handoff:

- Unit suites: all pass (see section 5).
- No-AI Playwright suite: 430/430 (20 blocks, including the Daily Ward Round), zero console errors.
- Live-AI Playwright suite: 432/432 in 301.6 s on the final tree, zero console errors (the upstream had recovered since the degraded 380/382 run on the concept map commit; see sections 5 and 7).
- Working tree committed; `git status` clean apart from ignored archives (`*.zip`).

Commands for a fresh machine are in section 2 and in `README.md`.


## 9. Audit, bug sweep and polish rounds (27 December 2026)

After Phase 9, three independent read-only audits were run against the codebase and the live app, guided by the installed skills (bug-hunter, code-review-excellence, accessibility audit, screen-reader testing, progressive-web-app, frontend-design, design-taste-frontend, performance-profiling, testing-qa, verification-before-completion):

1. Core logic audit: routing, state, escaping, grading, SRS, store, service worker.
2. Live Playwright edge-case hunt: content fetch failures, reloads mid-session, double clicks, injection in search inputs, keyboard-only flows, corrupt localStorage, narrow widths, offline deep links.
3. Cross-cutting audit: WCAG quick scan and contrast math, focus management, touch targets, PWA manifest and offline, first-load weight, copy consistency.

Every reported finding was reproduced independently before fixing. Commit `0c5d755` fixed 24 verified defects and added regression block 14 (41 checks) plus 15 new unit checks. Three polish rounds followed, each committed separately with the full suites green:

- `4e0d2a7` Round 1: clarity, keyboard focus, headings, ARIA (block 15, 34 checks).
- `bd7ff34` Round 2: focus visibility, touch targets, reduced motion (block 16, 9 checks).
- Round 3: lazy-loaded routes, first-load weight cut from 45 requests / 611 KB to 10 resources / 189 KB, service worker navigation-first with stale-while-revalidate content, per-asset install tolerance, manifest and meta completion (block 17, 11 checks).

Final state after the rounds, the design renovation, sections 11 and 12: unit suites all pass (core 141, labs 185, lounge 128, heart, AI core, content OK, assets OK 107 entries, 44 modules); no-AI Playwright 410/410 in 196.7 s with zero console errors; live-AI Playwright recorded in sections 7 and 12.

Note: the check counts and cache version in section 10 describe the tree at the renovation commit `77cbcf1`. Section 11 supersedes them with cache `medmove-v17` (106 entries, 43 modules); section 12 supersedes section 11 with cache `medmove-v18` (107 entries, 44 modules), the concept map block and 410 checks; section 13 supersedes section 12 with cache `medmove-v19` (109 entries, 46 modules), the daily ward round block and its check totals.

### Verification log (renovation state, 27 December 2026)

- `npm run test:unit`: heart, AI core, core (141), labs (185), content (40/15/6, 1 expected warning), lounge (128), assets (105 entries, 42 modules). All green.
- `TMPDIR=/tmp python3 scripts/ui_test.py`: 369/369 in 184.7 s, zero console errors, exit 0.
- `TMPDIR=/tmp python3 scripts/ui_test.py --live-ai`: 369/369 in 225.7 s, zero console errors, exit 0.
- `git status`: clean apart from ignored archives.

## 10. Design renovation (27 December 2026)

After the polish rounds, the front end was rebuilt visually from three installed skills: `high-end-visual-design` (floating glass island navigation, double-bezel panels, button-in-button icon circles, macro whitespace, custom cubic-bezier motion), `ui-ux-pro-max` (deep-ink "Clinical Cinema" palette and the Space Grotesk / Manrope pairing) and `design-taste-frontend` (no Inter or system sans for display, balanced heading wraps, pretty paragraph wraps, no pure black, calibrated glow).

What changed:

- `css/styles.css`: an appended renovation layer that overrides the design tokens, self-hosted type, shell, surfaces, spacing and responsive rules. The deep-ink canvas carries a fixed aurora gradient and a faint film-grain overlay. The top bar is a sticky floating glass island with a mint active pill. Panels, cards and modal shells share a gradient-border glass surface with accent bars and hover lift. Primary buttons carry a dark ink icon circle with a mint glyph. The focus box around the page heading after a route change is gone; interactive focus rings stay 2 px.
- `assets/fonts/`: Space Grotesk (display, 300-700) and Manrope (body, 200-800) as variable woff2 files from Fontsource, self-hosted so nothing leaves the device, with the combined SIL Open Font License in `assets/fonts/OFL.txt`. Both files are in the service worker cache, which is bumped to `medmove-v16` (105 entries).
- `index.html`, `manifest.webmanifest`: theme colour and manifest colours moved to `#05070f`.
- `js/utils.js`: added a `search` icon, now used by the search fields in the Lab Library, Learning Lounge, Diagnostic Studio, OSCE Studio and Case Library (`js/views/labs.js`, `lounge.js`, `diagnostics.js`, `osce.js`, `cases.js`).
- `js/views/room.js`: added the `btn-icon` class to the icon-only send button, so the primary-button icon circle styles apply only to text and icon buttons.
- `server.mjs`: static text assets are gzipped on the wire when the client accepts it, matching Vercel. First load is 12 resources: 285,683 bytes decoded (code, styles and two fonts), 107,658 bytes transferred.

Verification after the renovation:

- `node scripts/check_assets.mjs`: `check_assets OK: 105 cached entries, 42 app modules, 4 manifest icons`.
- `npm run test:unit`: all suites pass (heart, AI core, core 141, labs 185, content 40/15/6 with 1 expected warning, lounge 128, assets 105/42).
- `TMPDIR=/tmp python3 scripts/ui_test.py`: 369/369 checks passed in 184.7 s on the final tree. Console errors: none. Exit code 0. (The first run after the renovation failed only the 260 KB first-load check at 12 resources / 285,683 bytes uncompressed; the gzip change in `server.mjs` brought the measured transfer to 107,658 bytes. After that fix an earlier run passed 368/368 in 167.4 s, and the final tree, with the search icon added to the Lounge and OSCE fields, passed 369/369 in 184.7 s.)
- `TMPDIR=/tmp python3 scripts/ui_test.py --live-ai`: 369/369 checks passed in 225.7 s against the real NVIDIA NIM proxy at the renovation commit. Console errors: none. Exit code 0.
- Screenshots at 1440x900 (home, room, labs, lounge, exams, cases, heart, plan, diagnostics, OSCE) and at 390x844 and 360x800 (home, room): no horizontal scroll, hero title and both CTAs above the fold, room tabs 44 px tall.

Note: the check counts and cache version in section 10 describe the tree at the renovation commit `77cbcf1`. Section 11 supersedes them with cache `medmove-v17` (106 entries, 43 modules) and 390/391 checks; section 12 supersedes section 11 with cache `medmove-v18` (107 entries, 44 modules), the concept map block and 410 checks.

## 11. Day mode and animated lab visuals (28 December 2026)

After seeing the renovated app, Fikrewold asked for a day mode and for the Respiratory and Renal labs to have real animated visuals like Heart Lab instead of a blank dark panel.

What changed:

- **Day mode.** `js/utils.js` gained `getTheme`, `applyTheme` and `setTheme` (localStorage key `medmove.theme`, `document.documentElement.dataset.theme`, theme-colour meta updated to `#eef3fb` in light mode and `#05070f` in dark mode, and a `medmove:theme` window event on change). `index.html` has a tiny inline script that applies the saved theme before first paint so there is no flash, and the colour-scheme meta is now `dark light`. `js/app.js` adds a sun or moon button (`#themeToggle`) in the header with `aria-pressed` and a matching title. `css/styles.css` gained a full light token set and overrides for the shell, surfaces, buttons, chips, avatars, body view, toasts and flags, plus compact header rules at 420 px and 380 px. The base renovation layer now routes its dark translucent surfaces through `--glass-rgb`, `--hi-rgb` and `--monitor-bg` so both themes share one rule set.
- **Shared canvas helpers.** New `js/core/viz.js` holds the light and dark palettes, deterministic particle maths (`rand01`, `fract`, `clamp01`, `easeOut`), colour mixing, rounded rectangles and smoothed polyline sampling (`sampleSmooth`, `buildPath`, `tracePolyline`). It is pure and safe to import in Node. It is listed in the service worker cache, which is bumped to `medmove-v17` (106 entries, 43 modules).
- **Lab shell.** `js/views/labShell.js` now takes a `canvases` array (with the old single `drawCanvas` still supported as a fallback), renders one panel per canvas, runs one shared `requestAnimationFrame` loop capped at about 30 fps that stops when the view leaves (`medmove:leave`) or the canvas is removed, pauses when the tab is hidden, repaints on `medmove:theme`, and draws a single still frame under `prefers-reduced-motion: reduce`.
- **Respiratory Lab.** `js/sim/respiratory.js` added `drawBreathing` (640x290): each breath inflates the lungs and diaphragm, trachea dots split into dead-space and fresh air by dead-space fraction, oxygen dots cross the alveolus into the capillary at a rate set by FiO2, shunt and alveolar ventilation, carbon dioxide dots move the other way at a rate set by PaCO2, a dashed shunt path flows, and SpO2, PaCO2 and PAO2 read out live with a legend. The oxygen dissociation curve moved to `#labCanvas2` and now uses the theme palette and a pulsing marker on the current arterial point.
- **Renal & Fluid Lab.** `js/sim/renal.js` added `drawNephron` (640x300): filtration at the glomerulus, water, sodium and potassium particle streams travelling the proximal tubule and leaving into the blood at rates set by reabsorption and ADH, aldosterone-driven potassium secretion, a gated flow that follows GFR, and urine droplets falling into a jar whose level follows urine flow and whose colour runs from pale straw to amber with osmolality. A caption summarises the current state.
- **Heart Lab.** `js/views/heart.js` uses the shared palette, so its ECG and pressure monitors repaint when the theme changes.

Verification on the final tree (28 December 2026):

- `npm run test:unit`: heart, AI core, core (141), labs (185), content (40/15/6, 1 expected warning), lounge (128) all pass.
- `node scripts/check_assets.mjs`: `check_assets OK: 106 cached entries, 43 app modules, 4 manifest icons`.
- `TMPDIR=/tmp python3 scripts/ui_test.py`: 390/390 checks passed in 178.1 s (new block 18: 22 checks). Console errors: none. Exit code 0.
- `TMPDIR=/tmp python3 scripts/ui_test.py --live-ai`: 391/391 checks passed in 200.0 s against the real NVIDIA NIM proxy. Console errors: none. Exit code 0.
- Screenshots in day and night mode at 1440x900 (home, room, Respiratory Lab, Renal Lab, Heart Lab) and at 390x844 and 320x700 (home, room): readable in both themes, no horizontal scroll, header fits with the theme toggle, room vitals strip clears the header.
- One fix found during review: the mobile top bar grew to 60 px after adding the theme toggle while the sticky vitals strip still stuck at 58 px, so the strip was raised to 72 px at 760 px and below and is now covered by a regression check at 390, 360 and 320 px.

## 12. Concept Map (28 December 2026)

After the day mode work, Fikrewold asked for another feature to elevate the app and chose a concept map: a visual view of the 26-concept graph the rest of the platform already shares.

What changed:

- **New view `js/views/map.js` (`#/map`).** Renders the shared graph as one interactive SVG constellation: seven system columns (Cardiovascular, Respiratory, Renal & fluids, Endocrine, Neurological, Haematology, Immunology) in system order, each concept placed by prerequisite depth so prerequisites sit above the concepts they unlock. Each circle is a concept, coloured by the real mastery model (`masteryLevel` from `js/core/mastery.js`: not started, in progress, practised, provisional, review due) and numbered with its piece of evidence count. A cubic curve runs from each prerequisite into the concept that builds on it (19 lines). Column headers show how many concepts in that system are explored, and a legend summarises explored, provisional, practised and due counts.
- **Selection and detail panel.** Selecting a node (click, Enter or Space) highlights its prerequisite lines, dims the rest and opens a sticky detail panel with the system and level pills, the concept summary, your evidence line (`evidenceLine`), what the concept builds on, what it unlocks (`dependantsOf`) and the built resources that link to it (`resourcesForConcept`, only available ones, sorted lab, case, lesson, decoder, diagnostic, OSCE, card, question). Prerequisite and unlock chips jump to that concept. With nothing selected the panel explains how to read the map and offers up to six suggested starts: concepts whose prerequisites are practised or provisional and which are not yet secure.
- **Mobile layout.** At 900 px and below the SVG is replaced by a grouped list of all 26 concepts with level dots, evidence lines and the same detail panel, so there is no horizontal scroll at 390 or 320 px.
- **Shell and cache.** `js/app.js` adds the `map` route and page title and keeps the Plan nav item highlighted for `#/map`; `js/views/plan.js` adds a "Concept map" link in the planner header; `css/styles.css` adds the concept-map layer, using the existing theme variables so both day and night mode follow without extra code; `sw.js` caches `js/views/map.js` and bumps the cache to `medmove-v18`.
- **Tests.** `scripts/ui_test.py` gains block 19 (18 checks): node and edge counts, header/legend/summary, suggested starts on a fresh profile, detail panel content, edge highlighting, built-only resource links, chip jumping, keyboard selection, mastery-colour correctness with a seeded store, summary and evidence-count updates, day mode labels, the 390 and 320 px list layout with tap-to-open detail, and the planner link with nav highlighting. Labels were enlarged after a visual review (node radius 19, row height 88, 12.5 px label font, 15 px column headers).

Verification on the final tree (28 December 2026):

- `npm run test:unit`: heart, AI core, core (141), labs (185), content (40/15/6, 1 expected warning), lounge (128) all pass.
- `node scripts/check_assets.mjs`: `check_assets OK: 107 cached entries, 44 app modules, 4 manifest icons`.
- `TMPDIR=/tmp python3 scripts/ui_test.py`: 410/410 checks passed in 196.7 s (new block 19: 18 checks). Console errors: none. Exit code 0.
- `TMPDIR=/tmp python3 scripts/ui_test.py --live-ai`: 380/382 checks passed in 298.4 s. Only the two live-reply waits timed out (block 1 DKA patient and block 4 Heart Lab explainer) because the NVIDIA NIM upstream was degraded at the time (about 55 s for a short completion against the 11.5 s per-attempt budget); the app fell back to labelled scripted replies as designed. No AI code changed in this commit, and the same suite passed 391/391 in 200.0 s on the previous commit `ea2d706` (section 11). See section 7 for the measurements.
- Screenshots at 1440x900 in day and night mode and at 390 and 320 px: nodes and labels legible in both themes, selected node and its prerequisite lines clearly highlighted, mobile list layout with no horizontal scroll.

## 13. Daily Ward Round (28 December 2026)

After the concept map, Fikrewold asked for another keystone feature and chose a Daily Ward Round: one five-call shift a day drawn from the real question bank, with a patient stability meter, a streak and a shareable result.

What changed:

- **Pure core `js/core/ward.js`.** Local date keys, round numbers (round 1 is 1 January 2026; 28 December 2026 is round 362), a seven-system theme cycle by round number, deterministic daily selection (`buildWardRound`) from the real single-best-answer bank: two calls from the day's ward and three from across the hospital, preferring concepts the round has not covered yet, with the option order shuffled per day so the stored answer position never shows. Stability starts at 100 and loses 15 points per wrong call; outcome bands are Patient stable (95 and above), Patient guarded (65 to 94) and Patient deteriorating (below 65). The module also holds the sanitised view of saved records, streak and best-streak maths, share text and the countdown to the next local midnight. It imports only `concepts.js`, so the home page reads today's banner state without pulling in the exam engine on first load.
- **New view `js/views/ward.js` (`#/ward`).** Lobby with the round number, date, today's ward, the five-call mix, the stability meter at 100% and the streak; then five calls one at a time with the system and topic, vignette, question and shuffled options. After each call: Right call or Near miss, the correct answer, the explanation, the reason the picked option was wrong and the misconception to watch out for, with the meter and five pips updated. The result shows the outcome pill, calls right, stability, accuracy, streak and best streak, a Copy result button, the countdown to the next round and the exact share text (round, score, green and red squares, outcome, stability, streak), followed by a review of all five calls with the misses expanded.
- **Shared store and events.** Finishing writes one record per day to `store.ward.days[dateKey]`; a reload shows the result and offers no second attempt. Every call logs a normal `question_answered` event with its concepts, so mastery, the Concept Map and the Study Planner move with it, and the finished round logs one `quiz_completed` event. Reading and writing work offline.
- **Home page banner.** `js/views/home.js` adds a Daily Ward Round banner between the hero and the "Why I built this" band: round number, today's ward, five progress pips, the streak and a "Start today's round" or "See today's result" button, plus a platform card linking to `#/ward`.
- **Shell and cache.** `js/app.js` adds the `ward` route and page title and keeps Home highlighted for `#/ward`; `css/styles.css` adds the ward layer using the existing theme variables so day mode follows without extra code; `sw.js` caches `js/core/ward.js` and `js/views/ward.js` and bumps the cache to `medmove-v19`.
- **Tests.** `scripts/ward_check.mjs` adds 46 unit checks (date keys, round numbers, the theme cycle, a full year of daily rounds from the real bank, stability bands, malformed records, streak maths, share text, countdown) and is part of `npm run test:unit`. `scripts/ui_test.py` gains block 20 (22 checks): the banner, lobby, five calls with right and wrong feedback and stability changes, the result and exact share text, the review, the saved record and events, reload persistence, the done banner, a seeded two-day streak, day mode, determinism on a fresh profile, and the 390 and 320 px layouts.

Verification on the final tree (28 December 2026):

- `npm run test:unit`: heart, AI core, core (141), ward (46), labs (185), content (40/15/6, 1 expected warning), lounge (128) all pass.
- `node scripts/check_assets.mjs`: `check_assets OK: 109 cached entries, 46 app modules, 4 manifest icons`.
- `TMPDIR=/tmp python3 scripts/ui_test.py`: 430/430 checks passed in 263.9 s (new block 20: 22 checks). Console errors: none. Exit code 0.
- First load after the change: 13 resources, 328,755 bytes decoded (code, styles and two fonts), 118,276 bytes transferred; block 17 still passes (14 resources and 260 KB encoded at most).
- `TMPDIR=/tmp python3 scripts/ui_test.py --live-ai`: 432/432 checks passed in 301.6 s against the real NVIDIA NIM proxy (local server, key read from the server environment only). Console errors: none. Exit code 0. The upstream had recovered since the degraded runs recorded in section 12: every live AI mode (patient role-play, tutor, debrief, viva, Heart Lab explainer) answered inside the budget and passed its live-reply check. No AI code changed in this commit.
- Screenshots at 1366x900 in night and day mode and at 390 px: the lobby, a near-miss feedback card, the result with the review, and the home banner in its fresh and done states are legible in both themes, with no horizontal scroll.
