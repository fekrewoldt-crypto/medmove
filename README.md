# MedMove

An offline-first medical learning platform for medical and health-science students. Treat a virtual patient, practise the reasoning in labs, read the numbers, talk to a scripted patient, test yourself, and get a study plan built from your own answers. Built for the AIGEN Hackathon 2026 by Fikrewold Tadegegn.

MedMove puts a student in front of a sick patient. The student talks to the patient, examines them, orders tests, gives treatment, lets time pass, and watches the vitals answer every decision. When the student locks in a diagnosis, the simulator scores the whole encounter: history, tests, treatment, timing, and outcome. Then the student steps inside the body to see how the disease and the cure worked from the inside, with a tutor that reads the live numbers.

Around the two patient cases sits a learning platform that shares one concept graph, one progress store and one recommendation engine.

## What is inside

### Patient cases and the Case Library
- **The Thirsty Teen (diabetic ketoacidosis):** Aster Bekele, 15, brought to a Gondar emergency department at dawn after three days of thirst and vomiting, with deep fast breathing and drowsiness. A 30-minute step physiology engine tracks glucose, ketones, pH, bicarbonate, potassium, sodium, fluids, and insulin on board.
- **The Bee Sting (anaphylaxis):** Dawit Mekonnen, 24, a farmer from Addis Zemen stung on the forearm, brought by his brother to a health centre with swelling, wheeze, and falling blood pressure. A 5-minute step engine tracks airway, oxygen, blood pressure, heart rhythm, and adrenaline.
- For each case: chat with the patient, focused exam, lab and test orders, treatments, time controls, and a decision lock. Scoring out of 100 covers history uncovered, exam and tests, treatment choices, timing, and final patient status, with a line-by-line breakdown.
- **Consequence cards:** a dangerous choice (bicarbonate early, undiluted IV adrenaline, too much fluid) explains the harm, shows the before and after numbers, and offers **Rewind and try again** or **Continue with consequences**.
- **Why the numbers moved:** after every time step, a short panel lists the values that changed and why, with a "Why?" button that sends the change to the tutor.
- After scoring: an AI tutor debrief, a one-question **AI viva** on the line where the student lost the most points, then a staged inside-the-body walkthrough with a short quiz.
- **Case Library (`#/cases`):** both live cases with systems, difficulty, duration, patient and setting, overview, objectives, skills practised, mapped concepts, related resources, attempt status, cited background sources and draft review status. Search and system filter. The case engines and room are untouched by the library.

### Lab Library (`#/labs`)
- **Heart Lab (`#/heart`):** heart rate, contractility, preload and afterload; drugs, fluids, blood loss and exercise; live cardiac output, MAP, stroke volume and SVR; animated ECG and arterial pressure; predict-first tracking; four two-step challenges; AI explainer.
- **Respiratory Lab (`#/lab/resp`):** rate, tidal volume, dead space, airway resistance, compliance, FiO2, oxygen consumption, shunt and pH. Live alveolar ventilation, PaCO2, PaO2, A-a gradient, CaO2, work of breathing, a breath-split bar and an oxygen dissociation curve. An animated breathing and gas-exchange canvas shows each breath, airflow to the alveoli, oxygen and carbon dioxide crossing into the capillary, and shunt flow, beside a live oxygen dissociation curve. Six guided experiments, three challenges, six mastery questions.
- **Renal & Fluid Lab (`#/lab/renal`):** GFR, ADH, aldosterone, sodium reabsorption, solute load and plasma electrolytes. Live filtered, reabsorbed and excreted loads, FeNa, urine osmolality and flow, free-water clearance. An animated nephron shows filtration at the glomerulus, water, sodium and potassium particles travelling the tubule and rejoining the blood, aldosterone-driven potassium secretion, and urine falling into a jar that fills and darkens with concentration. Six guided experiments, three challenges, six mastery questions.
- Every lab is driven by the same contract (`js/core/lab.js`): sliders, derived metrics, flags, guided experiments with a prediction step, challenges with hints, and a mastery test. Completing them logs events for the planner.
- Three further labs (Endocrine, Neuron, Haematology) are listed honestly as in development and are not linked until their engines work.

### Learning Lounge (`#/lounge`)
- Seven sourced physiology lessons across respiration, renal, endocrine, neuro and cardiovascular systems, each with objectives, sections, diagrams, knowledge checks with per-option feedback, related resources, references and a draft label.
- 26 original SVG diagrams with captions, searchable; a physiology glossary; a learning pathway; a references tab.
- Search across lessons, diagrams and the glossary works offline.

### Diagnostic Interpretation Studio (`#/diagnostics`)
- 15 exercises over five modalities: arterial blood gases, described ECGs, full blood counts, urea and electrolytes, urinalysis.
- Structured reports, step-by-step questions (single select, multi select, numeric) with deterministic grading, per-step feedback and a final interpretation with pattern and next step.

### OSCE & Clinical Skills Studio (`#/osce`)
- Six stations for history taking, physical examination and communication.
- A deterministic scripted patient who answers only from the station's written facts (no AI), an observable checklist with weights, auto-ticked history items, critical items and errors, model approach and feedback against the published rubric with an indicative rating band.

### Assessment Centre (`#/exams`)
- 40 original questions across seven systems: single best answer, multiple select, calculation and short answer. Every question has hints, an explanation, a concept note and a common misconception; every option has its own explanation.
- **Practice mode:** immediate feedback, hints, optional confidence rating (1 to 4), per-option feedback.
- **Timed examination:** one minute per question, countdown, flagging, free navigation, submit confirmation and auto-submit at zero.
- **Report:** score, by-system breakdown, topics to revisit, and a full review of every question showing your answer, the correct answer and why.

### Study Planner & Mastery Coach (`#/plan`)
- **Dashboard:** concepts with activity, answer accuracy, review cards due, active days and lessons completed.
- **Your next steps:** up to eight recommendations from the shared recommender, each with a plain reason built from your own events and a "Why this ranks here" line showing the weighted arithmetic.
- **Review queue:** questions missed in the Assessment Centre become spaced-repetition cards due now. `#/plan/review` shows the card, reveals the answer and explanation, takes a self-rating (Again / Hard / Good / Easy) and reschedules the card.
- **Mastery by concept:** all 26 concepts with a level (Not started, In progress, Practised, Provisional mastery, Review due), evidence line, best linked resource, level chips and a system filter.

### Concept Map (`#/map`)
- All 26 concepts across 7 systems drawn as one interactive constellation, each circle coloured by the same mastery model the Study Planner uses and numbered with the pieces of evidence behind it.
- A line runs from a prerequisite into the concept that builds on it. Selecting a concept highlights its lines and dims the rest.
- The detail panel shows the evidence line behind the level, what the concept builds on, what it unlocks and the linked activities that are built (labs, lessons, cases, diagnostics, OSCE, review cards, questions). Suggested starts mark concepts whose prerequisites are already practised.
- On a phone the map becomes a grouped list of all 26 concepts with the same detail panel. Works offline from the same store.

### Daily Ward Round (`#/ward`)
- One five-call round per calendar day, drawn deterministically from the real 40-question bank: two single-best-answer calls from today's ward and three from across the hospital. The ward theme rotates through the seven systems by round number (round 1 is 1 January 2026; every date has a fixed round number), and today's calls are the same in every tab and on every device that day. The home page carries a banner with the round number, today's ward, progress pips, streak and a start button.
- Each call is a single best answer with the options shuffled per day. A right call holds the line; a wrong call drops patient stability by 15 points. After every call: Right call or Near miss, the correct answer, the explanation, why your pick was wrong and the common misconception to watch out for. No hints and no going back.
- The outcome is a stability meter and one of three verdicts: Patient stable (100%, every call right), Patient guarded (65-99%), or Patient deteriorating (below 65%). The result screen shows stability, accuracy, streak and best streak, a copyable share text with a row of green and red squares, and a review of all five calls with misses expanded.
- A daily streak counts consecutive completed days; completing today's round is what keeps it going. Every call is logged to the shared learning store as a normal question answer, so mastery, the Concept Map and the Study Planner move with it, and each finished round is logged once as a quiz. Works offline, including on the first load after the shell is cached.

### Language and access
- The top-bar switch sets the language for AI answers: patient role-play, tutor, debrief, viva, and Heart Lab explainer reply in English or Amharic. The patient also answers in Amharic when the student writes in Amharic.
- The interface is in English, with Amharic captions for every step in the inside-the-body walkthrough.
- Installable PWA (Android and desktop Chrome or Edge; on iPhone use Share, then Add to Home Screen). The first visit loads only the shell, the home page, the small ward-round core and two self-hosted fonts (13 resources, about 282 KB of code and styles plus 46 KB of fonts, roughly 116 KB compressed on the wire); every other view and simulation loads on demand and is cached for offline use. Everything except live AI runs with no network: simulations, labs, lounge, diagnostics, OSCE, exams, planner, concept map, daily ward round, case library. AI outages show replies labelled "scripted".
- Phone-first layout: verified at 390 px and 360 px with no horizontal scroll on every major screen, a sticky vitals strip in the room, and controls below the numbers in Heart Lab.
- Keyboard and screen-reader basics: focus outlines, focus-trapped dialogs, Escape to close, live regions for chat and toasts.

### Interface and design
- Dark "Clinical Cinema" look: a deep-ink canvas with a soft aurora gradient and subtle film grain, a floating glass island navigation bar with a mint active pill, and double-bezel glass panels with gradient borders, accent bars and hover lift.
- Day mode: a sun or moon button in the header switches to a light theme and back. The choice is saved in localStorage (`medmove.theme`), applied before first paint so there is no flash, and every lab canvas repaints in the matching palette.
- Type: Space Grotesk for headings and numbers, Manrope for body text, both self-hosted from `assets/fonts/` under the SIL Open Font License so they work offline with no third-party request. Balanced heading wraps, tabular numerals, and no pure black or pure white.
- Motion: one shared custom easing curve, a slow halo behind the home hero, animated lab canvases capped at 30 fps and paused when the tab is hidden, and a full reduced-motion fallback that draws one still frame. Interactive focus rings stay 2 px; the page heading no longer shows a focus box after route changes.
- No UI framework and no build step: the whole design lives in `css/styles.css`.

## Shared learning engine

Every feature reads and writes the same core, so a question answered in the Assessment Centre changes the planner, and a lab experiment counts towards mastery.

| Module | What it does |
|---|---|
| `js/core/concepts.js` | 26 concepts across 7 systems, prerequisites, core flags, typed resources (`lab:`, `case:`, `lesson:`, `dx:`, `q:`, `osce:`, `decoder:`). Only `available` resources are ever linked or recommended. |
| `js/core/store.js` | `medmove.v2`: append-only event log (capped at 1500) plus per-feature state (`reviews`, `labs`, `lessons`, `exams.sessions`, `osce`, `dx`). `medmove.v1` stays untouched; legacy results are imported once as baseline events. |
| `js/core/srs.js` | Spaced-repetition scheduler (documented SM-2 variant). Wrong brings a card back in 10 minutes; good multiplies the interval by ease. |
| `js/core/mastery.js` | Pure functions for accuracy, weakness, mastery levels and an evidence line. Thresholds are documented defaults. |
| `js/core/recommend.js` | Transparent recommender: 0.30 weakness + 0.25 overdue + 0.20 prerequisite + 0.15 confidence + 0.10 goal relevance. Every recommendation carries the reason and the numbers. |
| `js/core/lab.js` | Lab contract helpers: slider clamping, input history, option ordering. |
| `js/core/cards.js` | Review cards from missed questions, scheduling and due labels. |
| `js/core/ward.js` | Daily Ward Round: date keys and round numbers, ward theme rotation, deterministic daily round selection, stability and outcome bands, streaks and share text. |
| `js/core/exams.js` | Question bank loading, deterministic session building, option shuffling, grading for all four types, and session summaries. |

## Content and governance

Learning content lives as plain JSON under `content/` and `assets/diagrams/`, validated by `scripts/content_check.mjs` and `scripts/lounge_check.mjs`.

- `content/manifest.json` lists the question, diagnostic and OSCE packages (`schema: medmove.content/1`).
- `content/questions/*.json` (7 files, 40 items), `content/diagnostics/*.json` (5 files, 15 items), `content/osce/*.json` (3 files, 6 stations).
- `content/lounge/` holds the lessons, glossary and pathway, with its own manifest.
- Every item carries `refs` (organisation, title, year, link) and `review: { status, reviewer, date }`. Everything is currently `status: "draft"` with no reviewer: nothing is marked clinically reviewed without a named reviewer and date. Background sources include OpenStax Anatomy and Physiology 2e (2022), the World Health Organization Pocket Book of Hospital Care for Children (2013), the World Allergy Organization Anaphylaxis Guidance 2020, Merck Manual Professional Edition, MSD Manual Professional Edition, MedlinePlus and StatPearls.

## Run locally

Requires Node.js 18 or newer. No build step and no dependencies.

```
node server.mjs
```

Open http://localhost:4173.

### Turn on the AI

The server reads `NVIDIA_API_KEY` from the environment. If it is not set, the server also checks `~/.hermes/.env` for a line `NVIDIA_API_KEY=...`. The key stays on the server and is never sent to the browser.

```
NVIDIA_API_KEY=nvapi-... node server.mjs
```

The AI code lives in `lib/ai-core.js`. It calls NVIDIA NIM chat completions with `qwen/qwen4-35b-a3b`. Each attempt has an 11.5 second timeout inside a 24 second total budget, so a call that hangs still leaves a full second attempt. A timeout, a 429 or a 5xx gets one retry. We tested the other models on our NVIDIA account: the reasoning models spent their whole token budget on hidden reasoning and returned empty text, and the small fast model was weak in Amharic and suggested treatments when asked for the next step. One reliable model plus an honest scripted fallback beat a weak model that answers with confidence. Thinking is switched off on the model (`chat_template_kwargs.enable_thinking = false`): with thinking on, a single tutor reply often took 10 to 18 seconds or ran out of tokens before the answer started, and with it off every mode answers in about 1 to 5 seconds. The tutor's "What should I do next?" intent has a server-side guard that rejects any reply naming a drug, fluid, or dose, so the retry or the labelled scripted nudge takes over. `AI_MODELS` (comma-separated) can override the model list without editing code. Five modes are supported: `patient`, `tutor`, `debrief`, `heart`, and `viva`. Every payload is validated and bounded before it reaches a model. Without a key, or with `AI_DISABLED=1`, the app still works: everything falls back to scripted responses and labels them as scripted. The Lounge, Labs, Diagnostics, OSCE Studio, Assessment Centre and Planner never call an AI.

Requests pass through `lib/ai-guard.js`: same-origin check, per-IP rate limit (12 requests, refilling one every 6 seconds), a concurrency cap of 2, and a 32 KB body cap.

### Tests

Playwright (Python) is needed for the end-to-end suite. Start the server first.

```
npm run test:unit                                 # all unit and content suites (Node, no browser)
TMPDIR=/tmp python3 scripts/ui_test.py            # Playwright suite, /api/ai aborted on purpose, about 265 s
TMPDIR=/tmp python3 scripts/ui_test.py --live-ai  # same flow against the real AI proxy
```

`npm run test:unit` runs:

- `scripts/heart_check.mjs`: no Heart Lab challenge is pre-solved or solved by one action; slider extremes stay plausible.
- `scripts/ai_core_test.mjs`: gateway validation, prompts, viva grading, retry, timeout budget.
- `scripts/core_test.mjs`: concept graph, v2 store and migration, SRS, mastery, recommender, lab helpers, diagnostic grading, OSCE matching and scoring, assessment grading, planner cards, case library.
- `scripts/ward_check.mjs`: date keys and round numbers, theme rotation, a year of daily rounds drawn from the real question bank (five calls, distinct concepts, fresh concepts, option order changing across all four slots), stability bands, streak maths, share text and countdown.
- `scripts/labs_check.mjs`: Respiratory and Renal lab physics, guided checks, challenges and mastery answers.
- `scripts/content_check.mjs`: structure, references and review metadata of every content package.
- `scripts/check_assets.mjs`: every module imported by the app is in the service worker cache list.
- `scripts/lounge_check.mjs`: lesson structure, checks, glossary and pathway.

`scripts/ui_test.py` runs 20 blocks against the running app: the full DKA loop, anaphylaxis wrong-route versus correct-path, Heart Lab, mobile layout at 390x844 and 360x800, a real offline block (service worker in control, network cut, room, labs, lounge, diagnostics, OSCE, exams, planner and case library all load offline), Labs, Lounge, Diagnostics, OSCE, Assessment Centre, Study Planner and Case Library, plus regression blocks for the bug sweep, keyboard focus and ARIA, touch targets and reduced motion, first-load weight with lazy routes and offline cold start, day mode with the animated lab canvases, the concept map, and the daily ward round (home banner, lobby, five calls with stability changes and feedback, result, share text, review, saved record and events, reload, streak, day mode, and 390 and 320 px layouts). Any failed check or console error makes it exit non-zero. Screenshots go to `/tmp/medmove`. See `docs/TESTING.md` for the full testing report.

Set `MEDMOVE_URL` to run the same suite against a deployed URL.

## Deploy

The app is a static site plus one serverless function, so Vercel runs it with no configuration. `vercel.json` gives `api/ai.js` 30 seconds.

```
npx vercel
npx vercel env add NVIDIA_API_KEY
npx vercel --prod
```

- Static files (`index.html`, `css/`, `js/`, `icons/`, `content/`, `assets/`, `sw.js`, `manifest.webmanifest`) are served from the project root.
- `api/ai.js` becomes the `/api/ai` endpoint and reuses `lib/ai-core.js` and `lib/ai-guard.js`.
- Set `NVIDIA_API_KEY` in the Vercel project environment variables. Optional: `AI_MODELS`, `AI_BUDGET_MS`, `AI_MODEL_MS`, `AI_RATE_CAPACITY`, `AI_RATE_REFILL_MS`, `AI_MAX_CONCURRENT`, `ALLOWED_ORIGINS`, `AI_DISABLED`.

On any other static host, the simulations still work. Only the AI endpoint needs a serverless function.

## Project layout

```
index.html                App shell
manifest.webmanifest      PWA manifest
sw.js                     Service worker and offline cache (medmove-v19)
css/styles.css            All styles
js/app.js                 Hash router and page shell
js/utils.js               Storage, escaping, toasts, focus trap, icons
js/ai.js                  Client call to /api/ai with timeout and failure reasons
js/core/concepts.js       Concept graph, systems, subjects, typed resources
js/core/store.js          medmove.v2 learning store and v1 migration
js/core/srs.js            Spaced-repetition scheduler
js/core/mastery.js        Mastery levels, weakness, evidence lines
js/core/recommend.js      Recommender with reasons and transparent weights
js/core/lab.js            Lab contract helpers
js/core/lounge.js         Lounge loading, search, filtering
js/core/diagnostics.js    Diagnostic modalities, grading, feedback
js/core/osce.js           OSCE station loading, scripted matching, scoring
js/core/exams.js          Question bank loading, sessions, grading, summaries
js/core/cards.js          Review cards from missed questions, scheduling
js/core/ward.js           Daily Ward Round: round selection, stability, streaks, share text
js/data/cases.js          Case content, tests, treatments, quiz, scripted fallbacks
js/data/caseLibrary.js    Case Library metadata, sources, filters
js/data/viva.js           Viva questions, key points, model answers, scripted grading
js/data/labs.js           Lab Library catalogue
js/data/lounge-map.js     Lesson-to-concept map and diagram index
js/sim/dka.js             DKA physiology and scoring (30-min steps)
js/sim/ana.js             Anaphylaxis physiology and scoring (5-min steps)
js/sim/heart.js           Heart Lab model, actions, challenges
js/sim/respiratory.js     Respiratory Lab model, guided, challenges, mastery, ODC canvas
js/sim/renal.js           Renal & Fluid Lab model, guided, challenges, mastery
js/ui/body.js             Animated SVG body and organ overlays
js/ui/pwa.js              Offline pill and install button
js/views/home.js          Landing page
js/views/intro.js         Case briefing
js/views/room.js          Patient room: chat, exams, tests, treatment, time, tutor
js/views/score.js         Score card, AI debrief, viva, share
js/views/learn.js         Inside-the-body walkthrough and quiz
js/views/heart.js         Heart Lab
js/views/progress.js      Progress page
js/views/labs.js          Lab Library hub
js/views/labShell.js      Generic lab runner (sliders, guided, challenges, mastery)
js/views/lounge.js        Learning Lounge hub
js/views/lesson.js        Lesson reader with knowledge checks
js/views/diagnostics.js   Diagnostic Studio hub and exercise runner
js/views/osce.js          OSCE Studio hub and station runner
js/views/exams.js         Assessment Centre: hub, practice, timed exam, report
js/views/plan.js          Study Planner, review runner and mastery coach
js/views/map.js           Concept Map constellation over the shared concept graph
js/views/ward.js          Daily Ward Round: lobby, five calls, outcome, review
js/views/cases.js         Clinical Case Library directory
content/                  Question, diagnostic, OSCE and lounge packages (JSON)
assets/diagrams/          26 original SVG diagrams
assets/fonts/             Self-hosted Space Grotesk and Manrope (SIL OFL, licence included)
icons/                    PWA icons (192, 512, maskable 512, apple-touch 180)
lib/ai-core.js            Prompts, validation, model calls, fallbacks
lib/ai-guard.js           Origin check, rate limit, concurrency, body cap
api/ai.js                 Vercel serverless function
server.mjs                Local static server and /api/ai proxy
scripts/                  Unit, content, asset and Playwright E2E tests
docs/                     AUDIT.md, PLAN.md, TESTING.md, PACKAGE_SPEC.md, handoffs/
```

## Current limits

- Two patient cases and three working labs. The engine is data-driven, and new labs or cases need their own physiology model and content, not new infrastructure.
- Three labs (Endocrine, Neuron, Haematology) and further cases are in development and are labelled as such rather than shown as empty pages.
- All learning content is draft and has not been reviewed by a clinician. The medical wording in Amharic has not been checked by a clinician either.
- The interface is in English; Amharic covers AI answers and the inside-the-body captions.
- The AI needs a network connection and a free-tier NVIDIA NIM key. Replies can take several seconds and occasionally fail; the app then shows a labelled scripted fallback.
- Progress, scores, plans and reviews are stored in the browser on one device. There are no accounts, no cloud sync, and no teacher dashboard.
- Mastery thresholds and recommendation weights are documented engineering defaults, not validated learning-science constants. The app has not been tested with students outside the author.
- The built-in viva grade is practice feedback from an AI plus keyword checks, not a real examination result. OSCE percentages are formative practice feedback against a published rubric, not an examiner's judgement.

## Medical accuracy

MedMove is an educational simulation. The DKA and anaphylaxis engines follow standard adult and paediatric emergency guidance for fluid, insulin, potassium, and adrenaline management. Drug doses are shown for learning context only. Every lesson, question, station and diagnostic exercise carries cited sources and a draft label. It is not medical advice and must never be used for real patient care.

## Credits

Built by Fikrewold Tadegegn for the AIGEN Hackathon 2026.

- AI: NVIDIA NIM, model `qwen/qwen4-35b-a3b`
- Interface: plain JavaScript modules, hand-built SVG, and canvas. No frameworks, no build step, no external requests or trackers. Space Grotesk and Manrope are self-hosted under the SIL Open Font License (`assets/fonts/OFL.txt`).
