# MedMove content package

Schema: `medmove.content/1`
Version: `2026.12.27.1`
Generated: 2026-12-27

This archive contains content-only JSON for MedMove. It does not include application code, UI, storage logic, routes, or executable scripts.

## Package A — Question bank (40 items)

| File | Items |
|---|---:|
| `content/questions/resp.json` | 6 |
| `content/questions/renal.json` | 6 |
| `content/questions/cardio.json` | 5 |
| `content/questions/endocrine.json` | 5 |
| `content/questions/neuro.json` | 5 |
| `content/questions/heme.json` | 5 |
| `content/questions/immune-clinical.json` | 8 |
| **Total** | **40** |

Question mix: 26 single-best-answer, 6 calculation, 5 multiple-select, 3 short-answer. Difficulty: 7 foundation, 23 intermediate, 10 advanced. All 26 permitted concept identifiers are represented.

## Package B — Diagnostic exercises (15 items)

| File | Items |
|---|---:|
| `content/diagnostics/abg.json` | 5 |
| `content/diagnostics/ecg.json` | 3 |
| `content/diagnostics/cbc.json` | 3 |
| `content/diagnostics/electrolytes.json` | 2 |
| `content/diagnostics/urinalysis.json` | 2 |
| **Total** | **15** |

ABG pH values were checked against the Henderson–Hasselbalch equation. CBC indices and differential totals were checked arithmetically. Electrolyte anion gaps were checked against the specified formula.

## Package C — OSCE stations (6 items)

| File | Items |
|---|---:|
| `content/osce/history.json` | 2 |
| `content/osce/examination.json` | 2 |
| `content/osce/communication.json` | 2 |
| **Total** | **6** |

All stations use fictional patients and structured fact-trigger and checklist data.

## Review and limitations

Every item has `review.status: "draft"`, `reviewer: null`, and `date: null`. No item is represented as clinician-reviewed.

The clinical content is educational draft material. It requires review by appropriately qualified clinicians and educators before publication or use in formal teaching. Specific areas to check include locally appropriate laboratory reference intervals, acid–base compensation conventions, ECG descriptions and interpretation, clinical prioritization, adolescent consent/confidentiality, and the suitability of OSCE keyword triggers for natural student phrasing and Amharic use.

Diagnostic records are described cases and numerical exercises, not real patient results or validated diagnostic tools. ECG exercises describe tracings in text; no image files are supplied.

The OSCE patient-response triggers are simple keywords. They require integration testing and may need expansion for spelling variants, synonyms, and multilingual interaction.

Items needing focused review: `dx.abg.005` (mixed-disorder and compensation interpretation); `dx.ecg.002` (complete AV block tracing description); `dx.cbc.003` (macrocytosis threshold against the adopting laboratory's interval); `osce.history.002` (sensitive pregnancy-related history wording and privacy); and `osce.examination.002` (abdominal examination findings and sequence). These are not the only items requiring review; every item remains draft.

## Reference approach

Each item contains at least one reference with organization, title, and year. URLs are included only where a verifiable source URL was available. Content is written in original wording; references support the educational concepts and are not endorsements of these draft items.

## Integration note

The package follows the field names and identifiers in the supplied `PACKAGE_SPEC.md`. It is content only. The MedMove application must load the JSON, connect permitted related IDs, and implement grading, display, storage, and interaction separately.

The supplied specification defines Packages A (questions), B (diagnostics), and C (OSCE). It does not define content schemas for additional Phase 2-to-end features such as Educator Studio or Campus; no speculative formats for those features are included here.
