# Hair-health evidence database, v0.1.1 (draft for review)

Built 2026-12-06 from the four verified literature rounds, the team's draft evidence.csv (main be54ab0), concepts.csv and rules.csv.
Status: AI-verified at most. No row is human-approved or clinician-reviewed. Nothing in the team repository or the clinical rules was changed.

## What to open first
- `mvp/evidence_mvp.csv`: the six-column export the team asked for (`evidence_id, citation, link, concept_ids, one-line claim, type`). Separate file; it does not replace `drafts/rules_evidence/evidence.csv`.
- `VALIDATION_REPORT.md`: checks, inventory, what was held back and why, rules impact, items for human review.
- `evidence_master_v0.1.1.xlsx`: every table in one workbook (README sheet first).
- `mvp/evidence_mvp_patient.csv` (99) and `mvp/evidence_mvp_clinician_only.csv` (30): the same six columns, split by audience. `mvp/evidence_mvp_manifest.csv`: per-row output_scope, domain, proposed-concept dependency, activation and approval status.
- `INTEGRATION_HANDOFF.md`: what the engine and data layer need to do.
- v0.1.1 = v0.1.0 plus targeted reviewer corrections (ASH Rec 5 population in EV-IRON-14/04; audience split; activation flags). See VALIDATION_REPORT.md.

## Master tables (`tables/`)
| Table | One row per | Key columns |
|---|---|---|
| claims | evidence claim (atomic finding) | evidence_id, claim_version, record_status, claim_type, claim_text, claim_one_line, finding_direction, population, applies_when, concept_ids, study_design, source_reported_certainty, directness, consistency, limitations, unsupported_conclusions, output_scope, contains_treatment_content, mvp_readiness, mvp_export, mvp_exclusion_reason, ai_verification_status, human_review_status, display_pub_id, provenance |
| claim_sources | claim x publication | source_role (primary, supporting, contradicting, qualifying, secondary_citation), display_source, exact_location, location_level, verified_by |
| publications | canonical publication | pub_id, title, authors, year, journal, pmid, doi, guideline_code, display_citation, display_link, verification_tier, erratum, cohort_family, includes_pub_ids |
| publication_aliases | original ID of a publication | alias_id (IRON-R1-###, T-###, H-###, X-###, IR-/TH-/MH-/CD-###, draft:EV-...), source_round, classification |
| publication_overlaps | pair of related publications | relation (includes_primary_study, same_cohort, parallel_publication, same_publication) |
| source_claims | original claim row, verbatim | source_claim_id (R1-C###, R2-C###, MC-###, X-###-CL/CG, draft:EV-...), audit_status, original_row_json |
| claim_derivation | source claim -> evidence claim | derivation (as_is, split, merged, metadata), part, wording_used (original, corrected, formalized, revised_v2) |
| claim_thresholds | numeric threshold | biomarker, operator, value, unit, threshold_role, applies_when, source_strength, exact_location |
| claim_relations | link between claims | supports, contradicts, qualifies, same_cohort, cross_domain_link, diverges_from |
| review_issues / issue_links | human-review issue from the round files | issue_id (ISS-R<round>-<original ID>), issue_type, blocks_mvp, status |
| excluded_values | disputed or unverified value | quoted_value, check_strings, mvp_use (exclude, use_with_flag) |
| legacy_id_map | each of the 28 draft IDs | mapping_type, related_evidence_ids, cited_by_rules, change_summary |
| concept_evidence_map | concept x claim | implementation_status (implemented, proposed), in_mvp_export |
| change_log, vocab | change; allowed value | |

## Conventions
- IDs: the 28 draft IDs are kept. New IDs continue the EV-<DOMAIN>-<n> scheme from 10; cross-domain claims are EV-XD-01 onward. Preserved unaudited R3 claims are EV-MID-54 onward.
- The MVP citation is the single display-primary publication; the link is its DOI, else PubMed, else the official guideline page. All other sources stay in claim_sources.
- evidence_grade is blank by design (no formal GRADE). Strength is described by study_design, methodological_credibility, precision, directness, consistency, applicability and source_reported_certainty; several are blank pending human review.
- Units: thresholds keep the source unit; ng/mL and ug/L are numerically equal for ferritin.

## Rebuild
Scripts are in `scripts/` (Python 3 + openpyxl): `build.py` then `write.py` then `report.py`. Curation is in `curation_*.py`. They are kept for provenance: they read the round files from the evidence team's build folder, which are not in this repository.

## ID renumbering (2026-12-06)

To avoid a clash with `drafts/rules_evidence/evidence.csv`, the DB rows EV-SAFE-10 to EV-SAFE-16 (FFA and virilisation claims) were renumbered to EV-SAFE-72 to EV-SAFE-78. Xiaoyang chose this option. Only the IDs changed: the claim content and review status are the same. The old-to-new map is in `tables/id_renumbering.csv`, and the change_log rows are CHG-R001 to CHG-R007. The repo's `evidence.csv` and the rules are unchanged.
