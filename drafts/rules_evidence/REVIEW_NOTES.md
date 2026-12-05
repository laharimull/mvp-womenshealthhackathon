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

**Papers worth opening before sign-off.** These three are only abstracts, and the iron risk-factor rules lean on them. Open them with library access:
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
7. **Field mapping.** Check test labels (`ferritin`, `tsh`, `free_t4`, `tpo_ab`, `hemoglobin`) and reproductive field names against `data_layer` before the engine uses them.
8. **Out-of-scope list.** Pregnancy or within 12 months after childbirth, cancer treatment, bariatric surgery, new medicines and hair chemical treatments are noted but not interpreted. Add or remove items as needed.

## Expected behavior on the development cases (to confirm in engine tests)

These follow from the draft rules and the values in `DATA_STATUS.md`. They are not answer-key comparisons.

| Case | Rules expected to fire | Notes |
|---|---|---|
| SAN-001 | R-IRON-SYM-01 (heavy periods), **S-IRON-01** (ferritin 14.5 < 15), R-IRON-COMB-01 (high), R-IRON-SYM-02 does not fire (an iron risk factor is present) | No thyroid signal if TSH 0.86 is within the NHANES band |
| SAN-002 | R-MID-SYM-01 (age 49, irregular cycles, hot flashes), MI-MID-01 if contraception status is unknown | "Diffuse thinning" doesn't match the crown-pattern rule |
| SAN-003 | R-IRON-SYM-01 (vegan diet), R-IRON-LAB-01 (ferritin 18.9), R-IRON-COMB-01 (high) | |
| SAN-004 | R-MID-PATTERN-01 (postmenopausal, gradual crown thinning, 18 months), MI-MID-02 ("no scalp exam"), UNC-AGE-01 (age 54) | |
| SAN-005 | R-THY-SYM-01 (cold intolerance), R-IRON-SYM-02 (fatigue), R-MID-SYM-02 (age 46, irregular cycles), **VAL-UNIT-01** (free T4 unit unclear) | If TSH 4.62 > NHANES p97.5 for ages 45–54, then R-THY-LAB-01, R-THY-COMB-01 and MI-THY-02 also fire. S-THY-01 **cannot** fire, because free T4 isn't interpreted. |

## Known gaps

- **No midlife hormone labs** in the data (FSH, estradiol). Midlife signals rest on age, cycles and symptoms only.
- **Thin thyroid–hair evidence.** It comes from reviews, not population studies, and the full AACE/ATA guideline couldn't be opened.
- **Scalp safety flags rely on what the patient reports.** The data holds no exam findings.
- **No scoring rubric.** That is still the team lead's call. Automatic checks (boundary violations, unverified citations, missed safety flags, missing-information coverage) can run without one.
