# Evidence review and evidence-dataset schema proposal (Step 2)

Dec 6, 2026 · Xiaoyang

## Summary

Recommendation: merge, don't replace. Build a claim-level evidence database of separate linked tables, and keep the engine's current `evidence.csv` as a generated export, so no rule breaks.

- **What we have:** 79 AI-reviewed candidate claim rows (R1 iron 20, R2 thyroid 37, R4 cross-domain 22) plus 127 Round 3 midlife claim rows. Every row links to one of 121 publications. Only 44 of the R3 rows were AI-reviewed; 83 are pending. None is human-approved. About half of all rows are not single findings: some are notes, and some hold several findings that must be split (section 3).
- **Against the 28 draft entries:**
  - 17 are now backed, either by the same paper verified in full text (6) or by a different verified source (11).
  - 5 conflict with or need qualifying by the verified evidence, and EV-IRON-01 must drop a number that is on hold. The most important: ferritin thresholds, thyroid–hair claims, and "hair loss around menopause".
  - 6 have no verified source in any round.
- **Not filled by any round:** evidence for the 3 BLOCKED safety rules is still missing or only partial.
- **Nothing here is human-approved.** NotebookLM "Supported" is recorded as AI verification only. Every claim starts as `not_reviewed`.
- **For discussion:** 12 decisions are listed in the last section. The ID scheme, the evidence-strength rubric and the engine's approval gate come first.

## 1. Evidence inventory (four rounds)

Eight files were supplied: a claims file and a publication-references file for each round. Together they hold 206 claim rows and 121 publications, plus one shared reference in R4. Every claim row links to a publication through its Publication ID. The four rounds use different layouts, so harmonizing them is part of the build. The earlier PROVISIONAL candidate workbooks (59 + 51 + 53 + 48 papers) were used only to look up PMIDs and DOIs.

| Round | File type | Unit | Rows | AI verification | Readiness / MVP use | Source access |
| --- | --- | --- | --- | --- | --- | --- |
| R1 Iron | Claims CSV | Claim (R1-C###), 1 per publication | 20 (C001–C021; C018 missing) | 17 Supported, 3 Partially | Free-text "MVP Usage Guidance"; 5 rows hold back specific numbers | 17 full text, 3 abstract |
| R2 Thyroid | Claims CSV | Claim (R2-C###), 1–3 per publication | 37 claims from 21 publications | 28 Supported, 2 Partially, 7 Unable | 18 Ready for human approval, 12 Requires qualification, 7 Pending full text | 30 full text, 7 unavailable |
| R3 Midlife | Claims xlsx + publication list xlsx | Claim (MC-###), 1–3 per publication (H-###) | 127 claims from 64 publications | 37 Supported, 7 Partially, 83 Pending (unverified, preserved); 20 publications verified in full text | Human-review flags HR-01 to HR-08 | Claim-level source location (file + page); AI discrepancy notes |
| R4 Cross-domain | Claims CSV | Claim (X-###-CL / -CG), 1–2 wordings per publication | 22 claims from 16 publications | 15 Supported, 3 Partially, 4 Unable | 15 Ready, 3 Requires qualification, 4 Pending (abstract only) | 18 full text, 4 abstract |

**Verification covered the Core claims only.** The full candidate inventory is larger, and the unverified rest is preserved:

| Round | Candidate claims | Core (audited) | Supplementary (preserved, unverified) | Excluded (kept for audit) | Pending | Uploaded here |
| --- | --- | --- | --- | --- | --- | --- |
| R1 Iron | 67 | 20 | 42 | 3 | 2 | Core only |
| R2 Thyroid | 85 | 37 | 46 | 2 | 0 | Core only |
| R3 Midlife | 127 | 44 (from H-001–H-020) | 83 (H-021–H-064) | 0 | in Supplementary | All |
| R4 Cross-domain | not stated | 22 | not stated | not stated | not stated | Core only |

So 123 AI-reviewed candidate claims are in hand (97 Supported, 15 Partially supported, 11 Unable to verify; none human-approved). Another 178 are preserved without verification, 95 of them not uploaded, plus R4's non-core claims, whose count is not stated. Figures are from the verification-statistics files.

**What the verified evidence says, by domain** (headline findings only):

- **Iron.**
  - ASH 2026 and WHO 2020 set ferritin as the main marker of iron stores (R1-C001, R1-C004). The cut-off is ≤30 ng/mL for menstruating women, or ≤50 with symptoms or risk factors. ASH lists diffuse non-scarring alopecia as a sign.
  - The Cochrane review finds that no single ferritin cut-off works for everyone (R1-C003).
  - The iron–hair evidence goes both ways:
    - Lower ferritin in women with alopecia (R1-C017, R1-C019) and in non-anaemic women with recent hair loss (R1-C010).
    - Null case-control results (R1-C016, R1-C020).
    - Hair does not always recover when ferritin is corrected (R1-C021).
- **Thyroid.**
  - TSH-first testing is well supported (R2-C002, R2-C006). Interpretation depends on age, assay and biotin (R2-C007, R2-C008, R2-C011 to R2-C013).
  - Hair loss is over-represented in overt hypothyroidism (R2-C019) but not in subclinical (R2-C014, R2-C015).
  - Several telogen effluvium (TE) cohorts show no thyroid difference (R2-C022 to R2-C024).
  - The strongest thyroid–hair link is autoimmune thyroid disease with alopecia areata (R2-C026, R2-C027).
- **Midlife.**
  - The verified sources set how menopause is identified: NICE NG23 (H-004) says no labs at age 45+, and STRAW+10 (H-005) stages by bleeding pattern.
  - Two key uncertainties stay open:
    - Age versus menopause as the cause of midlife hair change (H-013, H-015, H-017).
    - Whether hormone levels explain female pattern hair loss: the AE-PCOS report (H-014) finds androgens are usually normal.
  - Red-flag sources:
    - Frontal fibrosing alopecia (H-018).
    - Hyperandrogenism after menopause, with testosterone >5 nmol/L (H-019).
- **Cross-domain.**
  - Iron × thyroid:
    - Thyroid dysfunction and anaemia co-occur (X-002), but there is no causal effect within the normal range (X-001).
    - Overt hypothyroidism goes with heavier periods (X-007).
  - Iron × midlife:
    - Ferritin rises across menopause and partly reflects metabolic health (X-011, X-012).
    - Oestrogen therapy is linked to lower ferritin (X-013).
    - The ferritin–hair link may hold only before menopause (X-016, abstract only).
  - Thyroid × midlife:
    - Thyroid change at midlife tracks ageing, not menopause (X-006).
    - Oral oestrogen changes how thyroid tests read (X-009, X-010).

**Problems in the inputs to fix before building:**

- **Gaps in numbering.** The R1, R2 and R4 claim files hold only the Core claims, which is why the numbers skip. The rest are preserved but unverified and were not uploaded. R1-C018, for example, is Supplementary.
- **Bibliographic fields differ by round.**
  - R1 and R2 references have no journal column.
  - R3 packs the citation into one "Bibliographic Information" text. Some R3 rows have no title, only a PMID (e.g. H-030, H-033).
  - Guidelines without a PMID or DOI (NICE NG88 IRON-R1-005, NICE NG145 T-002) need a URL plus version date as their identifier.
- **Exact location sits at different levels.**
  - In R1 it is in the reference file only, so it is per publication.
  - R2 and R4 give it per claim and per publication.
  - R3 gives it per claim, with the PDF file name and page.
  - The schema stores it per claim–source pair and records which level it came from.
- **Publication ID schemes differ** (IRON-R1-###, T-###, H-###, X-###), and they differ again from the earlier candidate IDs (IR-, TH-, MH-, CD-). One publication table maps them all.
- **Duplicate and overlapping publications.**
  - Karakoyun 2025 appears as IR-053, MH-052 and H-063.
  - STRAW+10 was published in four journals (MC-012).
  - R4's extra reference "D2 T-033" (Garofalo 2023, PMID 38004184) pools X-004 as one of its studies, so the two must not be counted as independent. It is the same paper as R2's TH-026 / THY-026 / T-033 and R4's A01, so those aliases share one canonical ID. Garofalo 2023 and X-004 stay separate publications, linked by includes\_primary\_study.
- **R4 -CL and -CG rows** are two wordings of the same finding. Several -CG rows are relevance notes rather than findings (X-014-CG, X-015-CG).

## 2. Comparison with the 28 draft evidence entries

Of the 28 entries:

- 6 are the same paper, now verified in full text.
- 11 are backed by a different verified source, often a primary guideline in place of a review that cited it.
- 5 conflict with the verified evidence or need qualifying.
- 6 have no verified source.

Matching was by PMID, DOI and content. Status is one primary category per entry. The draft's two-digit IDs are kept as they are.

| Draft ID | Draft claim (short) | Draft source and read status | Verified match | Status | Proposed action |
| --- | --- | --- | --- | --- | --- |
| EV-IRON-01 | Lower ferritin in non-scarring alopecia, MD about −18.5 | Treister-Goltzman 2022, summary of full text | R1-C017 (same paper, full text) | Same paper verified | Keep the ID. Drop the number from the claim: R1-C017 says not to use the pooled MD until the ng/dL unit error is resolved |
| EV-IRON-02 | 59% below 30–40, 21% below 10–15 | Same | R1-C017 (same figures confirmed) | Same paper verified | Keep; add source location |
| EV-IRON-03 | Physiological ferritin threshold about 25 | Mei 2021, full text | R1-C008; R1-C006 (multi-country replication, numbers on hold) | Same paper verified | Keep; link R1-C006 as supporting |
| EV-IRON-09 | NAID symptoms incl. hair loss, evidence limited | Shamiya 2026, abstract | R1-C009 (now full text; hair loss in 1 study) | Same paper verified | Keep; update read status |
| EV-THY-08 | TSH is the best screening test | Garber 2012, abstract | R2-C006 (full text, Requires qualification) | Same paper verified | Keep; add the qualification (not enough in hospital or suspected central disease) |
| EV-MID-01 | STRAW+10 staging | Harlow 2012, full text | H-005 (publication verified, no claim row) | Same paper verified | Keep; record parallel publications (HR-06) |
| EV-IRON-04 | Ferritin <30 without inflammation, HMB as a reason to test | Auerbach 2025, abstract | R1-C001 ASH 2026, R1-C004 WHO 2020 | Backed by stronger source | Keep as a legacy bundle; split into separate claims sourced from ASH and WHO |
| EV-IRON-05 | HMB as a major cause of iron deficiency | Munro 2023, abstract | R1-C005 NICE NG88, R1-C007 | Backed by stronger source | Same as above |
| EV-THY-02 | Hypothyroid symptoms are non-specific | Chaker 2017 | R2-C015, R2-C018 (pending) | Backed by stronger source | Add DanThyr population data as a supporting source |
| EV-THY-03 | Reference ranges are statistical | Chaker 2017 | R2-C002 NICE, R2-C011 (TSH upper limit rises from about age 50 in women) | Backed by stronger source | Add; supports the NHANES age-band approach |
| EV-THY-05 | Biotin and timing affect TSH | Chaker 2017 | R2-C007, C008, C012, C013, C081 | Backed by stronger source (biotin part only) | Split biotin out; the diurnal part stays legacy |
| EV-MID-02 | Menopause identified without labs at 45+ | Kamp 2022 citing NICE | H-004 NICE NG23 (primary); H-003 POI guideline | Backed by stronger source | Cite NICE directly; note the H-003 conflict on POI testing |
| EV-MID-04 | Investigations usually not needed | Kamp 2022 | X-014-CG (broad lab panels low yield in TE), X-015 (labs do not track FPHL severity) | Backed by stronger source | Add supporting links |
| EV-SAFE-01 | Scarring alopecia features | Fechine 2022 | H-018 frontal fibrosing alopecia (FFA) part I | Backed by stronger source (FFA part) | Add H-018 |
| EV-SAFE-02 | FFA linked to perimenopause | Kamp 2022 | H-018 | Backed by stronger source | Cite H-018 |
| EV-SAFE-03 | Virilization points to a tumour | Martin 2018 (premenopausal) | H-019 (postmenopausal, testosterone >5 nmol/L) | Backed by stronger source | Add a postmenopausal claim; the draft covered only premenopausal women |
| EV-SAFE-04 | Alopecia areata linked to thyroid disease | Villasante 2015, abstract | R2-C026, R2-C027 (meta-analysis of 50 studies) | Backed by stronger source | Cite the meta-analysis |
| EV-IRON-08 | Ferritin cut-offs 27.5 and 29.4 in hair loss | Rasheed 2013, abstract | None. Contrary: R1-C016, R1-C020 (null) | Conflict / qualify | Keep only as low-weight; R-IRON-LAB-02 should not rest on it |
| EV-THY-01 | Hair loss among hypothyroid symptoms | Chaker 2017 | R2-C019 (overt: yes); R2-C014 (subclinical: no excess) | Conflict / qualify | Restrict to overt hypothyroidism |
| EV-THY-07 | Hair loss in both hypo- and hyperthyroidism | Owecka 2024 | R2-C023, C024 (no TSH difference in chronic TE); R2-C026 (AA part holds) | Conflict / qualify | Split: AA–autoimmunity supported; diffuse loss–thyroid weak or null |
| EV-MID-03 | FPHL commonly presents around menopause; androgens normal | Kamp 2022 | H-014 (androgen part); H-013, H-015, H-017 (age versus menopause unresolved) | Conflict / qualify | Keep the androgen part; reword timing as "rises with age" |
| EV-MID-05 | Hair disorders more frequent after menopause | Gupta 2025, abstract | H-042 (unverified); same age-confounding caveat | Conflict / qualify | Mark as a review claim; add the confounding note |
| EV-IRON-06 | Vegetarians have lower ferritin | Haider 2017, abstract | None | No verified source | Keep (R-IRON-SYM-01 uses it); needs a diet search |
| EV-IRON-07 | 46.5% low ferritin in TE cohort | Karakoyun 2025, full text | H-063 (listed, unverified) | No verified source | Keep; verify in R3 |
| EV-THY-04 | TPO antibodies about 11%, predict progression | Chaker 2017 | None | No verified source | Keep; R-THY-LAB-03 depends on it |
| EV-THY-06 | Perimenopause mimics hypothyroid symptoms | Chaker 2017 | X-006 is related but not the same | No verified source | Keep |
| EV-TIME-01 | Telogen effluvium (TE) starts 2–4 months after trigger | Malkud 2015 | None | No verified source | Gap: T-TIME-01 depends on it |
| EV-TIME-02 | TE triggers and basic work-up | Malkud 2015 | None | No verified source | Gap |

**Conflicts that affect rules directly:**

1. **Ferritin bands.** The rules use <15 (safety), 15–25 (low stores) and 25–40 (worth discussing).
   - ASH 2026 (R1-C001) suggests ≤30 and advises against ≤15 as the diagnostic cut-off. It allows ≤50 with symptoms, and lists diffuse alopecia as a sign.
   - Q-IDeA (R1-C010) finds hair loss linked at ≤15 and ≤20, but not at ≤50.
   - Olsen (R1-C020) finds iron deficiency is no more common in FPHL or chronic TE at any cut-off.
   - So the evidence supports the bands only loosely. Changing them is a rule decision, not an evidence decision.
2. **Ferritin after age 50.**
   - Ferritin rises across menopause and partly reflects fatty liver and obesity (X-011, X-012).
   - Oestrogen therapy lowers it (X-013).
   - The ferritin–hair link may hold only before menopause (X-016 abstract; R1-C020 by menopausal stratum).
   - Together these support and strengthen UNC-AGE-01.
3. **Thyroid and diffuse hair loss.** The verified evidence is mostly null for subclinical disease and chronic TE. Signals like R-THY-SYM-01 should stay low confidence, and the brief should cite the null findings too.
4. **POI testing.** NICE NG23 (H-004) and the POI guideline (H-003) differ on confirming early menopause (HR-01). This affects the wording of S-EARLY-MENO-01.

**Gaps no round fills:**

- **BLOCKED safety rules.**
  - S-BLEED-01: only partial, from R1-C005 (NICE NG88 HMB assessment), H-010 (SWAN bleeding patterns) and X-007. Nothing sources "a pad every hour" as a red flag.
  - S-PMB-01 (bleeding after menopause) and S-ANEMIA-01 (fainting, breathlessness): no verified source in any round.
- **TE trigger timing**, used by T-TIME-01/02.
- **Diet as an iron risk factor**, used by R-IRON-SYM-01.

**New evidence the draft lacked, most useful for the engine:**

- Negative and null iron–hair studies: R1-C016, R1-C020, R1-C021.
- Biotin and assay interference: R2-C007, R2-C012.
- Age- and platform-specific TSH ranges: R2-C011.
- Oral oestrogen changing thyroid tests: X-009, X-010. This suggests a new missing-information item: ask about oral MHT before reading TSH or T4.
- Ferritin across menopause: X-011 to X-013.

## 3. Proposed dataset schema

One evidence entry is one **claim**. A claim is a single scientific statement that can be checked on its own. It covers one relationship, recommendation, definition or measurement, in one stated population, with one finding direction, and it may cite many publications.

- A guideline with 5 recommendations gives up to 5 claims.
- A paper with both positive and null results gives separate claims. Q-IDeA gives three: hair loss at ≤20 (positive), hair loss at ≤50 (null) and fatigue (null).
- Two wordings of one finding (R4 -CL and -CG) become one claim; both wordings are kept in its history.

**Evidence versus rules.** The evidence tables hold only what the literature says. They never hold logic, triggers or app actions. Rules stay in `rules.csv` and point at claims through a link table, as described below.

### From original rows to atomic claims (traceability)

The original files are kept, not edited. Two staging tables sit between them and the evidence entries, so every evidence entry can be traced back to the original Claim ID, Publication ID and source location.

1. **`source_claims`**: one row per original claim row, copied word for word with every original column. Keys are the original `Claim ID` (R1-C001, R2-C012, MC-041, X-011-CL) and `Publication ID`. Nothing is renamed or dropped. Each row also records \`candidate\_tier\` (Core, Supplementary, Excluded, Pending, as the round classified it) and \`audit\_status\` (\`audited\` or \`preserved\_unverified\`). Unaudited rows can be loaded as they arrive, but their claims get \`mvp\_readiness = not\_audited\` and are never exported to the engine.
2. **`claim_derivation`**: one row per link from an original row to an evidence entry, with these fields:
   - `source_claim_id` and `evidence_id`.
   - `derivation`, one of:
     - `as_is`
     - `split` (one original row gives several entries)
     - `merged` (several rows give one entry, e.g. X-011-CL + X-011-CG, or the same NICE finding in MC-007, MC-008 and MC-009)
     - `metadata`: a relevance-only note or duplicated content. It is kept as a research note and not counted as independent evidence.
     - `excluded` (with a reason)
   - `part` (a, b, c… for splits).
   - `wording_used`: original, corrected or formalized.
   - `derived_by`, `derived_on`.
3. **`claims`**: the atomic evidence entries the engine can use.

**When to split an original row.** Split when the row holds any of the following:

- More than one finding direction. R1-C010 has hair loss at ≤20 (positive), hair loss at ≤50 (null) and fatigue (null).
- Different results in different subgroups or study designs. R1-C012 reports RCTs positive and cross-sectional studies null. X-001-CL reports an association for diagnosed hypothyroidism but a null MR result.
- More than one threshold or recommendation. R1-C001 (ASH) holds ≤30, ≤50 with symptoms, ferritin + TSAT in inflammation, and diagnosis irrespective of anaemia. MC-008 holds four NICE recommendations.
- A finding plus advice. X-005-CL pairs an iron–LT4 interaction with "separate dosing". X-010-CL pairs a finding with "check TSH after starting". The advice is kept but marked as treatment content.
- Two linked findings. MC-017: FSH rises about 6 years before the final period, and E2 falls about 2 years before.

**When not to split:**

- Several numbers that describe one finding.
- Subgroups that agree. These become conditions on the one entry. R1-C020's null result holds in both pre- and postmenopausal strata.

**Rows that are not findings** are linked as `metadata` and kept as research notes on the publication or claim. They are never deleted, but they do not count as independent evidence.

A relevance-only row that NotebookLM verification later turned into a source-supported claim is assessed on its own, not dropped automatically. R1 HR-010 lists six such rows: R1-C003, C010, C012, C014, C015 and C016. All six qualify; R1-C014 is held until its full text is read.

Examples of metadata rows:

- MC-012 (parallel publications of STRAW+10).
- MC-127 (publisher version notice).
- X-015-CG ("unique three-domain dataset").
- The short relevance labels that pair with most R3 claims (MC-023, MC-029, MC-031).

A first pass suggests about half of the 127 R3 rows are notes or duplicates of the claim beside them. About 30 rows across all rounds need splitting. Exact counts come from the build.

**Fields added to `claims` for traceability and use:**

- `origin_claim_ids` and `origin_pub_ids` (list): copied from `claim_derivation`, for quick lookup.
- `applies_when` (text): conditions the finding depends on, e.g. "non-anaemic; menstruating; no inflammation".
- `ai_discrepancy_notes` (text): where the AI tools disagreed, from R3's "Discrepancies Between AI Interpretations".
- `output_scope` (enum): `patient_and_clinician` | `clinician_only` | `research_only`. Medication or treatment content (X-005, X-010, MC-119, R2-C016) is kept but never reaches patient text, because the app must not give treatment advice.
- `contains_treatment_content` (bool): lets the boundary checker block it.

**Traceability check.** The build fails if a claim exported to the engine is missing any of these:

- At least one `primary` source with a PMID, DOI or versioned URL.
- An `exact_location`.
- A `claim_derivation` link to an original row.

### Publication identity

Each publication gets one canonical `pub_id`, matched on identity rather than round IDs. Match on PMID first, then DOI, then normalized title (lower case, no punctuation) plus year. Guidelines without either use the issuing body, code and version date (e.g. NICE NG145, Oct 2023). Matches on title alone go to a reviewer before they are merged.

A new table, **`publication_aliases`**, keeps every original identity, one row per original ID:

| Field | Type | Definition |
| --- | --- | --- |
| `pub_id` | string | Canonical ID |
| `alias_id` | string | Original ID as written, e.g. TH-026, THY-026, T-033, "D2 T-033", A01 |
| `source_round` | enum | R1 \| R2 \| R3 \| R4 \| draft |
| `id_system` | text | Claude candidate, merged screening, reconciled, verification file |
| `classification` | text | As given in that round: Core, Supplementary, Pending, Optional high-priority |
| `role_in_round` | text | E.g. "supplementary in R2; prioritized as cross-domain core reference in R4" |
| `domains_in_round` | text | Domain or cross-domain pair that round assigned |
| `source_file` | text | File the alias was read from |

Example: Garofalo 2023 (PMID 38004184, DOI 10.3390/nu15224790) becomes one `pub_id` with five aliases: TH-026, THY-026, T-033 (R2) and A01, "D2 T-033" (R4). Its classification history is kept, Supplementary in R2 and Core in R4, so the cross-domain provenance is not lost.

### Review issues, excluded values and overlaps

The four human-review files hold 37 issues: R1 12, R2 9, R3 8 and R4 8. The original IDs repeat across rounds (HR-01 in R2 and R3, HR-001 in R1 and R4), so each issue gets a round-scoped key.

**`review_issues`**, one row per issue:

| Field | Type | Definition |
| --- | --- | --- |
| `issue_id` | string | e.g. ISS-R2-HR-05 (round + original ID) |
| `origin_issue_id` | string | As written, e.g. HR-05 |
| `issue_type` | enum | `unit_error` \| `internal_inconsistency` \| `disputed_value` \| `guideline_divergence` \| `conflicting_evidence` \| `overlapping_studies` \| `selection_bias` \| `unsupported_wording` \| `full_text_unavailable` \| `errata_pending` \| `coi` \| `scope_reformulation` |
| `description` | text | The issue, as recorded |
| `retained_findings` | text | What is independently supported and kept |
| `judgment_required` | text | The human or clinical decision needed |
| `recommended_action` | text | As recorded |
| `blocks_mvp` | bool | True if linked claims must not be exported until it is resolved |
| `status` | enum | `open` \| `resolved` \| `accepted_as_is` |
| `resolution`, `resolved_by`, `resolved_on` | text, text, date | Filled by a person, never by the build |

**`issue_links`** ties each issue to every original claim ID, evidence ID and `pub_id` it affects (many to many). One issue can cover nine publications, as R1 HR-012 does.

**`excluded_values`** replaces the free-text `values_on_hold` field, one row per value:

| Field | Type | Definition |
| --- | --- | --- |
| `value_id` | string | Key |
| `evidence_id`, `pub_id`, `issue_id` | string | What the value belongs to, and why it is held |
| `quoted_value` | text | Exactly as printed, e.g. "MD = -18.51 ng/dL" or "OR 3.24 vs 2.02" |
| `location` | text | Where it is printed |
| `mvp_use` | enum | `exclude` \| `use_with_flag` \| `use` |
| `reason` | text | Unit error, abstract vs table conflict, unread erratum, and so on |
| `resolved_value` | text | Filled only after a person checks the source; never a silent conversion |

The build fails if any excluded value appears in claim text, a summary or the export.

**`publication_overlaps`** stops one dataset being counted twice. It keeps both sides of each overlap:

| Overlap from the review files | `relation` |
| --- | --- |
| Vaucher 2012 (IRON-R1-013) pooled in Houston 2018 (011) and Yokoi 2017 (012), which use opposite effect signs | `includes_primary_study` |
| X-003 (EPIC-Norfolk) is one of the 16 cohorts in X-002 | `includes_primary_study` |
| X-004 (Di@bet.es) is a primary study inside Garofalo 2023 | `includes_primary_study` |
| H-011 systematic review includes H-012, H-013 and H-016 | `includes_primary_study` |
| H-006, H-008 and H-010 come from SWAN; T-010, T-012 and T-013 from DanThyr | `same_cohort` |
| STRAW+10 in four journals (H-005) | `parallel_publication` |

Claims also get an `effect_sign_convention` field (e.g. "negative SMD = improvement"), because Houston and Yokoi report the same direction with opposite signs.

Guideline disagreements are kept side by side as `claim_relations` with relation `diverges_from`, never merged into one rule. Examples are NICE NG145 versus BMJ 2019 on treating subclinical hypothyroidism (R2 HR-05) and NICE NG23 versus ASRM/ESHRE on POI testing (R3 HR-01).

### Open human-review items

None of these is decided here. They group into three kinds of work.

| Kind | Items | Who |
| --- | --- | --- |
| Get full text, errata or supplements | IRON-R1-006 + erratum PMID 40617242, -014, -021; T-007 (+ 3 letters), T-012, T-019, T-043; T-004/T-005 errata; T-008 supplements S1–S6; H-009 erratum PMID 40780237; H-017 comment PMID 12000401; X-003, X-005, X-016 | You (manual PDF upload) |
| Approve or correct claim wording | R1 HR-010 (6 formalized claims); R2 HR-04 (replace R2-C022); R4 HR-007 (X-007-CG, X-015-CG); R3 MC-005 age correction | You |
| Clinical or scientific judgment | R2 HR-05 (NICE vs BMJ on SCH); R2 HR-06 (alopecia areata screening trigger); R2 HR-03 (keep or downgrade the biased TE cohort); R2 HR-02 (unblinded dermoscopy study); R3 HR-01 (POI dual rule); R4 HR-006 (progestogen type as effect modifier); R4 HR-001 (weighting overlapping thyroid–anaemia cohorts) | You + clinician |

### Tables

| Table | One row is | Key | Links to |
| --- | --- | --- | --- |
| `publications` | One publication (or guideline web page) | `pub_id` | — |
| `claims` | One evidence entry | `evidence_id` | — |
| `claim_sources` | One claim–publication pair, with exact location | `claim_id` + `pub_id` | claims, publications |
| `claim_thresholds` | One numeric cut-off stated by a source | `threshold_id` | claims, publications |
| `claim_relations` | One link between two claims | `from_id` + `to_id` + `relation` | claims |
| `legacy_id_map` | One old ID mapped to its successors | `legacy_id` + `evidence_id` | claims |
| `rule_evidence` | One rule–claim link (owned by the rules team) | `rule_id` + `evidence_id` | rules.csv, claims |
| `change_log` | One change to any row | `change_id` | any table |
| `vocab` | One allowed value of a controlled field | `field` + `value` | — |

Store these, plus the two staging tables above, as CSV in git, the same as today. Git history gives a full audit trail, and the build script checks every link.

### `claims` fields

| Field | Type | Req. | Definition and rationale |
| --- | --- | --- | --- |
| `evidence_id` | string | yes | Stable, never reused. Format `EV-<DOMAIN>-<n>`, e.g. EV-IRON-10. The 28 draft IDs keep their numbers, so rules keep working |
| `claim_version` | int | yes | Goes up by 1 when the claim's meaning changes. Typo fixes don't count |
| `record_status` | enum | yes | `active` \| `superseded` \| `retired` \| `legacy_bundle` (an old entry that bundles several claims) |
| `superseded_by` | list of IDs | no | Where a superseded or retired claim went |
| `domain_primary` | enum | yes | `iron` \| `thyroid` \| `midlife` \| `cross_domain` \| `hair_scalp` \| `safety` \| `timing` |
| `domains_linked` | list of enum | no | Every domain the claim touches, e.g. `iron;midlife` for X-011. Keeps the cross-domain information even before the engine can use it |
| `claim_type` | enum | yes | `association` \| `null_association` \| `diagnostic_threshold` \| `diagnostic_accuracy` \| `guideline_recommendation` \| `definition` \| `prevalence` \| `causal_inference` \| `intervention_effect` \| `assay_interference` \| `natural_history` |
| `claim_text` | text | yes | The scientific statement, written at the level the source supports. Uses the corrected or formalized wording when there is one |
| `finding_direction` | enum | yes | `positive` \| `negative` \| `null` \| `mixed` \| `inconclusive` \| `not_applicable` (definitions, guidance) |
| `effect_summary` | text | no | Key numbers with units and confidence intervals, only the ones cleared for use |
| `values_on_hold` | text | no | Numbers that must not be quoted yet and why, e.g. R1-C017's ng/dL MD or X-011's slopes |
| `population` | text | yes | Who was studied, as the source states it |
| `sex` | enum | yes | `female` \| `mixed` \| `male` |
| `age_min`, `age_max` | int | no | Studied age range in years |
| `life_stage` | list of enum | yes | `reproductive` \| `perimenopause` \| `postmenopause` \| `pregnancy_postpartum` \| `any` \| `not_stated`. Uses the same words as the record field `patient.life_stage` |
| `setting` | enum | no | `population` \| `primary_care` \| `specialist_clinic` \| `blood_donor` \| `trial` \| `mixed` |
| `exclusions` | text | no | E.g. "CRP >5 mg/L excluded" |
| `hair_phenotype` | list of enum | no | `TE` \| `chronic_TE` \| `FPHL` \| `AA` \| `FFA` \| `LPP` \| `nonscarring_unspecified` \| `none` |
| `biomarkers` | list | no | Engine test names: `Ferritin`, `TSH`, `Free T4`, `TPO antibodies`, plus `Hb`, `TSAT`, `CRP`, `FSH`, `Estradiol`, `Testosterone`, `AMH` |
| `concept_ids` | list | no | Symptom and history concepts from `data_layer/concepts/concepts.csv`, e.g. `SYM_FATIGUE`. This is what lets the engine retrieve evidence by symptom |
| `study_design` | enum | yes | `guideline` \| `systematic_review_MA` \| `IPD_MA` \| `RCT` \| `cohort` \| `case_control` \| `cross_sectional` \| `MR` \| `case_series` \| `narrative_review` \| `expert_consensus` \| `lab_method` |
| `source_reported_certainty` | text | no | Certainty as the source states it, e.g. "GRADE low, conditional". Never our own judgment |
| `directness` | enum | yes | `direct_hair_outcome` \| `biomarker_only` \| `extrapolated` |
| `consistency` | enum | no | `consistent` \| `mixed` \| `conflicting` \| `single_study`. Set from `claim_relations` |
| `evidence_grade` | enum | no | Left empty until the team approves a rubric (decision 4). Not the same as AI verification |
| `limitations` | text | yes | Biases, confounders, heterogeneity |
| `unsupported_conclusions` | text | yes | What must not be said. The boundary checker and reviewer agent can use it |
| `clinician_summary` | text | no | One or two sentences for the clinician brief, with numbers and caveats |
| `patient_summary` | text | no | Plain language, no diagnosis, medicine or dose, readable by an 8th-grade reader |
| `mvp_readiness` | enum | yes | `ready_for_human_approval` \| `requires_qualification` \| `pending_full_text` \| `not_for_mvp` \| not\_audited. Harmonizes the R1/R2/R4 readiness columns |
| `ai_verification_status` | enum | yes | `supported` \| `partially_supported` \| `unable_to_verify` \| `contradicted`. The NotebookLM result, kept apart from human approval |
| `ai_verification_method` | text | yes | E.g. "ChatGPT + Claude search, reconciled; NotebookLM claim check" |
| `ai_verified_on` | date | yes | When the AI check ran |
| `human_review_status` | enum | yes | `not_reviewed` \| `approved` \| `approved_with_edits` \| `rejected`. Every claim starts at `not_reviewed` |
| `human_reviewer`, `human_reviewed_on` | text, date | no | Who approved, and when |
| `clinician_review_status` | enum | yes | Same values, kept separate: a scientific reviewer and a clinician may differ |
| `next_review_due` | date | no | E.g. 12 months after approval, or sooner for a living guideline |
| `provenance` | text | yes | Origin round and row IDs, e.g. "R4 X-011-CL + X-011-CG" |

### `publications` fields

Key fields:

- **IDs:**
  - `pub_id` (e.g. PUB-0001).
  - `origin_pub_ids`: all original IDs kept, e.g. "IRON-R1-017; IR-040" or "H-063; IR-053; MH-052".
- **Bibliography:** `title`, `authors`, `year`, `journal`, `pmid`, `doi`, `pmcid`, `isbn_or_guideline_code` (e.g. NICE NG88), `publication_type`.
- **Links:**
  - `source_url` (the original URL as given).
  - `full_text_file` (the imported PDF or file).
  - `notebook_import_status`.
- **Version (for guidelines and living documents):** `version_date` (e.g. NICE NG145 updated Oct 2023).
- **Source text:** `bibliographic_raw`, which keeps R3's original citation string as given.
- **Duplicates:**
  - `cohort_family` (e.g. SWAN, DanThyr, NHANES, UK Biobank).
  - `parallel_publication_of`.
  - `includes_pub_ids`: for reviews, e.g. Garofalo 2023 includes X-004. This stops one dataset being counted twice (HR-06).
- **Checks:** `full_text_access`, `retraction_checked_on`, `retracted`, `erratum`, `coi_flag` (HR-08).

### `claim_sources` fields

- **Keys:** `claim_id`, `pub_id`.
- **`source_role`:** `primary` | `supporting` | `contradicting` | `qualifying` | `secondary_citation`.
- **`exact_location`:** e.g. "Rec 2–3; Table 1" or "s00404-026-08628-4.pdf: Table 4 (p. 11)".
- **`location_level`:** `claim` | `publication` | `none`. R1 locations are publication-level until refined.
- **`location_from`:** which file the location came from.
- **Source details:** `quoted_values`, `access_level_used`, `citation_accuracy`.
- **Per-source verification:** `verified_by`, `verified_on`.

One claim can have many rows here. MC-079 (H-041) and MC-089 (H-046) both say HRT should not be started for hair alone, so they become one claim with two sources.

### `claim_thresholds` fields

- **Keys:** `threshold_id`, `claim_id`, `pub_id`.
- **The cut-off:** `biomarker`, `operator` (`<` | `≤` | `>` | `≥` | `range`), `value`, `value_high`, `unit`, `unit_canonical`, `value_canonical`.
- **`threshold_role`:** `diagnostic` | `population_percentile` | `hair_study_cutoff` | `red_flag` | `research_only`.
- **When it applies:** `applies_when` (e.g. "menstruating; no inflammation"), `life_stage`, `age_min`, `age_max`.
- **Strength and location:** `source_strength` (e.g. "conditional, low certainty"), `exact_location`.

Later, rules can read their numbers from here (by threshold\_id) instead of hard-coding them. The rule still decides which threshold to use.

### `claim_relations` and `rule_evidence`

- `claim_relations.relation`: `supports` | `contradicts` | `qualifies` | `supersedes` | `same_cohort` | `mechanism_for` | `cross_domain_link`, plus a one-line `note`.
  - Example: R1-C020 `contradicts` R1-C017 (prevalence, not mean ferritin).
  - Example: X-007 `cross_domain_link` with R1-C005 (thyroid → bleeding → iron).
- `rule_evidence.role`: `basis` | `threshold_source` | `uncertainty` | `contradicting` | `safety_escalation`.
  - This lets a rule cite opposing evidence without the citation checker rejecting it.

## 4. Example entries from the supplied evidence

These five examples show the shape only. They are not dataset rows. Their IDs are illustrative, and the patient and clinician wording is a draft for review. All facts come from the verification files.

**Example A: a guideline threshold claim with threshold rows** (from R1-C001; it strengthens legacy EV-IRON-04)

```yaml
evidence_id: EV-IRON-10
claim_version: 1
record_status: active
domain_primary: iron
domains_linked: [iron, hair_scalp]
claim_type: guideline_recommendation
claim_text: >
  ASH 2026 suggests a serum ferritin threshold of <=30 ng/mL (rather than <=15)
  to diagnose iron deficiency in adults and menstruating individuals; remarks note
  <=50 ng/mL is appropriate with iron-deficiency symptoms or ongoing risk factors.
  Iron deficiency can be diagnosed irrespective of anaemia.
finding_direction: not_applicable
effect_summary: "Adult DTA review (17 studies, n=5,327): <=15 sens 0.41/spec 0.99; <=30 0.67/0.96; <=50 0.89/0.86"
values_on_hold: "Supplementary figures 38%/88% and 91%/70%: confirm before use"
population: "Non-menstruating adults, menstruating and pregnant individuals, adults with inflammation"
sex: mixed
life_stage: [reproductive, postmenopause]
biomarkers: [Ferritin, TSAT, CRP]
concept_ids: [SYM_HEAVY_PERIODS, HAIR_DIFFUSE_SHED]
study_design: guideline
source_reported_certainty: "Conditional; low certainty for thresholds"
directness: biomarker_only
limitations: "Low-certainty evidence for thresholds; inflammation guidance not transferable to healthy women with mildly raised CRP"
unsupported_conclusions: "Ferritin <=50 causes hair loss or is a validated hair-specific threshold"
clinician_summary: "ASH 2026: ferritin <=30 ng/mL (<=50 with symptoms such as diffuse non-scarring alopecia, or HMB) suggests iron deficiency; conditional, low certainty."
patient_summary: "Iron stores are usually checked with a blood test called ferritin. Experts now use higher cut-offs than before, especially for women with symptoms or heavy periods."
mvp_readiness: ready_for_human_approval
ai_verification_status: supported
human_review_status: not_reviewed
clinician_review_status: not_reviewed
provenance: "R1-C001 (ChatGPT inventory + both reconciliation notes)"
# claim_sources: (EV-IRON-10, PUB ASH 2026, primary, "Rec 2-3, Remarks; Table 1; Good Practice Statement")
# claim_thresholds:
#   TH-001  Ferritin <= 30 ng/mL  diagnostic  applies_when: adults/menstruating, no inflammation
#   TH-002  Ferritin <= 50 ng/mL  diagnostic  applies_when: ID symptoms, HMB/AUB, ongoing risk factors
#   TH-003  Ferritin < 100 ng/mL or TSAT < 20%  diagnostic  applies_when: anaemia of inflammation
# legacy_id_map: EV-IRON-04 -> EV-IRON-10 (mapping_type: strengthened_by)
```

**Example B: a negative finding linked to a positive one** (from R1-C020)

```yaml
evidence_id: EV-IRON-11
domain_primary: iron
domains_linked: [iron, hair_scalp, midlife]
claim_type: null_association
claim_text: >
  In 457 Caucasian women (FPHL, chronic TE and healthy controls), iron deficiency was not
  more prevalent in FPHL or chronic TE than in controls at ferritin cut-offs of <=15, <=40
  or <=70 ug/L, in both premenopausal and postmenopausal strata.
finding_direction: null
effect_summary: "<=40 ug/L premenopausal: FPHL 58.8%, CTE 63.8%, controls 72.3% (NS)"
life_stage: [reproductive, postmenopause]
hair_phenotype: [FPHL, chronic_TE]
study_design: case_control
directness: direct_hair_outcome
limitations: "Caucasian only; clinic recruitment; small control groups (47 pre, 29 post)"
unsupported_conclusions: "Iron deficiency never contributes to hair loss in an individual"
mvp_readiness: ready_for_human_approval
ai_verification_status: supported
human_review_status: not_reviewed
# claim_relations:
#   EV-IRON-11 contradicts EV-IRON-01  note: "prevalence vs controls, not mean ferritin"
#   EV-IRON-11 qualifies  EV-IRON-02
# rule_evidence: (R-IRON-LAB-02, EV-IRON-11, role: contradicting)
```

**Example C: one paper split into atomic claims** (from R2-C012, C013 and C081; it strengthens EV-THY-05)

```yaml
- evidence_id: EV-THY-10
  claim_type: assay_interference
  claim_text: "Biotin 10 mg/day for 8 days distorted TSH, FT4 and TT3 on streptavidin-biotin immunoassays (Roche, Siemens), peaking 2 h after the dose; LC-MS/MS was unaffected."
  finding_direction: positive
  effect_summary: "Roche TSH -34% day 1 at 2 h; FT4 +12%; TT3 +35%"
  biomarkers: [TSH, Free T4]
  concept_ids: []   # concepts.csv has no biotin concept yet; the engine matches term group BIOTIN
  directness: biomarker_only
  mvp_readiness: ready_for_human_approval
- evidence_id: EV-THY-11
  claim_type: assay_interference
  claim_text: "Biotin interference is platform-specific; the Abbott result is disputed."
  mvp_readiness: requires_qualification
# legacy_id_map: EV-THY-05 -> EV-THY-10, EV-THY-11 (mapping_type: split_partial; diurnal part stays on EV-THY-05)
```

**Example D: a cross-domain claim from two wordings** (from X-011-CL and X-011-CG)

```yaml
evidence_id: EV-XD-01
domain_primary: cross_domain
domains_linked: [iron, midlife]
claim_type: association
claim_text: >
  In 1,885 Korean women followed through natural menopause, ferritin rose steeply around
  the final menstrual period and kept rising while iron, TSAT and Hb plateaued; ferritin
  above the TSAT-predicted level was associated with fatty liver, obesity and dysglycaemia.
finding_direction: positive
values_on_hold: "Slope coefficients: abstract 2.10/20.27/9.34 vs Table 2 1.945/20.732/9.354"
age_min: 31
age_max: 56
life_stage: [perimenopause, postmenopause]
biomarkers: [Ferritin, TSAT, Hb]
study_design: cohort
unsupported_conclusions: "Life-stage-specific ferritin deficiency cut-offs"
clinician_summary: "After menopause a 'normal' or high ferritin may partly reflect metabolic factors rather than iron sufficiency."
provenance: "R4 X-011-CL + X-011-CG (two wordings merged)"
# claim_sources: exact_location "Abstract; Results Tables 1-3; Discussion"
# claim_relations: supports UNC-AGE-01 basis (via rule_evidence role: uncertainty);
#                  cross_domain_link with X-012, X-013
```

**Example E: one original row split into atomic entries** (from R1-C010, publication IRON-R1-010)

```yaml
source_claims:  # kept verbatim
  - source_claim_id: R1-C010
    origin_pub_id: IRON-R1-010
claim_derivation:
  - {source_claim_id: R1-C010, evidence_id: EV-IRON-12, derivation: split, part: a, wording_used: formalized}
  - {source_claim_id: R1-C010, evidence_id: EV-IRON-13, derivation: split, part: b, wording_used: formalized}
  - {source_claim_id: R1-C010, evidence_id: EV-IRON-14, derivation: split, part: c, wording_used: formalized}
claims:
  - evidence_id: EV-IRON-12
    claim_type: association
    finding_direction: positive
    claim_text: "In 554 non-anaemic menstruating women aged 18-50, ferritin <=15 ug/L (OR 2.19, p=0.02) and <=20 ug/L (OR 2.26, p<0.01) were associated with self-reported recent hair loss (multivariate)."
    applies_when: "non-anaemic (Hb >=12 g/dL); menstruating; no chronic disease"
    limitations: "Cross-sectional; self-reported hair loss; 95% CIs not reported"
  - evidence_id: EV-IRON-13
    claim_type: null_association
    finding_direction: null
    claim_text: "In the same study, ferritin <=50 ug/L was not associated with recent hair loss after adjustment (p=0.11)."
  - evidence_id: EV-IRON-14
    claim_type: null_association
    finding_direction: null
    claim_text: "In the same study, fatigue (yes/no) showed no association with ferritin at any cut-off."
# claim_sources (all three): pub IRON-R1-010, exact_location from the R1 reference file, location_level: publication
# claim_relations: EV-IRON-13 qualifies EV-IRON-12; EV-IRON-14 qualifies R-IRON-SYM-02's basis (fatigue)
```

A Round 3 paper verified only as a publication (e.g. H-004 NICE NG23) gets a `publications` row now. Its claims are extracted later, each starting at `pending_full_text` or `ready_for_human_approval`.

## 5. Merge plan and engine integration

The database becomes the source of truth. A build script exports today's `evidence.csv` format from it, so the engine and the 37 rules run unchanged in the first step.

**Merge steps:**

1. Load all eight files unchanged into `source_claims` and a raw publications table. Nothing is edited at this stage.
2. Build `publications` from the four reference files plus the draft's 18 papers. Keep every original Publication ID, parse R3's citation strings, and merge true duplicates (Karakoyun; the aliases of Garofalo 2023). Keep STRAW+10 parallel versions and Garofalo 2023 vs X-004 as separate publications, linked in publication\_overlaps.
3. Load the 28 draft entries as they stand, with their IDs, `human_review_status = not_reviewed` and `provenance = draft AM-UW 2026-12-05`.
4. Classify each of the 206 original rows as `as_is`, `split`, `merged`, `metadata` or `excluded`. Then create the atomic claims (EV-IRON-10 onward) with their `claim_derivation` links.
5. Fill `legacy_id_map` and `claim_relations` from the comparison in section 2. Each map row carries a type: `same_claim`, `strengthened_by`, `split`, `qualified_by` or `contradicted_by`.
6. Apply the section 2 corrections to the draft entries as new `claim_version`s, not overwrites. For example, the number comes out of EV-IRON-01, and EV-THY-01 is limited to overt hypothyroidism.
7. Run the traceability check. Every exported claim must reach an original row, a publication and an exact location.

**Engine and repo changes, in order.** None is made yet; each needs team sign-off.

| # | Change | Where | Why |
| --- | --- | --- | --- |
| 1 | Add an `evidence_db/` folder with the tables and a `build_evidence.py` that validates them and exports `evidence.csv` (same 10 columns + extras) | new folder; `drafts/rules_evidence/` | Keeps the loader and rules working on day one |
| 2 | Validation in the build: every rule's evidence\_id exists and is not retired; no `values_on_hold` number appears in claim or summary text; every approved claim has a source with an exact location; vocab values are legal | `build_evidence.py`, tests | Catches broken links before the engine sees them |
| 3 | Map `cross_domain`, `hair_scalp` to the engine's domain field and export `domains_linked` | export | The engine only knows iron, thyroid, midlife, safety and timing |
| 4 | Let the citation checker accept a claim whose `domains_linked` includes the rule's domain | `server/src/engine/checks.ts` (`covers()`) | Settles open decision 11; today EV-THY-06 is rejected on SAN-005 |
| 5 | Add an approval gate: production uses only `human_review_status = approved`; demo and evaluation may use drafts, labelled as such | `load.ts` | Keeps AI-verified from being treated as approved |
| 6 | Rules cite claims through `rule_evidence` with a role, so a signal can show supporting and contradicting evidence | `rules.csv` + loader | The clinician brief can show the other side; null findings stay visible |
| 7 | Rules read cut-offs from `claim_thresholds` by threshold\_id instead of the numbers coded in `engine.ts` (15/25/40) | `engine.ts` | Threshold changes become data changes with a citation |
| 8 | Retrieval by tags: pick claims by `concept_ids`, `biomarkers` and `life_stage` of the record | new helper | Gives the condition D prompt and a future narrator only the relevant claims. Today D pastes all evidence, which will not scale past about 100 claims |
| 9 | Use `patient_summary` and `clinician_summary` in the narrator and provider brief, and `unsupported_conclusions` in the reviewer agent | `engine.ts` narrate(), `reviewer.ts` | The wording is written once, with the evidence |

**What stays with rules, not evidence:**

- Confidence levels.
- Which threshold fires a signal.
- Specialty routing.
- Advocacy questions.
- The trend windows (2 points, 2–4 months).

### Team export: the six-column evidence list

Sailahari asked for evidence entries as `evidence_id, citation, link, concept_ids, one-line claim, type`, using concept IDs from `data_layer/concepts/concepts.csv`. The engine may cite only from this list.

That list is an export view of the full database, not a separate dataset. Each column is generated from the tables above:

| Column | Generated from | Rule |
| --- | --- | --- |
| `evidence_id` | `claims.evidence_id` | Stable; the 28 draft IDs unchanged |
| `citation` | `publications` of the claim's `primary` sources | "Authors. Title. Journal Year; PMID; DOI". Several primary sources are joined with " \| " |
| `link` | `publications` of the first primary source | Order of preference: DOI URL, then PubMed, then the versioned guideline URL (e.g. NICE NG145) |
| `concept_ids` | `claims.concept_ids` | Semicolon list. The build fails on any ID not in `concepts.csv` |
| `one-line claim` | new field `claims.claim_one_line` | At most about 30 words. Approved wording only, with no excluded value. The engine shows this text and the fabrication check in open PR #16 matches it exactly, so it must not be rewritten downstream |
| `type` | `claims.claim_type` | Decided 2026-12-06: claim type (the claim\_type enum: e.g. diagnostic\_threshold, association, null\_association, guideline\_recommendation, assay\_interference, red\_flag). Study design stays in the master database (`claims.study_design`, `publications.publication_type`) |

**Six columns only (decided 2026-12-06).** The MVP export carries just these six columns. Finding direction, review status, evidence version, study design and all other fields stay in the master database and are not exported for now.

**Coexisting with PR #16.** Open PR #16 copies `cited_evidence` text from `drafts/rules_evidence/evidence.csv` and checks it by exact match. Until the team agrees where the six-column file goes, the build should write it as a separate export and leave the current `evidence.csv` untouched, or derive `evidence.csv` from the same claim text so the two never disagree.

The build can also fill the empty `evidence_ids` column in `concepts.csv`, the reverse link the data-layer README asks the evidence team for. That needs Sailahari's agreement, because it edits her file.

**Concept gaps (agreed to add, 2026-12-06).** 28 proposed concepts are listed in `proposed_concepts.csv` (project files, `evidence-db/`), in the `concepts.csv` column layout plus `definition`, `scientific_relevance`, `supporting_sources`, `rules_affected` and `mvp_priority`. Priority: 6 high (Hb, TSAT, CRP, biotin, hormonal contraception, eyebrow loss), 10 medium, 12 low. They are proposals for Sailahari to merge into `concepts.csv`; the extra columns can be dropped on merge or kept as a reference.

Some claims have no patient-level concept at all, e.g. assay methods or how reference ranges are defined. They get only `LAB_` concepts or none. They stay in the database, but the engine will not retrieve them by concept.

### GitHub integration plan

This follows the repo's CLAUDE.md rules: short-lived `feat/` branches, one task per PR, no direct commits to `main`, and a human review on every PR. The data layer is Python + pandas only, so the build adds no new dependencies.

**Folder layout (proposed):**

```
evidence_db/
  README.md                 # schema, field definitions, how to add evidence
  raw/                      # the original round files, unchanged (claims, references, review issues, statistics)
  tables/                   # publications, publication_aliases, publication_overlaps,
                            # source_claims, claim_derivation, claims, claim_sources,
                            # claim_thresholds, claim_relations, review_issues, issue_links,
                            # excluded_values, legacy_id_map, change_log, vocab (CSV)
  build_evidence.py         # validate + export
  tests/test_evidence.py    # unittest, same style as data_layer/tests
  releases/CHANGELOG.md
drafts/rules_evidence/evidence.csv   # becomes a generated export (same columns + extras)
```

The raw files are research literature records, not patient data. So the repo's rule against committing patient or health datasets does not apply, but this needs the team's agreement (decision 11).

**PR sequence, each a separate small PR:**

1. `feat/evidence-schema`: README, empty tables with headers, `vocab`, the validator and tests. No evidence content.
2. `feat/evidence-publications`: the raw files, plus `publications`, `publication_aliases` and `publication_overlaps`.
3. `feat/evidence-claims-iron`, then thyroid, midlife and cross-domain: `source_claims`, `claim_derivation`, `claims`, `claim_sources`, `claim_thresholds`, `review_issues` and `excluded_values`, one domain per PR so each review is small.
4. `feat/evidence-export`: generate `evidence.csv` from the database. The 28 draft entries keep their IDs, and engine tests must still pass unchanged.
5. Later, with AM-UW: the engine changes in the table above (citation checker, approval gate, `rule_evidence`, thresholds).

**Checks run by `build_evidence.py` and in tests:**

- Every claim has a `claim_derivation` row back to an original Claim ID, and every original row is accounted for (retained, split, merged, metadata or excluded).
- Every `pub_id` is unique by PMID, DOI and normalized title, and every original publication ID appears in `publication_aliases`.
- Exported claims have a primary source, an exact location, no open `blocks_mvp` issue, and no excluded value in any text.
- Every evidence\_id cited in `rules.csv` exists and is not retired.
- Vocab values are legal, and IDs are never reused (checked against `change_log`).

**Releases.** Each merged set of changes is tagged `evidence-vX.Y.Z`. MINOR is used for new claims and MAJOR for retired or re-meant claims. Release notes are generated from `change_log`. The export records the release version, so an engine result can name the evidence version it used.

## 6. Decisions for discussion or team approval

Your positions (merge first, keep IDs, one row per claim, many sources per claim, keep conflicts, explicit strength criteria, full cross-domain data, thresholds with conditions, AI-verified kept apart from human-approved, stable IDs with history) are all built into the schema above. The decisions below are still open.

**Decided 2026-12-06:** (1) the export's `type` is claim type, with study design kept in the master database; (2) the MVP export is the six requested columns only, and finding direction, review status and evidence version stay in the master database; (3) missing concepts will be added to the concept dictionary, from the proposed list. No change to the GitHub repository yet.

| # | Decision | Options | Recommendation | Who |
| --- | --- | --- | --- | --- |
| 1 | ID scheme | (a) Keep `EV-<DOMAIN>-<n>`, draft numbers unchanged, new ones from 10; (b) new `EVC-` IDs plus a full map | (a): no rule edits needed. The prefix records the domain at creation and never changes | You + AM-UW |
| 2 | Legacy entries that bundle several claims (EV-IRON-04, EV-THY-05, EV-MID-02) | Keep as `legacy_bundle` until rules re-cite; or split now and edit rules | Keep until the rules are revised, then retire | AM-UW |
| 3 | Unit of one claim | As defined in section 3 | Confirm, especially that positive and null results from one paper become separate claims | You |
| 4 | Evidence-strength rubric | Draft: design tier × directness to hair × consistency × applicability to women 25–60 → high / moderate / low / very low | Agree the rubric before grading anything; `evidence_grade` stays empty until then | You + clinician |
| 5 | What the engine may use | Approved only; or approved + `ready_for_human_approval` labelled DRAFT for the demo | Approved-only in production; drafts allowed in the demo with a visible label | Team lead |
| 6 | Who approves, and in what order | Scientific review (you) → clinician review; record both | Both, in that order; safety and threshold claims need the clinician | Team lead |
| 7 | Ferritin bands (rule change, informed by section 2) | Keep 15/25/40; move to ASH ≤30 / ≤50 with symptoms; show both | Show the ASH cut-offs as primary, keep the hair-study context as low confidence | Team lead + clinician |
| 8 | Cross-domain citations (REVIEW\_NOTES decision 11) | Allow via `domains_linked`; or keep strict | Allow via `domains_linked` | AM-UW |
| 9 | Round 3 claims | Extract claims from the 20 verified publications now; or verify the other 42 first | Extract from the 20 now; verify the rest in the next round | You |
| 10 | Searches to fill gaps | Very heavy bleeding and bleeding after menopause as red flags; anaemia warning signs; TE trigger timing; diet and iron | Run one targeted round (Round 5) for these before unblocking the 3 safety rules | You |
| 11 | Where the database lives | `evidence_db/` in the team repo; or a separate repo exported to it | In the team repo, so rules and evidence change in the same reviewed PR | Team |
| 12 | Release versioning | Semantic version per release (e.g. evidence v0.1.0), git tag, release notes from `change_log`; 12-month review cycle | As stated | You |

**Before I build anything, please confirm:**

- Which open review issues (section 3, "Open human-review items") should be settled before the first build, and which can wait for the next release?
- Should the preserved non-Core claims (R1 47, R2 48, R4 not stated) be uploaded now and loaded as `not_audited`, or added when they are verified?
- For Sailahari: does `type` mean study design or claim type? Can the export add the three optional columns? Which of the suggested concepts should be added to `concepts.csv`?

*Sources:* the four claims files and four publication-reference files uploaded on 2026-12-06; the four PROVISIONAL round workbooks in the project folder; and `drafts/rules_evidence/` (evidence.csv, rules.csv, REVIEW\_NOTES.md) in the team repo at `main` 4e78882.

## Changes in v0.1.2
- **New table `tables/candidate_sources.csv`**: supplementary sources named in review that could close a rule's evidence gap. Not claims; never exported or loaded. Columns: candidate_id, gap_issue_id, rule_id, legacy_evidence_id, pub_id, pmid, doi, intended_claim_scope, existing_db_coverage, verification_status (`pending_verification`), clinical_review_status (`pending_clinical_review`), activation_status (`not_a_claim_not_loadable`), mvp_export (`no`), suggested_by, recorded_on, note.
- **Manifest columns `provisional_demo_status` and `provisional_demo_note`**: `provisional_internal_demo` marks rows provisionally approved for internal demo use on synthetic cases only. They are separate from, and do not change, `activation_status`, `approval_status`, `human_review_status` or `clinician_review_status`.
- **`mvp/provisional_demo_eligibility.csv`**: the screen behind that flag, one row per exported claim, with each criterion's result and the exclusion reasons.
- `claims.csv` keeps one row per evidence_id. EV-IRON-06 holds v2; v1 is kept in `evidence_db/v0.1.1` and change log CHG-0397.
