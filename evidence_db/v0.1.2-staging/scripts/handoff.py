import json
T=json.load(open('/tmp/build5a/rules.json')); OUT='evidence_db/v0.1.2-staging/'
names={'S-BLEED-01':'Very heavy menstrual bleeding','S-PMB-01':'Postmenopausal bleeding','S-ANEMIA-01':'Fainting, breathlessness and anaemia or blood-loss warning symptoms'}
L=["# Safety-rule evidence handoff: S-BLEED-01, S-PMB-01, S-ANEMIA-01","",
"For: Angel and Natalie (clinical review). Prepared 2026-12-06 from Round 5A (NotebookLM-reconciled, 46 claims, 39 sources) plus Claude source spot-checks.","",
"**Status on main (checked at 3316a38):** PR #40 already turned these rules on as draft rules: `S-BLEED-01-PENDING`, `S-PMB-01-PENDING` and `S-ANEMIA-01-PENDING` in `drafts/rules_evidence/rules.csv`. Their review_status is 'DRAFT - not reviewed by a clinician', and they cite the repo's `evidence.csv` EV-SAFE-05 to 14. **This staging set does not activate, change or re-cite them.** Every new evidence row (EV-SAFE-17 to EV-SAFE-71) is awaiting human and clinical approval, and the manifest marks it `blocked_pending_clinical_safety_signoff`. In this document, 'blocked' means the evidence is not approved for rule use. It does not describe the switch state of the draft rules on main. Whether the draft rules should stay on before clinical sign-off is a team decision.","",
"**ID note (resolved 2026-12-06):** the repo's `evidence.csv` EV-SAFE-10 to 14 used to clash with the evidence DB's EV-SAFE-10 to 14 (FFA, virilisation and similar). Xiaoyang chose to keep the repo IDs. The DB rows EV-SAFE-10 to 16 are now EV-SAFE-72 to 78 (`evidence_db/v0.1.1/tables/id_renumbering.csv`). `safety/repo_evidence_crosswalk.csv` maps each repo EV-SAFE-05 to 14 row to the staged DB rows from the same source.","",
"## Bottom line","",
"- **Emergency triggers are well supported** by US sources (MedlinePlus, ACEP, AHA, ACOG). They work with OR logic: any one sign is enough, and none needs a lab result.",
"- **The main open decision is isolated hourly soaking** (>=1 pad/tampon per hour for more than 2 hours, no other symptoms). Merck says to see a doctor immediately; Mayo, CDC, ACOG and MedlinePlus say to contact a provider. No source gives a bleeding-volume emergency threshold.",
"- **Postmenopausal bleeding is fully supported** as a prompt (not emergency) trigger. Any amount counts, a single episode counts, and hormone therapy use does not exclude it. No US source sets a day limit.",
"- **Pregnancy and the first year postpartum must be screened first.** In that group, >=1 pad in an hour is an emergency (CDC).","",
"Urgency tiers used: emergency assessment (911/ED); same-day urgent assessment; prompt outpatient or expedited referral; routine follow-up; context only.","",
"## Supported triggers by rule","",
"Full table with qualifiers and conflicts: `safety/safety_rule_evidence_map.csv`. US sources are used first; UK rows are context only.",""]
for rule in names:
    L+=[f"### {rule}: {names[rule]}","","| Trigger | Tier | Condition (logic) | Evidence |","|---|---|---|---|"]
    for t in T:
        if t[0]!=rule: continue
        L.append(f"| {t[1]} | {t[2]} | {t[3]} ({t[4]}). {t[5]} | {t[7].replace(';',', ')} |")
    L.append("")
L+=["## Decisions needed from clinicians","",
"| # | Decision | Reviewer | Blocks activation |","|---|---|---|---|",
"| D01/D02 | Where to send isolated hourly soaking for >2 h with no other symptoms: ED, urgent care or same-day OB-GYN? Which source threshold to quote? | Emergency physician / OB-GYN | Yes |",
"| D03 | Confirm OR logic: any single emergency symptom escalates. ACOG FAQ095's 'and' wording must not be read as needing all of them. | Clinical safety / OB-GYN | Yes |",
"| D08 | US operational time frame for stable isolated postmenopausal bleeding (for example within 1 to 2 weeks)? No US guideline sets one. | OB-GYN | Yes |",
"| D09 | Exact questions that separate brief light-headedness from presyncope, past from current fainting, and chronic from new breathlessness; same-day vs prompt boundary. | Emergency physician | Yes |",
"| D10 | Approve the pregnancy/postpartum gate before S-BLEED-01, and an NSAID caution for suspected bleeding disorders. | OB-GYN / haematologist | Yes |",
"| D11 | Screening for non-menopausal amenorrhoea (contraception, hysterectomy), modern product types (discs ~61 mL vs underwear ~2 mL), and a block on Hb >=7 g/dL reassurance. | OB-GYN | Yes |",
"| D12 | Acceptable false-negative tolerance and validation plan before any activation. | Clinical safety / validation | Yes |",
"| D07 | Confirm that UK 2-week and 28-day targets and NICE/BMS pathways stay clinician context only for the US MVP. | OB-GYN | No |",
"| D06 + V01 | A negative FIT must not suppress GI-investigation warnings. Correction: BSG 2021 Statement 10 says 'insufficient grounds to recommend' FIT (weak), not an explicit recommendation against it. | Gastroenterology / primary care | No |",
"| D04, D05 | Already corrected in the data (NG88 1.3.10 is a specialist pathway; BMS USCP trigger restored). Confirm. | OB-GYN / menopause specialist | No |",
"| D13 | BMS 2026 full PDF unread; NICE CKS geo-blocked. Only matters if UK pathways are used. | UK reviewer | No |","",
"### Additional points from Claude's checks","",
"- **V02:** Merck's 'see a doctor immediately' does not say emergency department, and 'most warning signs' is ambiguous.",
"- **V03:** The 2024 reaffirmation of ACOG CO 557 comes from the 5A file. It was not independently confirmed.",
"- **V04:** HHS OWH lists chest pain and trouble breathing during a period under 'call the doctor'. AHA and MedlinePlus say 911, so the emergency tier must win.",
"- **V05:** Rule text on main was read for this handoff. The draft S-ANEMIA-01 note says no source was found for breathlessness on exertion. 5A now supplies EV-SAFE-57 (MedlinePlus: breathlessness at rest or with slight activity needs medical assessment) and EV-SAFE-64/65 (NHS). The draft rule fires on any exertional breathlessness, which is broader than the evidence supports for urgent escalation (see the routine tier ANEM-R1).","",
"## What not to build into the rules","",
"- Hourly soaking alone treated as a universal 911 trigger.",
"- Waiting for 2 hours to pass before escalating someone with severe symptoms.",
"- Requiring low Hb, low ferritin or known anaemia before emergency warnings.",
"- Hb >=7 g/dL (AABB inpatient transfusion threshold) used as outpatient reassurance.",
"- Converting pad counts to millilitres.",
"- Dismissing postmenopausal bleeding because it happened once or the person uses hormone therapy.",
"- Presenting UK deadlines as US requirements.","",
"## Red-flag candidate review (8 candidates)","",
"See `RED_FLAG_REVIEW_8.md` (prepared separately).","",
"## Files","",
"- `safety/safety_rule_evidence_map.csv`: triggers, tiers, logic, qualifiers and evidence IDs",
"- `tables_delta/`: staged rows in the v0.1.1 schema (claims, sources, publications, thresholds, relations, review issues)",
"- `concepts_proposed_additions_5A.csv`: 16 new concepts the triggers need (for example SYM_CHEST_PAIN and HX_PREGNANT_CURRENT). They need data-layer approval.",""]
open(OUT+'SAFETY_RULE_HANDOFF_5A.md','w').write('\n'.join(L)); print(len('\n'.join(L).split()))
