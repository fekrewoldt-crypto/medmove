# MedMove

Interactive patient cases and a physiology simulator for medical students in Ethiopia. Built for the AIGEN Hackathon 2026.

MedMove puts a student in front of a sick patient. The student talks to the patient, examines them, orders tests, gives treatment, lets time pass, and watches the vitals answer every decision. When the student locks in a diagnosis, the simulator scores the whole encounter: history, tests, treatment, timing, and outcome. Then the student steps inside the body to see how the disease and the cure worked from the inside, with a tutor that reads the live numbers.

## What is inside

**Patient cases**
- **The Thirsty Teen (diabetic ketoacidosis):** Aster Bekele, 15, brought to a Gondar emergency department at dawn after three days of thirst and vomiting, with deep fast breathing and drowsiness. A 30-minute step physiology engine tracks glucose, ketones, pH, bicarbonate, potassium, sodium, fluids, and insulin on board.
- **The Bee Sting (anaphylaxis):** Dawit Mekonnen, 24, a farmer from Addis Zemen stung on the forearm, brought by his brother to a health centre with swelling, wheeze, and falling blood pressure. A 5-minute step engine tracks airway, oxygen, blood pressure, heart rhythm, and adrenaline.
- For each case: chat with the patient, focused exam, lab and test orders, treatments, time controls, and a decision lock.
- Scoring out of 100 covers history uncovered, exam and tests, treatment choices, timing, and final patient status, with a line-by-line breakdown and a patient outcome.
- **Consequence cards:** a dangerous choice (bicarbonate early, undiluted IV adrenaline, too much fluid) explains the harm, shows the before and after numbers, and offers **Rewind and try again** or **Continue with consequences**.
- **Why the numbers moved:** after every time step, a short panel lists the values that changed and why, with a "Why?" button that sends the change to the tutor.
- After scoring: an AI tutor debrief, a one-question **AI viva** on the line where the student lost the most points (0 to 2, key-point checklist, model answer), then a staged "inside the body" walkthrough showing how the disease developed and how each treatment acted, with a short quiz.

**Heart Lab**
- Move four controls: heart rate, contractility, preload, and afterload.
- Give drugs and events: adrenaline, dobutamine, atropine, adenosine, noradrenaline, propranolol, nitroglycerin, IV fluids, blood loss, exercise.
- Live derived numbers: cardiac output, MAP, blood pressure, stroke volume, and SVR.
- Animated ECG and arterial pressure waveform on canvas, plus a beating heart (static frame when the device asks for reduced motion).
- **Predict first:** before giving a drug, the student guesses whether MAP will go up, down, or stay the same. Predictions right and total are tracked.
- Four challenges: bleeding patient, racing heart (SVT), failing heart, septic shock. Each has a correct two-step solution and is not solved by one action or by the obvious distractor.
- The AI tutor explains the current state and the mechanism behind the last change.

**Language and access**
- The top-bar switch sets the language for AI answers: patient role-play, tutor, debrief, viva, and Heart Lab explainer reply in English or Amharic. The patient also answers in Amharic when the student writes in Amharic.
- The interface is in English, with Amharic captions for every step in the inside-the-body walkthrough.
- Installable PWA (Android and desktop Chrome or Edge; on iPhone use Share, then Add to Home Screen). The simulations, exams, labs, body view, and scoring run with no network. AI outages show replies labelled "scripted".
- Phone-first layout: at 390 px and 360 px the headline and both buttons sit above the fold, the room keeps a sticky vitals strip and a button to look inside the body, and Heart Lab shows the heart and key numbers before the controls.
- Keyboard and screen-reader basics: focus outlines, focus-trapped dialogs, Escape to close, live regions for chat and toasts.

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

The AI code lives in `lib/ai-core.js`. It calls NVIDIA NIM chat completions with `qwen/qwen4-35b-a3b`. Each attempt has an 11.5 second timeout inside a 24 second total budget, so a call that hangs still leaves a full second attempt. A timeout, a 429 or a 5xx gets one retry. We tested the other models on our NVIDIA account: the reasoning models spent their whole token budget on hidden reasoning and returned empty text, and the small fast model was weak in Amharic and suggested treatments when asked for the next step. One reliable model plus an honest scripted fallback beat a weak model that answers with confidence. Thinking is switched off on the model (`chat_template_kwargs.enable_thinking = false`): with thinking on, a single tutor reply often took 10 to 18 seconds or ran out of tokens before the answer started, and with it off every mode answers in about 1 to 5 seconds. The tutor's "What should I do next?" intent has a server-side guard that rejects any reply naming a drug, fluid, or dose, so the retry or the labelled scripted nudge takes over. `AI_MODELS` (comma-separated) can override the model list without editing code. Five modes are supported: `patient`, `tutor`, `debrief`, `heart`, and `viva`. Every payload is validated and bounded before it reaches a model. Without a key, or with `AI_DISABLED=1`, the app still works: patient chat, tutor, debrief, viva, and Heart Lab explanations fall back to scripted responses and label themselves as scripted.

Requests pass through `lib/ai-guard.js`: same-origin check, per-IP rate limit (12 requests, refilling one every 6 seconds), a concurrency cap of 2, and a 32 KB body cap.

### Tests

Playwright (Python) is needed for the end-to-end suite. Start the server first.

```
TMPDIR=/tmp python3 scripts/ui_test.py            # under a minute, /api/ai aborted on purpose
TMPDIR=/tmp python3 scripts/ui_test.py --live-ai  # same flow against the real AI proxy, about 80-95 s
node scripts/heart_check.mjs                      # Heart Lab: no single-action solutions, extremes stay plausible
node scripts/ai_core_test.mjs                     # AI gateway: validation, prompts, viva grading, retry, timeout
node scripts/check_assets.mjs                     # offline cache list matches the modules the app loads
```

`scripts/ui_test.py` has 83 checks and exits non-zero on any failed check or console error. It covers the full DKA loop (chip question, exams, tests, body overlay, harm card and rewind, delta panel, stabilisation, decision modal keyboard behaviour, score, viva, quiz), score persistence in a new tab and the empty state on a fresh device, anaphylaxis wrong-route versus correct-path runs, Heart Lab counters and challenges under normal and reduced motion, 390x844 and 360x800 layout metrics, and a real offline block (service worker in control, network cut, room loads, scripted reply, time advances, offline pill appears and hides). Screenshots go to `/tmp/medmove`.

Set `MEDMOVE_URL` to run the same suite against a deployed URL.

## Deploy

The app is a static site plus one serverless function, so Vercel runs it with no configuration. `vercel.json` gives `api/ai.js` 30 seconds.

```
npx vercel
npx vercel env add NVIDIA_API_KEY
npx vercel --prod
```

- Static files (`index.html`, `css/`, `js/`, `icons/`, `sw.js`, `manifest.webmanifest`) are served from the project root.
- `api/ai.js` becomes the `/api/ai` endpoint and reuses `lib/ai-core.js` and `lib/ai-guard.js`.
- Set `NVIDIA_API_KEY` in the Vercel project environment variables. Optional: `AI_MODELS`, `AI_BUDGET_MS`, `AI_MODEL_MS`, `AI_RATE_CAPACITY`, `AI_RATE_REFILL_MS`, `AI_MAX_CONCURRENT`, `ALLOWED_ORIGINS`, `AI_DISABLED`.

On any other static host, the simulations still work. Only the AI endpoint needs a serverless function.

## Project layout

```
index.html            App shell
manifest.webmanifest  PWA manifest
sw.js                 Service worker and offline cache (medmove-v3)
css/styles.css        All styles
js/app.js             Hash router and page shell
js/utils.js           Storage, escaping, toasts, focus trap, icons
js/ai.js              Client call to /api/ai with timeout and failure reasons
js/data/cases.js      Case content, tests, treatments, quiz, scripted fallbacks
js/data/viva.js       Viva questions, key points, model answers, scripted grading
js/sim/dka.js         DKA physiology and scoring (30-min steps)
js/sim/ana.js         Anaphylaxis physiology and scoring (5-min steps)
js/sim/heart.js       Heart Lab model, actions, challenges
js/ui/body.js         Animated SVG body and organ overlays
js/ui/pwa.js          Offline pill and install button
js/views/home.js      Landing page
js/views/intro.js     Case briefing
js/views/room.js      Patient room: chat, exams, tests, treatment, time, tutor
js/views/score.js     Score card, AI debrief, viva, share
js/views/learn.js     Inside-the-body walkthrough and quiz
js/views/heart.js     Heart Lab
js/views/progress.js  Progress page
icons/                PWA icons (192, 512, maskable 512, apple-touch 180)
server.mjs            Local static server and /api/ai proxy
api/ai.js             Vercel serverless function
lib/ai-core.js        Prompts, validation, model calls, fallback models
lib/ai-guard.js       Origin check, rate limit, concurrency, body cap
scripts/ui_test.py    Playwright end-to-end suite
scripts/heart_check.mjs  Heart Lab unit checks
scripts/ai_core_test.mjs AI gateway unit checks
scripts/check_assets.mjs Offline cache consistency check
```

## Why this problem

My classmates and I learn clinical medicine from lecture notes and textbooks. We practise exam questions, but we rarely get to make a treatment decision, watch the patient answer, and see the consequence. MedMove closes that loop on a phone, offline, at no data cost beyond the first load.

The home page states this as a first-person note instead of statistics. An earlier draft cited World Bank and licensing exam figures that we could not link to a public source before submission, so they were removed.

## Current limits

- Two patient cases and one organ lab. The engine is data-driven, but each new case still needs its own physiology and scoring code.
- The interface is in English. Amharic covers AI answers and the inside-the-body captions, and the medical wording has not been checked by a clinician yet.
- The AI needs a network connection and a free-tier NVIDIA NIM key. Replies can take several seconds and occasionally fail; the app then shows a labelled scripted fallback.
- Progress, scores, and predictions are stored in the browser on one device. There are no accounts, no cloud sync, and no teacher dashboard.
- The simulations are simplified teaching models, not clinical tools. They have not been validated against learning outcomes yet, and the app has not been tested with students outside the author.
- The built-in viva grade is practice feedback from an AI plus keyword checks, not a real examination result.

## Medical accuracy

The simulations are simplified teaching models, not clinical tools. The DKA and anaphylaxis engines follow standard adult and paediatric emergency guidance for fluid, insulin, potassium, and adrenaline management. Drug doses are shown for learning context only.

MedMove is an educational simulation. It is not medical advice and must never be used for real patient care.

## Credits

Built by Fikrewold Tadegegn for the AIGEN Hackathon 2026.

- AI: NVIDIA NIM, model `qwen/qwen4-35b-a3b`
- Interface: plain JavaScript modules, hand-built SVG, and canvas. No frameworks, no build step, no external fonts or trackers.
