# MedMove Content Package Specification (v1)

Audience: an author or an AI content agent producing JSON content for MedMove. Hand the whole of this file to the author. The package is content only: JSON files. It must not contain HTML, CSS, JavaScript, storage code, routes or UI. MedMove's own code reads these files.

Date: 2026-12-27. Schema id: `medmove.content/1`.

---

## 1. What to produce

Three optional packages, in priority order. Produce whichever set is asked for; each must be complete on its own.

| Package | Folder | Minimum for a first delivery | Feeds |
|---|---|---|---|
| Question bank | `content/questions/` | 40 items | Assessment Centre, planner reviews |
| Diagnostic exercises | `content/diagnostics/` | 15 items | Diagnostic Interpretation Studio |
| OSCE stations | `content/osce/` | 6 stations | OSCE and Clinical Skills Studio |

File layout (one folder per package, each file holds several items):

```
content/
  manifest.json
  questions/    resp.json, renal.json, cardio.json, endocrine.json, neuro.json, heme.json, immune-clinical.json
  diagnostics/  abg.json, ecg.json, cbc.json, electrolytes.json, urinalysis.json
  osce/         history.json, examination.json, communication.json
```

`manifest.json`:

```json
{
  "schema": "medmove.content/1",
  "version": "2026.12.27.1",
  "generatedAt": "2026-12-27",
  "packages": {
    "questions": { "files": ["questions/resp.json"], "items": 40 },
    "diagnostics": { "files": ["diagnostics/abg.json"], "items": 15 },
    "osce": { "files": ["osce/history.json"], "items": 6 }
  }
}
```

Every content file uses this envelope:

```json
{ "schema": "medmove.content/1", "kind": "questions", "version": "2026.12.27.1", "items": [ ... ] }
```

`kind` is one of `questions`, `diagnostics`, `osce`.

---

## 2. Shared rules (apply to every item in every package)

### 2.1 Identifiers and vocabulary

- Item ids are lowercase and unique across the whole package: `q.<topic>.<nnn>`, `dx.<modality>.<nnn>`, `osce.<type>.<nnn>` (for example `q.acidbase.001`, `dx.abg.003`, `osce.history.002`). `.nnn` is a three-digit number.
- `system` must be one of: `cardio`, `resp`, `renal`, `endocrine`, `neuro`, `heme`, `immune`.
- `subject` must be one of: `anatomy`, `physiology`, `biochemistry`, `pathology`, `pharmacology`, `microbiology`, `immunology`, `clinical`, `diagnostics`, `skills`.
- `concepts` is a non-empty array (1 to 4) of concept ids from this exact list (copy them, do not invent new ones):

```
frank_starling, preload_afterload, cardiac_output, shock, ecg_basics,
pulmonary_ventilation, alveolar_ventilation, airway_resistance, lung_compliance,
gas_exchange, oxygen_transport, acid_base_balance,
glomerular_filtration, adh_water_balance, aldosterone_sodium, potassium_homeostasis,
glucose_homeostasis, insulin_signalling, negative_feedback,
action_potential, synaptic_transmission, reflex_arc,
hemoglobin_oxygen, anemia_patterns, hemostasis, anaphylaxis
```

- `objectives` is an optional array of short snake_case outcome tags (for example `va_calculation`, `im_adrenaline_first_line`, `ecg_interval_reading`). Keep a small shared set per topic; do not invent a new tag for every item.
- `difficulty` is an integer: `1` foundation, `2` intermediate, `3` advanced.
- `tags` is an optional array of 1 to 5 short lowercase keywords.

### 2.2 References (`refs`)

Every item carries `refs`: an array of **at least one** reference object. Prefer sources that are open, authoritative and verifiable.

```json
{ "org": "World Health Organization", "title": "Pocket book of hospital care for children", "year": 2013, "edition": "2nd ed.", "url": "https://www.who.int/publications/i/item/978-92-4-154837-3", "note": "Used for the dehydration assessment wording." }
```

Rules:
- `org`, `title` and `year` are required; `edition`, `url` and `note` are optional.
- Never invent a URL, an edition, a chapter, a page number or a year. If you are not sure an edition or URL is real, omit the optional field.
- Preferred sources: WHO guidance and publications, Ethiopian Federal Ministry of Health standard treatment guidelines (only if you can cite the exact edition and year), NICE, GINA, GOLD, KDIGO, Surviving Sepsis Campaign, ADA Standards of Care, and established textbooks named by author and edition. Do not copy text from any source; write everything in your own words.
- Do not cite a source for something it does not support.

### 2.3 Review metadata (`review`)

Every item carries:

```json
{ "status": "draft", "reviewer": null, "date": null, "notes": "Educational draft. Not clinically reviewed." }
```

- `status` is `draft` or `awaiting_review` unless a named clinician has actually reviewed the item, in which case `clinically_reviewed` plus the real `reviewer` and `date` (ISO `YYYY-MM-DD`).
- Never set `clinically_reviewed` yourself. Never put a made-up name in `reviewer`.

### 2.4 Wording and safety

- Original phrasing only. Do not copy or lightly rewrite questions from question banks, textbooks or exam papers.
- All patients are fictional. Do not use real patient data or real names of public figures.
- Educational framing only. No advice for a real patient. No dosing instructions for real care beyond standard curriculum facts (for example "adrenaline 0.5 mg IM" as a taught fact, never "give the reader..."). No controlled or dangerous synthesis information.
- Units: put the unit in the field name (`paCO2_mmHg`, `sodium_mmolL`, `glucose_mg_dL`) and repeat it in display text.
- No placeholders: the strings `TODO`, `TBD`, `lorem`, `example.com`, `...` (as a whole field), `[insert` are rejected by the validator.
- Plain text only in text fields: **no HTML tags, no Markdown** (`**bold**`, `#`, backticks). Line breaks are `\n` only where explicitly allowed.

### 2.5 Internal consistency

- ABG items must satisfy the Henderson–Hasselbalch check: `pH` within ±0.05 of `6.1 + log10(HCO3 / (0.03 x PaCO2))`. If you intend a mixed disorder, keep the numbers consistent and say so in the explanation.
- CBC items: `MCV ≈ Hct x 10 / RBC` (±1 fL), `MCH ≈ Hb x 10 / RBC` (±0.5 pg), `MCHC ≈ Hb x 100 / Hct` (±0.5 g/dL), and the white-cell differential percentages sum to 100 (±0.5).
- Calculation items: state the formula and the units in the explanation and make the arithmetic exact to the stated tolerance.

---

## 3. Package A: Question bank (`kind: "questions"`)

### 3.1 Item schema

```json
{
  "id": "q.acidbase.001",
  "type": "single_best_answer",
  "system": "renal",
  "subject": "physiology",
  "topic": "acid_base_balance",
  "concepts": ["acid_base_balance"],
  "objectives": ["abg_primary_disorder"],
  "difficulty": 2,
  "estimatedSeconds": 60,
  "vignette": "A 15-year-old girl is brought to the emergency department with three days of vomiting, thirst and deep rapid breathing.",
  "question": "Arterial blood gas: pH 7.12, PaCO2 22 mmHg, HCO3 7 mmol/L. Which is the primary acid-base disorder?",
  "options": [
    { "id": "a", "text": "Metabolic acidosis with respiratory compensation", "explain": "Correct. Low HCO3 with a low PaCO2 that moves in the same direction is the expected respiratory compensation." },
    { "id": "b", "text": "Respiratory acidosis", "explain": "Wrong direction: in respiratory acidosis the PaCO2 is high and the pH is low." },
    { "id": "c", "text": "Respiratory alkalosis", "explain": "In respiratory alkalosis the pH is high. Here the pH is acidotic." },
    { "id": "d", "text": "Metabolic alkalosis", "explain": "Metabolic alkalosis has a high HCO3 and a high pH, the opposite of these values." }
  ],
  "answer": "a",
  "explanation": {
    "correct": "The pH is low, so the primary problem is acidosis. The HCO3 is very low, which makes it metabolic. The low PaCO2 is the lungs compensating by blowing off CO2.",
    "concept": "Acid-base disorders are read from pH first, then from whichever of PaCO2 and HCO3 explains the pH, and finally from whether the other value is compensating.",
    "misconception": "A low PaCO2 does not make the disorder respiratory. It is the expected compensation for a metabolic acidosis."
  },
  "hints": ["Decide first whether the pH is acidotic or alkalotic."],
  "related": { "lessons": ["renal-gfr"], "labs": ["lab:resp"], "cases": ["case:dka"], "diagnostics": ["dx.abg.001"] },
  "refs": [{ "org": "World Health Organization", "title": "Pocket book of hospital care for children", "year": 2013, "edition": "2nd ed." }],
  "review": { "status": "draft", "reviewer": null, "date": null, "notes": "Educational draft. Not clinically reviewed." },
  "tags": ["abg", "compensation"]
}
```

### 3.2 Supported `type` values

| type | fields | rules |
|---|---|---|
| `single_best_answer` | `options` (4 or 5), `answer` = one option id | Exactly one correct option; every option needs `explain`: the correct option says why it is right, each distractor says why it is wrong |
| `multiple_select` | `options` (4 to 6), `answer` = array of 2 or more option ids | State the number of correct answers in the question text ("Select two") |
| `calculation` | `answer` = `{ "value": number, "unit": "string", "tolerance": number }`, optional `options` omitted | Tolerance is the accepted absolute difference; include the formula in `explanation.correct` |
| `short_answer` | `answer` = `{ "accepted": ["text", "text"] }` (lowercase, trimmed, up to 6 variants) | Use only where a short word or number is unambiguous; no free-text essays |

Rules for options: option `id` values are `a` to `f`; option text has no "all of the above" or "none of the above"; at least one distractor must reflect a common real misconception; the correct answer is not always option `a` across a file (vary the position).

`topic` is a short snake_case string describing the sub-topic (for example `acid_base_balance`, `parkinson_pathophysiology`, `anaphylaxis_management`). It may repeat a concept id or be narrower.

### 3.3 Composition targets (40-item package)

- At least one item per concept in the list in section 2.1.
- At least 25 `single_best_answer`, at least 6 `calculation`, at least 3 `multiple_select`, the rest any type.
- At least 10 clinical vignettes (realistic short stems with values).
- At least 8 items at difficulty 3, at least 18 at difficulty 2, the rest difficulty 1.
- `related` may be empty arrays, but when referencing a lesson, lab, case or diagnostic id, use only these ids:
  - lessons: `resp-alveolar-ventilation`, `resp-gas-exchange`, `renal-nephron`, `renal-gfr`, `endo-glucose-homeostasis`, `neuro-action-potential`, `cardiac-output-basics`
  - labs: `lab:heart`, `lab:resp`, `lab:renal`, `lab:endocrine`, `lab:neuro`, `lab:heme`
  - cases: `case:dka`, `case:ana`

---

## 4. Package B: Diagnostic exercises (`kind: "diagnostics"`)

### 4.1 Item schema

```json
{
  "id": "dx.abg.001",
  "modality": "abg",
  "title": "Deep breathing after three days of vomiting",
  "system": "renal",
  "subject": "diagnostics",
  "concepts": ["acid_base_balance", "alveolar_ventilation"],
  "objectives": ["abg_primary_disorder", "abg_compensation"],
  "difficulty": 2,
  "brief": "Aster, a 15-year-old girl, is drowsy after three days of vomiting, thirst and weight loss. She is breathing deeply and rapidly. She is on room air.",
  "data": {
    "ph": 7.12, "paCO2_mmHg": 22, "hco3_mmolL": 7, "paO2_mmHg": 96, "saO2_percent": 97,
    "fio2": 0.21, "lactate_mmolL": 1.1, "sodium_mmolL": 131, "chloride_mmolL": 96, "potassium_mmolL": 5.2, "glucose_mg_dL": 486
  },
  "steps": [
    { "id": "s1", "prompt": "Which values are abnormal for an arterial sample on room air?", "kind": "multi_select",
      "options": [
        { "id": "ph", "text": "pH 7.12", "explain": "Low: acidotic (normal 7.35 to 7.45)." },
        { "id": "pco2", "text": "PaCO2 22 mmHg", "explain": "Low (normal 35 to 45 mmHg)." },
        { "id": "hco3", "text": "HCO3 7 mmol/L", "explain": "Very low (normal 22 to 26 mmol/L)." },
        { "id": "pao2", "text": "PaO2 96 mmHg", "explain": "Normal on room air." },
        { "id": "k", "text": "Potassium 5.2 mmol/L", "explain": "At the upper limit of normal; not the main abnormality here." }
      ],
      "answer": ["ph", "pco2", "hco3"] },
    { "id": "s2", "prompt": "What is the primary acid-base disorder?", "kind": "single_select",
      "options": [
        { "id": "a", "text": "Metabolic acidosis", "explain": "Correct: the low pH is explained by the low HCO3." },
        { "id": "b", "text": "Respiratory acidosis", "explain": "The PaCO2 is low, not high." },
        { "id": "c", "text": "Respiratory alkalosis", "explain": "The pH is acidotic, not alkalotic." },
        { "id": "d", "text": "Metabolic alkalosis", "explain": "The HCO3 is low, not high." }
      ],
      "answer": "a" },
    { "id": "s3", "prompt": "Is the PaCO2 22 mmHg expected, or does it suggest a second disorder?", "kind": "single_select",
      "options": [
        { "id": "a", "text": "Expected respiratory compensation", "explain": "Correct: a low PaCO2 is the normal lung response to metabolic acidosis." },
        { "id": "b", "text": "A second, respiratory alkalosis", "explain": "Compensation is not labelled a second disorder unless it overshoots the expected range." },
        { "id": "c", "text": "It suggests hypoventilation", "explain": "Hypoventilation raises PaCO2." }
      ],
      "answer": "a" }
  ],
  "interpretation": {
    "summary": "Metabolic acidosis with appropriate respiratory compensation (anion gap not shown here).",
    "pattern": "Low pH, low HCO3, low PaCO2",
    "nextStep": "Calculate the anion gap and look for a cause of ketoacidosis, lactate or renal loss of bicarbonate."
  },
  "refs": [{ "org": "World Health Organization", "title": "Pocket book of hospital care for children", "year": 2013, "edition": "2nd ed." }],
  "review": { "status": "draft", "reviewer": null, "date": null, "notes": "Educational draft. Not clinically reviewed." },
  "tags": ["abg", "compensation"]
}
```

### 4.2 Step rules

- 3 to 5 steps per exercise, ordered from observation to interpretation: (1) which values are abnormal, (2) describe the pattern, (3) primary problem or mechanism, (4) compensation or mixed disorder, (5) next step or connection to the clinical case. Not every modality needs all five.
- Step `kind` is only one of `multi_select`, `single_select`, `numeric`. No free-text grading.
- `numeric` step: `"answer": { "value": number, "unit": "string", "tolerance": number }`.
- Every option carries `explain`. Options describe findings and reasoning, never just "True/False".
- `interpretation` is revealed after the last step. It must not introduce new data that was not in `data`.

### 4.3 `data` schema per modality

Use exactly these field names; omit fields you do not need, never rename them.

**`abg`** (arterial blood gas, `fio2` as a fraction 0.21 to 1.0):
`ph`, `paCO2_mmHg`, `hco3_mmolL`, `paO2_mmHg`, `saO2_percent`, `fio2`, optional `baseExcess_mmolL`, `lactate_mmolL`, `sodium_mmolL`, `chloride_mmolL`, `potassium_mmolL`, `glucose_mg_dL`, `albumin_gdL`, `hemoglobin_gdL`, `note`.

**`ecg`** (v1 is a described tracing, not an image):
`rate_bpm`, `rhythm_description` (what the eyes see, never the diagnosis; for example "irregularly irregular narrow-complex rhythm, no visible P waves before the QRS"), `pr_ms` (nullable), `qrs_ms`, `qt_ms`, `axis_deg` (nullable), `p_waves` (`present`, `absent`, `sawtooth`, `flutter`), `rhythm_regularity` (`regular`, `irregular`, `regularly irregular`, `irregularly irregular`), `st_segments` (short description), `t_waves` (short description), `leads_affected` (array of lead names), optional `note`.
Never include an image or a fabricated picture file. Do not put the diagnosis in `data`.

**`cbc`**:
`hemoglobin_gdL`, `hematocrit_percent`, `rbc_million_per_uL`, `wbc_10e9_L`, `platelets_10e9_L`, `mcv_fL`, `mch_pg`, `mchc_gdL`, `rdw_percent`, `differential_pct`: `{ neutrophils, lymphocytes, monocytes, eosinophils, basophils }`, optional `reticulocyte_percent`, `note`.
The five differential percentages sum to 100. Indices must match the formulas in section 2.5. Use reference ranges in the `explain` text only as "typical adult range; ranges vary by laboratory" and cite the source.

**`electrolytes`** (urea and electrolyte panel):
`sodium_mmolL`, `potassium_mmolL`, `chloride_mmolL`, `bicarbonate_mmolL`, `urea_mmolL`, `creatinine_umolL`, optional `glucose_mg_dL`, `calcium_mmolL`, `anionGap_mmolL`, `osmolality_mOsmKg`, `note`.
If `anionGap_mmolL` is given it must equal `sodium + potassium − chloride − bicarbonate` (±2).

**`urinalysis`**:
`appearance`, `protein` (`negative`, `trace`, `1+`, `2+`, `3+`, `4+`), `glucose`, `ketones`, `blood`, `leukocyte_esterase` (`negative`, `positive`), `nitrites` (`negative`, `positive`), `specific_gravity`, `ph`, `microscopy`: `{ rbc_per_hpf, wbc_per_hpf, casts, crystals, bacteria }` (arrays of short lowercase strings; empty arrays allowed), optional `note`.

### 4.4 Composition targets (15-item package)

ABG 5 (at least one each of: metabolic acidosis, respiratory acidosis, metabolic alkalosis, respiratory alkalosis, a mixed disorder), ECG 3 (for example SVT, complete heart block, atrial fibrillation, or another high-yield rhythm with a described tracing), CBC 3 (microcytic, normocytic, macrocytic patterns), electrolytes 2 (for example hyperkalaemia, hyponatraemia), urinalysis 2 (for example diabetic ketoacidosis, urinary tract infection). Difficulty spread: at least 5 at difficulty 3.

---

## 5. Package C: OSCE stations (`kind: "osce"`)

### 5.1 Station schema

```json
{
  "id": "osce.history.001",
  "type": "history_taking",
  "title": "Focused history: a young woman with thirst and vomiting",
  "system": "endocrine",
  "subject": "skills",
  "concepts": ["glucose_homeostasis", "insulin_signalling"],
  "objectives": ["focused_history", "introduction_and_rapport"],
  "difficulty": 2,
  "minutes": 8,
  "instructions": "You are a final-year medical student in the emergency department. Take a focused history from Aster Bekele, a 15-year-old girl brought in by her mother. You will not examine her today. After 8 minutes, summarise your findings to the examiner.",
  "patientContext": "Aster Bekele, 15, grade 9 student from Gondar, brought in by her mother early in the morning. She is sleepy and tired but answers in short sentences.",
  "openingLine": "Hello doctor... I feel very tired and thirsty.",
  "learningObjectives": [
    "Introduces self and asks the patient and mother what they are most worried about",
    "Covers onset, duration and progression of thirst, urination, weight loss and vomiting",
    "Asks about breathing, drowsiness, abdominal pain and recent oral intake",
    "Asks about past medical history, medicines, allergies and family history of diabetes",
    "Closes by checking understanding and asking if there is anything else the patient wants to say"
  ],
  "patientFacts": [
    { "id": "p1", "topic": "thirst", "fact": "I have been very thirsty for 3 days. I drink water all the time, even at night.", "triggers": ["thirst", "thirsty", "drink", "water", "how long"], "critical": true },
    { "id": "p2", "topic": "urination", "fact": "I urinate a lot. I get up at night to pass urine.", "triggers": ["urine", "urinate", "urination", "pee", "toilet", "night"], "critical": true },
    { "id": "p3", "topic": "vomiting", "fact": "I vomited everything for 2 days. I cannot keep food down.", "triggers": ["vomit", "sick", "throw up", "food"], "critical": true },
    { "id": "p4", "topic": "weight", "fact": "My clothes are loose. I think I lost weight.", "triggers": ["weight", "clothes", "thin"], "critical": false },
    { "id": "p5", "topic": "breathing", "fact": "My breathing is deep and fast and I cannot control it.", "triggers": ["breath", "breathing", "fast", "deep"], "critical": true },
    { "id": "p6", "topic": "drowsiness", "fact": "Last night I was very sleepy. My mother had to wake me up.", "triggers": ["sleepy", "drowsy", "confused", "awake", "conscious"], "critical": false },
    { "id": "p7", "topic": "family", "fact": "Nobody in my family has diabetes that I know of.", "triggers": ["family", "mother", "father", "siblings", "inherited"], "critical": false }
  ],
  "requiredTasks": [
    { "id": "t1", "text": "Introduce yourself and confirm the patient's name and age", "weight": 1 },
    { "id": "t2", "text": "Explore the main complaint with open questions before focused questions", "weight": 2 },
    { "id": "t3", "text": "Summarise the history back to the patient at the end", "weight": 1 }
  ],
  "checklist": [
    { "id": "c1", "domain": "comm", "item": "Washes hands or states that they would, then introduces self and role", "weight": 1, "critical": false, "auto": "manual" },
    { "id": "c2", "domain": "comm", "item": "Asks the patient and mother what worries them most", "weight": 1, "critical": false, "auto": "manual" },
    { "id": "c3", "domain": "history", "item": "Asks about onset and duration of thirst", "weight": 2, "critical": true, "auto": "fact", "factIds": ["p1"] },
    { "id": "c4", "domain": "history", "item": "Asks about frequency and amount of urination", "weight": 2, "critical": true, "auto": "fact", "factIds": ["p2"] },
    { "id": "c5", "domain": "history", "item": "Asks about vomiting and oral intake", "weight": 2, "critical": true, "auto": "fact", "factIds": ["p3"] },
    { "id": "c6", "domain": "history", "item": "Asks about weight loss", "weight": 1, "critical": false, "auto": "fact", "factIds": ["p4"] },
    { "id": "c7", "domain": "history", "item": "Asks about breathing", "weight": 2, "critical": true, "auto": "fact", "factIds": ["p5"] },
    { "id": "c8", "domain": "history", "item": "Asks about sleepiness or altered consciousness", "weight": 1, "critical": false, "auto": "fact", "factIds": ["p6"] },
    { "id": "c9", "domain": "history", "item": "Asks about family history of diabetes", "weight": 1, "critical": false, "auto": "fact", "factIds": ["p7"] },
    { "id": "c10", "domain": "organisation", "item": "Closes the interview and summarises the history", "weight": 1, "critical": false, "auto": "manual" }
  ],
  "criticalErrors": [
    { "id": "e1", "text": "Tells the patient a diagnosis before finishing the history", "penalty": 2 }
  ],
  "rubric": {
    "globalRating": [
      { "score": 1, "label": "Needs development", "descriptor": "Disorganised. Misses critical areas and rarely uses open questions." },
      { "score": 2, "label": "Approaching", "descriptor": "Covers some areas but misses important history or interrupts." },
      { "score": 3, "label": "Competent", "descriptor": "Organised history, covers critical areas, clear communication." },
      { "score": 4, "label": "Strong", "descriptor": "Efficient, empathetic, covers all key areas and closes clearly." }
    ],
    "passPercent": 70
  },
  "modelApproach": [
    "Introduce yourself, confirm identity, wash hands, ask what worries the family most.",
    "Open question: 'Tell me what has been happening.'",
    "Clarify onset, duration and progression of thirst, urination, weight loss and vomiting.",
    "Ask about breathing, drowsiness, abdominal pain and ability to keep fluids down.",
    "Past medical, medication, allergy and family history.",
    "Summarise back, check understanding, ask if anything else.",
    "Present the summary: likely new-onset diabetes with diabetic ketoacidosis; state that glucose and ketones should be checked and a doctor informed."
  ],
  "feedback": {
    "history": "Cover the key positives and danger signs first, then fill gaps.",
    "comm": "Open questions first, one at a time, and reflect what the patient says.",
    "organisation": "A fixed opening and closing saves time under pressure."
  },
  "refs": [{ "org": "World Health Organization", "title": "Pocket book of hospital care for children", "year": 2013, "edition": "2nd ed." }],
  "review": { "status": "draft", "reviewer": null, "date": null, "notes": "Educational draft. Patient and facts are fictional. Not clinically reviewed." },
  "tags": ["history", "dka"]
}
```

### 5.2 Station rules

- `type` is `history_taking`, `examination` or `communication`. `subject` is `skills`.
- `minutes`: integer 5 to 10.
- `instructions`: what the candidate is asked to do; do not reveal the diagnosis.
- `patientFacts`: the only source of clinical information the simulated patient may give. 5 to 14 facts. Each fact:
  - `triggers`: 2 to 8 lowercase words or short phrases that a student's typed question would contain; the app matches questions by these keywords. No trigger may be equal to, or a substring of, a trigger of another fact, and no trigger may be a common word such as "you", "the" or "have" (the app matches the first fact whose trigger appears in the question).
  - `fact`: one or two short sentences in the patient's voice, plain text. Never includes the diagnosis or a treatment plan.
  - `critical`: whether missing this fact is a serious omission.
- `requiredTasks`: 2 to 5 station-level tasks with positive integer `weight` (1 to 3).
- `checklist`: 8 to 16 observable items. Each item has `id`, `domain` (`history`, `examination`, `comm`, `organisation`, `safety`, `explanation`), `item` (an observable behaviour, written in third person without "should"), `weight` (1 to 3), `critical` (boolean) and `auto`:
  - `"fact"` with `factIds` (array of fact ids): the app marks it done automatically when the student asks about one of those facts;
  - `"manual"`: the student ticks it after performing the behaviour.
- `criticalErrors`: 0 to 3 items; each with `text` and integer `penalty` (1 to 3).
- `rubric.globalRating`: exactly four levels scored 1 to 4 with `label` and `descriptor`; `passPercent` integer 60 to 80.
- `modelApproach`: 5 to 8 ordered steps, written as actions, including how to close the station.
- `feedback.byDomain`: short advice per domain used.

### 5.3 Composition targets (6-station package)

Two `history_taking` (for example a breathless child, chest pain, fever), two `examination` (for example cardiovascular, respiratory, abdominal or neurological examination: the patient findings go in `patientFacts` and the checklist covers inspection, palpation, percussion, auscultation steps and technique), two `communication` (for example explaining a diagnosis, obtaining consent for a procedure, or breaking bad news). Vary systems. All patients fictional and Ethiopian-context appropriate.

---

## 6. Acceptance checklist (the package is rejected if any line fails)

1. Every file parses as JSON and carries the envelope with `schema: "medmove.content/1"`, correct `kind`, and a `version`.
2. `manifest.json` lists every file and the item count matches.
3. All ids match the patterns and are unique within their package.
4. `system`, `subject`, `concepts`, `difficulty` follow section 2.1 exactly; every concept id exists in the list.
5. Every item has `refs` with at least one complete reference (`org`, `title`, `year`), and no invented URLs or editions.
6. Every item has `review` with `status` `draft` (or `awaiting_review`), `reviewer: null`, `date: null` unless genuinely reviewed.
7. No HTML, no Markdown, no placeholders (`TODO`, `TBD`, `lorem`, `example.com`, `[insert`).
8. Questions: each `single_best_answer` has 4 or 5 options, exactly one valid `answer` id, and every option has `explain` text; `multiple_select` has at least 2 correct ids; `calculation` has numeric `value`, `unit` and positive `tolerance`; `short_answer` has a non-empty `accepted` list.
9. Diagnostics: `data` uses only the field names in section 4.3; ABG satisfies the Henderson–Hasselbalch check; CBC indices and differential follow section 2.5; each exercise has 3 to 5 steps with valid `kind`, valid `answer` ids, and an `explain` on every option.
10. OSCE: ids unique per station; `patientFacts` triggers are lowercase, non-empty, and no trigger is equal to or a substring of another fact's trigger; every checklist `auto: "fact"` item references existing fact ids; weights are positive integers; `rubric.globalRating` has exactly four levels 1 to 4; no fact contains the diagnosis or a treatment plan.
11. Minimum counts: 40 questions, 15 diagnostics, 6 stations (if all three packages are requested).
12. Every file is UTF-8, two-space indented JSON, no trailing commas, no comments.

Deliver the files in one zip named `medmove-content-<kind>-<version>.zip` with the `content/` folder at its root, plus a short `README.md` listing item counts by file and any item you are unsure about. Do not edit anything in the MedMove application itself.
