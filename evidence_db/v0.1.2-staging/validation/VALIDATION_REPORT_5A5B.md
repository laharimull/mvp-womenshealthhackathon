# Validation report: staged Round 5A + 5B update

Result: 41 of 42 checks pass, with 1 warning (M04). 36 exported safety rows link to official US or UK patient pages (MedlinePlus, Mayo, NHS and others) instead of DOI, PubMed or NICE, which v0.1.1 required. This is deliberate, since those pages are the sources themselves. The engine team should confirm it accepts web-page links.

Scope: these checks cover only the delta in `tables_delta/`. v0.1.1 was not rebuilt or edited, and the PR diff touches no v0.1.1 file.

Known open items outside this delta:
- The repo's `evidence.csv` EV-SAFE-10 to 14 are different claims from the DB's EV-SAFE-10 to 14. Nothing is renumbered here; see `safety/repo_evidence_crosswalk.csv`.
- v0.1.1 EV-SAFE-03's population and limitations fields still describe the premenopausal Endocrine Society guideline, even though the claim was re-sourced to Hirschberg. Flagged by the red-flag review and not changed here.
- REC-12 part a (NG88 1.2.1-1.2.2, 1.2.6) has no new row. This is intentional: EV-IRON-23 already holds it, and the merge is recorded in `claim_derivation_add.csv`.

| Check | Description | Result | Flagged |
|---|---|---|---|
| T01 | New evidence_ids unique | PASS | 0 |
| T02 | New evidence_ids do not collide with v0.1.1 | PASS | 0 |
| T03 | EV-IRON-06 revision keeps the ID and bumps version 1 -> 2 | PASS | 0 |
| T04 | New pub_ids unique and not in v0.1.1 | PASS | 0 |
| T05 | display_pub_id exists for every claim | PASS | 0 |
| T06 | Every claim has exactly one display source in claim_sources | PASS | 0 |
| T07 | claim_sources pub_ids exist | PASS | 0 |
| V-claim_type | claim_type uses vocabulary | PASS | 0 |
| V-study_design | study_design uses vocabulary | PASS | 0 |
| V-output_scope | output_scope uses vocabulary | PASS | 0 |
| V-mvp_readiness | mvp_readiness uses vocabulary | PASS | 0 |
| V-ai_verification_status | ai_verification_status uses vocabulary | PASS | 0 |
| V-sex | sex uses vocabulary | PASS | 0 |
| V-domain_primary | domain_primary uses vocabulary | PASS | 0 |
| V-life_stage | life_stage values use vocabulary | PASS | 0 |
| V-finding_direction | finding_direction uses vocabulary | PASS | 0 |
| V-threshold_role | threshold_role uses vocabulary | PASS | 0 |
| T08 | Relations reference existing claims and valid relation types | PASS | 0 |
| T09 | Thresholds and excluded values reference existing claims | PASS | 0 |
| T10 | Every concept_id is implemented or proposed | PASS | 0 |
| T11 | All 46 Round 5A and 18 Round 5B source claims have a derivation row | PASS | 0 |
| A01 | All new and revised rows are not_reviewed by humans and clinicians | PASS | 0 |
| A02 | Every manifest row awaits human and clinical approval | PASS | 0 |
| A03 | Every safety row is blocked pending clinical safety sign-off (no activation) | PASS | 0 |
| A04 | Release label is staging, not final v0.1.2 | PASS | 0 |
| S01 | Patient file has no clinician_only or UK-jurisdiction rows | PASS | 0 |
| S02 | Partially supported claims carry requires_qualification | PASS | 0 |
| S03 | Each blocked rule has at least one emergency-tier trigger with evidence | PASS | 0 |
| S04 | Every rule-map evidence ID exists | PASS | 0 |
| S05 | All rule-map rows marked evidence-not-approved | PASS | 0 |
| S06 | Hb <7 g/dL is never exported as a usable value | PASS | 0 |
| S07 | No UK 2-week/28-day deadline in patient one-liners | PASS | 0 |
| S08 | EV-IRON-06 v2 does not mention anaemia/IDA causation or hair | PASS | 0 |
| S09 | Contradicted 5B claims (CLM-17, CLM-18) not converted | PASS | 0 |
| M01 | Exactly six columns in agreed order | PASS | 0 |
| M02 | No empty cells | PASS | 0 |
| M03 | Links are https (DOI, PubMed, NICE or an official web page); web pages allowed for safety sources | PASS | 0 |
| M04 | Links are DOI/PubMed/NICE (warning: v0.1.1 rule; 5A adds official patient pages) | WARN | 36 |
| M05 | One-line claims ASCII only | PASS | 0 |
| M06 | One-line claims <=35 words | PASS | 0 |
| M07 | Exported rows depending on proposed concepts are flagged in manifest | PASS | 0 |
| T12 | v0.1.1 files unchanged during the staging build (hash) | PASS | 0 |
