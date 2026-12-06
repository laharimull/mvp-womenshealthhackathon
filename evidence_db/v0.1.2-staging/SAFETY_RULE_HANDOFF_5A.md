# Safety-rule evidence handoff: S-BLEED-01, S-PMB-01, S-ANEMIA-01

For: Angel and Natalie (clinical review). Prepared 2026-12-06 from Round 5A (NotebookLM-reconciled, 46 claims, 39 sources) plus Claude source spot-checks.

**Status on main (checked at 3316a38):** PR #40 already turned these rules on as draft rules: `S-BLEED-01-PENDING`, `S-PMB-01-PENDING` and `S-ANEMIA-01-PENDING` in `drafts/rules_evidence/rules.csv`. Their review_status is 'DRAFT - not reviewed by a clinician', and they cite the repo's `evidence.csv` EV-SAFE-05 to 14. **This staging set does not activate, change or re-cite them.** Every new evidence row (EV-SAFE-17 to EV-SAFE-71) is awaiting human and clinical approval, and the manifest marks it `blocked_pending_clinical_safety_signoff`. In this document, 'blocked' means the evidence is not approved for rule use. It does not describe the switch state of the draft rules on main. Whether the draft rules should stay on before clinical sign-off is a team decision.

**ID note (resolved 2026-12-06):** the repo's `evidence.csv` EV-SAFE-10 to 14 used to clash with the evidence DB's EV-SAFE-10 to 14 (FFA, virilisation and similar). Xiaoyang chose to keep the repo IDs. The DB rows EV-SAFE-10 to 16 are now EV-SAFE-72 to 78 (`evidence_db/v0.1.1/tables/id_renumbering.csv`). `safety/repo_evidence_crosswalk.csv` maps each repo EV-SAFE-05 to 14 row to the staged DB rows from the same source.

## Bottom line

- **Emergency triggers are well supported** by US sources (MedlinePlus, ACEP, AHA, ACOG). They work with OR logic: any one sign is enough, and none needs a lab result.
- **The main open decision is isolated hourly soaking** (>=1 pad/tampon per hour for more than 2 hours, no other symptoms). Merck says to see a doctor immediately; Mayo, CDC, ACOG and MedlinePlus say to contact a provider. No source gives a bleeding-volume emergency threshold.
- **Postmenopausal bleeding is fully supported** as a prompt (not emergency) trigger. Any amount counts, a single episode counts, and hormone therapy use does not exclude it. No US source sets a day limit.
- **Pregnancy and the first year postpartum must be screened first.** In that group, >=1 pad in an hour is an emergency (CDC).

Urgency tiers used: emergency assessment (911/ED); same-day urgent assessment; prompt outpatient or expedited referral; routine follow-up; context only.

## Supported triggers by rule

Full table with qualifiers and conflicts: `safety/safety_rule_evidence_map.csv`. US sources are used first; UK rows are context only.

### S-BLEED-01: Very heavy menstrual bleeding

| Trigger | Tier | Condition (logic) | Evidence |
|---|---|---|---|
| BLEED-PRE | gate | Ask before any bleeding trigger: pregnant or possibly pregnant, or gave birth in the last 12 months (gate). If yes, route to pregnancy/postpartum pathway: soaking >=1 pad in an hour is an emergency (CDC) | EV-SAFE-32 |
| BLEED-E1 | emergency_assessment | Heavy vaginal bleeding that cannot be controlled or is not slowing (ANY). Do not wait for an hourly-soak duration to elapse | EV-SAFE-52, EV-SAFE-53, EV-SAFE-17 |
| BLEED-E2 | emergency_assessment | Current heavy bleeding WITH any one of: fainting; dizziness or weakness that does not go away; sudden confusion; chest pain or pressure; sudden or severe trouble breathing; pale, cool, clammy skin or fast weak pulse (ANY (each symptom sufficient on its own)). OR logic; do not require all of ACOG FAQ095's listed symptoms. Emergency tier overrides OWH 'call the doctor' | EV-SAFE-19, EV-SAFE-52, EV-SAFE-53, EV-SAFE-54, EV-SAFE-56, EV-SAFE-58, EV-SAFE-59, EV-SAFE-17, EV-SAFE-20, EV-SAFE-18 |
| BLEED-S1 | same_day_urgent_assessment (pending D02; Merck says 'see a doctor immediately') | Soaking >=1 pad or tampon every hour for more than 2 hours in a row, without emergency symptoms (ALL (rate AND duration)). Source thresholds differ: Mayo >=1/h >2 h; Merck >1/h >2 h; MedlinePlus 1/h for 2-3 h; CDC 'several hours'. Product type matters; do not convert to mL. Destination (ED vs urgent care vs same-day OB-GYN) unresolved | EV-SAFE-21, EV-SAFE-23, EV-SAFE-28, EV-SAFE-27, EV-SAFE-33 |
| BLEED-P1 | prompt_outpatient_or_expedited_referral | Bleeding through a pad or tampon every 1-2 hours, or period longer than 8 days, or large clots with heavy flow, or symptoms suggesting a bleeding disorder or on anticoagulants (ANY). OWH 'call the doctor'; Merck adds large clots/tissue and bleeding-disorder symptoms to its warning signs | EV-SAFE-24, EV-SAFE-21, EV-SAFE-25 |
| BLEED-R1 | routine_follow_up | Heavy periods without the above: periods >7 days, changing <2 h, doubling up, changing at night, quarter-size clots, tired or short of breath with exertion (ANY). Discuss with a provider; consider iron studies (links to iron rules) | EV-SAFE-25, EV-SAFE-26, EV-SAFE-31, EV-SAFE-29, EV-IRON-23 |

### S-PMB-01: Postmenopausal bleeding

| Trigger | Tier | Condition (logic) | Evidence |
|---|---|---|---|
| PMB-PRE | gate | Confirm menopause: 12+ months without a period not explained by hormonal contraception, hysterectomy or medication; check bleeding is vaginal (not urinary or rectal) (gate). Users on MHT/HRT are not excluded | EV-SAFE-38 |
| PMB-E1 | emergency_assessment | Bleeding after menopause WITH any BLEED-E1/E2 emergency feature (ANY). Uses S-BLEED-01 emergency triggers | EV-SAFE-52, EV-SAFE-53, EV-SAFE-58 |
| PMB-P1 | prompt_outpatient_or_expedited_referral | Any vaginal bleeding, spotting or pink/brown discharge after menopause, even once, even if it stopped, even on hormone therapy (ANY). Prompt evaluation; US sources give no day limit (Merck: a delay of about a week is not harmful). Do not quote UK 2-week/28-day targets as US rules | EV-SAFE-38, EV-SAFE-39, EV-SAFE-40, EV-SAFE-41, EV-SAFE-22, EV-SAFE-34, EV-SAFE-37 |
| PMB-P2 | prompt_outpatient_or_expedited_referral (prompt re-evaluation) | Bleeding after menopause that continues or returns after an earlier normal evaluation (ANY). ACOG 2026 'immediate re-evaluation' = gynaecological reassessment, not 911 | EV-SAFE-35 |
| PMB-UK | context_only | UK pathways: age >=55 suspected-cancer referral; <55 consider; BMS bleeding-on-HRT rules (TVS within 6 weeks; USCP for 1 major or 3 minor risk factors) (n/a). Clinician context only; not US requirements | EV-SAFE-42, EV-SAFE-43, EV-SAFE-44, EV-SAFE-46, EV-SAFE-47, EV-SAFE-48, EV-SAFE-45 |

### S-ANEMIA-01: Fainting, breathlessness and anaemia or blood-loss warning symptoms

| Trigger | Tier | Condition (logic) | Evidence |
|---|---|---|---|
| ANEM-E1 | emergency_assessment | Fainting with any of: not alert within about 2 minutes; injury; chest pain or pressure; pounding or irregular heartbeat; pregnant; over 50; diabetes; speech, vision or limb problems; seizure; OR fainting during current heavy bleeding (ANY). Lab-independent: never require low Hb/ferritin or known anaemia | EV-SAFE-54, EV-SAFE-52, EV-SAFE-53, EV-SAFE-61 |
| ANEM-E2 | emergency_assessment | Sudden or severe trouble breathing, breathlessness that makes it hard to talk, chest pain or pressure, pale/grey/blue or cool clammy skin, rapid weak pulse, sudden confusion (ANY). Do not attribute to anaemia or menopause (AHA) | EV-SAFE-56, EV-SAFE-59, EV-SAFE-58, EV-SAFE-52, EV-SAFE-63 |
| ANEM-S1 | same_day_urgent_assessment | Breathlessness that is new, worse than usual, at rest or with slight activity, wakes you at night or makes you sit up; palpitations with breathlessness (ANY). Same-day vs prompt boundary not defined by sources | EV-SAFE-57, EV-SAFE-64 |
| ANEM-P1 | prompt_outpatient_or_expedited_referral | First faint with full recovery and no emergency features; or new unexplained iron-deficiency anaemia (especially after menopause) (ANY). GI investigation for new unexplained IDA, all postmenopausal IDA; a negative FIT must not suppress the warning | EV-SAFE-55, EV-SAFE-67, EV-SAFE-70, EV-SAFE-71 |
| ANEM-R1 | routine_follow_up | Stable symptoms consistent with anaemia: tiredness, exertional breathlessness, pale skin, headache, palpitations on exertion (ANY). Premenopausal IDA: GI work-up only if extra features (BSG) | EV-SAFE-49, EV-SAFE-50, EV-SAFE-51, EV-SAFE-66, EV-SAFE-68, EV-SAFE-69, EV-SAFE-26 |
| ANEM-X1 | exclusion (never reassure) | Haemoglobin >=7 g/dL must never be used to rule out an emergency (n/a). AABB 7 g/dL is an inpatient transfusion threshold | EV-SAFE-60 |

## Decisions needed from clinicians

| # | Decision | Reviewer | Blocks activation |
|---|---|---|---|
| D01/D02 | Where to send isolated hourly soaking for >2 h with no other symptoms: ED, urgent care or same-day OB-GYN? Which source threshold to quote? | Emergency physician / OB-GYN | Yes |
| D03 | Confirm OR logic: any single emergency symptom escalates. ACOG FAQ095's 'and' wording must not be read as needing all of them. | Clinical safety / OB-GYN | Yes |
| D08 | US operational time frame for stable isolated postmenopausal bleeding (for example within 1 to 2 weeks)? No US guideline sets one. | OB-GYN | Yes |
| D09 | Exact questions that separate brief light-headedness from presyncope, past from current fainting, and chronic from new breathlessness; same-day vs prompt boundary. | Emergency physician | Yes |
| D10 | Approve the pregnancy/postpartum gate before S-BLEED-01, and an NSAID caution for suspected bleeding disorders. | OB-GYN / haematologist | Yes |
| D11 | Screening for non-menopausal amenorrhoea (contraception, hysterectomy), modern product types (discs ~61 mL vs underwear ~2 mL), and a block on Hb >=7 g/dL reassurance. | OB-GYN | Yes |
| D12 | Acceptable false-negative tolerance and validation plan before any activation. | Clinical safety / validation | Yes |
| D07 | Confirm that UK 2-week and 28-day targets and NICE/BMS pathways stay clinician context only for the US MVP. | OB-GYN | No |
| D06 + V01 | A negative FIT must not suppress GI-investigation warnings. Correction: BSG 2021 Statement 10 says 'insufficient grounds to recommend' FIT (weak), not an explicit recommendation against it. | Gastroenterology / primary care | No |
| D04, D05 | Already corrected in the data (NG88 1.3.10 is a specialist pathway; BMS USCP trigger restored). Confirm. | OB-GYN / menopause specialist | No |
| D13 | BMS 2026 full PDF unread; NICE CKS geo-blocked. Only matters if UK pathways are used. | UK reviewer | No |

### Additional points from Claude's checks

- **V02:** Merck's 'see a doctor immediately' does not say emergency department, and 'most warning signs' is ambiguous.
- **V03:** The 2024 reaffirmation of ACOG CO 557 comes from the 5A file. It was not independently confirmed.
- **V04:** HHS OWH lists chest pain and trouble breathing during a period under 'call the doctor'. AHA and MedlinePlus say 911, so the emergency tier must win.
- **V05:** Rule text on main was read for this handoff. The draft S-ANEMIA-01 note says no source was found for breathlessness on exertion. 5A now supplies EV-SAFE-57 (MedlinePlus: breathlessness at rest or with slight activity needs medical assessment) and EV-SAFE-64/65 (NHS). The draft rule fires on any exertional breathlessness, which is broader than the evidence supports for urgent escalation (see the routine tier ANEM-R1).

## What not to build into the rules

- Hourly soaking alone treated as a universal 911 trigger.
- Waiting for 2 hours to pass before escalating someone with severe symptoms.
- Requiring low Hb, low ferritin or known anaemia before emergency warnings.
- Hb >=7 g/dL (AABB inpatient transfusion threshold) used as outpatient reassurance.
- Converting pad counts to millilitres.
- Dismissing postmenopausal bleeding because it happened once or the person uses hormone therapy.
- Presenting UK deadlines as US requirements.

## Red-flag candidate review (8 candidates)

See `RED_FLAG_REVIEW_8.md` (prepared separately).

## Files

- `safety/safety_rule_evidence_map.csv`: triggers, tiers, logic, qualifiers and evidence IDs
- `tables_delta/`: staged rows in the v0.1.1 schema (claims, sources, publications, thresholds, relations, review issues)
- `concepts_proposed_additions_5A.csv`: 16 new concepts the triggers need (for example SYM_CHEST_PAIN and HX_PREGNANT_CURRENT). They need data-layer approval.
