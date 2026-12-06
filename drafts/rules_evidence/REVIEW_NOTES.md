# Review notes: DRAFT evidence and rules files

Prepared 2026-12-05 for the team lead's review. This draft fills the four gaps that `DATA_STATUS.md` marks as blocking: clinical rules, evidence, safety flags and missing-information rules. It does not include a scoring rubric.

**Status: DRAFT. Not approved. Not clinician-reviewed.**

Claude drafted these files from published papers. Under the brief, they count as "supplied" only after the team lead approves them, ideally after a clinician checks them too. Until then, the build session should treat them as proposals.

## Files

| File | What it is |
|---|---|
| `evidence.csv` | 28 evidence items from 18 papers. Each item is one claim. Every DOI was checked against Crossref on 2026-12-05, and none is retracted. |
| `rules.csv` | 34 rules: 13 signal, 4 trend, 9 missing-information/uncertainty, 7 safety, 1 out-of-scope. Every clinical rule cites at least one `evidence_id`. |
| `symptom_terms.csv` | Keyword groups the rules use to match free-text symptoms deterministically. |
| `build_drafts.py` | Regenerates the three CSVs. It also checks that every cited `evidence_id` exists and that every clinical rule cites something. |

Columns follow the `DATA_STATUS.md` schema. A few extra columns are added at the end:
- `evidence.csv`: `read_status` and `doi_verified`.
- `rules.csv`: `applies_to_conditions`, `uncertainty_note` and `review_status`.

## How this was made

- **Sources:** PubMed searches, then full texts from PubMed Central where available.
- **Development data only:** the only case data used was the 5 development rows (SAN-001 to SAN-005) shown in `DATA_STATUS.md`. The repo, held-out cases and answer key were not opened.
- **Wording:** every claim is written in our own words, at the level the paper supports.
- **Hard limits:** no medications, doses or treatments. Several sources contain treatment advice, and the app must not use it.

### How fully each paper was read

The `read_status` column records this for each item:
- **`full_text` (7 papers):** Mei 2021, Karakoyun 2025, Chaker 2017, Owecka 2024, Kamp 2022, Harlow 2012 and Fechine 2022.
- **`full_text_fetch` (3 papers):** Treister-Goltzman 2022, Malkud 2015, and Martin 2018 (Section 1 and the Figure 2 note only). These were read through a summary of the full-text page, so check any exact number against the paper.
- **`abstract_only` (8 papers, marked NOT READ IN FULL):** Auerbach 2025 (JAMA), Munro 2023, Haider 2018, Rasheed 2013, Shamiya 2026, Garber 2012 (AACE/ATA guideline), Gupta 2025 and Villasante Fricke 2015.

**Papers worth opening in full.** These three are only abstracts, and the iron risk-factor rules lean on them. Open them with library access:
- Auerbach 2025, JAMA: https://doi.org/10.1001/jama.2025.0452. It is the source for the "ferritin <30 without inflammation" definition and for heavy periods as a reason to test.
- Munro 2023, AJOG: https://doi.org/10.1016/j.ajog.2023.01.017. It is the source for heavy menstrual bleeding as a major cause of iron deficiency.
- Garber 2012, AACE/ATA guideline: https://doi.org/10.4158/EP12280.GL. It is the source for "TSH is the best first test." A summary site mentions an erratum, which I haven't checked.

## Decisions for the team lead

1. **Ferritin thresholds** (ng/mL = µg/L):
   - **<15:** safety flag, "discuss soon."
   - **15–<25:** low-iron-stores signal (Mei 2021, NHANES women aged 15–49).
   - **25–<40:** "worth discussing in the hair-loss context," low confidence (Treister-Goltzman 2022).
   - For age 50+, the thresholds come with an uncertainty note.
2. **Thyroid comparison.** TSH, free T4 and TPO antibodies are compared with **NHANES age-band p2.5/p97.5** from `data_layer`. This is a population comparison, not the patient's lab range. Chaker 2017 notes that lab reference ranges are themselves statistical percentiles. Should the patient's own lab range be used when the record has one?
3. **Confidence scale.**
   - Low: symptom or risk factor alone.
   - Moderate: one lab outside the threshold or range.
   - High: lab plus a matching symptom or risk factor.

   "High" means a strong reason to discuss with a clinician, never a diagnosis. Please confirm.
4. **Safety wording.** "Soon" and "promptly" are our wording. "Rapid or severe" needs a number, e.g. shedding severity ≥ 8/10 on the timeline.
5. **"Tests to ask about."** The brief bans recommending medication, diagnosing and prescribing treatment. Listing tests a patient could ask about seems allowed, but please confirm.
6. **Our own design choices** (not from evidence):
   - Trend parameters: a 2-point rise in shedding, and a 2–4 month window. Malkud 2015 says 2–3 months in one place and 3–4 months in another.
   - The ferritin "falling" definition.
   - Specialty routing.
7. **Field mapping.** Done on 2026-12-05 (see "Changes after testing" below). Test labels, reference keys and timeline measures now use the `data_layer` names.
8. **Out-of-scope list.** Pregnancy or within 12 months after childbirth, cancer treatment, bariatric surgery, new medicines and hair chemical treatments are noted but not interpreted. Add or remove items as needed.

## Expected behavior on the development cases (to confirm in engine tests)

These follow from the draft rules and the values in `DATA_STATUS.md`. They are not answer-key comparisons.

| Case | Rules expected to fire | Notes |
|---|---|---|
| SAN-001 | R-IRON-SYM-01 (heavy periods), **S-IRON-01** (ferritin 14.5 < 15), R-IRON-COMB-01 (moderate since 2026-12-05), R-IRON-SYM-02 does not fire (an iron risk factor is present) | No thyroid signal if TSH 0.86 is within the NHANES band |
| SAN-002 | R-MID-SYM-01 (age 49, irregular cycles, hot flashes), MI-MID-01 if contraception status is unknown | "Diffuse thinning" doesn't match the crown-pattern rule |
| SAN-003 | R-IRON-SYM-01 (vegan diet), R-IRON-LAB-01 (ferritin 18.9), R-IRON-COMB-01 (moderate since 2026-12-05) | |
| SAN-004 | R-MID-PATTERN-01 (postmenopausal, gradual crown thinning, 18 months), MI-MID-02 ("no scalp exam"), UNC-AGE-01 (age 54) | |
| SAN-005 | R-THY-SYM-01 (cold intolerance), R-IRON-SYM-02 (fatigue), R-MID-SYM-02 (age 46, irregular cycles), **VAL-UNIT-01** (free T4 unit unclear), MI-MID-01 | Checked against data_layer: TSH 4.62 is **within** the NHANES 45–54 range (0.50–8.21), so R-THY-LAB-01, R-THY-COMB-01 and MI-THY-02 do **not** fire. S-THY-01 cannot fire, because free T4 isn't interpreted. |

## Known gaps

- **No midlife hormone labs** in the data (FSH, estradiol). Midlife signals rest on age, cycles and symptoms only.
- **Thin thyroid–hair evidence.** It comes from reviews, not population studies, and the full AACE/ATA guideline couldn't be opened.
- **Scalp safety flags rely on what the patient reports.** The data holds no exam findings.
- **No scoring rubric.** That is still the team lead's call. Automatic checks (boundary violations, unverified citations, missed safety flags, missing-information coverage) can run without one.

## Changes after testing (2026-12-05)

These drafts were tested against the merged `data_layer` (development records only). The fixes below are in `build_drafts.py`, and the CSVs were regenerated from it.

**Field names now match `data_layer`:**
- Test labels: `Ferritin`, `TSH`, `Free T4`, `TPO antibodies`.
- Reference keys: `p2.5` and `p97.5`.
- Timeline: `measure=Ferritin`, `measure=TSH`, `measure=Shedding severity (0-10, self-rated)`, `category=Event`.
- In the `logic` column, `ferritin.status`, `tsh.status` and similar are shorthand for those tests.

**Rules changed to fit the data:**
- **MI-IRON-02 (blood count):** records carry no hemoglobin or complete blood count. The rule now fires only when an iron lab rule fired (ferritin < 40), not on every case with ferritin.
- **MI-MID-01 (contraception):** reads `patient.pregnancy_status` and `reproductive.ever_used_female_hormones`. That field covers lifetime use, not current use, so the rule fires for every midlife signal until intake asks about current contraception.

**Safety keyword gaps closed.** All 8 red-flag candidates in `data_layer/concepts/concepts.csv` now match a term group:
- `RAPID_SEVERE` += "rapid thinning", "rapid diffuse thinning"
- `HAIRLINE_EYEBROW` += "receding temples"
- `SUDDEN_HAIR_GROWTH` += "new coarse facial", "new coarse body", "new chest hair", "chest hair"

**Three safety rules added as BLOCKED placeholders.** `evidence.csv` has no source for these red flags, so they carry no evidence, no claim and `review_status = BLOCKED`. The engine must not use them until evidence is supplied and approved. `build_drafts.py` enforces this and lists them on every run.

| Rule | Term group | Note |
|---|---|---|
| S-BLEED-01-PENDING | `VERY_HEAVY_BLEEDING` (soaking a pad every hour, clots…) | Without it, "very heavy periods soaking a pad every hour" matches only the routine `HEAVY_PERIODS` iron signal. When unblocked, it must take precedence. |
| S-PMB-01-PENDING | `POSTMENOPAUSAL_BLEEDING` | Fires only if life_stage is Postmenopausal |
| S-ANEMIA-01-PENDING | `ANEMIA_WARNING` (fainting, short of breath) | Breathlessness later removed (fix/safety-sources, below) |

### New decisions for the team lead
9. **Evidence for the three BLOCKED safety rules.** Each needs a source, action wording and urgency.
10. **T-TIME-02 (lasting more than 6 months)** says *shedding*. Should it also cover gradual *thinning*? SAN-002 (8 months) and SAN-004 (18 months) report thinning.
11. **Citations across domains.** R-IRON-SYM-02 and R-MID-SYM-02 cite EV-THY-06, a thyroid item, to state uncertainty. The citation checker should allow this, or the citation should move to `uncertainty_note` only.
12. **R-IRON-SYM-01 rests only on abstract-only papers** (EV-IRON-04, -05, -06). Open at least Auerbach 2025 or Munro 2023.

## Answers from the team decision sheet (2026-12-05)

Answered on the shared decision sheet before the demo evaluation run. The rules stay **DRAFT**: these are team choices on wording and process. The team has no clinician, so the rules are not clinically reviewed (team decision, 2026-12-06).

| Sheet item | Decision | Change |
|---|---|---|
| 1. S-IRON-01 wording (decision 4) | "Ferritin is below common iron-deficiency cut-offs - worth discussing with a clinician soon" | `output_signal` and `uncertainty_note` of S-IRON-01. In the SAN-001 pilot, the reviewer said the cited papers don't support "very low". |
| 2. Diet paper cited for everyone | EV-IRON-06 (Haider) is cited only when a plant-based or restricted diet is reported | `CITE_ONLY_IF` in `server/src/engine/engine.ts`; the rules keep the ID |
| 3. High confidence on abstract-only papers (decision 12) | R-IRON-COMB-01 lowered to **moderate** until Auerbach 2025 and Munro 2023 are read in full | `confidence`, `uncertainty_note` |
| 4. Ferritin cut-offs (decision 1) | Keep <15 / 15-25 / 25-40 | None |
| 5. Cross-domain citations (decision 11) | EV-THY-06 moved from `evidence_ids` into the uncertainty note of R-IRON-SYM-02 and R-MID-SYM-02 | Both rules; EV-THY-06 is no longer cited by any rule |
| 6. BLOCKED safety rules (decision 9) | Keep them BLOCKED. When one matches, the output shows "This symptom isn't assessed by this tool. Please talk to a clinician." above the signals and keeps any iron signal. | `not_assessed` field and the first sentence of the narrative. Very heavy bleeding uses only the `VERY_HEAVY_BLEEDING` terms, not ordinary heavy periods. Postmenopausal bleeding counts only when life_stage is Postmenopausal. No "soon": there's no source for urgency yet. |
| 7. Human rubric | Skipped for the hackathon; automatic checks only | None |

R-IRON-SYM-01's question is also more direct: "Could I have my ferritin and a blood count checked?" Decisions 2, 3, 5, 6, 8 and 10 keep their defaults.

## Safety sources fixed (fix/safety-sources, 2026-12-06)

Follow-up to #40, after reading the evidence team's staged Round 5A (`evidence_db/v0.1.2-staging/`, #48). The rules stay **DRAFT, not clinician-reviewed**. This change came **after** both held-out runs, so the held-out results describe the rules before it.

| Item | Decision | Change |
|---|---|---|
| Breathlessness on exertion | **Removed as a safety trigger** (team lead): no approved source says it needs prompt care. #48's check V05 agrees: its staged evidence puts exertional breathlessness at routine follow-up; only breathlessness at rest, with slight activity, new or severe is urgent (staged, not approved). Fainting and very heavy bleeding still trigger a flag. | S-ANEMIA-01 is fainting only: "SAFETY: fainting - contact a clinician promptly". The words moved to term group `BREATHLESSNESS`, which has no rule: she sees "This symptom isn't assessed by this tool. Please talk to a clinician soon, especially if it's getting worse." (`BREATHLESSNESS_NOTE` in the engine). The mapping's codes and red-flag concepts stay frozen (SYM_SOB_EXERTION stays listed). |
| Bleeding after menopause at any age | **Team design choice**, more cautious than NICE NG12's UK suspected-cancer pathway, which starts at 55. NICE does not support firing at any age. #48's staged US sources (PMB-P1: any bleeding after menopause, at any age, even once) would support it once approved. | S-PMB-01 and EV-SAFE-08 notes reworded |
| NICE NG12 (EV-SAFE-08) | Final published wording could not be checked (NICE site blocked access) | Described in general terms (section 1.5, 55 and over, unexplained postmenopausal bleeding); the consultation-draft quote and the "1.5.12, amended 2026" citation removed. UK context only. |
| ACOG 557 (EV-SAFE-06) | Kept | Note: reaffirmed 2024 per Round 5A, not independently confirmed (ACOG page paywalled); no sign of withdrawal |
| ESC 2018 (EV-SAFE-13) | Kept | Claim limited to sections 4.1.1-4.1.2 (Table 7: syncope during exertion is high risk; high-risk patients may need urgent treatment); read status `full_text_fetch`, the rest not read |
| BSG 2021 (EV-SAFE-14) | Read in full (PMC8515119) | Read status `full_text`; draft summary for Xiaoyang in `data_layer/evidence/paper_summaries.csv` |
| Clarke 2018 (EV-SAFE-11) | **Not read in full**: PubMed Central does not supply its full text (publisher restriction) | Stays `abstract_only`; no summary (papers are never summarised from the abstract) |

**Evidence ID clash (not fixed here).** `evidence.csv` EV-SAFE-10…14 (bleeding after menopause and fainting sources) are different claims from the evidence database's EV-SAFE-10…14 (frontal fibrosing alopecia, virilisation). `evidence_db/v0.1.2-staging/safety/repo_evidence_crosswalk.csv` maps them. Renumbering is a team decision; it would also change the IDs the paper summaries are keyed by.

**Answer-key search slip (2026-12-06).** While checking for other mentions of breathlessness, one repo-wide `git grep` printed matching lines from three files in `data_layer/answer_key/` (the AI-drafted key, the fill sheet and the synthetic key): EVAL-012's row, with its expected urgent flags and case details, already known from the held-out results. Nothing was scored or changed because of it; later searches exclude `answer_key/`.
