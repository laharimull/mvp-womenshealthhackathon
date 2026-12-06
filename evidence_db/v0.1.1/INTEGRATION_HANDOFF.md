# Evidence v0.1.1: integration handoff (for Angel and Sailahari)

From the evidence team, 2026-12-06. Reviewed by Xiaoyang. **Status: draft for internal MVP evaluation only. Every row is awaiting human and clinical approval and is not validated for clinical deployment.** Nothing in the repository was changed: `drafts/rules_evidence/evidence.csv` and `rules.csv` are untouched.

## 1. What you get

| File | Rows | Use |
|---|---|---|
| `mvp/evidence_mvp.csv` | 129 | All exported evidence, in the agreed six columns: `evidence_id, citation, link, concept_ids, one-line claim, type` |
| `mvp/evidence_mvp_patient.csv` | 99 | Same six columns. Rows that may appear in patient-facing output |
| `mvp/evidence_mvp_clinician_only.csv` | 30 | Same six columns. Rows for the provider brief only |
| `mvp/evidence_mvp_manifest.csv` | 129 | Sidecar keyed by `evidence_id`: output_scope, domain, proposed-concept dependency, activation_status, approval_status, claim_version |
| `concepts_proposed_additions.csv` | 28 | Proposed concepts (concepts.csv columns + definition and priority). All `implementation_status = proposed` |
| `VALIDATION_REPORT.md`, `validation/rules_impact.csv` | | Checks (46 pass, 2 hand-reviewed warnings, 0 fail) and the rules impact |

Each row cites one publication, and `link` points to that same publication (DOI, else PubMed, else the official NICE page). `type` is the claim type (e.g. `diagnostic_threshold`, `association`, `null_association`, `guideline_recommendation`, `red_flag`).

## 2. Patient-facing vs clinician-only (proposal; six columns unchanged)

**Recommended:** load by file, not by a flag.
- Patient-facing output (consumer profile) loads **only** `evidence_mvp_patient.csv`.
- The provider brief loads both files.
- This is safe by default: a clinician-only row cannot reach a patient screen unless someone loads the wrong file on purpose. It needs no new column in the six-column schema.

**Alternative:** load `evidence_mvp.csv` and join `evidence_mvp_manifest.csv` on `evidence_id`, filtering on `output_scope`. This works, but if the join is skipped or fails, clinician-only rows leak to patients. So the engine should then treat a missing manifest entry as clinician-only.

We did not encode audience in `type` or in the ID, because that would change the meaning of agreed fields.

## 3. Activation: 32 rows need new concepts first

32 exported rows use at least one of the six high-priority proposed concepts. The manifest marks them `activation_status = blocked_until_data_layer_adds_concepts`. Please keep the whole row inactive until the concepts exist. Don't let it fire on its other, implemented concepts: for example, EV-IRON-14's ferritin <100 ng/mL only applies with anaemia of inflammation, so it must not fire on ferritin alone.

| Concept | Rows | Data-layer note |
|---|---|---|
| LAB_HB | 17 | Haemoglobin; confirm g/L vs g/dL |
| HX_BIOTIN | 7 | Record confirmed / no / unknown. Don't infer biotin from "hair vitamins" or "hair, skin and nails" products |
| SYM_EYEBROW_LOSS | 5 | Not an automatic urgent flag. Escalate only with frontal hairline recession, scarring features and clinician review |
| LAB_TSAT | 4 | TSAT <20% / ferritin <100 ng/mL only in adults with anaemia of inflammation (ASH 2026 Rec 5) |
| LAB_CRP | 4 | mg/L |
| HX_HORMONAL_CONTRACEPTION | 1 | FSH is not interpretable on combined hormonal contraception |

Rows: EV-IRON-03, 04, 05, 12, 14, 17, 18, 21, 23, 26, 27, 40; EV-THY-05, 14, 19, 22, 23, 27, 28; EV-MID-21; EV-SAFE-01, 02, 10, 11, 12; EV-XD-01, 02, 04, 05, 18, 19, 24.

## 4. Rules impact (no rules changed)

16 of the 33 evidence-citing rules cite at least one ID that is not exported. Six would have no exported evidence at all: **R-THY-LAB-03, T-TIME-01, T-TIME-02, MI-IRON-01, S-RAPID-01, OOS-01**. Full list and reasons: `validation/rules_impact.csv`.

The withheld IDs have no verified source, or are disputed (for example EV-IRON-02, a unit misprint in the source). By agreement, unverified evidence is **not** restored to keep rules working. The rules team decides whether these rules stay blocked or re-cite verified evidence. The legacy map in the master database suggests related verified IDs.

## 5. Things the engine code will notice

- **PR #16 exact-text check:** 19 legacy IDs (EV-IRON-01..05, 09; EV-THY-01..03, 05, 07, 08; EV-MID-01..03; EV-SAFE-01..04) now have revised one-line claims, so their text no longer matches evidence.csv. The fabrication check should compare against the new export once it is adopted.
- **Domain:** the six columns carry no domain. The loader's domain enum and the cross-domain citation rule (open decision 11) can read `domain_primary` from the manifest. 18 exported rows are `cross_domain` (EV-XD-*), a value the current enum lacks.
- **New IDs:** existing IDs are kept. New ones follow EV-<DOMAIN>-<n> from 10, and cross-domain is EV-XD-01 onward.
- **Non-ASCII:** none in the one-line claims; units are written as ug/L, ng/mL, g/L.

## 6. Suggested integration order (for the team to decide; nothing done)

1. Add the evidence files to a branch as new files beside evidence.csv. Don't overwrite it.
2. Load the patient file for consumer output and both files for the provider brief. Hold the 32 blocked rows.
3. Point the PR #16 text check at the new files.
4. Add the six high-priority concepts to the data layer, then unblock their rows.
5. Decide the 6 rules without evidence.
6. Human and clinical review of each row; record approval in the master database, then cut a non-draft release.
