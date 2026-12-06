# Candidate evidence for the 3 BLOCKED safety rules (for review)

> **Outcome (2026-12-06):** Xiaoyang (evidence team) approved all 10 candidates. They are in `evidence.csv` as
> EV-SAFE-05…14, and the three rules are DRAFT, no longer BLOCKED (#40). Still not clinician-reviewed. The text
> below is the review as it was written.

**Status: candidates only, found by Claude Code on 2026-12-06 for the evidence team (Xiaoyang) to check.**
Nothing here is approved. `rules.csv` and `evidence.csv` are unchanged, and the three rules stay BLOCKED until an
evidence item is added and approved by the team lead and a clinician (REVIEW_NOTES.md, decision sheet item 6).

How these were found:
- PubMed (titles, abstracts and identifiers below come from PubMed records)
- the NICE, CDC and ACOG websites
- evidence database v0.1.1

**None was read in full.** "Fit" says how directly the source supports what the rule does: **seek care promptly**
when she reports the symptom.

## S-BLEED-01-PENDING: very heavy bleeding (term group VERY_HEAVY_BLEEDING, e.g. "soaking a pad every hour")

| Candidate | Identifier | What it says (from the abstract or page) | Fit |
|---|---|---|---|
| CDC, "About Heavy Menstrual Bleeding" | https://www.cdc.gov/female-blood-disorders/about/heavy-menstrual-bleeding.html | Lists flow that soaks through one or more pads or tampons every hour for several hours in a row as a reason to see a healthcare provider | **Strong for the trigger wording**; a public-health page, not a guideline |
| ACOG Committee Opinion No. 557: Management of acute abnormal uterine bleeding in nonpregnant reproductive-aged women. Obstet Gynecol. 2013;121(4):891-896 | PMID 23635706; DOI 10.1097/01.AOG.0000428646.67925.9a | Initial evaluation of acute abnormal uterine bleeding should include a prompt assessment for signs of hypovolemia and hemodynamic instability | **Supports urgency** (clinician-facing). From 2013: check whether ACOG has reaffirmed or replaced it |
| NICE NG88, Heavy menstrual bleeding (already in v0.1.1 as EV-IRON-23/24) | https://www.nice.org.uk/guidance/ng88 | Bleeding history and full blood count for all women with heavy menstrual bleeding | Supports assessment, not urgency |

## S-PMB-01-PENDING: bleeding after menopause (postmenopausal life stage + term group POSTMENOPAUSAL_BLEEDING)

| Candidate | Identifier | What it says | Fit |
|---|---|---|---|
| NICE NG12, Suspected cancer: recognition and referral, recommendation 1.5.12 | https://www.nice.org.uk/guidance/ng12 | Suspected-cancer-pathway referral for endometrial cancer at age 55 and over with unexplained post-menopausal bleeding not attributable to HRT | **Strong.** Note the age 55 threshold (the rule fires at any age) and a 2026 update: confirm the final wording on the NICE page |
| ACOG Committee Opinion No. 734: The role of transvaginal ultrasonography in evaluating the endometrium of women with postmenopausal bleeding. Obstet Gynecol. 2018;131(5):e124-e129 | PMID 29683909; DOI 10.1097/AOG.0000000000002631 | Bleeding is the presenting sign in more than 90% of postmenopausal women with endometrial carcinoma; postmenopausal bleeding requires prompt and efficient evaluation | **Strong** |
| ACOG Clinical Practice Update (focused update of No. 734). Obstet Gynecol. 2026;148(1):e87-e91 | PMID 41990335; DOI 10.1097/AOG.0000000000006275 | Revised guidance on ultrasound triage of postmenopausal bleeding | Check what changed from No. 734 |
| Clarke MA, et al. Association of endometrial cancer risk with postmenopausal bleeding in women: a systematic review and meta-analysis. JAMA Intern Med. 2018;178(9):1210-1222 | PMID 30083701; DOI 10.1001/jamainternmed.2018.2820; open full text PMC6142981 | 129 studies: postmenopausal bleeding in 91% of endometrial cancers; 9% risk of endometrial cancer among women with postmenopausal bleeding, so most will not have cancer | **Strong for "see a clinician", and for calm wording.** Open access, so it can be read in full and summarized |

## S-ANEMIA-01-PENDING: fainting or shortness of breath on exertion (term group ANEMIA_WARNING)

| Candidate | Identifier | What it says | Fit |
|---|---|---|---|
| NICE CG109, Transient loss of consciousness ("blackouts") in over 16s (2010, updated 2023), with quality standard QS71 | https://www.nice.org.uk/guidance/cg109 ; https://www.nice.org.uk/guidance/qs71 | Assess everyone after a blackout. QS71: if there are red-flag signs, urgent specialist cardiovascular assessment within 24 hours | **Supports fainting → seek care.** Its red flags are cardiac (e.g. exertional), not anaemia-specific. A 2019 surveillance review kept it, but noted some parts look dated |
| Brignole M, et al. 2018 ESC Guidelines for the diagnosis and management of syncope. Eur Heart J. 2018;39(21):1883-1948 | PMID 29562304; DOI 10.1093/eurheartj/ehy037 | No abstract on PubMed (guideline) | Clinician-only background; not read |
| Snook J, et al. British Society of Gastroenterology guidelines for the management of iron deficiency anaemia in adults. Gut. 2021;70(11):2030-2051 | PMID 34497146; DOI 10.1136/gutjnl-2021-325210; open full text PMC8515119 | About a third of postmenopausal women with iron deficiency anaemia have an underlying cause, mostly in the gut; unexplained iron deficiency anaemia is an accepted reason for fast-track referral in the UK | **Weak for this rule:** it supports investigating anaemia, not the symptom trigger |
| Shortness of breath on exertion | — | **No direct source found** | Gap: the rule's second symptom still has no candidate |

## Suggested next steps (for the team to decide)

1. Xiaoyang checks each candidate, reads the strongest ones in full (Clarke 2018 and BSG 2021 are open access), and
   confirms the NICE NG12 and CG109 wording on the NICE pages.
2. If accepted, add rows to `evidence.csv` through `build_drafts.py`, and add the IDs to the rule's `evidence_ids`.
3. Before any rule leaves BLOCKED, the team lead and a clinician sign off the rule's wording and threshold. Open
   questions for them:
   - Should S-PMB-01 follow NICE NG12's age 55 threshold, or fire at any age?
   - Should S-ANEMIA-01 be split into fainting (CG109) and breathlessness (no source yet)?
