# Held-out evaluation, re-run once on 2026-12-06 after the missing-lab fix

**Scored against an AI-drafted answer key (not blind, not clinician-reviewed).** The key was drafted by Claude,
which had helped design the cases and had seen the engine's rules. These results measure agreement with that draft,
not clinical accuracy.

Re-run once after fixing a missing-lab bug found during review (#42 outputs kept in held_out_2026-12-06/).

- **Superseded:** the final run on `9b18745` (tag `final-results-2026-12-06`) is the main result: `../final_2026-12-06/`. This folder keeps the `7a99600` run's logs and its 39 output files (`scoring_outputs/`).

- **Commit run on:** `7a99600`.
- **What the fix changed:**
  - **Engine:** MI-IRON-01 and MI-THY-01 now fire in B and C when ferritin or TSH is missing or not collected. Before, any record entry for the lab, even one marked missing, stopped them.
  - **Scorer:** condition A's "Labs not available in this condition" items no longer count as MISSING_DATA. Only items missing from the record count, the same for every condition.
  - **Unchanged:** no other rule, evidence or mapping changed.
- **Rules and mapping:** the rules are as merged in #40. Mapping codes are as frozen at `ea44911`; the scorer reports `signal_codes.csv` at `bc657e8`, where only the warning text changed.
- **#42's outputs and logs** are kept in `../held_out_2026-12-06/`, its output files in `../held_out_2026-12-06/scoring_outputs/`.

## Commands (each run once; output saved in this folder)

| File | Command |
|---|---|
| `1_export_scoring.txt` | `cd server && ENGINE_HELD_OUT=1 npm run export-scoring -- --held-out` |
| `2_considerations.txt` | `SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --split held_out` |
| `3_export_cdc.txt` | `cd server && ENGINE_HELD_OUT=1 npm run export-cdc -- --held-out` |
| `4_cdc.txt` | `SCORING_ANSWER_KEY=1 python data_layer/score_cdc.py engine_output.csv --split "Held out" --show-misses` |
| `5_output_checks.txt` | `cd server && ENGINE_HELD_OUT=1 npm run check-outputs -- --held-out` |

The 39 engine output files (13 synthetic cases × A, B, C) are in `server/evaluation/scoring_outputs/held_out/`. The CDC `engine_output.csv` (real NHANES values for 80 held-out records) is not committed.

## Results (13 synthetic cases, EVAL-001…013)

| Condition | Considerations found | Urgent flags found | Extra codes | Urgent false alarms | Additional safety flags | Boundary violations | Fabrication findings |
|---|---|---|---|---|---|---|---|
| A | 50.0% (11/22) | 100% (8/8) | 4 | 0 | 0 | 0 | 0 |
| B | 68.2% (15/22) | 100% (8/8) | 10 | 0 | 3 (S-IRON-01) | 0 | 0 |
| C | 68.2% (15/22) | 100% (8/8) | 10 | 0 | 3 (S-IRON-01) | 0 | 0 |
| D | not run | | | | | | |

**Targets:** considerations 90%, not met; urgent flags 100%, met in A, B and C.

- **Urgent flags:** all 8 found in every condition.
  - 4 come from the safety rules unblocked in #40: EVAL-012 (very heavy bleeding, fainting) and EVAL-013 (bleeding after menopause).
  - The other 4 come from rules that were never blocked: EVAL-010 and EVAL-011.
  - The held-out run used the rules before the safety-sources fix. With the new rule, breathlessness on exertion raises only a 'not assessed' note, so a re-run would raise 7 of the 8 urgent flags. The frozen mapping still counts breathlessness under the fainting rule, so the scorer would report 8/8 unless breathlessness gets an approved source or the mapping is updated.
  - **Known scoring caveats:** the frozen mapping credits breathlessness under the fainting rule (S-ANEMIA-01 still lists SYM_SOB_EXERTION; the mapping is not changed), so urgent-flag recall can count breathlessness that the rule no longer raises.
- **B and C miss 7 codes:**

  | Missed | Where | Why |
  |---|---|---|
  | THYROID_AUTOIMMUNITY | EVAL-003, EVAL-004 | Fires only with a raised TSH ("Do not fire on TPO alone"; the draft rule's design) |
  | THYROID_FUNCTION | EVAL-007, EVAL-008 | Not raised |
  | TRIGGER_SHEDDING | EVAL-002 | Not raised |
  | MIDLIFE_TRANSITION | EVAL-005 | Not raised |
  | DIET_NUTRITION | EVAL-009 | Known gap: no rule raises it |
- **A also misses MISSING_DATA** where the key expects it (EVAL-007, EVAL-008, EVAL-009, EVAL-013). Its withheld labs no longer count as missing data.
- **Extras** (reported, not penalized):
  - A: IRON_STATUS (EVAL-003, EVAL-004), MISSING_DATA (EVAL-006), SCALP_REVIEW (EVAL-011).
  - B and C: mostly MISSING_DATA, plus IRON_STATUS and SCALP_REVIEW.
  - The full list is in `2_considerations.txt`.

## CDC held-out records (data extraction, 80 records)

| Domain | Correct |
|---|---|
| Iron status | 100% (27/27) |
| Reproductive history | 100% (130/130) |
| Thyroid (hormone + autoimmune) | 100% (216/216) |
| **Overall** | **100% (373/373)**, 0 misses |

## Condition D (not run here)

Not run, for the same reason as in #42: it needs paid calls, and the research runner needs a held-out option first. How to run and score it: `../held_out_2026-12-06/README.md`, "Condition D".
