# Provisional demo evidence pool (internal synthetic-case evaluation only)

**Decision:** Xiaoyang, 2026-12-06, ahead of the demo. The rows in this pool are **provisionally approved for internal demo use on synthetic cases only**. They have **not** been individually human-reviewed and are **not** clinically validated. Nothing here is a clinical approval.

## How it is recorded
- Manifest column `provisional_demo_status = provisional_internal_demo`, with an explanatory note in `provisional_demo_note`. The screen behind it is in `mvp/provisional_demo_eligibility.csv`, with one row per exported claim.
- `activation_status`, `approval_status`, `human_review_status` and `clinician_review_status` are unchanged for every row. They still read "awaiting human and clinical approval" and "not_reviewed".
- Condition C uses the pool **only** when the server runs with `EVIDENCE_POOL=provisional_internal_demo`. In that mode C uses exactly the pool, instead of the usual `available_for_internal_evaluation` filter. Retrieved rows are then labelled "PROVISIONAL: internal demo use only; not individually human-reviewed or clinically validated".
- Without the variable, which is the default and what the tests and saved outputs use, nothing changes.
- Safety rules, rules.csv, safety flags and urgency are not touched in either mode.

## Eligibility criteria (all must hold)
1. **Not safety.** The row is not a safety row: it is not EV-SAFE-* and its domain_primary is not safety. All Round 5A safety rows stay `blocked_pending_clinical_safety_signoff`.
2. **Claim verified.** `ai_verification_status = supported`. Partially supported, unable to verify, contradicted and not-verified rows are excluded.
3. **Source verified in full text.** The display publication's `verification_tier = verified_full_text`. Abstract-only, reference-only and candidate rows are excluded.
4. **No dependence on unimplemented concepts.** `depends_on_proposed_concepts = no`. A row that needs concepts the data layer does not have yet (LAB_HB, LAB_CRP, LAB_TSAT, SYM_EYEBROW_LOSS and others) could match the wrong patients.
5. **Low risk.** `contains_treatment_content = no`.
6. **Current, specific record.** `record_status = active`. Legacy bundles are excluded, because their content is covered by specific rows.
7. **Not disputed.** The row has no open review issue with `blocks_mvp = yes`.
   - **EV-IRON-06 is the documented exception.** Its four blocking issues are wording or deployment conditions, and v2 meets each of them:
     - DISC-06 and DISC-10: the claim covers ferritin and iron stores only. It never mentions anaemia or hair loss.
     - DISC-08: the concept DIET_PLANT_BASED matches only "Vegan diet" and "Vegetarian diet", so flexitarian diets do not trigger it.
     - DISC-09: no rule uses it for escalation, and C uses it as context only.
   - Its source, Slywitch 2021, was verified in full text (Table 4).
8. **Audience restrictions kept.** `output_scope` is unchanged. Clinician-only rows stay out of patient text.

## Result: 93 rows (65 patient-and-clinician, 28 clinician-only)

| Domain | Rows |
|---|---|
| Midlife | 34 |
| Iron | 25 |
| Thyroid | 21 |
| Cross-domain | 10 |
| Hair/scalp | 3 |

- **Added compared with the default filter (6 rows, all Round 5B diet-iron):** EV-IRON-06 (v2), EV-IRON-49, EV-IRON-53, EV-IRON-55, EV-IRON-57 and EV-IRON-59.
- **Removed compared with the default filter (10 rows that do not meet the criteria):**
  - Safety rows EV-SAFE-03, 04, 76, 77 and 78.
  - Partially supported rows EV-MID-28, EV-MID-52 and EV-XD-07.
  - Legacy bundles EV-THY-07 and EV-MID-02. Their content is covered by EV-THY-39 and EV-MID-19.
- **Excluded in total: 104 of 197 rows.** One row can fail more than one criterion:

| Reason | Rows |
|---|---|
| Needs unimplemented concepts | 75 |
| Safety row | 63 |
| Open blocking issue | 12 |
| Claim not fully supported | 8 |
| Legacy bundle | 5 |
| Source not verified in full text | 5 |
| Treatment content | 4 |

**Included IDs:** EV-IRON-01, 06, 09, 10, 11, 13, 15, 19, 20, 24, 29, 30, 31, 32, 36, 41, 42, 43, 44, 46, 49, 53, 55, 57, 59; EV-THY-01, 02, 03, 08, 10, 11, 12, 13, 16, 17, 18, 20, 21, 26, 30, 33, 34, 36, 37, 39, 40; EV-MID-01, 03, 10, 11, 13, 15, 16, 17, 18, 19, 20, 22, 23, 24, 25, 26, 27, 29, 30, 31, 32, 33, 34, 35, 36, 39, 40, 41, 42, 43, 44, 47, 48, 49, 50, 51, 53; EV-XD-09, 10, 11, 12, 13, 16, 20, 21, 22, 23.

## Limitations
- The verification is AI-assisted: AI reviews plus NotebookLM checks by the team. No individual human or clinical review has been done. There is no formal evidence grading (no GRADE).
- Whether a claim fits a patient depends on the engine's concept matching and on its Ferritin and TSH threshold comparison. Other labs are not compared.
- The pool is for synthetic cases only. It must not be used for real patients or outside the demo.
- Removing the 3 partially supported rows changes one development-test fixture (EV-XD-07). The server tests are written for the default mode.
