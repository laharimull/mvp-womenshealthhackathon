# Evidence database v0.1.2 (draft): complete, Rounds 1-5

**Release `evidence-v0.1.2-draft`, built 2026-12-06. DRAFT: every row is awaiting human and clinical approval. Intended for internal MVP evaluation only, not for clinical use.** The engine loads this version because `evidence_db/CURRENT` names it. `evidence_db/v0.1.1/` is unchanged and kept for history.

## What it contains
- v0.1.1, which holds Rounds 1-4 and the reviewer corrections.
- Round 5A safety claims EV-SAFE-17 to EV-SAFE-71, and Round 5B diet-iron claims EV-IRON-47 to EV-IRON-60.
- EV-IRON-06 v2: the qualified diet-ferritin claim, which replaces v1.
- The PR 60 reconciliation fixes (7 claim fields and 11 publication fields).
- Xiaoyang's review of the reconciliation (2026-12-06), in `../v0.1.2-staging/review_2026-12-06/`:
  - FFA wording no longer uses menopause as an exclusion.
  - Lee 2019 is scoped to alopecia areata.
  - The STRAW+10 one-liner says "persistent".
  - Yarza S is added to the EV-IRON-01 citation.
  - Four supplementary sources are recorded in `tables/candidate_sources.csv`, pending verification and clinical review.
  - A note that new evidence text does not mean the existing rules remain supported (ISS-R5-REC-07).

| Table | v0.1.1 | v0.1.2 |
|---|---|---|
| claims | 258 | 327 |
| publications | 239 | 292 |
| claim_sources | 274 | 357 |
| claim_thresholds | 25 | 48 |
| claim_relations | 48 | 86 |
| review_issues | 37 | 76 |
| candidate_sources (new) | 0 | 5 |
| change_log | 291 | 488 |
| MVP export | 129 | 197 |
|   patient and clinician | 99 | 131 |
|   clinician only | 30 | 66 |

## Statuses (unchanged by this build)
- **Engine-usable rows** (`activation_status = available_for_internal_evaluation`): 97, the same 97 as v0.1.1. No Round 5 row is active.
- **Round 5A safety rows:** all 53 are `blocked_pending_clinical_safety_signoff`.
- **Round 5B rows:** 9 are `available_for_internal_evaluation_after_approval` and 6 are `blocked_until_data_layer_adds_concepts`.
- **Approval:** every claim is `human_review_status = not_reviewed` and awaits human and clinical approval.
- **Provisional demo pool:** 93 rows are flagged `provisional_internal_demo`, for the internal synthetic-case demo only. This flag is separate from the approval statuses, and it is used only with `EVIDENCE_POOL=provisional_internal_demo`. See `PROVISIONAL_DEMO_POOL.md`.

## Files
- `tables/`: every table, in the v0.1.1 layout (see `SCHEMA.md`).
- `mvp/`: the six-column export, the patient and clinician-only split, the manifest, and `provisional_demo_eligibility.csv`.
- `validation/checks.csv` and `VALIDATION_REPORT.md`: record counts, unique IDs, referential integrity, status consistency, provenance and the demo pool.
- `scripts/`, run from the repo root:
  - `review_deltas.py`: the review deltas.
  - `build_v0_1_2.py`: builds this folder from v0.1.1 and the staging deltas.
  - `validate_v0_1_2.py`: the checks.
- `evidence_master_v0.1.2.xlsx`: a convenience copy of every table. The CSV files are the source of truth.
