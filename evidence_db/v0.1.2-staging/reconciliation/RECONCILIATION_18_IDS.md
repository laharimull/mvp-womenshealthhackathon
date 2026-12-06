# Reconciliation of the 18 evidence IDs shared by evidence.csv and the evidence DB (for Angel)

**What happened.** These 18 IDs began as team drafts in `drafts/rules_evidence/evidence.csv` (v1). The evidence DB kept the same IDs, verified each one, and revised its claim (v2 or v3). None of the 18 rows in `evidence.csv` has changed since the DB was built, so every difference comes from the DB revision. **None is an accidental divergence:** each one is recorded in `evidence_db/v0.1.1/tables/legacy_id_map.csv`. Seven DB fields still described the old draft source, and one shared secondary citation was wrong. Both are fixed in v0.1.2 staging.

**Recommendation for engine integration:** treat the **DB text and citation as authoritative** for all 18 IDs. Show one text per ID and never both. For the 4 legacy bundles, the rules owner should remap to the granular DB IDs listed below once the needed concepts exist. Rules and `evidence.csv` are not changed here.

Full table (legacy vs DB claim, citations, version history, citing rules, remap): `evidence_id_reconciliation_18.csv`.

## Summary

| ID | Type of difference | Same paper? | Engine action | Remap to (granular DB IDs) | Rules citing it |
|---|---|---|---|---|---|
| EV-IRON-01 | intentional correction | yes | keep id use db text | - | R-IRON-LAB-02 |
| EV-IRON-03 | intentional rewording verified | yes | keep id use db text | - | R-IRON-LAB-01;R-IRON-COMB-01;T-IRON-01;UNC-AGE-01;S-IRON-01 |
| EV-IRON-04 | intentional resourcing legacy bundle | no | remap | EV-IRON-10 (ferritin <=30, active); EV-IRON-14 (anaemia of inflammation; blocked until LAB_TSAT/CRP concepts) | R-IRON-SYM-01;R-IRON-SYM-02;R-IRON-LAB-01;R-IRON-LAB-02;R-IRON-COMB-01;MI-IRON-02;S-IRON-01 |
| EV-IRON-05 | intentional resourcing legacy bundle | no | keep id use db text until concepts then remap | EV-IRON-26; EV-IRON-27; EV-IRON-23 (all blocked until data layer adds concepts) | R-IRON-SYM-01;R-IRON-COMB-01 |
| EV-IRON-09 | intentional correction | yes | keep id use db text | - | R-IRON-SYM-02 |
| EV-MID-01 | intentional canonical source | no | keep id use db text | - | R-MID-SYM-01;R-MID-SYM-02 |
| EV-MID-02 | intentional resourcing legacy bundle | no | remap | EV-MID-19 (NG23, age 45+, active); EV-MID-21 (contraception caveat; blocked until concepts); for S-EARLY-MENO-01: EV-MID-23 or EV-MID-18 (POI before 40, active) | R-MID-SYM-01;R-MID-SYM-02;MI-MID-01;S-EARLY-MENO-01 |
| EV-MID-03 | intentional narrowing | no | keep id use db text | EV-MID-43 (fuller AE-PCOS claim, active) | R-MID-PATTERN-01;MI-MID-02 |
| EV-SAFE-01 | intentional narrowing | no | keep id use db text | EV-SAFE-72; EV-SAFE-73 (FFA; blocked until SYM_EYEBROW_LOSS concept) | MI-MID-02;S-SCAR-01 |
| EV-SAFE-02 | intentional scientific correction | no | keep id use db text | EV-SAFE-74 | S-SCAR-01 |
| EV-SAFE-03 | intentional resourcing plus db inconsistency | no | keep id use db text | EV-SAFE-76; EV-SAFE-77 (postmenopausal) | S-VIRIL-01 |
| EV-SAFE-04 | intentional resourcing | no | keep id use db text | EV-THY-39 | S-PATCHY-01 |
| EV-THY-01 | intentional resourcing plus citation error | no | keep id use db text | EV-THY-33 | R-THY-SYM-01;R-THY-COMB-01 |
| EV-THY-02 | intentional resourcing | no | keep id use db text | EV-THY-30 | R-THY-SYM-01 |
| EV-THY-03 | intentional resourcing | no | keep id use db text | EV-THY-26 | R-THY-LAB-01;R-THY-LAB-02;R-THY-COMB-01;T-THY-01;MI-THY-02;S-THY-01 |
| EV-THY-05 | intentional split legacy bundle | no | keep id use db text until concepts then remap | EV-THY-27; EV-THY-28; EV-THY-14 (biotin; blocked until HX_BIOTIN concept) | T-THY-01;MI-THY-03 |
| EV-THY-07 | intentional scientific correction | no | keep id use db text | EV-THY-39 (alopecia areata); EV-THY-36; EV-THY-37 (diffuse loss: null) | R-THY-SYM-01;R-THY-LAB-02;R-THY-COMB-01;S-PATCHY-01 |
| EV-THY-08 | intentional qualification | yes | keep id use db text | - | R-THY-LAB-01;MI-THY-01 |

## Scientific review by Xiaoyang (2026-12-06)
Xiaoyang agreed that the revised database is the authoritative source for claims and citations, with these qualifications (applied in `evidence_db/v0.1.2`, staged in `review_2026-12-06/`):
- **Replacing the evidence text does not mean the existing rules remain supported.** Every citing rule needs re-checking (ISS-R5-REC-07; column `rule_support_status`).
- **FFA:** mainly postmenopausal, but also premenopausal; menopause is not an exclusion criterion (EV-SAFE-02, 72, 73, 74; ISS-R5-REC-08).
- **Lee 2019:** specific to alopecia areata; it does not exclude other documented thyroid-hair loss associations (EV-THY-07, EV-SAFE-04, EV-THY-39; ISS-R5-REC-09).
- **Iron and hair loss:** the limited and heterogeneous evidence is kept as is (EV-IRON-01 limitations, EV-IRON-09 two-study finding).
- **The four rule gaps are extraction gaps, not absence of evidence.** Candidate sources, pending verification and clinical review: `tables/candidate_sources.csv` CS-001 to CS-005.
- **ASH 2026 population qualifiers and the STRAW+10 persistence criterion are kept.** EV-MID-01's one-liner now says "persistent".
- **EV-IRON-01 citation:** co-author Yarza S added (PUB-0017).

## Corrections that change scientific meaning (rules owner should read)
- **EV-SAFE-02:** frontal fibrosing alopecia mainly affects women **after** menopause, not perimenopause. It also occurs before menopause, so menopause must not be used as an exclusion criterion (review 2026-12-06).
- **EV-THY-07:** the thyroid link in Lee 2019 is verified for **alopecia areata** only. Two diffuse-loss studies found no TSH/free T4 association (EV-THY-36, EV-THY-37). This does not exclude other, independently documented thyroid-hair loss associations (for example EV-THY-01, overt hypothyroidism). Diffuse-loss thyroid signals should cite those specific claims rather than EV-THY-07.
- **EV-IRON-09:** evidence linking non-anaemic iron deficiency to hair loss is limited. Only 2 of 16 studies assessed hair loss, one positive and one null.
- **EV-IRON-01:** the pooled ferritin difference is withheld because the source prints the wrong unit.
- **EV-THY-02:** Chaker's 15%/70% figures were not verified and were dropped.

## Gaps where a rule relies on legacy text that has no verified DB claim (review issues ISS-R5-REC-01 to 05)
- S-SCAR-01: lichen planopilaris symptoms (itch, pain, burning). Legacy source: EV-SAFE-01.
- R-MID-PATTERN-01: the female pattern hair loss pattern description. Legacy source: EV-MID-03.
- T-THY-01: TSH diurnal and seasonal variation. Legacy source: EV-THY-05.
- S-VIRIL-01: premenopausal virilisation. The DB covers postmenopausal women only (EV-SAFE-03).
- S-EARLY-MENO-01: the 'menopause before 40 needs lab tests' clause is now covered by EV-MID-23 or EV-MID-18, not EV-MID-02.

## DB-side corrections staged in v0.1.2 (awaiting approval)
- `tables_delta/claims_update.csv` aligns 7 metadata fields with each claim's v2 primary source: the population field of EV-IRON-04, EV-IRON-05, EV-MID-02, EV-MID-03, EV-SAFE-03 and EV-THY-01, and EV-SAFE-03's limitations, which still described the premenopausal Endocrine Society guideline.
- `tables_delta/publications_update.csv` makes 11 fixes:
  - **PUB-0126 (Chaker, Hypothyroidism):** year corrected from 2024 to 2017. Its URL pointed to a different paper (Taylor 2024, PMID 39368843) and now points to PMID 28336049. It is now marked verified in full text (PMC6619426).
  - **PUB-0122, PUB-0123 and PUB-0124:** volume and page details filled in, and tier set to abstract only.
- Change log CHG-0427 onward. Review issues ISS-R5-REC-01 to 06.

Every claim's approval status is unchanged (`not_reviewed`, awaiting human and clinical approval).
## Round 5 integration status (checked on main 5d9ec8b, 2026-12-06)

### A. Database availability: what is on main
1. **The Round 5A and 5B evidence is on main.**
   - PR 48 (merge commit `7cfca6f`) added the 5A safety claims EV-SAFE-17 to 71, the 5B diet-iron claims EV-IRON-47 to 60, EV-IRON-06 v2, the handoff documents and validation.
   - PR 52 (`c86ccb8`) renumbered the DB's old EV-SAFE-10 to 16 to EV-SAFE-72 to 78.
   - PR 54 (`06da5fb`) added the 10 NotebookLM source files.
2. **`evidence_db/v0.1.2-staging/` holds every completed Round 5A and 5B update** as a delta on v0.1.1 (69 new claims, 1 revised claim, 50 new publications). This PR adds the 18-ID reconciliation fixes. It is still **staging**: no merged full v0.1.2 table set or release has been built, as the user asked. All rows are awaiting human and clinical approval.

### B. Engine integration: what Condition C actually uses
3. **C loads evidence DB v0.1.1 only.** `server/src/engine/evidence_db.ts` sets `DB_DIR` to `evidence_db/v0.1.1` and reads `mvp/evidence_mvp.csv` plus the manifest. No engine code references `v0.1.2`.
4. **No Round 5 evidence is loaded, retrieved or used in reports.** For example, EV-IRON-06 is not in the v0.1.1 MVP file at all (v1 was not_for_mvp), so neither version reaches C. C's v0.1.1 retrieval itself only adds a provider-brief list; it does not change signals, safety flags or narrative (see the Version C audit).
5. **Some evidence is intentionally excluded, and would stay excluded even if loaded.** The loader uses only rows marked `available_for_internal_evaluation`. In the staged manifest:
   - 53 safety rows are `blocked_pending_clinical_safety_signoff`.
   - 9 iron rows are `available_for_internal_evaluation_after_approval`.
   - 6 iron rows are `blocked_until_data_layer_adds_concepts`.

   This exclusion is by design, because nothing is approved yet. Separately, the safety rules on main are the PR #40 drafts, which cite `evidence.csv` EV-SAFE-05 to 14. Issue #55 asks the rules owner to review their escalation criteria.

### C. What Angel needs to change to integrate the latest version (after approval)
1. **Build or point to a merged table set.** Either the team approves a v0.1.2 release (v0.1.1 plus the deltas applied), or the loader reads v0.1.1 and overlays `v0.1.2-staging/mvp_delta/*` and `tables_delta/claims_revise.csv`, where EV-IRON-06 v2 replaces v1. Also update `DB_DIR` and `DB_SOURCE`.
2. **Change activation statuses only after approval.** Approved rows need `activation_status = available_for_internal_evaluation`. The loader should keep ignoring every other status. Safety rows must never be used for escalation until clinical sign-off.
3. **Handle the 18 shared IDs** using the table above. Show the DB v2 text and citation, never two texts for one ID. Remap the legacy bundles once their concepts exist.
4. **Accept web-page citations.** 36 staged safety rows link to MedlinePlus, CDC, NHS or Mayo pages, not DOIs (validation warning M04). The citation and fabrication checks must allow these links.
5. **Add the 16 proposed safety concepts** (for example SYM_CHEST_PAIN and HX_PREGNANT_CURRENT; see `concepts_proposed_additions_5A.csv`) before the safety triggers can match patient answers.
6. **Extend threshold matching beyond Ferritin and TSH** (for example Hb, TSAT, CRP, FSH and testosterone) if lab-driven retrieval should use them. This is optional and is the engineering team's decision.
