# MedMove: AIGEN Hackathon 2026 submission

Ready-to-paste text for https://aigenr.vercel.app/submit. Fill in the live URL and the code link before submitting.

## Project name

MedMove

## Tagline (one line)

An offline-first patient simulator and physiology lab: treat a virtual patient, get scored on every decision, then step inside the body and see why it worked.

## Short description (about 50 words)

MedMove puts medical students in front of a sick patient. They question the patient, examine, order tests, give treatment, and watch the vitals answer at each time step. The sim scores every decision, then shows the disease and the cure inside the body. The AI tutor replies in English or Amharic. The core runs offline on a phone.

## Links

- Live app: [add Vercel URL here]
- Demo video: [add link if recorded]
- Code: [add GitHub URL here]

## Full description

Ethiopian medical students learn clinical decision-making from lecture notes. They practise exam questions, but they rarely get to treat a patient, make a mistake, and see the consequence. MedMove is a working prototype that closes that loop on a low-end phone, with or without internet.

**What the student does**

1. Opens a patient case. Two full cases are live: Aster, a 15-year-old girl with new-onset diabetic ketoacidosis in a Gondar emergency department, and Dawit, a 24-year-old farmer with anaphylaxis after a bee sting, brought by his brother to a health centre near Addis Zemen.
2. Talks to the patient. The patient is an AI role-play in English or Amharic. Students uncover key history by asking, or tap suggested questions.
3. Examines and orders tests. Focused exam findings and lab results come from the live simulation state, not from a fixed script. Blood gas, ketones, and potassium change as the patient changes.
4. Treats and experiments. Gives IV fluids, insulin, potassium, dextrose, adrenaline, oxygen, and more. Lets 5 or 30 minutes pass. Watches heart rate, blood pressure, breathing, and consciousness answer. A dangerous choice opens a consequence card with the mechanism, the before and after numbers, and a choice: rewind and try again, or continue with consequences. After each time step a short panel shows why the numbers moved, with a "Why?" button that sends the change to the tutor.
5. Locks in a diagnosis. The sim scores diagnosis, key history, focused exam, investigations, management, safety, and patient outcome out of 100, with a note on every line. An AI tutor writes a personal debrief. Then an AI viva asks one question on the line where the student lost the most points, grades the answer 0 to 2, and shows a key-point checklist and model answer.
6. Steps inside the body. An animated body shows how the disease developed organ by organ and how each treatment acted, with numeric chips per organ, Amharic captions, and a short quiz.

**Heart Lab**

A separate physiology sandbox. Students move heart rate, contractility, preload, and afterload; give adrenaline, dobutamine, atropine, adenosine, noradrenaline, propranolol, nitroglycerin, IV fluids, blood loss, or exercise; and watch the ECG, arterial pressure wave, cardiac output, MAP, stroke volume, and SVR answer. Before giving a drug they predict whether MAP will rise, fall, or stay the same. Four challenges (bleeding patient, racing heart, failing heart, septic shock) each need a two-step fix and are not solved by one action. An AI tutor reads the live numbers and explains the mechanism behind the last change.

## How AI is used (five modes)

- **Patient role-play.** An LLM plays each patient in character from a clinical fact sheet, answers in simple English or Amharic (and switches to Amharic when the student writes in Amharic), and refuses to give treatment advice in character. A server-side guard also strips advice and out-of-character text.
- **State-aware tutor.** The tutor sees the validated simulation state and the previous state, so the server computes the actual before and after numbers. It has separate tasks for explain, vitals, and next-step, and the next-step mode withholds drug and fluid names so it nudges instead of telling.
- **Personal debrief.** After scoring, the AI writes a three-paragraph feedback note grounded in the student's own score breakdown and actions.
- **Heart Lab explainer.** The AI reads live haemodynamics and names the mechanism behind the last change, such as Frank-Starling, beta-1 receptors, or preload versus afterload.
- **Viva examiner.** The AI grades a short written answer against key points, returns a 0 to 2 score with feedback, and the screen shows the key-point checklist and model answer. The student's answer is marked as untrusted text so it cannot rewrite the grading instructions.

The AI runs server-side through a small Node proxy (`lib/ai-core.js`) on NVIDIA NIM with `qwen/qwen4-35b-a3b`, an 11.5 second per-attempt timeout inside a 24 second budget, and one retry after a timeout, a 429 or a 5xx. Model thinking is switched off so replies come back in about 1 to 5 seconds instead of 10 to 18. The tutor's "What should I do next?" intent has a server-side guard that rejects any reply naming a drug, fluid, or dose, so the tutor nudges without giving away the treatment. The API key never reaches the browser. Every payload is validated and bounded. The proxy checks origin, rate-limits each IP, caps concurrency at 2, and rejects bodies over 32 KB. When the network or the AI is down, the app falls back to scripted replies labelled as scripted. The simulations, scoring, and labs are deterministic code, so the core learning loop never depends on the LLM.

## Why it is innovative

- Most medical education apps are question banks. MedMove is a stateful patient simulation: every action changes a physiology model, and the score is computed from the whole path, including order and timing (fluids before insulin, potassium before insulin, adrenaline before antihistamines, IM rather than IV adrenaline).
- Mistakes are the lesson. A consequence card shows the harm, the mechanism, and the before and after numbers, then lets the student rewind and try again or live with the result.
- The "Why the numbers moved" panel turns every time step into an explanation, and the "Why?" button brings the tutor in at the moment of confusion, with the real numbers.
- The AI viva closes the loop from a score to oral recall, on the exact line where the student lost points.
- The inside-the-body view links the disease mechanism to the treatment the student actually gave, organ by organ.
- Built for the Ethiopian context: Amharic AI answers and walkthrough captions, patients from Gondar and Addis Zemen, a phone-first layout, and an offline PWA. The simulations run on the device and the model runs on the server, so the phone only exchanges small text.

## Execution

- Working prototype, no build step, no framework. Plain ES modules, SVG, and canvas. About 85 KB gzipped on first load, with no external fonts, libraries, or trackers.
- Two deterministic physiology engines with tested outcomes. DKA resolves only when ketones, glucose, potassium, hydration, and complications are all in range. Anaphylaxis resolves after two stable steps. Wrong sequences produce real complications: hypoglycaemia, hypokalaemia, cerebral oedema, arrhythmia, cardiac arrest. An undiluted 1 mg IV adrenaline push caps the anaphylaxis score at 49 and changes the outcome text.
- Automated tests, all passing on December 27, 2026:
  - `scripts/ui_test.py`: 83-check Playwright suite (about 80 s, AI aborted on purpose) covering the full DKA loop, harm card and rewind, delta panel, decision modal keyboard behaviour, score persistence in a new tab and empty state on a fresh device, anaphylaxis wrong-route versus correct-path runs, Heart Lab counters and challenges, reduced motion, 390 and 360 px layout metrics, and a real offline block (service worker in control, network cut, room loads, scripted reply, time advances, offline pill appears and hides).
  - `scripts/heart_check.mjs`: no Heart Lab challenge is pre-solved or solved by one action; 16 slider-extreme states stay physiologically plausible.
  - `scripts/ai_core_test.mjs`: gateway validation, language rules, prompt grounding, viva grading and output normalisation, retry after an upstream error, and timeout budget.
  - `scripts/check_assets.mjs`: the offline cache list matches every module the app loads.
- Installable PWA with icons, install button, offline pill, and a versioned service worker cache.

## Impact

- Who it is for: Ethiopian medical and health-science students who study from notes on a phone with limited data.
- What it gives them: unlimited safe repetitions of emergency scenarios, offline, with immediate scored feedback and an explanation of the mechanism behind each change.
- What it costs them: free, no account, no app store, no data bundle. First load is about 85 KB; after that the simulations run on the device.
- How it scales: the room, scoring, body view, and AI gateway are shared. A new case needs content and a physiology model, not new infrastructure. Next cases: severe malaria, meningitis, postpartum haemorrhage.
- Evidence: the app has not been tested with students yet. The next step after submission is a 10-minute session with five students and one clinical teacher, and one change from their feedback.

## Current limits

- Two patient cases and one organ lab.
- The interface is in English. Amharic covers AI answers and the inside-the-body captions; the medical wording has not been checked by a clinician yet.
- The AI needs a network connection and a free-tier NVIDIA NIM key. Replies can take several seconds and occasionally fail; the app then shows a labelled scripted fallback.
- No accounts and no cloud sync. Progress, scores, and predictions are stored in the browser on one device.
- The simulations are simplified teaching models, not clinical tools, and have not been validated against learning outcomes.
- The viva grade is practice feedback from an AI plus keyword checks, not a real examination result.

## Demo path for judges (3 minutes)

1. Home page: "Start with Aster", then "Enter the patient room".
2. Ask one suggested question. Switch the top bar to አማርኛ and ask again to show an Amharic reply, then switch back.
3. "Look inside the body": tap an organ, read its metric chip, close.
4. Treat: place IV access, then try "Sodium bicarbonate" too early. The consequence card appears. Press "Rewind and try again".
5. Give saline bolus, maintenance fluids, insulin, and potassium. Press "Let 30 min pass". Show the "Why the numbers moved" panel and press "Why?" to bring the tutor in with the real numbers.
6. Advance three steps, add Dextrose 5%, advance until STABILIZED. "Lock in decision", choose DKA, show the score, the debrief, and answer the viva.
7. "Go inside the body": step through the mechanism and answer a quiz question.
8. Heart Lab: open "Racing heart (SVT)", answer the predict-first question, give adenosine and fluids, show the challenge turn Solved, then press "Explain this state".
9. Optional: open Progress, or go offline and reload to show the simulations still run and replies are labelled scripted.

## Status

Built on December 27, 2026, for the AIGEN Hackathon 2026. Educational simulation only. Not medical advice.
