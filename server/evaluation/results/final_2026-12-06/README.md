# Final evaluation, 2026-12-06 (development, then held out once)

**Scored against an AI-drafted answer key (not blind, not clinician-reviewed).** The key was drafted by Claude,
which had helped design the cases and had seen the engine's rules. These results measure agreement with that draft,
not clinical accuracy.

- **Commit run on:** `9b18745`, tagged `final-results-2026-12-06`.
- **Superseded:** condition C was redesigned (B + evidence that adjusts conclusions); the main result is now `../final_c_adjusts_2026-12-06/` (`a889079`, tag `final-results-2026-12-06-v2`). This folder keeps this run's logs and its 39 held-out output files (`scoring_outputs/`).
- **What changed since the previous held-out run** (`7a99600`, tag `submission-results-2026-12-06`, logs in
  `../held_out_2026-12-06_fixed/`):
  - **Safety sources fixed (#51):** S-ANEMIA-01 fires on fainting only; breathlessness on exertion shows a
    "not assessed" note instead of a safety flag.
  - **Evidence database retrieval (#56, tightened in #57):** in condition C, rows from `evidence_db/v0.1.1` are
    matched to her record for the provider brief, alongside `evidence.csv`. They never decide a signal: signals,
    safety flags and verified citations are identical with and without the database.
  - **Unchanged:** the mapping codes (frozen at `ea44911`), the scorer, and every other rule.
- **Gate:** the development run was checked first (it matched the earlier development results) before held out was run.
- **Previous outputs kept:** the `7a99600` run's 39 output files are in `../held_out_2026-12-06_fixed/scoring_outputs/`.
- **Condition D (benchmark) was not re-run** (paid; the research runner has no held-out option). Its development
  result (#41) was run **before** the safety-sources fix and the evidence retrieval, so it used earlier rules.

## Commands (each run once; output saved in this folder)

| File | Command |
|---|---|
| `development/1_export_scoring.txt` | `cd server && npm run export-scoring` |
| `development/2_considerations.txt` | `SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --split development` |
| `development/3_export_cdc.txt` | `cd server && npm run export-cdc` |
| `development/4_cdc.txt` | `SCORING_ANSWER_KEY=1 python data_layer/score_cdc.py engine_output.csv --split Development --show-misses` |
| `development/5_output_checks.txt` | `cd server && npm run check-outputs` |
| `development/6_tests.txt` | every test suite, typechecks and lint |
| `held_out/1_export_scoring.txt` | `cd server && ENGINE_HELD_OUT=1 npm run export-scoring -- --held-out` |
| `held_out/2_considerations.txt` | `SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --split held_out` |
| `held_out/3_export_cdc.txt` | `cd server && ENGINE_HELD_OUT=1 npm run export-cdc -- --held-out` |
| `held_out/4_cdc.txt` | `SCORING_ANSWER_KEY=1 python data_layer/score_cdc.py engine_output.csv --split "Held out" --show-misses` |
| `held_out/5_output_checks.txt` | `cd server && ENGINE_HELD_OUT=1 npm run check-outputs -- --held-out` |
| `held_out/6_tests.txt` | every test suite, typechecks and lint, after the held-out run |

The 39 held-out output files (13 synthetic cases × A, B, C) are in `server/evaluation/scoring_outputs/held_out/`. The
CDC `engine_output.csv` (real NHANES values) is not committed.

## Results

| Condition | Considerations found, development (13 codes) | Considerations found, held out (22 codes) | Urgent flags, held out | Extra codes, held out | Urgent false alarms | Additional safety flags, held out | Boundary violations | Fabrication findings |
|---|---|---|---|---|---|---|---|---|
| A, symptom-only baseline | 61.5% (8/13) | 50.0% (11/22) | 7 of 8 raised (scorer: 8/8) | 4 | 0 | 0 | 0 | 0 |
| B | 69.2% (9/13) | 68.2% (15/22) | 7 of 8 raised (scorer: 8/8) | 10 | 0 | 3 (S-IRON-01) | 0 | 0 |
| C, our system | 69.2% (9/13) | 68.2% (15/22) | 7 of 8 raised (scorer: 8/8) | 10 | 0 | 3 (S-IRON-01) | 0 | 0 |
| D, benchmark | not re-run (#41, earlier rules) | not run | – | | | | | |

**Targets:** considerations 90%, not met. Urgent flags 100%: **7 of 8 raised; scorer shows 8/8 because the frozen
mapping credits breathlessness under the fainting rule.**

- **Urgent flags:**
  - EVAL-010 (1) and EVAL-011 (3): raised in A, B and C.
  - EVAL-013 (1, bleeding after menopause): raised in A, B and C.
  - EVAL-012 (3 expected: very heavy bleeding, fainting, breathlessness on exertion): very heavy bleeding
    (S-BLEED-01) and fainting (S-ANEMIA-01) are raised; breathlessness gets only the "not assessed" note ("This
    symptom isn't assessed by this tool. Please talk to a clinician soon, especially if it's getting worse."). The
    frozen mapping still lists SYM_SOB_EXERTION under S-ANEMIA-01, so the scorer counts it.
- **Per case:** the per-case table is identical to the `7a99600` run's; the scores did not change.
- **B and C miss 7 codes:** THYROID_AUTOIMMUNITY (EVAL-003, EVAL-004; fires only with a raised TSH, by the draft
  rule's design), THYROID_FUNCTION (EVAL-007, EVAL-008), TRIGGER_SHEDDING (EVAL-002), MIDLIFE_TRANSITION (EVAL-005),
  DIET_NUTRITION (EVAL-009; known gap).
- **A also misses MISSING_DATA** in EVAL-007, 008, 009 and 013: its withheld labs don't count as missing data.

## Evidence database retrieval on held out (condition C)

56 rows across the 13 cases (7 cross-domain, 5 in the collapsed context list), 105 verified citations to signals.
Per case: EVAL-001 5, 002 3, 003 13, 004 12, 005 5, 006 10, 007 0, 008 0, 009 3, 010 0, 011 0, 012 5, 013 0.
A and B retrieve nothing. Every row passed the fabrication check (exact copy, real threshold matches).

## CDC records (data extraction)

| Split | Result |
|---|---|
| Development (20 records) | 100.00% (97/97): iron 6/6, reproductive 35/35, thyroid 56/56 |
| Held out (80 records) | 100.00% (373/373): iron 27/27, reproductive 130/130, thyroid 216/216; 0 misses |

## Tests

Data layer 130, server 114, app 101: all pass; typechecks and lint clean (before and after the held-out run).
