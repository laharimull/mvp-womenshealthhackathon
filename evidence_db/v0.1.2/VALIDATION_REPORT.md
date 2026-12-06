# Evidence database v0.1.2: validation report

Built 2026-12-06 by `scripts/build_v0_1_2.py`, checked by `scripts/validate_v0_1_2.py`: **54 PASS, 2 WARN, 0 FAIL**.

| Check | Category | Description | Result | Issues | Detail |
|---|---|---|---|---|---|
| C01 | counts | Each table = v0.1.1 rows + staged add rows (+3 release change-log rows; EV-IRON-06 v2 replaces v1) | PASS | 0 |  |
| C02 | counts | MVP export = v0.1.1 (129) + Round 5A/5B (68) = 197; manifest the same | PASS | 0 |  |
| C03 | counts | Audience split covers the export exactly once (patient + clinician-only = all) | PASS | 0 |  |
| C04 | counts | Every staged add row is present in v0.1.2 | PASS | 0 |  |
| U01 | unique_ids | claims: evidence_id unique | PASS | 0 |  |
| U02 | unique_ids | publications: pub_id unique | PASS | 0 |  |
| U03 | unique_ids | review_issues: issue_id unique | PASS | 0 |  |
| U04 | unique_ids | change_log: change_id unique | PASS | 0 |  |
| U05 | unique_ids | claim_thresholds: threshold_id unique | PASS | 0 |  |
| U06 | unique_ids | excluded_values: value_id unique | PASS | 0 |  |
| U07 | unique_ids | source_claims: source_claim_id unique | PASS | 0 |  |
| U08 | unique_ids | candidate_sources: candidate_id unique | PASS | 0 |  |
| U09 | unique_ids | legacy_id_map: legacy_id unique | PASS | 0 |  |
| U10 | unique_ids | publication_aliases: pub_id+alias_id+source_round unique | PASS | 0 |  |
| U11 | unique_ids | MVP export and manifest: evidence_id unique | PASS | 0 |  |
| U12 | unique_ids | Proposed concepts: concept_id unique | PASS | 0 |  |
| U13 | unique_ids | No evidence_id is used for two different claims across v0.1.1 and v0.1.2 (renumbered IDs stay retired) | PASS | 0 |  |
| I01 | integrity | claims -> publications (display_pub_id) and superseded_by | PASS | 0 |  |
| I02 | integrity | claim_sources -> claims and publications | PASS | 0 |  |
| I03 | integrity | claim_thresholds -> claims and publications | PASS | 0 |  |
| I04 | integrity | claim_relations: both ends are claims | PASS | 0 |  |
| I05 | integrity | concept_evidence_map -> claims | PASS | 0 |  |
| I06 | integrity | claim_derivation -> claims (blank only for excluded source claims) and source_claims (split parts a/b map to their source row) | PASS | 0 |  |
| I06b | integrity | R5A:ADD-01 (EV-SAFE-71, BSG Statement 10) has no source_claims row: added from full text, not from the Round 5A file (known, documented in its derivation note) | WARN | 1 | R5A:ADD-01->EV-SAFE-71 |
| I07 | integrity | issue_links -> review_issues and the linked claim, publication (pub_id or round alias) or source claim | PASS | 0 |  |
| I08 | integrity | excluded_values -> claims, publications, issues | PASS | 0 |  |
| I09 | integrity | publication_aliases -> publications | PASS | 0 |  |
| I10 | integrity | legacy_id_map and id_renumbering -> claims | PASS | 0 |  |
| I11 | integrity | candidate_sources -> publications and review_issues | PASS | 0 |  |
| I12 | integrity | MVP rows are claims with mvp_export=yes, and every mvp_export=yes claim is exported; manifest = export | PASS | 0 |  |
| I13 | integrity | MVP concept_ids are implemented (data_layer/concepts) or proposed concepts | PASS | 0 |  |
| S01 | status | Every manifest status field is copied unchanged from v0.1.1 or the Round 5 manifest | PASS | 0 |  |
| S02 | status | Rows the engine can use (activation_status = available_for_internal_evaluation) are exactly the v0.1.1 set (97); no Round 5 row is active | PASS | 0 |  |
| S03 | status | All 53 Round 5A safety rows stay blocked_pending_clinical_safety_signoff | PASS | 0 |  |
| S04 | status | Every manifest row awaits human and clinical approval | PASS | 0 |  |
| S05 | status | No claim is human- or clinician-approved (all not_reviewed) | PASS | 0 |  |
| S06 | status | Manifest claim_version and record_status match claims.csv | PASS | 0 |  |
| S07 | status | Audience files match output_scope | PASS | 0 |  |
| S08 | status | Candidate supplementary sources are pending verification and clinical review, not exported, not loadable | PASS | 0 |  |
| D01 | demo_pool | Provisional demo pool contains no safety row | PASS | 0 |  |
| D02 | demo_pool | Every pool row: claim supported, source verified in full text, no unimplemented concepts, no treatment content, active record | PASS | 0 |  |
| D03 | demo_pool | Pool flag is separate: approval_status/human/clinician review unchanged for pool rows (awaiting approval, not_reviewed) | PASS | 0 |  |
| D04 | demo_pool | Pool keeps the audience split (output_scope unchanged) | PASS | 0 |  |
| P01 | provenance | Every claim field equals v0.1.1/Round 5 except the listed update rows (PR 60 + review) and the EV-IRON-06 revision | PASS | 0 |  |
| P02 | provenance | No limitation, unsupported-conclusion, applies_when, exclusion or provenance text was removed (review edits only append) | PASS | 0 |  |
| P03 | provenance | Every publication field equals v0.1.1/Round 5 except the listed update rows | PASS | 0 |  |
| P04 | provenance | MVP cells equal the built exports except the 4 review fixes (EV-IRON-01 citation; EV-MID-01, EV-SAFE-02, EV-SAFE-72 one-liners) | PASS | 0 |  |
| P05 | provenance | Changed MVP one-liners equal claims.claim_one_line | PASS | 0 |  |
| P06 | provenance | Review qualifications present: FFA not limited by menopause; Lee 2019 AA-only scope; STRAW+10 "persistent"; Yarza S in EV-IRON-01 citation; ASH Rec 5 population kept | PASS | 0 |  |
| X01 | mvp_export | Exactly the six agreed columns | PASS | 0 |  |
| X02 | mvp_export | No empty cells | PASS | 0 |  |
| X03 | mvp_export | Links are https | PASS | 0 |  |
| X04 | mvp_export | Links are DOI/PubMed/NICE (warning only: Round 5A adds official patient pages, as in staging check M04) | WARN | 36 | EV-SAFE-19; EV-SAFE-20; EV-SAFE-21; EV-SAFE-22; EV-SAFE-23; EV-SAFE-24; EV-SAFE-25; EV-SAFE-26; EV-SAFE-27; EV-SAFE-28; EV-SAFE-31; EV-SAFE-32; EV-SAFE-38; EV-S |
| X05 | mvp_export | One-line claims are 35 words or fewer | PASS | 0 |  |
| H01 | history | evidence_db/v0.1.1 is byte-identical to main (kept for history and reproducibility) | PASS | 0 |  |
| H02 | history | evidence_db/CURRENT names v0.1.2 | PASS | 0 |  |

## Warnings
- **I06b:** EV-SAFE-71 (BSG Statement 10) was added from the full text, not from the Round 5A file, so it has no source_claims row. Its derivation note documents this.
- **X04:** 36 Round 5A safety rows link to official patient pages (NHS, MedlinePlus and similar) rather than DOI or PubMed. This was already accepted as staging check M04. All of these rows are blocked.
