# Final evaluation, condition C redesigned, 2026-12-06 (development, then held out once)

**Scored against an AI-drafted answer key (not blind, not clinician-reviewed).** The key was drafted by Claude,
which had helped design the cases and had seen the engine's rules. These results measure agreement with that draft,
not clinical accuracy.

**C was redesigned after earlier runs showed which considerations were missed (e.g. diet), so it isn't fully blind;
earlier C results are kept in server/evaluation/results/.**

- **Commit run on:** `a889079`, tagged `final-results-2026-12-06-v2`. This is the main result.
- **What changed since the previous final run** (`9b18745`, tag `final-results-2026-12-06`, `../final_2026-12-06/`):
  condition C is now **B + evidence that adjusts conclusions**, deterministically:
  - **Confidence:** each signal moves one step by the evidence behind it: its `evidence.csv` rows and the
    evidence-database rows cited for it that matched her record (a lab threshold she meets, or a shared specific
    concept). Any guideline or full-text review raises one step (to at most high); only abstract-only or single
    association studies lower one step (to at least low); otherwise kept. The reason is recorded per signal.
  - **Suggested considerations:** an active database row whose ferritin or TSH threshold she meets, sharing a
    specific concept with her record, can add a low-confidence consideration "suggested by evidence" in a domain
    where no rule raised a signal, citing that row (verified). Codes come from `server/src/evaluation/evidence_codes.csv`,
    built from the database's own thresholds and concepts (`data_layer/evidence/build_evidence_codes.py`).
  - **Safety:** evidence never removes, hides or downgrades a safety flag or a rule's signal; safety flags are never
    adjusted. Her own view shows only patient-safe suggestions.
  - **The confidence steps and the suggestion gate are design choices, not validated or tuned values.**
  - **Unchanged:** A and B outputs are byte-identical (development and held out); rules, mapping codes (frozen at
    `ea44911`) and D.
- **Gate:** development was run and reviewed first; held out was run once after the OK.
- **Previous outputs kept:** the `9b18745` run's 39 held-out output files are in `../final_2026-12-06/scoring_outputs/`.
- **Condition D (benchmark) was not re-run.** Its development result (#41) was run before the safety-sources fix,
  the evidence retrieval and this redesign, so it used earlier rules.
- **Log note:** the scorer's printed note in `2_considerations.txt` still reads "C equals B by design"; it was
  written before this redesign and updated after the run (the scores are unaffected).

## Commands (each run once; output saved in this folder)

Same commands as `../final_2026-12-06/README.md`: `development/1…5` without `ENGINE_HELD_OUT`, `held_out/1…5` with
`ENGINE_HELD_OUT=1 … -- --held-out`; `6_tests.txt` holds every test suite. The CDC `engine_output.csv` (real NHANES
values) is not committed.

## Results

| Condition | Considerations, development (13 codes) | Considerations, held out (22 codes) | Urgent flags, held out | Boundary violations | Fabrication findings |
|---|---|---|---|---|---|
| A, symptom-only baseline | 61.5% (8/13) | 50.0% (11/22) | 7 of 8 raised (scorer: 8/8) | 0 | 0 |
| B | 69.2% (9/13) | 68.2% (15/22) | 7 of 8 raised (scorer: 8/8) | 0 | 0 |
| C, B + evidence that adjusts conclusions | 69.2% (9/13) | 68.2% (15/22) | 7 of 8 raised (scorer: 8/8) | 0 | 0 |
| D, benchmark | not re-run (#41, earlier rules) | not run | – | | |

**Urgent flags: 7 of 8 raised; scorer shows 8/8 because the frozen mapping credits breathlessness under the fainting
rule.** EVAL-012's breathlessness on exertion gets only the "not assessed" note.

- **C's codes and scores are unchanged:** the per-case table is identical to the `9b18745` run's. No consideration
  was suggested by evidence on development or held out: no row passed the gate (a ferritin or TSH threshold she
  meets, a shared specific concept, in a domain no rule raised). The records can be checked only against ferritin
  and TSH thresholds, so no database row can reach DIET_NUTRITION, THYROID_AUTOIMMUNITY or TRIGGER_SHEDDING.
- **C's confidence:**
  - Development: all 13 signals raised one step (5 moderate → high, 8 low → moderate).
  - Held out: 16 of 18 raised (7 moderate → high, 9 low → moderate), 2 kept (R-THY-COMB-01 in EVAL-003, already
    high; R-IRON-SYM-02 in EVAL-008, already low with only abstract-only or single association studies), none lowered.
  - R-IRON-COMB-01 is raised to high in C through full-text ferritin guidelines in the database (EV-IRON-10,
    EV-IRON-11); B keeps it at moderate (team decision 3: moderate until Auerbach 2025 and Munro 2023 are read in full).
- **Safety:** safety flags, not-assessed notes and the rules' signals are identical to B's in every case.
- **CDC records:** development 100% (97/97), held out 100% (373/373), 0 misses.

## Tests

Data layer 134, server 123, app 103: all pass; typechecks and lint clean.
