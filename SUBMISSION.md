# MedMove: AIGEN Hackathon 2026 submission

Ready-to-paste text for https://aigenr.vercel.app/submit. Fill in the live URL and the code link before submitting.

## Project name

MedMove

## Tagline (one line)

An offline-first patient simulator and learning platform: treat a virtual patient, practise the reasoning in labs, get tested, and follow a study plan built from your own answers.

## Short description (about 50 words)

MedMove puts medical students in front of a sick patient. They question the patient, examine, order tests, give treatment, and watch the vitals answer at each time step. The sim scores every decision, then shows the disease and the cure inside the body. Around it sit labs, lessons, diagnostic and OSCE practice, exams and a personal study planner. Everything except live AI runs offline on a phone.

## Links

- Live app: [add Vercel URL here]
- Demo video: [add link if recorded]
- Code: [add GitHub URL here]

## Full description

Ethiopian medical students learn clinical decision-making from lecture notes. They practise exam questions, but they rarely get to treat a patient, make a mistake, and see the consequence. MedMove is a working prototype that closes that loop on a low-end phone, with or without internet.

**What the student does**

1. Opens a patient case. Two full cases are live: Aster, a 15-year-old girl with new-onset diabetic ketoacidosis in a Gondar emergency department, and Dawit, a 24-year-old farmer with anaphylaxis after a bee sting, brought by his brother to a health centre near Addis Zemen. A Case Library lists both with systems, concepts, learning objectives, skills practised, related resources and cited sources.
2. Talks to the patient. The patient is an AI role-play in English or Amharic. Students uncover key history by asking, or tap suggested questions.
3. Examines and orders tests. Focused exam findings and lab results come from the live simulation state, not from a fixed script. Blood gas, ketones, and potassium change as the patient changes.
4. Treats and experiments. Gives IV fluids, insulin, potassium, dextrose, adrenaline, oxygen, and more. Lets 5 or 30 minutes pass. Watches heart rate, blood pressure, breathing, and consciousness answer. A dangerous choice opens a consequence card with the mechanism, the before and after numbers, and a choice: rewind and try again, or continue with consequences. After each time step a short panel shows why the numbers moved, with a "Why?" button that sends the change to the tutor.
5. Locks in a diagnosis. The sim scores diagnosis, key history, focused exam, investigations, management, safety, and patient outcome out of 100, with a note on every line. An AI tutor writes a personal debrief. Then an AI viva asks one question on the line where the student lost the most points, grades the answer 0 to 2, and shows a key-point checklist and model answer.
6. Steps inside the body. An animated body shows how the disease developed organ by organ and how each treatment acted, with numeric chips per organ, Amharic captions, and a short quiz.

**The rest of the platform**

- **Lab Library.** Heart Lab, Respiratory Lab and Renal & Fluid Lab share one contract: sliders, live derived numbers, flags, guided experiments with a predict-first step, challenges with hints, and a mastery test. Heart Lab has its ECG and pressure wave, drug actions and four two-step challenges. The Respiratory Lab models alveolar ventilation, dead space, resistance, compliance, shunt and an oxygen dissociation curve. The Renal & Fluid Lab models filtered, reabsorbed and excreted loads for sodium, potassium and water. Respiratory Lab and Renal & Fluid Lab draw animated canvas visuals: breathing lungs with gas exchange across the alveolus and capillary plus an oxygen dissociation curve, and a nephron with filtration, particle streams rejoining the blood and urine filling a jar. Every canvas follows the current theme. Three planned labs (Endocrine, Neuron, Haematology) are labelled "in development" and are not linked until they work.
- **Learning Lounge.** Seven sourced physiology lessons with objectives, diagrams, knowledge checks that explain every option, references and related resources. Plus 26 original SVG diagrams, a glossary, a learning pathway and search that works offline.
- **Diagnostic Interpretation Studio.** 15 exercises over five modalities: arterial blood gases, described ECGs, full blood counts, urea and electrolytes, urinalysis. Each has a structured report and step-by-step questions with deterministic grading and feedback.
- **OSCE & Clinical Skills Studio.** Six stations for history taking, physical examination and communication. A deterministic scripted patient who answers only from the station's written facts (no AI), an observable weighted checklist, critical steps and errors, model approach and feedback against the published rubric.
- **Assessment Centre.** 40 original questions across seven systems: single best answer, multiple select, calculation and short answer. Practice mode gives hints, per-option explanations, a confidence rating and immediate feedback. Timed mode runs one minute per question with a countdown, flagging, free navigation, submit confirmation and auto-submit at zero. Both end in a report with a by-system breakdown, topics to revisit and a full review of every question.
- **Study Planner & Mastery Coach.** A dashboard built from the student's own events. Recommendations explain themselves: every next step names the evidence ("You missed 3 of your last 4 answers on...") and shows the weighted arithmetic behind its rank. Questions missed in the Assessment Centre become spaced-repetition review cards; a review session reveals the answer and reschedules the card from the student's self-rating. Mastery is shown per concept as not started, in progress, practised, provisional mastery or review due, with the evidence line behind each level.
- **Concept Map.** All 26 concepts across seven systems drawn as one interactive constellation. Each circle is coloured live by the same mastery model the planner uses and numbered with the pieces of evidence behind it. A line runs from a prerequisite into the concept that builds on it; selecting a concept highlights its lines, and the detail panel shows the evidence line, what it builds on, what it unlocks and the linked activities that are built (labs, lessons, cases, diagnostics, OSCE, review cards, questions). Suggested starts point to concepts whose prerequisites are already practised. On phones the map becomes a grouped list with the same detail panel. Works offline from the same store.
- **Daily Ward Round.** One five-call bedside round per calendar day, drawn deterministically from the real 40-question bank: two calls from today's rotating ward and three from across the hospital, with the options shuffled per day. A right call holds patient stability at 100%; each wrong call drops it by 15. Calls end in a verdict (Patient stable, guarded or deteriorating) with the explanation, the reason your pick was wrong and the misconception on every call, plus a review with the misses expanded. The result carries stability, accuracy, a daily streak, a best streak and a copyable share text with a row of green and red squares. A home page banner shows the round number, today's ward and your streak. Every call feeds the shared mastery store and the round works offline.

Everything shares one concept graph (26 concepts across 7 systems), one progress store and one recommender, so a missed question in the Assessment Centre changes the planner, and a lab experiment counts towards mastery.

## How AI is used (five modes)

- **Patient role-play.** An LLM plays each patient in character from a clinical fact sheet, answers in simple English or Amharic (and switches to Amharic when the student writes in Amharic), and refuses to give treatment advice in character. A server-side guard also strips advice and out-of-character text.
- **State-aware tutor.** The tutor sees the validated simulation state and the previous state, so the server computes the actual before and after numbers. It has separate tasks for explain, vitals, and next-step, and the next-step mode withholds drug and fluid names so it nudges instead of telling.
- **Personal debrief.** After scoring, the AI writes a three-paragraph feedback note grounded in the student's own score breakdown and actions.
- **Heart Lab explainer.** The AI reads live haemodynamics and names the mechanism behind the last change, such as Frank-Starling, beta-1 receptors, or preload versus afterload.
- **Viva examiner.** The AI grades a short written answer against key points, returns a 0 to 2 score with feedback, and the screen shows the key-point checklist and model answer. The student's answer is marked as untrusted text so it cannot rewrite the grading instructions.

The AI runs server-side through a small Node proxy (`lib/ai-core.js`) on NVIDIA NIM with `qwen/qwen4-35b-a3b`, an 11.5 second per-attempt timeout inside a 24 second budget, and one retry after a timeout, a 429 or a 5xx. Model thinking is switched off so replies come back in about 1 to 5 seconds instead of 10 to 18. The tutor's "What should I do next?" intent has a server-side guard that rejects any reply naming a drug, fluid, or dose, so the tutor nudges without giving away the treatment. The API key never reaches the browser. Every payload is validated and bounded. The proxy checks origin, rate-limits each IP, caps concurrency at 2, and rejects bodies over 32 KB. When the network or the AI is down, the app falls back to scripted replies labelled as scripted. The simulations, scoring, labs, lounge, diagnostics, OSCE, exams, planner, concept map and daily ward round are deterministic code, so the core learning loop never depends on the LLM.

## Why it is innovative

- Most medical education apps are question banks. MedMove is a stateful patient simulation: every action changes a physiology model, and the score is computed from the whole path, including order and timing (fluids before insulin, potassium before insulin, adrenaline before antihistamines, IM rather than IV adrenaline).
- Mistakes are the lesson. A consequence card shows the harm, the mechanism, and the before and after numbers, then lets the student rewind and try again or live with the result.
- It is accessible and resilient: keyboard focus follows every re-render, one h1 per view, complete tab and filter ARIA, skip link, 44 px touch targets, a day mode toggle (light theme saved in localStorage, applied before first paint, canvases repaint live), reduced-motion support that draws one still frame, verified layouts from 320 px up, retry buttons on failed loads, and a service worker that revalidates content and falls back only for page navigations.
- The same concept graph connects every feature: a missed exam question becomes a review card and a weak-concept recommendation, a lab experiment counts as evidence of practice, and a lesson completion moves a concept forward.
- The concept map makes that shared graph visible: every concept is coloured live by mastery, lines show the prerequisites, and each node opens the evidence behind its level and the next built activity. Suggested starts show where a student can go next without guessing.
- The Daily Ward Round turns a 40-question bank into a daily habit: the same five calls for everyone on a given day, picked from the date alone, so two students on the same ward can compare a fair result. A patient stability meter makes each wrong call cost something, the streak rewards showing up, and the share text lets a class group compare scores without an account.
- The planner is transparent. Every recommendation shows the reason and the arithmetic; mastery levels list the evidence behind them; thresholds and weights are documented as tunable defaults, not hidden scores.
- Numbers are not faked. Planned labs are labelled as in development, every content item is marked draft with cited sources and no reviewer, and every generated claim about the student's performance cites the events behind it.
- The "Why the numbers moved" panel turns every time step into an explanation, and the "Why?" button brings the tutor in at the moment of confusion, with the real numbers.
- The AI viva closes the loop from a score to oral recall, on the exact line where the student lost points.
- The inside-the-body view links the disease mechanism to the treatment the student actually gave, organ by organ.
- Built for the Ethiopian context: Amharic AI answers and walkthrough captions, patients from Gondar and Addis Zemen, a phone-first layout, and an offline PWA. The simulations run on the device and the model runs on the server, so the phone only exchanges small text.

## Execution

- Working prototype, no build step, no framework. Plain ES modules, SVG, and canvas. No external requests, libraries, or trackers; Space Grotesk and Manrope are self-hosted under the SIL Open Font License.
- Two deterministic physiology engines with tested outcomes. DKA resolves only when ketones, glucose, potassium, hydration, and complications are all in range. Anaphylaxis resolves after two stable steps. Wrong sequences produce real complications: hypoglycaemia, hypokalaemia, cerebral oedema, arrhythmia, cardiac arrest. An undiluted 1 mg IV adrenaline push caps the anaphylaxis score at 49 and changes the outcome text.
- Content ships as validated JSON packages under `content/` (40 questions, 15 diagnostic exercises, 6 OSCE stations, 7 lessons, 26 diagrams, glossary, pathway). Every item carries references and draft review status; `scripts/content_check.mjs` and `scripts/lounge_check.mjs` check structure and metadata.
- Automated tests, all passing on December 28, 2026:
  - `TMPDIR=/tmp python3 scripts/ui_test.py`: 430-check Playwright suite (about 264 s, AI aborted on purpose) in 20 blocks: full DKA loop, anaphylaxis wrong-route versus correct-path, Heart Lab, 390 and 360 px layout metrics, a real offline block (service worker in control, network cut, room, labs, lounge, diagnostics, OSCE, exams, planner and case library all load offline, including an offline cold start to a deep link), Labs, Lounge, Diagnostics, OSCE, Assessment Centre, Study Planner, Case Library, bug sweep regressions, keyboard focus and ARIA, touch targets and reduced motion, first-load weight with lazy routes, day mode with the animated lab canvases, the concept map (26 nodes, 19 prerequisite lines, mastery colours from the real model, resource links, keyboard access, day mode, and the 390 and 320 px list layout), and the daily ward round (home banner, lobby, five calls with stability changes and feedback, result, exact share text, review, saved record and logged events, reload, two-day streak, day mode, same round on a fresh profile, and 390 and 320 px layouts).
  - `TMPDIR=/tmp python3 scripts/ui_test.py --live-ai`: 432/432 checks in 301.6 s against the real NVIDIA NIM proxy, including every live patient, tutor, debrief, viva and Heart Lab explainer reply.
  - `scripts/heart_check.mjs`: no Heart Lab challenge is pre-solved or solved by one action; 16 slider-extreme states stay physiologically plausible.
  - `scripts/ai_core_test.mjs`: gateway validation, language rules, prompt grounding, viva grading and output normalisation, retry after an upstream error, and timeout budget.
  - `scripts/core_test.mjs`: 141 checks on the concept graph, v2 store and migration, SRS, mastery, recommender, lab helpers, diagnostic grading, OSCE matching and scoring, assessment grading, planner cards, case library and the bug-sweep regressions.
  - `scripts/ward_check.mjs`: 46 checks on the daily ward round core: date keys, round numbers, theme rotation, a full year of daily rounds drawn from the real question bank, stability and outcome bands, streaks, share text and countdown.
  - `scripts/labs_check.mjs`: 185 checks on Respiratory and Renal lab physics, guided checks, challenges and mastery answers.
  - `scripts/lounge_check.mjs`: 128 checks on lesson structure, checks, glossary and pathway.
  - `scripts/content_check.mjs`: 40 questions, 15 diagnostics, 6 OSCE stations validated with sources and review metadata.
  - `scripts/check_assets.mjs`: the offline cache list matches every module the app loads (109 cached entries, 46 app modules).
- Installable PWA with icons, install button, offline pill, and a versioned service worker cache.

## Impact

- Who it is for: Ethiopian medical and health-science students who study from notes on a phone with limited data.
- What it gives them: unlimited safe repetitions of emergency scenarios, physiology labs they can change, sourced lessons, diagnostic and OSCE practice, exam practice, and a personal study plan, offline, with immediate scored feedback and an explanation of the mechanism behind each change.
- What it costs them: free, no account, no app store, no data bundle. The first visit loads only the shell, the home page and two self-hosted fonts (13 resources, about 116 KB compressed on the wire); every other view loads on demand and is cached for offline use. After that, every feature except live AI runs on the device.
- How it scales: the room, scoring, body view, lab contract, learning core and AI gateway are shared. A new lab or case needs content and a physiology model, not new infrastructure. Next cases: severe malaria, meningitis, postpartum haemorrhage.
- Evidence: the app has not been tested with students yet. The next step after submission is a 10-minute session with five students and one clinical teacher, and one change from their feedback.

## Current limits

- Two patient cases and three working labs. Three further labs (Endocrine, Neuron, Haematology) are in development and labelled as such.
- All learning content is draft and has not been reviewed by a clinician. The Amharic medical wording has not been checked by a clinician either.
- The interface is in English. Amharic covers AI answers and the inside-the-body captions.
- The AI needs a network connection and a free-tier NVIDIA NIM key. Replies can take several seconds and occasionally fail; the app then shows a labelled scripted fallback.
- No accounts and no cloud sync. Progress, scores, plans and reviews are stored in the browser on one device.
- The simulations are simplified teaching models, not clinical tools, and have not been validated against learning outcomes.
- Mastery thresholds and recommendation weights are documented defaults and have not been validated in a student study.
- The viva grade is practice feedback from an AI plus keyword checks, not a real examination result. OSCE percentages are formative feedback against a published rubric, not an examiner's judgement.

## Demo path for judges (3 minutes)

1. Home page: "Start with Aster", then "Enter the patient room".
2. Ask one suggested question. Switch the top bar to አማርኛ and ask again to show an Amharic reply, then switch back. "Look inside the body": tap an organ, read its metric chip, close.
3. Treat: place IV access, then try "Sodium bicarbonate" too early. The consequence card appears. Press "Rewind and try again". Give saline bolus, maintenance fluids, insulin, and potassium. Press "Let 30 min pass". Show the "Why the numbers moved" panel and press "Why?".
4. Advance to STABILIZED. "Lock in decision", choose DKA, show the score, the debrief, and answer the viva. "Go inside the body": step through the mechanism and answer a quiz question.
5. Assessment Centre: start a 10-question practice paper, answer one wrong on purpose and show the per-option explanation and confidence rating. Finish and show the report with topics to revisit.
6. Study Planner: open it from the report. Show the recommendation with its reason and "Why this ranks here", the review queue containing the missed question, run one review card, then show mastery by concept with the level filters.
7. Optional: Lab Library (Respiratory Lab shunt experiment), Learning Lounge lesson, Diagnostic Studio ABG exercise, OSCE station, Case Library sources panel. Go offline and reload to show the platform still runs with scripted replies.

Submission note: the app was audited by three independent review passes (core logic, live browser edge cases, accessibility/PWA/performance/copy), 24 verified defects were fixed with regression tests, and three polish rounds followed: clarity and keyboard focus, focus visibility and touch targets, then lazy-loaded routes and service worker caching. A front-end design renovation closed the work: self-hosted Space Grotesk and Manrope, a floating glass navigation island, double-bezel glass panels, a deep-ink palette with refined spacing, and all suites green afterwards. Full details in `docs/TESTING.md`.

## Status

Built on December 27, 2026, for the AIGEN Hackathon 2026. Educational simulation only. Not medical advice.
