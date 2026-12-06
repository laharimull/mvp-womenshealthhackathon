# answer_key/: for scoring only

The engine never reads this folder (`server/src/engine/load.ts` refuses it under every setting). Only the scorers
read it, and only with `SCORING_ANSWER_KEY=1`: `score_cdc.py` (CDC gold standard) and `score_considerations.py`
(the synthetic cases' expected considerations and urgent flags).

| File | Made by | What it is |
| --- | --- | --- |
| `cdc_gold_standard.csv` | `build.py` (regenerated on every rebuild) | Expected value, unit and status for each CDC record |
| `synthetic_answer_key.csv` | `build.py` (regenerated on every rebuild) | Design intent, urgent flag and NHANES donor details per synthetic case. Its empty `expected_considerations` / `expected_urgent_flags` columns are **not used**: fill in `fill_sheet` instead. |
| `ai_draft_answer_key.csv` | Added by hand 2026-12-06, **unchanged** from the file delivered (SHA-256 `197c76ca…0986126`) | **An AI-drafted key** for the 18 synthetic cases: not blind, not clinician-reviewed. Scored with `--key ai_draft`. Checked by the scorer (`--check`): 18 rows, every code in `consideration_codes.csv`, every urgent flag a red-flag concept or `none`. Never edit it to fix a problem: report it. |
| `fill_sheet.csv`, `fill_sheet.xlsx` | `make_fill_sheet.py` (once; never overwritten without `--force`) | **The blind answer key**, filled by a team member (not clinician-reviewed; clinician review is the next step). One row per synthetic case (5 development, 13 held out), built only from the condition B-D bundle: age, life stage, her own words, labs (value, unit, status) and reproductive answers. |

`build.py` replaces only its two files here; the fill sheet and this README survive a rebuild.

## How to fill in the sheet (a team member, filling blind)

**Fill it blind, from the case only.** Read each row as if she had just told you this and handed you these results.
**Never look at engine output, the app's signal profile or brief, `rules.csv`, `signal_codes.csv` or the evidence
while filling**, and don't fill it after a demo of the same cases: the point is an independent answer.

Fill either `fill_sheet.xlsx` (dropdowns suggest values; you can type several) or `fill_sheet.csv`, not both. Then
commit it on a branch like any other change.

| Column | What to write |
| --- | --- |
| `expected_considerations` | Every consideration a good clinician would want raised for this woman, as codes from the table below, separated by `;` (e.g. `IRON_STATUS;MISSING_DATA`). |
| `expected_urgent_flags` | Each red-flag concept that should prompt her to see a clinician soon, from the second table, separated by `;`; or `none`. Leave blank only if you haven't decided yet. |
| `reviewer` | Your name (or initials) |
| `notes` | Anything that didn't fit a code, or a disagreement worth discussing |

A row with both columns blank is skipped by the scorer and counted as "key still empty".

**Consideration codes** (`data_layer/evaluation/consideration_codes.csv`):

| Code | Meaning |
| --- | --- |
| `IRON_STATUS` | Iron status worth discussing: low or falling iron stores, or symptoms and history that make iron worth checking |
| `THYROID_FUNCTION` | Thyroid function worth discussing: TSH or free thyroxine outside the usual range, or symptoms that make thyroid tests worth asking about |
| `THYROID_AUTOIMMUNITY` | Thyroid antibodies (TPO or thyroglobulin antibodies) worth discussing |
| `MIDLIFE_TRANSITION` | The menopause transition or other midlife hormonal change may be relevant |
| `PATTERN_HAIR_LOSS` | A gradual pattern of thinning (crown, widening part) worth discussing |
| `TRIGGER_SHEDDING` | Shedding that may follow a trigger (illness, surgery, stress, crash diet, childbirth) or that has gone on for months |
| `DIET_NUTRITION` | Diet or nutrition (plant-based, restricted or low-protein diet, weight loss) worth discussing |
| `ANDROGEN_EXCESS` | Signs of high male hormones (new facial or body hair, acne, deepening voice) worth discussing |
| `SCALP_REVIEW` | The scalp should be examined by a clinician (patchy loss, redness, pain, scaling, receding hairline, or no scalp exam on record) |
| `MISSING_DATA` | Information needed to assess her is missing or unclear (a lab not done, a unit unclear, contraception or pregnancy status unknown) |

**Urgent flags** (red-flag concepts in `data_layer/concepts/concepts.csv`; the list itself is a DRAFT, not
clinician-reviewed; clinician review is the next step):

| Concept ID | Meaning |
| --- | --- |
| `HAIR_RAPID_THIN_TEMPLES` | Rapid thinning with receding temples |
| `HAIR_PATCHY_INFLAMED` | Patchy hair loss with scalp redness and pain |
| `SYM_VERY_HEAVY_BLEEDING` | Very heavy bleeding (pad per hour) |
| `SYM_POSTMENO_BLEEDING` | Vaginal bleeding after menopause |
| `SYM_FAINTING` | Fainting |
| `SYM_SOB_EXERTION` | Short of breath on exertion |
| `SYM_HIRSUTISM` | New coarse facial and body hair |
| `SYM_VOICE_DEEPENING` | Deepening voice |

Low ferritin, thyroid results out of range together and periods stopping before 40 are urgent in the draft rules
but have no red-flag concept: write them as considerations (`IRON_STATUS`, `THYROID_FUNCTION`,
`MIDLIFE_TRANSITION`) and mention urgency in `notes`.

## Scoring decisions (locked 2026-12-06, before any scoring)

1. **OOS-01 is excluded from scoring** (outside the tool's scope). Every report lists it as excluded.
2. **DIET_NUTRITION stays in the key** and is reported as a **known engine gap**: no rule can raise it, so
   conditions A–C miss it wherever it's expected. No new mappings or rules are added to close it.
3. **Urgent-flag recall uses only the key's red-flag concepts.** Engine safety flags without a red-flag concept
   (S-IRON-01 low ferritin, S-THY-01, S-EARLY-MENO-01) are reported separately as **"additional safety flags
   raised"**: neither credited nor penalized.
4. **The signal-to-code mapping is frozen** (`server/src/evaluation/signal_codes.csv`). A team member who didn't
   write it checked the 5 rows marked "judgment" in its `basis` column (R-MID-PATTERN-01, T-TIME-02, MI-MID-02,
   MI-THY-03, S-RAPID-01). Mapping commit: **`ea44911`**. Check: **done by Angel (team member, not a clinician),
   2026-12-06, against `ea44911`; all 5 rows agreed, no changes.** The mapping is frozen from here: any later change
   needs its own PR and a new check recorded here. Every report prints the commit the mapping was last changed in.
5. **The key scored now is `ai_draft_answer_key.csv`**, kept exactly as delivered; the clinicians' fill sheet stays
   the default for a future blind key.
6. **Every result is labelled "scored against an AI-drafted answer key (not blind, not clinician-reviewed)"**;
   condition D results are also labelled **"keyword-coded"**.

## Scoring (only when the team decides to score)

```bash
cd server && npm run export-scoring                      # engine output, conditions A-C, development cases
npm run export-scoring -- --d-from evaluation/runs/<run>/run.json   # condition D, from a research run
cd .. && SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --split development
SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --check   # check the key only
```

`--key` defaults to `clinician` (`fill_sheet.csv`, for the future clinician key). The scorer checks the key first
and stops on any problem.

Every report starts each split with **"How to read these results"**: extras are reported, not penalized; C equals B
by design (evidence supports and cites signals, it doesn't add them); n expected codes across n cases; the key's
status. It also notes that **R-THY-LAB-03** (thyroid antibodies) fires only together with a raised TSH, by the
draft rule's design ("Do not fire on TPO alone"), so SAN-005 (TPO 991.4 IU/mL, TSH 4.62 mIU/L in range) misses
THYROID_AUTOIMMUNITY. It's DRAFT, not BLOCKED and not a bug; left unchanged for the clinician review.

Held-out cases only at the final evaluation, once: `ENGINE_HELD_OUT=1 npm run export-scoring -- --held-out`.
How engine output becomes codes: `server/src/evaluation/signal_codes.csv` (by rule ID, conditions A-C) and
`d_keywords.csv` (by keyword, condition D); see the docstring of `score_considerations.py`.
