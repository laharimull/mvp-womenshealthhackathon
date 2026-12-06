# Evidence database v0.1.1 (draft): validation report

Built 2026-12-06. v0.1.1 applies targeted reviewer corrections to v0.1.0; only the entries listed under "Changes in v0.1.1" differ. Intended for internal MVP evaluation only, not validated clinical deployment.
All evidence is awaiting human and clinical approval. Nothing in the team repository or the clinical rules was changed. All claims are AI-verified at most; none is human-approved or clinician-reviewed.

## Summary

- **Automated checks:** 46 pass, 2 warnings (reviewed by hand, see below), 0 fail.
- **Inventory:** 123 AI-reviewed candidate claims (97 Supported, 15 Partially supported, 11 Unable to verify): R1 iron 20, R2 thyroid 37, R3 midlife 44 audited, R4 cross-domain 22. Also preserved: 83 unaudited R3 claims and the 28 legacy draft entries.
- **Master database:** 258 evidence claims (175 curated atomic claims + 83 preserved unaudited R3 claims), 239 canonical publications, 363 publication aliases, 234 original source rows kept verbatim, 37 review issues (7 block MVP use), 25 structured thresholds, 48 claim relations, 34 excluded or flagged values.
- **MVP export:** 129 rows in the six agreed columns, in a separate file (99 patient-facing, 30 clinician-only, 32 depending on proposed concepts). `drafts/rules_evidence/evidence.csv` is untouched.
- **Rules impact:** 16 of 33 evidence-citing rules cite at least one ID that is not exported; 6 of those would be left with no exported evidence (details below). Rules were not changed.

## Changes in v0.1.1

Compared field by field with v0.1.0. Nothing else changed: no claim, publication, source link or derivation was added or removed.

- EV-IRON-14 (v2) and EV-IRON-04 (v3): ASH 2026 Rec 5 population corrected to adults with anaemia of inflammation (was "adults with inflammatory conditions"). LAB_HB added to their concepts. The correction was given by the reviewer; the R1 verified text had summarised the population as "adults with inflammation".
- Thresholds TH-003 (ferritin <100 ng/mL) and TH-004 (TSAT <20%): applies_when limited to adults with anaemia of inflammation.
- Proposed concept LAB_TSAT: relevance text, note and clinician-review prompt updated to the same population.
- New files in mvp/: evidence_mvp_patient.csv (99 rows), evidence_mvp_clinician_only.csv (30 rows), evidence_mvp_manifest.csv (129 rows). evidence_mvp.csv keeps all 129 rows.
- change_log: v0.1.0 rows kept unchanged; six rows appended (CHG-0279 to CHG-0284).

## Exported entries that depend on proposed concepts (32)

These need the data layer to add the proposed concepts before they can fire. activation_status = blocked_until_data_layer_adds_concepts in the manifest.

| evidence_id | Proposed concepts | Audience |
|---|---|---|
| EV-IRON-12 | LAB_HB | patient_and_clinician |
| EV-IRON-14 | LAB_TSAT, LAB_HB, LAB_CRP | patient_and_clinician |
| EV-IRON-17 | LAB_HB | patient_and_clinician |
| EV-IRON-18 | LAB_HB, LAB_CRP | patient_and_clinician |
| EV-IRON-21 | LAB_CRP | patient_and_clinician |
| EV-IRON-23 | LAB_HB | patient_and_clinician |
| EV-IRON-26 | LAB_HB | patient_and_clinician |
| EV-IRON-27 | LAB_HB | patient_and_clinician |
| EV-IRON-40 | LAB_HB | patient_and_clinician |
| EV-IRON-03 | LAB_HB | patient_and_clinician |
| EV-IRON-04 | LAB_TSAT, LAB_HB, LAB_CRP | patient_and_clinician |
| EV-IRON-05 | LAB_HB | patient_and_clinician |
| EV-THY-14 | HX_BIOTIN | patient_and_clinician |
| EV-THY-19 | HX_BIOTIN | clinician_only |
| EV-THY-22 | HX_BIOTIN | patient_and_clinician |
| EV-THY-23 | HX_BIOTIN | clinician_only |
| EV-THY-27 | HX_BIOTIN | patient_and_clinician |
| EV-THY-28 | HX_BIOTIN | patient_and_clinician |
| EV-THY-05 | HX_BIOTIN | patient_and_clinician |
| EV-MID-21 | HX_HORMONAL_CONTRACEPTION | patient_and_clinician |
| EV-SAFE-72 | SYM_EYEBROW_LOSS | patient_and_clinician |
| EV-SAFE-73 | SYM_EYEBROW_LOSS | patient_and_clinician |
| EV-SAFE-74 | SYM_EYEBROW_LOSS | patient_and_clinician |
| EV-SAFE-01 | SYM_EYEBROW_LOSS | patient_and_clinician |
| EV-SAFE-02 | SYM_EYEBROW_LOSS | patient_and_clinician |
| EV-XD-01 | LAB_HB | patient_and_clinician |
| EV-XD-02 | LAB_HB | clinician_only |
| EV-XD-04 | LAB_HB | patient_and_clinician |
| EV-XD-05 | LAB_HB | clinician_only |
| EV-XD-18 | LAB_TSAT, LAB_HB | patient_and_clinician |
| EV-XD-19 | LAB_TSAT | patient_and_clinician |
| EV-XD-24 | LAB_HB | patient_and_clinician |

## Inventory by round

| Round | Original claims | Audited | Preserved, unaudited | Evidence claims drawing on it |
|---|---|---|---|---|
| R1 iron | 20 | 20 | 0 | 40 |
| R2 thyroid | 37 | 37 | 0 | 36 |
| R3 midlife | 127 | 44 | 83 | 135 (52 curated + 83 kept as EV-MID-54 onward, research_only) |
| R4 cross-domain | 22 | 22 | 0 | 25 |
| Legacy draft | 28 | 0 | 28 | 28 (all IDs kept) |

Every original claim maps to at least one evidence claim or is recorded as metadata (check T08). Metadata rows (relevance-only notes, duplicates) are kept in claim_derivation but are not counted as independent evidence.

## MVP export composition

By domain: midlife 37, iron 31, thyroid 29, cross_domain 18, safety 10, hair_scalp 4.

By type: association 32, guideline_recommendation 28, null_association 17, diagnostic_threshold 13, diagnostic_accuracy 11, prevalence 7, definition 6, assay_interference 5, natural_history 5, red_flag 4, causal_inference 1.

A claim is exported only if all of these hold (re-checked independently in S01):

- it has display wording
- record_status is active or legacy_bundle
- AI status is Supported, or Partially supported with corrected wording
- readiness is ready_for_human_approval or requires_qualification
- no treatment or dosing content
- its display source was verified in full text
- no open blocking issue is linked to it
- no excluded or disputed value appears in its wording

Each exported row cites exactly one publication, and its link points to that same publication (DOI, else PubMed, else the official guideline page). The master database keeps every supporting, qualifying and conflicting source in claim_sources.

## Checks

| ID | Area | Check | Result | Flagged |
|---|---|---|---|---|
| T01 | technical | evidence_id unique | PASS | 0 |
| T02 | technical | evidence_id matches EV-<DOMAIN>-<n> | PASS | 0 |
| T03 | technical | All 28 draft evidence IDs preserved | PASS | 0 |
| T04 | technical | New IDs start at 10 within legacy domains | PASS | 0 |
| T05 | technical | Controlled-vocabulary fields use vocab values | PASS | 0 |
| T06 | traceability | Every claim has >=1 derivation row pointing to a source claim | PASS | 0 |
| T07 | traceability | Every derivation source_claim_id exists in source_claims | PASS | 0 |
| T08 | traceability | Every original round claim (R1 20, R2 37, R3 127, R4 22) is mapped (no original claim dropped) | PASS | 0 |
| T09 | traceability | Every claim has exactly one display-primary source | PASS | 0 |
| T10 | traceability | Every claim_sources pub_id exists in publications | PASS | 0 |
| T11 | traceability | Every claim_source row has a source location (or is a draft-only source) | PASS | 0 |
| T12 | technical | Thresholds, relations, excluded values and issue links reference existing claims | PASS | 0 |
| T13 | technical | Thresholds have a unit and a numeric value | PASS | 0 |
| T14 | technical | PMIDs and DOIs unique across canonical publications | PASS | 0 |
| T15 | technical | DOIs well-formed (10.xxxx/...) and PMIDs numeric | PASS | 0 |
| T16 | technical | Garofalo 2023 and X-004 are separate publications linked by includes_primary_study | PASS | 0 |
| T17 | technical | Grading left blank (no formal GRADE) | PASS | 0 |
| T18 | governance | No claim marked human-approved (all human_review_status = not_reviewed) | PASS | 0 |
| S01 | scientific | Every exported claim passes all eligibility rules (AI-supported, full text verified, no blocking issue, no treatment content, no excluded value) | PASS | 0 |
| S02 | scientific | No eligible claim silently left out of the export | PASS | 0 |
| S03 | scientific | No excluded or disputed value appears in any exported one-line claim (all claims checked) | PASS | 0 |
| S04 | scientific | No unverified (pending) R3 claim exported | PASS | 0 |
| S05 | scientific | One-line claims are one sentence and <=35 words | PASS | 0 |
| S06 | scientific | One-line claims avoid causal or treatment language not supported by the claim type | WARN | 7 |
| S12 | scientific | Each one-line claim stands alone (no "the same study/review" references) | PASS | 0 |
| S07 | scientific | No dosing in exported one-line claims | PASS | 0 |
| S08 | scientific | Thresholds in one-liners carry units | WARN | 15 |
| S09 | scientific | Garofalo 2023 / X-004 not counted twice as independent evidence for one claim | PASS | 0 |
| S10 | governance | Legacy IDs with no verified source are kept but not exported | PASS | 0 |
| S11 | governance | Metadata rows (relevance-only, duplicates) are not counted as independent evidence | PASS | 0 |
| M01 | mvp_export | Exactly six columns in agreed order | PASS | 0 |
| M02 | mvp_export | citation and link refer to the same single publication | PASS | 0 |
| M03 | mvp_export | Every link is https and resolves to DOI, PubMed or an official guideline page | PASS | 0 |
| M04 | mvp_export | Link DOI/PMID also appears in the citation text | PASS | 0 |
| M05 | mvp_export | concept_ids are implemented concepts or one of the six high-priority proposed concepts | PASS | 0 |
| M06 | mvp_export | Every exported row has at least one concept_id | PASS | 0 |
| M07 | mvp_export | type uses the claim_type vocabulary | PASS | 0 |
| M08 | mvp_export | No empty cells | PASS | 0 |
| M09 | mvp_export | No non-ASCII characters that may break the engine text match (warning only) | PASS | 0 |
| C01 | concepts | All concept_ids used in the master DB are implemented (72) or proposed (28) | PASS | 0 |
| C02 | concepts | Proposed concepts carry implementation_status = proposed | PASS | 0 |
| C03 | concepts | Proposed concept IDs do not clash with implemented concept IDs | PASS | 0 |
| C04 | concepts | HX_BIOTIN does not infer biotin from "hair vitamins" | PASS | 0 |
| C05 | concepts | SYM_EYEBROW_LOSS is not an automatic red flag | PASS | 0 |
| C06 | concepts | TSAT <20% / ferritin <100 limited to the ASH Rec 5 population (adults with anaemia of inflammation) | PASS | 0 |
| G01 | governance | Six-column file is separate; evidence.csv is not overwritten or modified | PASS | 0 |
| M10 | mvp_export | Patient and clinician-only files partition the export (no overlap, none missing; same six columns) | PASS | 0 |
| M11 | mvp_export | Every exported row is marked awaiting human and clinical approval in the manifest | PASS | 0 |

### Warnings reviewed by hand

- **S06 causal or treatment words (7):** EV-MID-26: will; EV-MID-52: causes; EV-MID-53: cause; EV-SAFE-73: causes; EV-SAFE-78: cause; EV-XD-13: treated; EV-XD-22: cause. All reviewed: "causes" is used as a noun ("other causes") or for the defining feature of a scarring alopecia; "cause was not shown" is a disclaimer; "treated hypothyroidism" describes the trial population. No change needed.
- **S08 numbers without units (15):** the flagged numbers are ages, study counts, years or odds ratios, or a second cut-off in a list whose unit is given once (EV-IRON-15). Every biomarker threshold carries a unit.
- **T11 source location:** every claim-source link has a location. R1 locations are recorded at publication level (R1 files give one location per publication); R2, R3 and R4 are at claim level. Locations are copied from the round files and were not re-checked by a human.

## Scientific QA done during curation

- Read all 129 exported one-line claims against the master claim text. Rewrote 20 so that each stands alone (no "in the same study") and removed a dose from one (EV-THY-27: "high-dose biotin"; the 10 mg/day dose stays in the master claim text).
- Split multi-finding claims into atomic claims (for example ASH 2026 into seven claims, EV-IRON-10 to 16), and kept each piece traceable to its original claim and part letter.
- Kept null and conflicting findings as their own claims (17 null_association rows exported) and linked them with contradicts / qualifies / diverges_from relations.
- Excluded or flagged 34 disputed values from the review files (unit errors, abstract vs table mismatches, unverified errata, abstract-only figures). None appears in any exported one-liner (check S03 scans every exported row against every excluded value).
- Kept guideline divergences explicit rather than choosing a side: NICE vs BMJ on treating subclinical hypothyroidism (both held back as treatment content), ESHRE/ASRM single FSH vs NICE two FSH samples for POI (both exported, linked as diverges_from), ASH 30 ng/mL vs WHO 15 ug/L ferritin (both exported, linked).
- Garofalo 2023 (PMID 38004184) and X-004 (Maldonado-Araque 2018) are separate publications linked by includes_primary_study, and are never counted twice for one claim (S09).
- TSAT <20% and ferritin <100 ng/mL appear only with the ASH Rec 5 population, adults with anaemia of inflammation (corrected in v0.1.1) (C06).
- Eyebrow loss is exported only inside the frontal fibrosing alopecia claims, which require a receding front hairline and point to dermatology assessment; it is not a standalone urgent flag (C05).
- Biotin claims refer to biotin use, never to "hair vitamins" (C04).
- evidence_grade is blank for every row; no formal GRADE was applied (T17). source_reported_certainty is filled only where the source states it.

## Rules impact (rules.csv cites these IDs; nothing changed)

| Rule | Cited IDs not exported | Reason |
|---|---|---|
| R-IRON-SYM-01 | EV-IRON-06 | EV-IRON-06: No verified source in any round (diet search needed) |
| R-IRON-SYM-02 | EV-THY-06 | EV-THY-06: No verified source; related but different finding in EV-XD-09 |
| R-IRON-LAB-02 | EV-IRON-02;EV-IRON-08 | EV-IRON-02: Cut-off units misprinted in the source (ISS-R1-HR-001); hold until reconciled | EV-IRON-08: No verified source; contradicted by verified null studies (EV-IRON-40, EV-IRON-44) |
| R-IRON-COMB-01 | EV-IRON-06;EV-IRON-07 | EV-IRON-06: No verified source in any round (diet search needed) | EV-IRON-07: Publication listed in R3 (H-063) but not yet verified |
| R-THY-LAB-03 | EV-THY-04 | EV-THY-04: No verified source (EV-THY-13 covers when NICE tests TPO antibodies, not the prevalence or prognosis) |
| R-MID-SYM-01 | EV-MID-05 | EV-MID-05: Source listed in R3 (H-042) but unverified; age-confounding caveat (EV-MID-36) |
| R-MID-SYM-02 | EV-THY-06 | EV-THY-06: No verified source; related but different finding in EV-XD-09 |
| R-MID-PATTERN-01 | EV-MID-04;EV-MID-05 | EV-MID-04: Related verified findings (EV-XD-23, EV-XD-24, EV-MID-44) support parts of it but not the claim as worded | EV-MID-05: Source listed in R3 (H-042) but unverified; age-confounding caveat (EV-MID-36) |
| T-TIME-01 | EV-TIME-01;EV-TIME-02 | EV-TIME-01: Gap: no verified source in any round (Round 5 needed) | EV-TIME-02: Gap: no verified source in any round (Round 5 needed) |
| T-TIME-02 | EV-TIME-01 | EV-TIME-01: Gap: no verified source in any round (Round 5 needed) |
| MI-IRON-01 | EV-TIME-02;EV-IRON-02 | EV-TIME-02: Gap: no verified source in any round (Round 5 needed) | EV-IRON-02: Cut-off units misprinted in the source (ISS-R1-HR-001); hold until reconciled |
| MI-IRON-02 | EV-TIME-02 | EV-TIME-02: Gap: no verified source in any round (Round 5 needed) |
| MI-THY-01 | EV-TIME-02 | EV-TIME-02: Gap: no verified source in any round (Round 5 needed) |
| S-RAPID-01 | EV-MID-04 | EV-MID-04: Related verified findings (EV-XD-23, EV-XD-24, EV-MID-44) support parts of it but not the claim as worded |
| S-VIRIL-01 | EV-MID-04 | EV-MID-04: Related verified findings (EV-XD-23, EV-XD-24, EV-MID-44) support parts of it but not the claim as worded |
| OOS-01 | EV-TIME-02 | EV-TIME-02: Gap: no verified source in any round (Round 5 needed) |

Rules left with no exported evidence: R-THY-LAB-03, T-TIME-01, T-TIME-02, MI-IRON-01, S-RAPID-01, OOS-01. The TIME and diet gaps need a Round 5 search; the rest need a rules decision.

**Integration note:** open PR #16 checks that cited evidence text exactly matches evidence.csv. 19 legacy IDs now have revised (v2) wording, so their text differs from the draft claim_supported text. That check will need to read from the new export when the team integrates it.

## Legacy IDs (all 28 kept)

| ID | Mapping | Exported | Related new evidence |
|---|---|---|---|
| EV-IRON-01 | same_claim | yes |  |
| EV-IRON-02 | same_claim | no |  |
| EV-IRON-03 | same_claim | yes |  |
| EV-IRON-04 | strengthened_by | yes | EV-IRON-10;EV-IRON-14 |
| EV-IRON-05 | strengthened_by | yes | EV-IRON-26;EV-IRON-27;EV-IRON-23 |
| EV-IRON-06 | no_verified_source | no |  |
| EV-IRON-07 | no_verified_source | no |  |
| EV-IRON-08 | contradicted_by | no |  |
| EV-IRON-09 | same_claim | yes |  |
| EV-THY-01 | qualified_by | yes | EV-THY-33;EV-THY-30 |
| EV-THY-02 | strengthened_by | yes | EV-THY-30 |
| EV-THY-03 | strengthened_by | yes | EV-THY-26 |
| EV-THY-04 | no_verified_source | no |  |
| EV-THY-05 | split | yes | EV-THY-27;EV-THY-28;EV-THY-14 |
| EV-THY-06 | no_verified_source | no |  |
| EV-THY-07 | qualified_by | yes | EV-THY-39;EV-THY-36;EV-THY-37;EV-THY-30 |
| EV-THY-08 | same_claim | yes |  |
| EV-MID-01 | same_claim | yes |  |
| EV-MID-02 | strengthened_by | yes | EV-MID-19;EV-MID-21 |
| EV-MID-03 | qualified_by | yes | EV-MID-43;EV-MID-49;EV-MID-36;EV-MID-41 |
| EV-MID-04 | related_to | no |  |
| EV-MID-05 | qualified_by | no |  |
| EV-TIME-01 | no_verified_source | no |  |
| EV-TIME-02 | no_verified_source | no |  |
| EV-SAFE-01 | qualified_by | yes | EV-SAFE-72;EV-SAFE-73 |
| EV-SAFE-02 | qualified_by | yes | EV-SAFE-72;EV-SAFE-74 |
| EV-SAFE-03 | strengthened_by | yes | EV-SAFE-76;EV-SAFE-77 |
| EV-SAFE-04 | strengthened_by | yes | EV-THY-39 |

Legacy entries without a verified source are kept with record_status active, readiness not_for_mvp, and are not exported (S10).

## High-priority proposed concepts

| Concept | Evidence in master | Exported rows tagged |
|---|---|---|
| LAB_HB | 19 | 17 |
| LAB_TSAT | 4 | 4 |
| LAB_CRP | 5 | 4 |
| HX_BIOTIN | 8 | 7 |
| HX_HORMONAL_CONTRACEPTION | 2 | 1 |
| SYM_EYEBROW_LOSS | 5 | 5 |

31 of the 72 implemented concepts have no exported evidence. Most are care-pathway or "none reported" concepts that need no literature. The scientific gaps are SYM_VERY_HEAVY_BLEEDING, SYM_POSTMENO_BLEEDING, SYM_FAINTING, SYM_SOB_EXERTION, SYM_PALPITATIONS, SYM_HEAT_INTOL, SYM_WEIGHT_LOSS, SYM_SCALP_ITCH_BURN, HAIR_PATCHY_INFLAMED, DIET_RESTRICTED, DIET_PLANT_BASED and HX_FAMILY_THINNING (see concept_coverage.csv).

## Needs human review before integration

- Approve, edit or reject each exported one-liner (human_review_status is not_reviewed for all rows).
- Decide the 7 blocking issues (R1 HR-004/005/006, R2 HR-02/03/09, R4 HR-008); the affected claims are held back until then.
- Spot-check the corrected ASH Rec 5 wording (adults with anaemia of inflammation) in EV-IRON-14 and EV-IRON-04 against the guideline text.
- Read the pending errata: AMY study (EV-MID-32, exported without numbers), Addo 2025, Kornum 2026 (T-007), ATA 2016 and ETA 2013.
- Fill the strength dimensions (methodological_credibility, precision, applicability) and confirm directness and consistency, which were set by rule.
- Decide what the 6 rules left without exported evidence should cite, or keep them blocked.
- Approve the 28 proposed concepts (marked implementation_status = proposed) before any are added to concepts.csv.

## Files

- `mvp/evidence_mvp.csv`: Six-column MVP export (separate file)
- `evidence_master_v0.1.1.xlsx`: Workbook with every table plus validation sheets
- `mvp/evidence_mvp_patient.csv, mvp/evidence_mvp_clinician_only.csv`: Audience split, same six columns
- `mvp/evidence_mvp_manifest.csv`: Per-row output_scope, proposed-concept dependency, approval status
- `INTEGRATION_HANDOFF.md`: Handoff for Angel and Sailahari
- `tables/*.csv`: 16 master tables (claims, publications, claim_sources, source_claims, claim_derivation, thresholds, relations, issues, excluded values, legacy map, concept map, change log, vocab)
- `concepts_proposed_additions.csv`: 28 proposed concepts with the review fixes and implementation_status
- `validation/`: checks.csv, mvp_excluded_claims.csv, rules_impact.csv, concept_coverage.csv
- `README.md`: Data dictionary and build notes
