# Integration handoff, section: review of the eight red-flag candidates

For Angel and Natalie. From the evidence team (Xiaoyang), 2026-12-06. Prepared by Claude.

**Status: draft for internal MVP evaluation only.** Nothing here is clinician-reviewed, nothing is activated by
this review, and no rule, evidence row or questionnaire item in the repository was changed. Urgency levels below
are *proposals from the sources*, for clinical sign-off.

## 0. Scope and what was checked

- **The eight candidates** are the concepts with `red_flag_candidate = Yes` in `data_layer/concepts/concepts.csv`,
  asked in the questionnaire's red-flag section (`data_layer/intake/build_questionnaire.py`). Repo state: `main` at
  `4a902bb` (2026-12-06). There are **no open pull requests**: the questionnaire and red-flag questions are already
  merged into `main`.
- **Rules:** the concept-to-rule mapping comes from `server/src/evaluation/signal_codes.csv` (`red_flag_concepts`)
  and the term groups in `drafts/rules_evidence/symptom_terms.csv`.
- **Evidence cross-checked:** the repo's `drafts/rules_evidence/evidence.csv` (IDs cited by the rules), evidence DB
  v0.1.1 (`evidence_db/v0.1.1/`, same as `/mnt/project-files/evidence-db/v0.1.1/`), and the Round 5A reconciled
  tables (REC-01..46, the rule-coverage table, review issues D01-D13).
- **New searches (only for gaps that remained):** androgen excess (Endocrine Society 2018 section 1 wording,
  Hirschberg 2023 full text in PMC) and scarring or inflamed patchy hair loss (PubMed search for a cicatricial
  alopecia guideline, NHS Scotland dermatology pathway, Cleveland Clinic). Bleeding, postmenopausal bleeding,
  fainting and breathlessness were **not** searched again: Round 5A covers them.

Urgency tiers used (same as Round 5A, US first): **Emergency** (ER/911 now) · **Same-day urgent** ·
**Prompt outpatient / expedited referral** (days, not a routine wait) · **Routine follow-up**.

## 1. Summary

| # | Candidate (question) | Rule(s) today | Proposed urgency from sources | Evidence strength for the trigger | Main gap |
|---|---|---|---|---|---|
| 1 | SYM_VERY_HEAVY_BLEEDING ("soak through a pad or tampon every hour") | S-BLEED-01-PENDING, "contact a clinician promptly" | Prompt outpatient (isolated); **Emergency** with fainting, chest pain, severe breathlessness or shock signs | Strong (ACOG CO 557, CDC, Mayo, MedlinePlus, NICE NG88) | Same-day vs prompt for isolated soaking is unresolved (D01, D02); question has no duration ("for 2+ hours") and no pregnancy screen |
| 2 | SYM_POSTMENO_BLEEDING | S-PMB-01-PENDING, "see a clinician soon" | Prompt outpatient / expedited referral; Emergency only with heavy bleeding or shock signs | Strong (ACOG 2026, ACOG CO 734, NICE NG12, Clarke 2018 MA) | No US day limit (D08); bleeding on HRT (US) |
| 3 | SYM_FAINTING ("fainted or nearly fainted") | S-ANEMIA-01-PENDING, "contact a clinician promptly" | Prompt (stable single faint); **Emergency** if no quick recovery, chest pain, palpitations, during exertion, injury, pregnancy, or with heavy bleeding | Moderate-strong (NICE CG109/QS71, MedlinePlus, NHS, ACEP) | "Nearly fainted" (presyncope) boundary undefined (D09) |
| 4 | SYM_SOB_EXERTION ("short of breath with light activity") | S-ANEMIA-01-PENDING | Prompt outpatient; Same-day if new or worsening; **Emergency** if sudden, severe or with chest pain | **Now sourced** (MedlinePlus 003075, NHS); repo said "no source" | Chronic vs new breathlessness not asked (D09) |
| 5 | SYM_HIRSUTISM ("new coarse, dark hair on face, chest or belly") | S-VIRIL-01, "seek care promptly" | Routine evaluation alone; **Prompt outpatient (endocrine)** when sudden or rapidly progressive, or with virilising signs | Strong (Endocrine Society 2018 guideline; Hirschberg 2023 for postmenopause) | Question does not ask about speed of onset; new facial hair is common after menopause |
| 6 | SYM_VOICE_DEEPENING | S-VIRIL-01 | Prompt outpatient / expedited endocrine evaluation | Strong as a virilisation sign (Endocrine Society 2018; Hirschberg 2023) | No time frame in any source; non-hormonal causes of voice change not searched |
| 7 | HAIR_RAPID_THIN_TEMPLES ("thinning quickly, hairline pulling back at the temples") | S-RAPID-01 + S-SCAR-01 (not S-VIRIL-01) | Prompt outpatient **only with** virilising signs (endocrine) or eyebrow loss / scalp symptoms (dermatology); otherwise routine | Weak for the concept alone | One concept merges two conditions; S-RAPID-01 has no exported (verified) evidence |
| 8 | HAIR_PATCHY_INFLAMED ("patches, scalp red, sore or painful") | S-PATCHY-01 + S-SCAR-01 | Prompt outpatient dermatology referral (not emergency) | Moderate (NHS Scotland pathway: inflammatory scarring alopecia needs specialist referral) | No source gives a time frame; v0.1.1 dropped the scalp-symptom wording as unverified |

None of the eight has a source that supports **Emergency** on its own, except fainting with red-flag features.
Emergency escalation in sources always comes from added features (shock signs, chest pain, severe breathlessness,
no recovery after fainting). Today's rules have **no emergency tier**: every one says "promptly" or "soon".

## 2. Cross-cutting findings (please read before integrating)

1. **Status mismatch.** The Round 5A tables call S-BLEED-01, S-PMB-01 and S-ANEMIA-01 "BLOCKED, awaiting clinical
   sign-off". In `main` they were unblocked in PR #40 and are active DRAFT rules (IDs still end in `-PENDING`),
   following the team decision that nothing waits on a clinician during the hackathon (PROGRESS.md). This review
   does not change either state. The handoff should say which one is true for the demo.
2. **Evidence ID collision (blocks a clean v0.1.1 import).** `evidence.csv` in `main` now has EV-SAFE-05..14
   (bleeding, PMB, fainting sources, added in #40). Evidence DB v0.1.1 independently uses EV-SAFE-10..16 for
   different claims (frontal fibrosing alopecia and postmenopausal hyperandrogenism). **EV-SAFE-10, 11, 12, 13 and
   14 mean different things in the two files.** EV-SAFE-01..04 also carry the same IDs but re-sourced claims in
   v0.1.1 (v2). Decide who renumbers before loading v0.1.1 next to `evidence.csv`; until then a rule citing
   EV-SAFE-12 could show either NICE CG109 (fainting) or a frontal fibrosing alopecia review.
   **Resolved 2026-12-06 (Xiaoyang): repo IDs kept; DB EV-SAFE-10..16 renumbered to EV-SAFE-72..78** (see `evidence_db/v0.1.1/tables/id_renumbering.csv`). Repo EV-SAFE IDs elsewhere in this review are unchanged.
3. **Metadata error in v0.1.1 EV-SAFE-03.** Its claim was re-sourced to Hirschberg 2023 (postmenopausal), but the
   `population` and `limitations` fields still describe the premenopausal Endocrine Society guideline. Fix in the
   next DB version.
4. **Round 5A REC rows now have EV- IDs in the v0.1.2 staging set** (EV-SAFE-17..71, `tables_delta/claims_add.csv`).
   They continue v0.1.1 numbering, so they do not collide with each other, but EV-SAFE-17+ is still unknown to the
   repo's `evidence.csv` until the staging set is merged. Each candidate below gives the EV ID and its REC origin.
5. **OR logic for escalation (D03).** If emergency tiers are added, each emergency feature must escalate on its own;
   never require ACOG FAQ095's four criteria together.
6. **Missing answers must not reassure (D11).** S-PMB-01 needs `life_stage == Postmenopausal`; if life stage is
   unanswered, the rule does not fire even when she reports bleeding after menopause in the red-flag question.

## 3. Candidate by candidate

### 3.1 SYM_VERY_HEAVY_BLEEDING → S-BLEED-01-PENDING

- **Question:** "Are your periods so heavy that you soak through a pad or tampon every hour?"
- **Supporting evidence IDs:** repo EV-SAFE-05 (CDC), EV-SAFE-06 (ACOG CO 557), EV-SAFE-07 (NICE NG88);
  v0.1.1 EV-IRON-23, EV-IRON-24 (NICE NG88); staging 5A EV-SAFE-17..33 (REC-01..16), EV-SAFE-52, EV-SAFE-53, EV-SAFE-58 (REC-33, 34, 37).
- **Guideline sources:**
  - ACOG Committee Opinion No. 557, Obstet Gynecol 2013;121:891-6 (reaffirmed), https://doi.org/10.1097/01.AOG.0000428646.67925.9a
  - NICE NG88 Heavy menstrual bleeding, https://www.nice.org.uk/guidance/ng88/chapter/Recommendations
  - CDC, About Heavy Menstrual Bleeding, https://www.cdc.gov/female-blood-disorders/about/heavy-menstrual-bleeding.html
  - ACOG FAQ095, https://www.acog.org/womens-health/faqs/abnormal-uterine-bleeding ; ACOG FAQ193, https://www.acog.org/womens-health/faqs/heavy-menstrual-bleeding
  - Mayo Clinic, https://www.mayoclinic.org/diseases-conditions/menorrhagia/symptoms-causes/syc-20352829 ; MedlinePlus 000903 and 007496, https://medlineplus.gov/ency/article/000903.htm , https://medlineplus.gov/ency/article/007496.htm ; Merck Manual, https://www.merckmanuals.com/home/women-s-health-issues/symptoms-of-gynecologic-disorders/vaginal-bleeding
  - Emergency features: MedlinePlus 000593 https://medlineplus.gov/ency/patientinstructions/000593.htm , ACEP https://www.emergencyphysicians.org/article/know-when-to-go/know-when-to-go-overview , MedlinePlus 000039 (shock) https://medlineplus.gov/ency/article/000039.htm
- **Supported trigger:** soaking ≥1 pad or tampon every hour **for several hours in a row** (CDC "several hours";
  Mayo ">2 hours"; MedlinePlus "2-3 hours"; Merck ">2 hours"). Hourly soaking alone, without a duration, is not
  the threshold any source uses.
- **Clinical qualifiers:** exclude pregnancy and <1 year postpartum (CDC maternal warning signs treat ≥1 pad/hour
  as an emergency, REC-15); do not convert product counts to mL across cups, discs or period underwear (REC-16);
  bleeding disorders in up to 13-20% of heavy bleeding, so avoid NSAID advice if one is suspected (REC-01);
  NICE NG88: full blood count for everyone with heavy bleeding.
- **Urgency:** Prompt outpatient for isolated sustained soaking (same-day vs prompt unresolved). **Emergency** if any
  of: fainting, chest pain, severe breathlessness, persistent dizziness or weakness, confusion, pale cool clammy
  skin, uncontrolled bleeding (OR logic).
- **Remaining gaps:** D01/D02 (Merck "immediately" vs Mayo/CDC/ACOG "see a provider"); the question lacks a
  duration and a pregnancy screen; no emergency tier in the rule; NICE CKS geo-blocked.

### 3.2 SYM_POSTMENO_BLEEDING → S-PMB-01-PENDING

- **Question:** "Have you had any vaginal bleeding after your periods stopped for good (after menopause)?"
- **Supporting evidence IDs:** repo EV-SAFE-08 (NICE NG12), EV-SAFE-09 (ACOG CO 734), EV-SAFE-10 (ACOG 2026
  update), EV-SAFE-11 (Clarke 2018); staging 5A EV-SAFE-22 (REC-05b), EV-SAFE-34..48 (REC-17..29). (v0.1.1 has no PMB rows; it was a listed gap.)
- **Guideline sources:**
  - ACOG Clinical Practice Update 2026, Obstet Gynecol 2026;148(1):e87-e91, https://doi.org/10.1097/AOG.0000000000006275
  - ACOG Committee Opinion No. 734 (2018), https://doi.org/10.1097/AOG.0000000000002631
  - NICE NG12, recommendations by site (endometrial), https://www.nice.org.uk/guidance/ng12/chapter/Recommendations-organised-by-site-of-cancer
  - BMS joint guideline, unscheduled bleeding on HRT, https://thebms.org.uk/publications/bms-guidelines/management-of-unscheduled-bleeding-on-hormone-replacement-therapy-hrt/
  - Clarke MA et al. JAMA Intern Med 2018 (meta-analysis), https://pmc.ncbi.nlm.nih.gov/articles/PMC6142981/
  - Patient pages: MedlinePlus 000894, Mayo Clinic, Cleveland Clinic, NCI, NHS (REC-20..23, REC-29)
- **Supported trigger:** any unexplained bleeding, spotting or pink/brown discharge ≥12 months after the last period,
  even once or already stopped; continued or recurrent bleeding after a reassuring scan needs re-evaluation
  (ACOG 2026).
- **Age:** the repo note says "fires at any age; NICE refers from 55". Round 5A resolves this: NICE NG12 says
  *refer* at ≥55 and *consider* referral under 55 (REC-24, REC-25), and US sources set no age limit. Firing at any
  age is supported.
- **Clinical qualifiers:** menopause defined as ≥12 months without periods, excluding hormonal contraception,
  hysterectomy and medication-induced amenorrhoea; confirm the blood is vaginal (not urinary or rectal); do not
  dismiss bleeding because she uses HRT; about 9% of women with PMB have endometrial cancer, so wording should be
  calm (Clarke 2018).
- **Urgency:** Prompt outpatient / expedited referral. Not ER unless heavy bleeding or shock signs. Do not present
  UK 2-week / 28-day targets as US requirements (D07).
- **Remaining gaps:** no US numeric deadline (D08; Merck says about a week's delay is not harmful for isolated
  PMB); US triage of bleeding on HRT; BMS full PDF unread.

### 3.3 SYM_FAINTING → S-ANEMIA-01-PENDING

- **Question:** "Have you fainted or nearly fainted recently?"
- **Supporting evidence IDs:** repo EV-SAFE-12 (NICE CG109/QS71), EV-SAFE-13 (ESC 2018, not read), EV-SAFE-14 (BSG
  2021, weak fit); staging 5A EV-SAFE-49, 52, 53, 54, 55, 58, 61, 62 (REC-30, 33, 34, 35a/b, 37, 40a/b).
- **Guideline sources:**
  - NICE CG109 Transient loss of consciousness, https://www.nice.org.uk/guidance/cg109 ; QS71 https://www.nice.org.uk/guidance/qs71
  - MedlinePlus 003092 Fainting, https://medlineplus.gov/ency/article/003092.htm
  - NHS Fainting, https://www.nhs.uk/symptoms/fainting/
  - ACEP, https://www.emergencyphysicians.org/article/know-when-to-go/know-when-to-go-overview
  - NHLBI anaemia symptoms, https://www.nhlbi.nih.gov/health/anemia/symptoms
- **Supported trigger:** a new faint needs evaluation. Emergency features: no return to alertness within a couple of
  minutes, chest pain or discomfort, palpitations or abnormal heartbeat, fainting during exercise or lying down,
  injury, pregnancy, age >50, diabetes, neurological symptoms, or fainting during heavy bleeding.
- **Clinical qualifiers:** do not attribute fainting to anaemia by default (NICE red flags are cardiac); never wait
  for a low Hb or ferritin before warning (REC-39: Hb <7 g/dL is an inpatient transfusion threshold only).
- **Urgency:** Prompt evaluation for a single faint with full recovery; **Emergency** with any feature above.
- **Remaining gaps:** "nearly fainted" (presyncope) and "recently" have no source definition (D09); ESC 2018 unread.

### 3.4 SYM_SOB_EXERTION → S-ANEMIA-01-PENDING

- **Question:** "Do you get short of breath with light activity, like climbing stairs?"
- **Supporting evidence IDs:** staging 5A EV-SAFE-26, 50, 51, 56, 57, 59, 63, 64, 65, 66, 69 (REC-09, 31, 32, 36a/b, 38, 41a/b/c, 42, 45). Repo
  evidence.csv has **no** row for this trigger (the rule note says "no source was found for breathlessness").
- **Guideline sources:**
  - MedlinePlus 003075 Breathing difficulty, https://medlineplus.gov/ency/article/003075.htm
  - NHS Shortness of breath, https://www.nhs.uk/symptoms/shortness-of-breath/
  - NHLBI iron-deficiency anaemia, https://www.nhlbi.nih.gov/health/anemia/iron-deficiency-anemia ; ASH, https://www.hematology.org/resources/patients/anemia/iron-deficiency
  - BSG 2021 IDA guideline, https://pmc.ncbi.nlm.nih.gov/articles/PMC8515119/
  - AHA heart attack warning signs, https://www.heart.org/en/health-topics/heart-attack/warning-signs-of-a-heart-attack
- **Supported trigger:** breathlessness with slight activity, at rest, lying down, or worse than her usual needs
  medical assessment (MedlinePlus); exertional breathlessness → GP, new or worse → same day (NHS).
- **Clinical qualifiers:** do not attribute breathlessness only to anaemia or menopause (AHA); severe anaemia can
  cause breathlessness (ACOG FAQ193, BSG).
- **Urgency:** Prompt outpatient; Same-day if new or worsening; **Emergency** if sudden, severe, interfering with
  speech, or with chest pain, blue/grey skin or confusion.
- **Remaining gaps:** the question does not separate new from long-standing breathlessness (D09). The repo note "no
  source for breathlessness" can be closed by citing EV-SAFE-57 and EV-SAFE-65 (staging 5A).

### 3.5 SYM_HIRSUTISM → S-VIRIL-01

- **Question:** "Have you noticed new coarse, dark hair on your face, chest or belly?"
- **Supporting evidence IDs:** repo EV-SAFE-03 (Endocrine Society 2018), EV-MID-04 (Kamp 2022; not exported in
  v0.1.1, unverified); v0.1.1 EV-SAFE-03 (v2), EV-SAFE-76, EV-SAFE-77, EV-SAFE-78 (Hirschberg 2023; formerly DB EV-SAFE-14..16), EV-MID-43,
  EV-MID-47, EV-MID-48. Not in Round 5A.
- **Guideline sources:**
  - Martin KA et al. Evaluation and Treatment of Hirsutism in Premenopausal Women: An Endocrine Society Clinical
    Practice Guideline. J Clin Endocrinol Metab 2018;103(4):1233-57, https://doi.org/10.1210/jc.2018-00241
    (PMID 29522147; full text https://academic.oup.com/jcem/article/103/4/1233/4924418)
  - Hirschberg AL. Approach to Investigation of Hyperandrogenism in a Postmenopausal Woman. J Clin Endocrinol Metab
    2023;108(5):1243-53, https://doi.org/10.1210/clinem/dgac673 (PMC10099172; expert review, not a guideline)
- **Verified today (Endocrine Society 2018, section 1.0 via the OUP page):** "sudden-onset or rapid-progression
  hirsutism suggests the presence of a hyperandrogenic endocrine disorder"; a rapid pace of development or
  progression, or virilisation, "points to a greater likelihood of an androgen-secreting neoplasm"; androgen
  testing is suggested for all women with an abnormal hirsutism score. **Hirschberg 2023 (PMC full text):** mild
  facial hair and thinning are common after menopause from relative androgen excess; PCOS is the most common cause;
  "late onset and rapid development of virilizing symptoms suggest a hormone-producing tumor"; severe symptoms with
  testosterone >5 nmol/L "should be managed urgently".
- **Supported trigger:** new hirsutism that is **sudden or rapidly progressive**, or that comes with virilising
  signs. "New coarse hair" alone is not enough: 39% of 758 postmenopausal women self-reported more facial hair
  (EV-MID-47).
- **Clinical qualifiers:** Endocrine Society guideline covers premenopausal women only; Hirschberg covers
  postmenopause; ask about exogenous testosterone or DHEA (Hirschberg, iatrogenic causes).
- **Urgency:** Routine evaluation for gradual hirsutism; **Prompt outpatient (endocrine)** for sudden/rapid onset or
  any virilising sign. Not emergency.
- **Remaining gaps:** the question and the SUDDEN_HAIR_GROWTH terms ("chest hair", "new body hair") do not capture
  speed of onset, so the rule over-triggers. v0.1.1 holds the Endocrine Society premenopausal claim only as a draft
  (PUB-0130, not exported): propose a verified row from the quotes above.

### 3.6 SYM_VOICE_DEEPENING → S-VIRIL-01

- **Question:** "Has your voice become deeper recently?"
- **Supporting evidence IDs:** repo EV-SAFE-03; v0.1.1 EV-SAFE-03 (v2), EV-SAFE-76, EV-SAFE-77 (formerly DB EV-SAFE-14, 15). Not in Round 5A.
- **Guideline sources:** Endocrine Society 2018 (as 3.5; lists "deepening of the voice" among virilisation signs);
  Hirschberg 2023 (Table 2 virilising symptoms; voice change does not regress after treatment, so early diagnosis
  matters).
- **Supported trigger:** voice deepening as a virilisation sign, more so with other signs (clitoral enlargement,
  increasing muscularity, severe hirsutism) or rapid onset.
- **Clinical qualifiers:** androgen-secreting tumours are rare (~0.2% of hyperandrogenic women in the Endocrine
  Society guideline; 2.7% of investigated postmenopausal women in Hirschberg); ask about testosterone or anabolic
  steroid use.
- **Urgency:** Prompt outpatient / expedited endocrine evaluation. Not emergency.
- **Remaining gaps:** no source gives a time frame; non-hormonal causes of voice change (laryngeal, other) were not
  searched and are outside the hair evidence base. An isolated voice change may need a different route
  (primary care/ENT); clinician to decide.

### 3.7 HAIR_RAPID_THIN_TEMPLES → S-RAPID-01 and S-SCAR-01

- **Question:** "Is your hair thinning quickly, with your hairline pulling back at the temples?"
- **Supporting evidence IDs:** S-RAPID-01 cites only EV-MID-04, which v0.1.1 does **not** export (unverified;
  related verified rows EV-XD-23, EV-XD-24, EV-MID-44 support parts only). S-SCAR-01 cites EV-SAFE-01/02;
  v0.1.1 EV-SAFE-01, 02, 72, 73, 74 (frontal fibrosing alopecia; formerly DB 10, 11, 12), EV-SAFE-76 (Hirschberg, formerly DB EV-SAFE-14; this concept is tagged),
  EV-MID-48.
- **Guideline sources:** none is a guideline for this combination. Hirschberg 2023 (androgenic frontotemporal
  alopecia listed among virilising symptoms; rapid development suggests a tumour); Alenezi, Ezzat, Miteva. Frontal
  fibrosing alopecia part I. J Am Acad Dermatol 2026;94:1059-72, https://doi.org/10.1016/j.jaad.2024.10.126 .
- **Supported trigger:** temple recession is a red flag **only in context**: (a) with virilising signs, rapid onset →
  endocrine; (b) with eyebrow loss, band-like frontal recession (most often after menopause, but FFA also occurs before menopause, so menopausal status must not exclude it; review 2026-12-06), or scalp symptoms → dermatology for
  possible frontal fibrosing alopecia (scarring, permanent). Rapid diffuse thinning alone has no source that makes it
  urgent (EV-MID-04 only says investigations are warranted when loss is severe or rapid).
- **Clinical qualifiers:** project decision stands: eyebrow loss is not an automatic urgent flag; escalate only with
  frontal recession and scarring features.
- **Urgency:** Prompt outpatient when combined with (a) or (b); otherwise routine.
- **Remaining gaps:** the concept merges two different conditions, and it is routed to S-RAPID-01 and S-SCAR-01 but
  **not** to S-VIRIL-01, so the endocrine route only fires if hirsutism or voice is also reported. S-RAPID-01 has no
  exported evidence; the rules team must re-cite or keep it as a judgment rule.

### 3.8 HAIR_PATCHY_INFLAMED → S-PATCHY-01 and S-SCAR-01

- **Question:** "Do you have patches of hair loss where the scalp is red, sore or painful?"
- **Supporting evidence IDs:** repo EV-SAFE-04 (Villasante 2015, abstract only), EV-THY-07, EV-SAFE-01, EV-SAFE-02;
  v0.1.1 EV-SAFE-04 (v2, Lee 2019), EV-THY-07, EV-THY-10, EV-THY-11 (BAD 2025 alopecia areata guideline),
  EV-THY-39, EV-THY-40, EV-SAFE-01, EV-SAFE-73 (formerly DB EV-SAFE-11). Not in Round 5A.
- **Guideline sources:**
  - NHS Scotland / Scottish Dermatology Society, Alopecia pathway (next review 01/11/2026),
    https://www.rightdecisions.scot.nhs.uk/shared-content/cfsd/dermatology/alopecia/ : referral criteria include
    "Inflammatory scarring alopecia" and "Diagnostic uncertainty"; scarring alopecia "Requires secondary care
    referral" (no time frame); alopecia areata: "Reassure patients ... spontaneous regrowth is likely".
  - British Association of Dermatologists living guideline for alopecia areata 2025, Br J Dermatol,
    https://doi.org/10.1093/bjd/ljaf452 (PMID 41234147; abstract not available, read via v0.1.1 EV-THY-10/11)
  - Cleveland Clinic, Scarring alopecia (updated 01/06/2023), https://my.clevelandclinic.org/health/diseases/24582-scarring-alopecia :
    itching, burning, redness, scaling; loss "can be permanent"; "Early treatment may help stop more hair loss".
- **Supported trigger:** patchy loss **with** scalp redness, pain, burning or scaling → possible inflammatory
  scarring alopecia → specialist dermatology referral. Patchy loss **without** inflammation is usually alopecia
  areata, where most people need no tests and regrowth is likely.
- **Clinical qualifiers:** v0.1.1 limited EV-SAFE-01 to frontal fibrosing alopecia and dropped the lichen
  planopilaris symptom wording as unverified, so the inflamed-scalp trigger now rests on the NHS Scotland pathway
  and patient pages, not on a verified DB row.
- **Urgency:** Prompt outpatient dermatology referral. Not emergency. S-PATCHY-01's "see a clinician soon" for any
  patch is more urgent than the alopecia areata sources support when there is no inflammation.
- **Remaining gaps:** no guideline gives a referral time frame for scarring alopecia (PubMed search for a
  cicatricial alopecia guideline or consensus found treatment consensus only, e.g. CCCA Delphi 2024); infectious
  causes (tinea capitis) not searched; BAD 2025 full text unread.

## 4. Suggested actions (for the team to decide; nothing done)

1. Resolve the EV-SAFE ID collision before loading v0.1.1 next to `evidence.csv` (section 2, item 2).
2. When the v0.1.2 staging set lands, cite EV-SAFE-57/EV-SAFE-65 for breathlessness and EV-SAFE-54/55/61/62 for fainting.
3. Add a verified Endocrine Society 2018 row (premenopausal) from the section 1.0 quotes above.
4. Clinician decisions needed: emergency tier for bleeding/fainting/breathlessness (OR logic); same-day vs prompt for
   isolated hourly soaking; whether HAIR_RAPID_THIN_TEMPLES should route to S-VIRIL-01; whether hirsutism needs a
   speed-of-onset question; whether S-PATCHY-01 should fire without scalp inflammation.
5. Questionnaire wording (data layer): add duration to the bleeding question, a pregnancy/postpartum screen, and
   "new or getting worse" to the breathlessness question.

The per-candidate table (with REC IDs) is also in `/mnt/project-files/gap-resolution-round5/RedFlag_8_Candidates_Matrix.csv`.
Staging-set IDs follow `safety/safety_rule_evidence_map.csv` as built on 2026-12-06.
