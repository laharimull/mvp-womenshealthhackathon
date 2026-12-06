# Evidence DB v0.1.2 staging: Round 5A (safety) + Round 5B (diet and iron)

**Consolidated (2026-12-06):** these deltas, the PR 60 reconciliation fixes and the review in `review_2026-12-06/` are merged into the complete database `evidence_db/v0.1.2/` (the version named in `evidence_db/CURRENT`). This folder is kept as the build record.

**Status: STAGING ONLY. This is not a v0.1.2 release.** Every new and revised row is awaiting human and clinical approval. No clinical rule, `evidence.csv`, engine code or v0.1.1 file was changed. Note: on main, PR #40 already switched on draft versions of these safety rules (`S-*-01-PENDING`, review_status 'DRAFT - not reviewed by a clinician'), citing the repo's own EV-SAFE-05 to 14. This staging set leaves them as they are. Its new evidence is marked `blocked_pending_clinical_safety_signoff`, meaning it is not approved for rule use. The DB's former EV-SAFE-10 to 16 (FFA and virilisation claims) were renumbered to EV-SAFE-72 to 78 on 2026-12-06, so they no longer clash with the repo's `evidence.csv`. `safety/repo_evidence_crosswalk.csv` maps the repo's EV-SAFE-05 to 14 rows to the staged DB rows.

This is an incremental delta on the v0.1.1 schema (`evidence_db/v0.1.1/`). Apply it by appending each `tables_delta/*_add.csv` file to the v0.1.1 table of the same name. `publications_update.csv` and `claims_revise.csv` change existing rows.

## What's in it
| Item | Count |
|---|---|
| New safety claims EV-SAFE-17 to EV-SAFE-71 (from 46 reconciled 5A claims; 1 merged into existing EV-IRON-23; 6 split; 1 added from BSG Statement 10 full text) | 55 |
| New diet-iron claims EV-IRON-47 to EV-IRON-60 (from 18 5B claims; 2 unverifiable and 2 contradicted not converted) | 14 |
| EV-IRON-06 revised v1 -> v2 (ID kept) | 1 |
| New publications PUB-0240 to PUB-0289; updates to PUB-0135 (BSG, now full text) and PUB-0124 (Haider, abstract verified) | 50 + 2 |
| Review issues (ISS-R5A-D01..D13, ISS-R5A-V01..V05, ISS-R5B-DISC-01..12) | 30 |
| Proposed new concepts (safety triggers) | 16 |
| MVP delta rows (32 patient, 36 clinician-only) | 68 |

## Key files
- `SAFETY_RULE_HANDOFF_5A.md`: handoff for Angel and Natalie covering supported triggers, urgency tiers and the open clinical decisions. The red-flag candidate review section is included.
- `safety/safety_rule_evidence_map.csv`: one row per trigger with tier, AND/OR logic, qualifiers, exclusions, evidence IDs and conflicts.
- `EV_IRON_06_REPLACEMENT_5B.md`: EV-IRON-06 v2 claim, sources and engine limits.
- `mvp_delta/`: the 6-column export (full, patient and clinician-only) plus the approval manifest. Every safety row is `blocked_pending_clinical_safety_signoff`.
- `validation/`: checks and the report.
- `scripts/`: build scripts (curation, 5A build, 5B merge, rule map, exports and validation).

## Urgency tiers (new vocabulary)
`emergency_assessment` (911/ED), `same_day_urgent_assessment`, `prompt_outpatient_or_expedited_referral`, `routine_follow_up` and `context_only`. US sources are prioritised. UK rows are clinician context only.

## Provenance
- Round 5A and 5B claims were reconciled and verified in NotebookLM by the team.
- Claude checked sources at the original pages:
  - 7 US emergency passages.
  - BSG Statement 10 (full text).
  - Slywitch 2021 Table 4.
  - ASH 2026 Table 1.
- Crossref retraction checks found none in the 5B DOIs. Raj 2025 has an erratum.
- All `verified_by` values are AI only. Nothing is human-verified yet.

Note: the files in `scripts/` are provenance copies. They read the NotebookLM Round 5A/5B CSV uploads, which are not in the repo, and use scratch paths. Run order: build_5A, rules_5A, build_5B, mvp_validate, handoff.

## Source inputs (added 2026-12-06)

`inputs/` holds the 10 NotebookLM verification files for Rounds 5A and 5B, exactly as the evidence team delivered them. Every staged row traces back to them: `source_claims_add.csv` already holds each claim row verbatim, and these files add the publication lists, rule coverage, statistics and discrepancy logs. They are literature metadata, not patient data.

Re-validated on main after PR 52 (ID renumbering): 41 of 42 checks pass, with the same M04 warning as before. No staged row references a renumbered ID, and the staged IDs EV-SAFE-17 to 71 and EV-IRON-47 to 60 clash with neither v0.1.1 nor `drafts/rules_evidence/evidence.csv`.

## 18-ID reconciliation (2026-12-06)

`reconciliation/` compares the 18 evidence IDs that carry different text in `drafts/rules_evidence/evidence.csv` and the DB. It covers each ID's classification, authoritative claim and citation, the rules that cite it, and the proposed remap. It also reports Round 5 integration status. The DB-side fixes are in `tables_delta/claims_update.csv` (7 fields) and `publications_update.csv` (PUB-0126 Chaker year and URL fix, plus PUB-0122/0123/0124 details). Review issues ISS-R5-REC-01 to 06 are added. Approval statuses are unchanged.
