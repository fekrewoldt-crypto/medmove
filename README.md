# MedMove

An offline-first medical learning platform for medical and health-science students. Treat a virtual patient, practise the reasoning in labs, read the numbers, talk to a scripted patient, test yourself, and get a study plan built from your own answers. Built for the AIGEN Hackathon 2026 by Fikrewold Tadegegn.

MedMove puts a student in front of a sick patient. The student talks to the patient, examines them, orders tests, gives treatment, lets time pass, and watches the vitals answer every decision. When the student locks in a diagnosis, the simulator scores the whole encounter: history, tests, treatment, timing, and outcome. Then the student steps inside the body to see how the disease and the cure worked from the inside, with a tutor that reads the live numbers.

Around the two patient cases sits a learning platform that shares one concept graph, one progress store and one recommendation engine.

## What is inside

### Navigation, Practise hub and quick jump
- **Five areas in the top bar:** Home, Cases, Learn, Practise and Plan, generated from one catalogue (`js/data/catalog.js`). Every route lights up its area: Cases covers the Case Library, case, room, score and inside-the-body views; Learn covers the Lounge, Lab Library, labs and Heart Lab; Practise covers Daily Ward Round, Night Shift, Skill Drill, Dose Doctor, OSCE, Diagnostics, Exams and the hub; Plan covers the Planner, Progress and Concept Map.
- **Practise hub (`#/practice`):** the seven practice modes in three groups. On call: Daily Ward Round and Night Shift. Skills: Skill Drill, Dose Doctor and OSCE Studio. Read and test: Diagnostic Studio and Assessment Centre. Each card carries live status from the shared store (today's ward result and streak, shifts cleared and best settled, drills tried and best score, dose sets and best %, stations and exercises attempted, papers sat and best %) with a good, warn or neutral dot. A half-finished Night Shift, Skill Drill or Dose Doctor run shows as In progress on its hub card and on the home showcase, and that mode's lobby offers Continue as the primary button next to Start fresh.
- **Phones:** the same five links become a fixed bottom tab bar with an icon and label per tab (44 px or taller targets, safe-area inset), while the top bar keeps the brand, Jump, day mode and the AI language switch. Content and footer get bottom padding so nothing hides behind the bar.
- **Quick jump:** the header Jump button or Cmd/Ctrl+K opens a searchable dialog listing all 14 destinations grouped by area, matched on title, blurb, tag, area or id. Arrow keys move the highlight, Enter opens the feature, Escape closes and returns focus to the trigger, Tab stays inside, and Cmd/Ctrl+K is ignored while a form control has focus. The palette loads on first open, so the home page pays nothing for it.
- **Breadcrumbs and area tabs:** every deep view opens with a back breadcrumb to its parent area (Night Shift, Skill Drill, Dose Doctor, Ward, Diagnostics, OSCE and Exams to Practise; labs to Lab Library; Heart Lab to Labs; a lesson to Learning Lounge; a case to Case Library). Plan, Progress and Concept Map share a `Plan · Progress · Concept Map` tab strip, and the Learning Lounge cross-links the Lab Library and Concept Map.
- **Home showcase:** the home page groups every destination by area (Practise, Learn, Plan and a Cases footer card) with feature cards for Daily Ward Round and Night Shift, live status lines on every card, five ward pips and a link to each hub. The hero, ward banner, case cards, why band and study loop stay as they were.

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

### Night Shift (`#/shift`)
- Four patients, one doctor and a 26-minute clock. Fourteen hand-written ward presentations (two per system), each with vital signs that give a simplified NEWS-style acuity score. The score sets how sick each patient starts and how fast they deteriorate while they wait.
- The board shows every patient's vitals, acuity band and stability meter. A bedside call is a real single-best-answer question from the shared bank (two per patient, from the patient's system, fresh concepts first, options shuffled per shift).
- Every card has a "Why this score?" breakdown that expands the acuity total into its parts (RR 26 +3, HR 116 +2, SBP 98 +2, SpO2 97% +0, AVPU A +0 = 7) with the rule that a higher score is sicker and falls faster.
- A right call raises stability by 12 and settles the patient; a wrong call costs 20 stability and 4 extra minutes. Every finished call also runs the clock: all unstable patients lose stability at their own decay rate. Calls have no hints; each answer ends in a verdict with the explanation and a next-step tip that names the least stable patient left after this call (how much stability they will have, who crashes to zero, or that the handover comes next).
- The shift ends when all four patients are settled (Shift cleared), a patient reaches zero stability (A patient deteriorated), or the clock runs out (Clock ran out). The handover shows the outcome, calls right, triage (was the sickest patient seen first, and priority inversions), clock used and mean stability, plus every patient's outcome. After-action notes below the result put the triage order in plain words ("You saw Bed 2 before Bed 1, who scored higher"), name the sickest patient you missed, list who deteriorated and give the next-step line for the following shift.
- Save & exit on the board or in a call keeps the run in progress; the lobby then offers Continue shift #N beside Start fresh, and finishing clears it. While a call is open, A to D or 1 to 4 picks an option from the keyboard (each option shows its shortcut), and Enter continues from the feedback. Shifts played, cleared and best settled count are saved locally; each call is logged as a question answer and each shift as a quiz, so the planner and mastery move with it. Works offline.

### Skill Drill (`#/drill`)
- Eight emergency procedures cut into ordered steps: anaphylaxis in an adult, DKA first hour, adult basic life support, sepsis first hour, hypoglycaemia in a conscious adult, convulsive status epilepticus, acute severe asthma, choking adult.
- Every step carries a one-line reason. Each drill adds three common wrong moves (distractors) with the reason each is wrong, plus cited guidance and draft review status.
- Review steps on any hub card opens a read-only study panel: the ordered steps with the reason for each, the three traps and the cited source, with Start drill underneath. The hub also shows a mastery badge on each card (Clean pass at 90 and above, Passed at 70 and above, Needs work below), a clean-pass count in the summary line ("2 of 8 practised · 1 clean pass"), and a filter (All, To pass, Clean).
- Tap the next step to lock it in. An early step costs 10 points and stays available; a distractor is eliminated with its explanation; a right step shows why it comes next. On a keyboard the active tiles carry number badges (1 to 9, then 0) and those keys tap the matching tile; the badges are hidden on touch screens.
- The result shows 100 minus 10 per wrong tap, wrong taps, steps and best score, and marks what happened: traps hit and early steps tried in a summary line, with "You tapped this" on each trap you fell for and "You tried this early" on each step you tried out of order. Save & exit keeps the run; the hub shows an In progress banner with Continue drill or Discard.
- The hub lists every drill with its best score and attempt count; each finished attempt is logged as a quiz against the drill's concepts. Works offline.

### Dose Doctor (`#/dose`)
- Five generated calculation questions per set, drawn from eight templates: drip rate, infusion rate, insulin infusion, paediatric paracetamol, fluid deficit, 4-2-1 maintenance fluids, paediatric IM adrenaline and noradrenaline infusion. Endless clean variants from a seed, a calculator is allowed.
- The lobby carries a collapsible formula sheet (the eight templates, each with its formula and a worked example) and a By template mastery strip showing correct out of asked for each type, toned green, amber or red, with Not tried for the rest. Every row has a Practise button that starts a five-question focus set on that one type; mixed sets stay the default.
- Numeric entry with a small rounding tolerance, a hint on request and a wrong-once flag. After the answer is locked, the full working shows step by step. Save & exit keeps the set; the lobby then offers Continue set beside Start a fresh set.
- The result shows correct/total, this set percentage, best set and doses solved, with a review of all five questions and their working. Each missed or shown question has "Practise this type again", and when anything is missed a "Practise the ones you missed" button starts a focus set over exactly those templates. Answers are tallied per template in the store, so the By template strip follows every set. Each finished set is logged as a quiz with its seed, score and percent. Draft formulas are labelled as practice content, not for clinical use. Works offline.

### Language and access
- The top-bar switch sets the language for AI answers: patient role-play, tutor, debrief, viva, and Heart Lab explainer reply in English or Amharic. The patient also answers in Amharic when the student writes in Amharic.
- The interface is in English, with Amharic captions for every step in the inside-the-body walkthrough.
- Installable PWA (Android and desktop Chrome or Edge; on iPhone use Share, then Add to Home Screen). The first visit loads only the shell, the home page, the navigation catalogue, the small ward-round core and two self-hosted fonts (14 resources, about 316 KB of code and styles plus 46 KB of fonts, roughly 125 KB compressed on the wire); every other view and simulation, including the quick-jump palette and the Practise hub, loads on demand and is cached for offline use. Everything except live AI runs with no network: simulations, labs, lounge, diagnostics, OSCE, exams, planner, concept map, daily ward round, night shift, skill drill, dose doctor, case library. AI outages show replies labelled "scripted".
- Phone-first layout: verified at 390, 360 and 320 px with no horizontal scroll on every major screen, a fixed bottom tab bar for the five areas, a sticky vitals strip in the room, and controls below the numbers in Heart Lab.
- Keyboard and screen-reader basics: focus outlines, focus-trapped dialogs (including the quick-jump palette with combobox and listbox roles), Escape to close, a labelled breadcrumb landmark on every deep view, live regions for chat and toasts. In the practice modes, A to D or 1 to 4 answer a Night Shift call and 1 to 9, then 0, tap the numbered Skill Drill tiles, with the shortcuts shown on screen and hidden where touch is the only pointer.
- Day mode covers the new surfaces too: the Practise hub cards, the quick-jump palette, the bottom tab bar, the home showcase, the Night Shift score breakdown and tip, the Skill Drill review panel and result markers, and the Dose Doctor formula sheet and mastery rows all follow the theme variables.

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
| `js/core/store.js` | `medmove.v2`: append-only event log (capped at 1500) plus per-feature state (`reviews`, `labs`, `lessons`, `exams.sessions`, `osce`, `dx`, `dose` with per-template `topics`) and `runs`, the in-progress Night Shift, Skill Drill and Dose Doctor runs (`getRuns`, `saveRun`, `clearRun`). `medmove.v1` stays untouched; legacy results are imported once as baseline events. |
| `js/core/srs.js` | Spaced-repetition scheduler (documented SM-2 variant). Wrong brings a card back in 10 minutes; good multiplies the interval by ease. |
| `js/core/mastery.js` | Pure functions for accuracy, weakness, mastery levels and an evidence line. Thresholds are documented defaults. |
| `js/core/recommend.js` | Transparent recommender: 0.30 weakness + 0.25 overdue + 0.20 prerequisite + 0.15 confidence + 0.10 goal relevance. Every recommendation carries the reason and the numbers. |
| `js/core/lab.js` | Lab contract helpers: slider clamping, input history, option ordering. |
| `js/core/cards.js` | Review cards from missed questions, scheduling and due labels. |
| `js/core/ward.js` | Daily Ward Round: date keys and round numbers, ward theme rotation, deterministic daily round selection, stability and outcome bands, streaks and share text. |
| `js/core/shift.js` | Night Shift: vital-sign acuity score with per-part breakdown, deterministic four-patient shift builder, clock and deterioration maths, call application, after-call preview, triage handover summary, after-action coaching (inversions, missed sickest, deterioration), and validated in-progress runs. |
| `js/core/drill.js` | Skill Drill: shuffled step and distractor tiles, tap handling, scoring, pass bands, records, mistake markers (traps hit, early steps tried) and validated in-progress runs. |
| `js/core/dose.js` | Dose Doctor: eight calculation templates, formula sheet data, seeded question, mixed set and focus set builders, numeric parsing with tolerance, result and records, per-template mastery tallies and validated in-progress runs. |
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
TMPDIR=/tmp python3 scripts/ui_test.py            # Playwright suite, /api/ai aborted on purpose, about 310 s
TMPDIR=/tmp python3 scripts/ui_test.py --live-ai  # same flow against the real AI proxy
```

`npm run test:unit` runs:

- `scripts/heart_check.mjs`: no Heart Lab challenge is pre-solved or solved by one action; slider extremes stay plausible.
- `scripts/ai_core_test.mjs`: gateway validation, prompts, viva grading, retry, timeout budget.
- `scripts/core_test.mjs`: concept graph, v2 store and migration, SRS, mastery, recommender, lab helpers, diagnostic grading, OSCE matching and scoring, assessment grading, planner cards, case library.
- `scripts/ward_check.mjs`: date keys and round numbers, theme rotation, a year of daily rounds drawn from the real question bank (five calls, distinct concepts, fresh concepts, option order changing across all four slots), stability bands, streak maths, share text and countdown.
- `scripts/shift_check.mjs`: vital-sign acuity scoring and bands, per-part acuity breakdown agreeing with the total, start stability and decay, deterministic shift building from the real patient and question pools, call and clock maths, outcome detection, triage and handover summary, after-call preview (least stable left, crash, cleared), after-action coaching (inversions, missed sickest, deterioration), validated in-progress runs and their summaries, records.
- `scripts/drill_check.mjs`: drill data validity, tile shuffling, step and distractor taps, scoring and bands, mistake markers (traps hit, early steps tried), validated in-progress runs and their summaries, records.
- `scripts/dose_check.mjs`: all eight templates against hand-computed answers, seeded question and set building, focus sets (one template repeated, deterministic per seed), numeric parsing and tolerance, results and records, per-template mastery tallies, validated in-progress runs and their summaries.
- `scripts/nav_check.mjs`: the navigation catalogue against the real router and icon set: five areas and their hrefs, all 20 routes mapped to an area, 14 destinations with unique ids and correct area, Practise hub groups covering every practice mode once, breadcrumb escaping, Plan tabs, quick-jump search, and the cache/lazy-load split.
- `scripts/labs_check.mjs`: Respiratory and Renal lab physics, guided checks, challenges and mastery answers.
- `scripts/content_check.mjs`: structure, references and review metadata of every content package.
- `scripts/check_assets.mjs`: every module imported by the app is in the service worker cache list.
- `scripts/lounge_check.mjs`: lesson structure, checks, glossary and pathway.

`scripts/ui_test.py` runs 25 blocks against the running app: the full DKA loop, anaphylaxis wrong-route versus correct-path, Heart Lab, mobile layout at 390x844 and 360x800, a real offline block (service worker in control, network cut, room, labs, lounge, diagnostics, OSCE, exams, planner and case library all load offline), Labs, Lounge, Diagnostics, OSCE, Assessment Centre, Study Planner and Case Library, plus regression blocks for the bug sweep, keyboard focus and ARIA, touch targets and reduced motion, first-load weight with lazy routes and offline cold start, day mode with the animated lab canvases, the concept map, the daily ward round (home banner, lobby, five calls with stability changes and feedback, result, share text, review, saved record and events, reload, streak, day mode, and 390 and 320 px layouts), night shift (lobby, triage board, calls, clock and decay, three outcomes, handover, saved record and events, day mode, and 390 and 320 px layouts), skill drill (hub, step and trap taps, scoring bands, next drill, saved bests and logged quizzes, day mode, and 390 and 320 px layouts), dose doctor (lobby, hints, tolerance and retry, working, results and records, logged quizzes, day mode, and 390 and 320 px layouts), and navigation, hubs and quick jump (five desktop tabs, grouped home showcase with live status, the Practise hub with seeded status tones, active-area mapping across all 22 route roots, breadcrumbs, Plan tabs, the Lounge cross-links, the quick-jump dialog by button and Cmd/Ctrl+K with filtering, arrows, Enter, Escape, focus return and empty state, the bottom tab bar at 390, 360 and 320 px, and day mode on the hub and palette), and the advanced practice modes (Night Shift: Why this score? breakdown opening to five parts that sum to the total, keyboard option pick with A and D plus a near miss tip naming the least stable patient left, Save & exit, the lobby note and Continue, the In progress status on the Practise hub and home, the handover after-action notes on a held and on a reversed triage order, and the run clearing on finish; Skill Drill: Review steps panel with steps, traps and source, number-key tile taps, trap and early-step markers on the result, Save & exit, the hub In progress banner with Continue and Discard, mastery badges and clean-pass summary, and the All / To pass / Clean filter; Dose Doctor: formula sheet with eight formulas and examples, By template mastery strip, focus set from a mastery row with its Focus set pill, Practise this type again and Practise the ones you missed, Save & exit and Continue restoring the question, Start a fresh set replacing the saved run, and per-template topics saved and shown after a reload; plus day mode and the 390 and 320 px layouts on the new panels). Any failed check or console error makes it exit non-zero. Screenshots go to `/tmp/medmove`. See `docs/TESTING.md` for the full testing report.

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
sw.js                     Service worker and offline cache (medmove-v22)
css/styles.css            All styles
js/app.js                 Hash router, page shell, five-area nav and quick-jump trigger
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
js/core/shift.js          Night Shift: acuity score and breakdown, shift builder, clock, triage maths, coaching and run validation
js/core/drill.js          Skill Drill: tiles, taps, scoring, pass bands, mistake markers and run validation
js/core/dose.js           Dose Doctor: eight calculation templates, formula sheet, focus sets, grading, mastery tallies and run validation
js/data/cases.js          Case content, tests, treatments, quiz, scripted fallbacks
js/data/catalog.js        Navigation catalogue: areas, route-to-area map, destinations, Practice groups, breadcrumbs, area tabs, quick-jump search
js/data/shift.js          Night Shift: fourteen ward patients with vital signs
js/data/drill.js          Skill Drill: eight emergency procedures, steps and distractors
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
js/ui/jump.js             Quick-jump palette dialog (lazy, Cmd/Ctrl+K)
js/views/home.js          Landing page: hero, ward banner, cases, grouped showcase with live status
js/views/practice.js      Practise hub: seven practice modes in three groups with live status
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
js/views/shift.js         Night Shift: ward board with score breakdown, triage, bedside calls with tips, handover with after-action notes, resume
js/views/drill.js         Skill Drill: hub with mastery badges and filter, Review steps panel, step ordering runner with keys, marked result, resume
js/views/dose.js          Dose Doctor: lobby with formula sheet and By template strip, five calculations or focus set, working, result, resume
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
