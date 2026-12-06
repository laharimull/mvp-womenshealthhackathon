# data_layer

Standardized patient records for the hair/scalp engine: 18 synthetic cases and 100 real NHANES
(CDC) participants, in one JSON structure. Everything here is generated from `inputs/` by
`build.py`; do not hand-edit the generated folders, change the inputs or the rules and rebuild.

```bash
python data_layer/build.py                              # rebuild records/, bundles/, the generated answer_key/ files
python -m unittest discover -s data_layer/tests -v      # run the tests
SCORING_ANSWER_KEY=1 python data_layer/score_cdc.py engine_output.csv        # score engine output on CDC records
SCORING_ANSWER_KEY=1 python data_layer/score_cdc.py engine_output.csv --split Development   # dev rows only
python data_layer/intake/build_questionnaire.py         # regenerate intake/questionnaire.json
python data_layer/intake/answers_to_record.py data_layer/intake/examples/SAN-005_answers.json   # answers -> record
```

Python 3.10+ and pandas only.

## What each folder holds

| Path | Contents |
|---|---|
| `records/development/` | 25 records the engine may be built and tuned on: 5 synthetic (SAN-001…005) + 20 CDC |
| `records/held_out/` | 93 records kept for evaluation: 13 synthetic (EVAL-001…013) + 80 CDC. Do not tune on these. |
| `bundles/condition_A/{development,held_out}/` | 18 synthetic cases, **patient + patient_reported only** (no labs, reproductive history or timeline), with concepts of those types only |
| `bundles/condition_BCD/{development,held_out}/` | 18 synthetic cases, full record (same JSON as `records/`, including `data_completeness`) |
| `answer_key/synthetic_answer_key.csv` | Per synthetic case: the design intent, urgent flag, NHANES source people and selection criteria, moved **out** of the records. Its empty `expected_considerations` and `expected_urgent_flags` columns are not used: clinicians fill `fill_sheet` instead. |
| `answer_key/fill_sheet.csv`, `fill_sheet.xlsx`, `README.md` | **The blind answer key** for the synthetic cases (filled by a team member; not clinician-reviewed), made once by `make_fill_sheet.py` from the condition B-D bundles, with empty `expected_considerations`, `expected_urgent_flags`, `reviewer`, `notes`. Fill instructions are in `answer_key/README.md`. `build.py` never deletes these. |
| `answer_key/cdc_gold_standard.csv` | 470 rows, one per expected value per CDC record: `record_id, split, domain, field, expected_value, expected_unit, expected_status` |
| `concepts/concepts.csv`, `concepts/case_concepts.csv` | Concept dictionary and the concepts of each synthetic case (see Concepts below) |
| `standardization_rules.csv` | Every unit conversion, NHANES code decoding and field mapping, each with the codebook sentence it comes from |
| `standardize.py` | Applies the rules (conversions, decoding, statuses) |
| `build.py` | Builds everything above from `inputs/` |
| `score_cdc.py` | Scores engine output against the CDC gold standard |
| `score_considerations.py` | Scores conditions A-D on the synthetic cases against the fill sheet (`SCORING_ANSWER_KEY=1`): % expected considerations and urgent flags found, extras, per case; reads `server/evaluation/scoring_outputs/` (`cd server && npm run export-scoring`) |
| `make_fill_sheet.py` | Makes the answer-key fill sheet (never overwrites one without `--force`) |
| `evaluation/consideration_codes.csv` | The 10 consideration codes the answer key and the scorer use |
| `completeness.py` | Builds the `data_completeness` summary (shared by `build.py` and the intake converter) |
| `intake/` | Intake questionnaire, its generator, the answers-to-record converter and an example (see Intake below) |
| `evidence/paper_summaries.csv` | 1-minute plain-language summary of each cited paper for the clinician brief's literature briefing: `evidence_id, summary_text, status (draft\|verified), verified_by`. One row per `evidence.csv` row; rows from the same paper share one summary. Written only from the paper's full text (in our own words, no claim not in the paper); `summary_text` stays empty when the full text couldn't be opened. All are `draft` until a clinician sets `verified` and `verified_by`. |
| `evidence/paper_summaries_v0.1.1.csv` | The same, for the proposed evidence database `evidence_db/v0.1.1/mvp/evidence_mvp.csv` (not yet used by the engine). Its evidence IDs are its own: v0.1.1 reuses some IDs for **different papers** (e.g. EV-THY-03), so summaries are matched across the two files by paper (DOI, else PMID, else link), never by ID. |
| `evidence/sync_summaries.py` | Keeps both summary files in step with their databases: adds a draft row for each new evidence row, fills an empty row with the same paper's summary from either file (as a draft, because its closing "cited for" sentence was written for the other row's claims), never changes a row that has a summary, removes rows no longer in the database, lists papers still without a summary. `--check` only reports. `cd server && npm run save-outputs` runs it first. New papers are drafted with `cd server && npm run draft-summaries [-- --source v0.1.1]` (see `app/README.md`). |
| `tests/test_data_layer.py`, `tests/test_intake.py`, `tests/test_paper_summaries.py` | Tests (structure, leaks, CDC values, conversions, scorer, concepts, intake, completeness, paper summaries: ids, ≤ 180 words, status, same-paper rows identical, no dose or drug wording) |

## Who uses what

The roles below are placeholders: add each teammate's name in the last column.

| Role | Uses | Must not open |
|---|---|---|
| Engine builder (AI) | `records/development/`, `bundles/*/development/` | `answer_key/`, anything in `held_out/` while tuning |
| Evaluation run | `bundles/condition_A/held_out/` and `bundles/condition_BCD/held_out/` as engine input; `records/held_out/` CDC records | `answer_key/` (until scoring) |
| Answer-key writers (team) | `answer_key/synthetic_answer_key.csv` (fill `expected_considerations`, `expected_urgent_flags`) and the matching `condition_BCD` bundle | — |
| Scoring | `answer_key/cdc_gold_standard.csv` + `score_cdc.py`; `synthetic_answer_key.csv` | — |
| Data prep (this folder) | `inputs/`, `standardization_rules.csv`, `build.py` | — |

## Real CDC data vs synthetic

* **CDC records (`CDC-001`…`CDC-100`) are real NHANES participants**, women aged 25–60, unchanged except
  for decoding and unit standardization. Each belongs to one domain (thyroid, iron or reproductive
  history) and only has values for that domain. `patient_reported` is empty, `life_stage` is null
  (not in the data and not inferred) and `timeline` is empty. Survey weights are not carried over.
* **Synthetic records (`SAN-*`, `EVAL-*`) are made-up cases.** The age, life stage and patient-reported text
  were written for the case. The **lab and reproductive values are real NHANES results** from
  age-matched women; `provenance` gives the NHANES cycle and SEQN for each. The 6-month `timeline`
  (development cases only) is a synthetic trajectory except its final lab rows, which repeat the
  case's NHANES lab values (`source` says which).
* Reference ranges are NHANES percentiles for women 25–60 from `nhanes_reference_ranges_women25_60.csv`.

## Record structure

```jsonc
{
  "record_id": "SAN-005", "record_type": "synthetic" | "cdc",
  "split": "Development" | "Evaluation" | "Held out",
  "patient": {"age": 47, "age_band": "45-54", "life_stage": "...", "pregnancy_status": null},
  "patient_reported": {"hair_concern", "duration", "symptoms": [..], "history": [..],
                       "prior_care", "referral_status"},          // {} for CDC
  "reproductive": {                                                // each field:
    "period_past_12mo": {"value": "Yes", "code": 1, "status": "present"},   // code = NHANES code (CDC only)
    "reason_no_regular_period", "age_at_last_period", "ever_used_female_hormones", "hysterectomy"
  },
  "biological": [ {"test": "TSH", "value": 4.62, "unit": "mIU/L", "unit_reported": "mIU/L",
                   "status": "present", "loinc": null,
                   "reference": {"age_band", "p2.5", "median", "p97.5", "n", "source"} | null} ],
  "timeline": [ {"month", "date", "category", "measure", "value", "unit", "unit_reported", "status", "source"} ],
  "concepts": ["STAGE_IRREGULAR", "HAIR_DIFFUSE_SHED", "DUR_3_TO_6MO", "SYM_FATIGUE", "...", "LAB_TSH", "REPRO_PERIOD_12MO"],
  "data_completeness": {"iron": [{"item": "Ferritin", "status": "present", "line": null}],
                        "thyroid": [...], "autoimmune_thyroid": [...], "reproductive": [...]},
  "provenance": {"record": "...", "patient": {...}, "patient_reported": {...},
                 "reproductive": {...}, "biological": {"TSH": {...}}, "timeline": {...}}
}
```

Provenance entries are `{"source": "NHANES" | "synthetic" | "synthetic trajectory", "nhanes_cycle", "seqn", "files"}`,
or `null` where there is no value.

Labs: synthetic records always list TSH, Free T4, TPO antibodies, Tg antibodies, Ferritin. CDC thyroid
records list TSH, Free T4, Free T3, Total T3, Total T4, Thyroglobulin, TPO antibodies, Tg antibodies;
CDC iron records list Ferritin; CDC reproductive records have no labs.

### Statuses

| Status | Meaning |
|---|---|
| `present` | Value recorded (and, for labs, in a known unit) |
| `missing` | Value should exist but is blank (for CDC: listed in the `missing_values` column) |
| `unit_unclear` | Lab value kept as reported, but the unit is ambiguous, so `unit` is null and **no conversion is applied** |
| `not_applicable` | Question skipped because it did not apply (CDC: `not_applicable_skipped` column; synthetic: reason/age of last period when the person had a period in the past 12 months). Never counted as missing. |
| `not_collected` | Reproductive fields on a CDC thyroid or iron record: that questionnaire is not part of the record |

## Concepts

`concepts/concepts.csv` is a dictionary of 72 concepts (hair patterns, duration, symptoms, history, life stage,
care, labs, reproductive fields) that gives every patient-reported term and structured field a stable ID, so the
engine and the evidence base can refer to the same thing. `match_terms` lists the wording each concept is
matched from; `case_concepts.csv` lists the concepts of each synthetic case. The original 61 rows are unchanged;
11 rows were added for the intake questionnaire (`note` = "added for intake").

* Every record has `concepts`, a list of concept IDs only. Synthetic: the case's IDs from `case_concepts.csv`,
  plus a `DUR_` ID for the duration (under 3 months, 3 to under 6, 6 to 12, over 12; "6 months" is 6 to 12)
  and a `REPRO_` ID per reproductive field with status `present`. CDC: a `LAB_` ID per lab with status
  `present` and a `REPRO_` ID per reproductive field with status `present` (Free T3, Total T3, Total T4 and
  Thyroglobulin have no concept).
* `condition_A` bundles keep only hair_pattern, duration, symptom, history, life_stage and care concepts (no `LAB_` or
  `REPRO_`); `condition_BCD` bundles keep all.
* `evidence_ids` is empty for every concept: **the evidence team fills it in**.
* `red_flag_candidate` values are **drafts, not reviewed by a clinician** (see `needs_clinician_review`).
  These columns, and `domain_draft`, stay in `concepts.csv` and are never copied into records or bundles.

## Data completeness

Every record (and every `condition_BCD` bundle) has `data_completeness`: for each domain (`iron`, `thyroid`,
`autoimmune_thyroid`, `reproductive`), each expected item with its status (`present`, `missing`,
`unit_unclear`, `not_applicable`, `not_collected`) and a plain-language `line` for missing or unclear items,
e.g. "No ferritin result on file" or "Free thyroxine unit unclear; confirm with the lab report". Lines never
state or imply a value and contain no digits (lab names are spelled out: "free thyroxine", not "Free T4").
On CDC records, domains outside the participant's domain are `not_collected`. **`condition_A` bundles do not
include it**, since it would reveal which lab results exist.

## Intake

`intake/questionnaire.json` is the patient intake questionnaire (draft v0.2), generated by
`intake/build_questionnaire.py`: edit the generator, not the JSON. Each question has `question_id`,
`section` (about, hair, symptoms, cycle, history, care, labs, red_flags), `text`, `answer_type` (single_choice,
multi_choice, yes_no, number, free_text), `options` (each with `label`, `concept_id` and the `record_text`
written into the record), `maps_to` (the record field it fills) and `required` (counts toward the app's
completion ring). Optional flags: `allow_other` ("Other" with a free-text box; every choice question except
the cycle ones), `none_option` (an answer that clears the others), `severity` and `rank_top` (symptoms).

* **Hair:** pattern (select all that apply), an optional "in your own words" box that replaces the option
  text in the record, and duration as a number plus unit; the `DUR_` concept is derived from it.
* **Symptoms:** a checklist of every symptom concept in `concepts.csv` plus "Other"; each selected symptom
  can get Mild / Moderate / Severe, and the top 3 can be ranked.
* **Cycle:** life stage, then the five NHANES questions with wording copied from the RHQ_J codebook
  (`source` names the variable). Reason and age at last period are skipped (`not_applicable`) unless the
  answer to the period question is "No". No "Other" here: the answers follow the codebook.
* **History and care:** one question per concept group (diet, supplements, known thyroid disease, known
  anemia, family history, recent illness, hormone therapy, hysterectomy, medication, provider visit, blood
  tests, lab results, scalp exam, referral).
* **Labs:** ferritin, TSH, free T4, TPO and Tg antibodies, typed in by the patient: value, a unit from
  `standardization_rules.csv` or "Not sure", and an optional date. Nothing is read from an attached file.
* **Red flags: DRAFT, not reviewed by a clinician.** One yes/no question per concept with
  `red_flag_candidate = Yes`. "Yes" adds the concept ID only.
* **Follow-ups** (`follow_ups`): optional guiding questions shown when an answer triggers them
  (`trigger: {question_id, any_of}`), at most 2 per section, none for red flags. Plain language, no
  diagnosis or advice.

`intake/answers_to_record.py` converts an answers file into a record with the same structure as `records/`.
The file is `{"record_id", "answers": {question_id: answer}}` plus optional `other` (text for "Other"),
`severity`, `rank`, `follow_ups`, `labs` (`{test: {value, unit, date}}` or null) and `lab_files` (names of the
lab report files she saved in the app); see
`answer_format` in the questionnaire. The record has `record_type` "intake", concepts in the same order as
built records, and `data_completeness`. "Other" text is recorded as written, never as a concept.
Labs go through the same standardization as built records: a known unit is converted (`present`),
"Not sure" gives `unit_unclear`, and a lab not entered is `missing`. `LAB_` concepts follow the CDC rule
(`present` only). Intake records also carry `patient_reported.symptom_details` (`[{symptom, severity, rank}]`)
and `patient_reported.follow_ups` (`[{follow_up_id, question, answer, unit}]`), and `provenance.lab_files`.
Unknown questions, unknown options, answers to skipped questions and untriggered follow-ups are rejected.
Earlier results go in `lab_history` (`[{test, value, unit, date}]`, date required) and become `timeline` rows
with `month` counted from her earliest dated result, so the engine's trend rules can use them. A lab or earlier
result the app imported from her health record carries `"source": "health_record"`, which `provenance` records.
`intake/examples/demo_health_record_fhir.json` is a **synthetic** FHIR R4 lab bundle (tagged HTEST), shaped
like what a patient-access API such as Epic MyChart returns; `demo_health_record_answers.json` is the `labs` and
`lab_history` the app produces from it.
`intake/examples/SAN-005_answers.json` reproduces SAN-005, labs included: its patient, patient-reported and
reproductive fields, lab values and data completeness match `records/development/SAN-005.json` (Free T4 is
entered with "Not sure", so it is `unit_unclear` as in the record and has no `LAB_` concept).

`concepts/synonyms.csv` (`term, concept_id, note`) lists everyday wording ("always cold", "passed out",
"exhausted") for the cross-check's keyword fallback, alongside `match_terms` in `concepts.csv`.

## Standardization rules

All in `standardization_rules.csv`; the tests check every quoted sentence appears in the codebook.

| Analyte | Standard unit | Conversion | Codebook |
|---|---|---|---|
| TSH | mIU/L | µIU/mL × 1.0 | THYROD_G |
| Free T4 | ng/dL | pmol/L ÷ 12.9 (e.g. 7.74 pmol/L → 0.60 ng/dL) | THYROD_G |
| Ferritin | ng/mL | µg/L × 1.00 | FERTIN_L |
| Thyroglobulin | ng/mL | µg/L × 1.0 | THYROD_G |
| Total T3 | ng/dL | nmol/L ÷ 0.0154 | THYROD_G |
| TPO / Tg antibodies, Free T3, Total T4 | IU/mL, IU/mL, pg/mL, µg/dL | no conversion needed | THYROD_G |

* A unit reported as "unclear …" keeps its value with `unit: null, status: unit_unclear`
  (SAN-005 Free T4, EVAL-009 ferritin, one SAN-005 timeline row). Any unit without a rule raises an error.
* NHANES codes are decoded to words (RHQ031/RHQ540/RHD280: 1 Yes, 2 No, 7 Refused, 9 Don't know;
  RHD043: 1 Pregnancy, 2 Breast feeding, 3 Hysterectomy, 7 Menopause/Change of life, 9 Other, 77 Refused, 99 Don't know;
  RHQ060: age in years, with 19 = "19 years or under", 60 = "60 years or older", 777 Refused, 999 Don't know).
  Decoded words follow the codebook. Note: synthetic records write the same answer as "Menopause", CDC records as
  "Menopause/Change of life"; treat both as the same answer.

## LOINC codes (all null: not verified)

LOINC codes are only filled in when confirmed on loinc.org. loinc.org could not be reached from the
build environment (requests were refused), and the NHANES codebooks do not list LOINC codes, so
**every `loinc` is null**. These need a verified code, added to the `loinc` column of
`standardization_rules.csv` (then rebuild and update `test_loinc_codes_are_null_until_verified`):

| Test | NHANES variable | Unit |
|---|---|---|
| TSH | LBXTSH1 | mIU/L |
| Free T4 | LBXT4F | ng/dL |
| TPO antibodies | LBXTPO | IU/mL |
| Tg antibodies | LBXATG | IU/mL |
| Ferritin | LBXFER | ng/mL |
| Free T3 | LBXT3F | pg/mL |
| Total T3 | LBXTT3 | ng/dL |
| Total T4 | LBXTT4 | µg/dL |
| Thyroglobulin | LBXTGN | ng/mL |

## Loading a record (Python)

```python
import json
from pathlib import Path

rec = json.loads(Path("data_layer/records/development/SAN-005.json").read_text())
labs = {lab["test"]: lab for lab in rec["biological"]}
tsh = labs["TSH"]
print(tsh["value"], tsh["unit"], tsh["status"])          # 4.62 mIU/L present
if tsh["reference"]:
    print("NHANES range:", tsh["reference"]["p2.5"], "-", tsh["reference"]["p97.5"])

# all development records
dev = [json.loads(p.read_text()) for p in Path("data_layer/records/development").glob("*.json")]
```

## Scoring CDC output

Only scoring reads `answer_key/`. `score_cdc.py` refuses to open the gold standard unless `SCORING_ANSWER_KEY=1`
is set; the engine (server) can never read `answer_key/`, and loads `held_out/` records only with the separate
`ENGINE_HELD_OUT=1`. Tests check both, and that `answers_to_record.py` never opens either folder.

The engine writes a CSV with the gold-standard columns (`record_id, field, expected_value,
expected_unit, expected_status`), one row per value it extracted. `field` is the lab test name
(`TSH`, `Free T4`, …) or the reproductive field name (`period_past_12mo`, …). A row is correct when
the status and unit match exactly and the value matches: numbers are rounded to the decimals of
the gold value (`0.84` accepts `0.8372`), text must match exactly. Rows the engine leaves out count as
wrong. Missing and not-applicable values have an empty value and unit.

## Notes and limits

* Ferritin reference for ages 55–60 is `null` (n = 0: NHANES measured ferritin only to age 49).
  Free T3, Total T3, Total T4 and Thyroglobulin have no reference ranges in the inputs (`null`).
* `pregnancy_status` comes from the CDC `RIDEXPRG_label` column (DEMO codebook not in `inputs/`); null for synthetic.
* `cdc_gold_standard.csv` has two extra columns beyond the spec, `split` and `domain`, used for
  `--split` and the per-domain breakdown. Engine output does not need them.
