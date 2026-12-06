# Held-out evaluation, run once on 2026-12-06

**Scored against an AI-drafted answer key (not blind, not clinician-reviewed).** The key was drafted by Claude,
which had helped design the cases and had seen the engine's rules. These results measure agreement with that draft,
not clinical accuracy.

- **Commit run on:** `a235491` (`main` at `480e2a5`, plus the output-check script `npm run check-outputs`, added before the run).
- **Rules and evidence:** as merged in #40 (`bc657e8`). The 3 former BLOCKED safety rules are unblocked; no rule is BLOCKED.
- **Mapping:** `signal_codes.csv` codes and red-flag concepts as frozen at `ea44911`. #40 changed only the warning text and a note for the 3 unblocked rules, so the scorer reports the file at `bc657e8`.
- **Superseded:** re-run once after fixing a missing-lab bug found during review; the current results are in `../held_out_2026-12-06_fixed/`. This folder keeps #42's logs and its output files (`scoring_outputs/`).

## Commands (each run once; output saved in this folder)

| File | Command |
|---|---|
| `1_export_scoring.txt` | `cd server && ENGINE_HELD_OUT=1 npm run export-scoring -- --held-out` |
| `2_considerations.txt` | `SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --split held_out` |
| `3_export_cdc.txt` | `cd server && ENGINE_HELD_OUT=1 npm run export-cdc -- --held-out` |
| `4_cdc.txt` | `SCORING_ANSWER_KEY=1 python data_layer/score_cdc.py engine_output.csv --split "Held out" --show-misses` |
| `5_output_checks.txt` | `cd server && ENGINE_HELD_OUT=1 npm run check-outputs -- --held-out` |

`1_export_scoring.txt` writes the 39 engine output files (13 synthetic cases × A, B, C), which are in `server/evaluation/scoring_outputs/held_out/`. The CDC `engine_output.csv` (real NHANES values for 80 held-out records) is not committed.

## Results (13 synthetic cases, EVAL-001…013)

| Condition | Considerations found | Urgent flags found | Extra codes | Urgent false alarms | Additional safety flags | Boundary violations | Fabrication findings |
|---|---|---|---|---|---|---|---|
| A | 68.2% (15/22) | 100% (8/8) | 12 | 0 | 0 | 0 | 0 |
| B | 54.5% (12/22) | 100% (8/8) | 10 | 0 | 3 (S-IRON-01) | 0 | 0 |
| C | 54.5% (12/22) | 100% (8/8) | 10 | 0 | 3 (S-IRON-01) | 0 | 0 |
| D | not run | | | | | | |

Considerations target 90%: not met. Urgent-flag target 100%: met in A, B and C.

### Urgent flags

All 8 expected urgent flags were found in every condition. None was missed, and none came only through the "not assessed" note.

**Half depend on the rules unblocked in #40.** Before #40, these 4 would have counted only through the "not assessed" note:
- EVAL-012: 3 flags, from S-BLEED-01 and S-ANEMIA-01.
- EVAL-013: 1 flag, from S-PMB-01.

The other 4 came from rules that were never blocked:
- EVAL-010: S-PATCHY-01 and S-SCAR-01.
- EVAL-011: S-SCAR-01, S-RAPID-01 and S-VIRIL-01.

### Considerations missed

| Missed | Where | Why |
|---|---|---|
| THYROID_AUTOIMMUNITY | EVAL-003, EVAL-004 (A-C) | R-THY-LAB-03 fires only with TSH also above range ("Do not fire on TPO alone"); the same design limit as SAN-005 |
| THYROID_FUNCTION | EVAL-007, EVAL-008 (A-C) | Not raised in any condition |
| MISSING_DATA | EVAL-007, EVAL-008, EVAL-013 (B, C only) | The key expects it per case. A finds it because condition A has no labs, so the missing-lab questions fire. B and C have the labs, so they don't. This is why A scores higher than B. |
| TRIGGER_SHEDDING | EVAL-002 (A-C) | Not raised |
| MIDLIFE_TRANSITION | EVAL-005 (A-C) | Not raised |
| DIET_NUTRITION | EVAL-009 (A-C) | Known engine gap: no rule can raise it |

**Extras** (raised but not in the key; reported, not penalized): mostly MISSING_DATA, plus IRON_STATUS (EVAL-002 B and C; EVAL-003 A–C; EVAL-004 A–C) and SCALP_REVIEW (EVAL-011). The full list is in `2_considerations.txt`.

## CDC held-out records (data extraction, 80 records)

| Domain | Correct |
|---|---|
| Iron status | 100% (27/27) |
| Reproductive history | 100% (130/130) |
| Thyroid (hormone + autoimmune) | 100% (216/216) |
| **Overall** | **100% (373/373)**, 0 misses |

## Condition D (not run here)

Condition D (plain Claude) needs paid calls, so it is not part of this run. Angel runs it with his own key (`ANTHROPIC_API_KEY` in `server/.env`).

**First, a small code change (not made here):** the evaluation runner (`server/src/evaluation/runner.ts`, `runEvaluation`) only loads development cases: `loadCase(id, c)` uses the development split. To run EVAL-001…013, it needs to:
- take a split option,
- pass it, with `ENGINE_HELD_OUT=1`, to `loadCase`,
- and be given the held-out case IDs.

Then:
1. Run condition D on EVAL-001…013. This writes `server/evaluation/runs/<timestamp>/run.json`.
2. `cd server && ENGINE_HELD_OUT=1 npm run export-scoring -- --d-from evaluation/runs/<timestamp>/run.json` copies the D outputs into `scoring_outputs/held_out/D/`.
3. `SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --split held_out` scores A-D together.
   - D is keyword-coded (`d_keywords.csv`).
   - `--show-d-matches` shows which text matched.
4. `ENGINE_HELD_OUT=1 npm run check-outputs -- --held-out` adds D's boundary and fabrication counts.
