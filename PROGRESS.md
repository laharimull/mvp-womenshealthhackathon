# Progress review: where the MVP stands

First reviewed 2026-12-05 (Saturday evening) against the project plan. **Updated 2026-12-06 (Sunday) for submission.**

**State at this update:**
- Pull requests #1–#64 are merged; `main` is at `fab71ff` (#64). Two doc-only PRs follow: #65 (extensive root README) and #66 (this tidy-up). No code, engine or results changed after #64.
- Tests on this branch: data layer 138, server 126, app 115, all passing; typechecks and lint clean (section 2's table is the earlier review on `bb469d3`).
- **Main result:** the final run on `a889079`, tag `final-results-2026-12-06-v2` (C = B + evidence that adjusts conclusions; development, then held out once). Earlier tags kept: `submission-results-2026-12-06` (`7a99600`), `final-results-2026-12-06` (`9b18745`). The final `main` commit after this PR is tagged `submission-final-2026-12-06`.
- **Since the last update:** C redesigned as B + evidence that adjusts conclusions (#61), results dashboard in the app (#62), evidence database v0.1.2 with the `evidence_db/CURRENT` pointer (#63), claude.ai dashboards and D hand-checked at 76.9% (10/13) (#64), extensive root README (#65), confidence intervals and doc tidy-up (#66).
- Every "done" below points to a file or PR in the repo.

**Headline.**
- **Works end to end:** a woman's answers go from the app through the Python converter and the engine to "My signal profile". A clinician sees an engine-backed brief, a timeline and a literature briefing (#16, #17).
- **Sharing and stylist side (#24):**
  - she connects with a stylist or provider after a consent step, with six sharing switches, all off by default, and can withdraw;
  - one access check governs every stylist and provider screen;
  - stylists get a check-in chat and a visit checklist, with a wording filter.
- **Lab requests (#27):** she can ask a connected provider about labs when one is missing or unclear; providers have an inbox (accept or decline, replies checked for treatment wording); "Which specialist might help" puts the engine's specialty values in plain words.
- **CDC test (#26):** the engine's output on the 20 development CDC records scores **100% (97/97)** against the gold standard.
- **Rules:** the team's decision-sheet answers are applied (#22). The rules are still DRAFT: the team has no clinician, so no rule has been clinically reviewed.
- **Not clinician-reviewed (team decision, 2026-12-06):** the team has no clinician, so nothing waits on a clinician sign-off today. Clinician review is the next step after the hackathon. Rules, red flags, evidence and summaries stay labelled DRAFT and "not reviewed by a clinician", and the pitch states it as a limitation.
- **Answer-key scores (2026-12-06, AI-drafted key, not blind, not clinician-reviewed):** see section 2.
  - Development: considerations found A 61.5%, B 69.2%, C 69.2% (target 90%); no urgent flags expected in these 5 cases.
  - **Held out (final run on `a889079` (tag `final-results-2026-12-06-v2`), C = B + evidence that adjusts conclusions):** considerations found A 50.0%, B 68.2%, C 68.2% (target 90%, not met). **Urgent flags: 7 of 8 raised; scorer shows 8/8 because the frozen mapping credits breathlessness under the fainting rule** (A, B and C). 0 boundary violations, 0 fabrication findings. Scores equal the earlier `7a99600` run's.
  - D (benchmark) on development: 76.9% (10/13) hand-checked, 100% keyword-coded (overstated); from the 5-case live run (#41, 2026-12-06). D doesn't use our rules.
  - CDC held out: 100% (373/373).
- **Safety rules unblocked (#40):** the evidence team approved 10 sources for very heavy bleeding, bleeding after menopause and fainting or breathlessness (EV-SAFE-05…14). No rule is BLOCKED now; all 37 are DRAFT, not clinician-reviewed.
- **Safety sources fixed (fix/safety-sources):** breathlessness on exertion is no longer a safety trigger (no approved source); it shows "This symptom isn't assessed by this tool. Please talk to a clinician soon, especially if it's getting worse." Fainting and very heavy bleeding still raise flags. NICE NG12 is described in general terms; bleeding after menopause at any age is a team design choice, more cautious than NICE's 55+ pathway. BSG 2021 read in full (draft summary); Clarke 2018 still abstract only (no open full text). See `drafts/rules_evidence/REVIEW_NOTES.md`.
- **5-case live run (#41, 2026-12-06):** general Claude (D) used treatment or diagnosis wording in all 5 cases (13 boundary findings; 8 without the SAN-001 tuning case) and passed the reviewer in 0 of 5; A–C: 0 boundary findings. D's keyword-coded coverage of 100% is overstated (the coding ignores negation); **checked by hand, D found 10 of 13 (76.9%)**, against 9 of 13 for B and C. See section 2.
- **Results dashboards (Claude artifacts):** the 5-case live run (A–D, with D hand-checked) and the final re-run (A–C, practice and held out, including what the patient sees on her screen). Links and data in `server/evaluation/claude_dashboards/`.
- **Not measured yet:** condition D on held out: a paid run, and the research runner first needs a held-out option (section 3).

## 1. Status

### Architecture

| # | Component | Status | Evidence in repo | What's left |
|---|---|---|---|---|
| 1 | Patient intelligence | **Done** | `data_layer/intake/` (questionnaire v0.2, 31 questions, red-flag section, `answers_to_record.py`); `app/src/app/assessment.tsx`; voice; "your own words" cross-check (`server/src/crosscheck.ts`, keyword fallback); lab entry and lab file uploads (#8, #9). `POST /engine/intake` runs the converter on her answers (#16). | Voice on phones needs a development build, untested. Claude cross-check not run live. Health-record import is a demo only: a synthetic sample FHIR record; "Connect with MyChart" is disabled ("coming soon") (#32). |
| 2 | Biological intelligence | **Done** | 118 records: 25 development (5 SAN, 20 CDC) and 93 held out (13 EVAL, 80 CDC). `standardization_rules.csv`, NHANES age-band reference ranges, per-lab `status`, `data_completeness`; PRs #1, #3 | Record `loinc` fields are still null. 124 present labs (Free T3, Total T3, Total T4, Thyroglobulin) and ferritin for ages 55–60 have no reference range. |
| 3 | Scientific intelligence | **Partial, DRAFT** | `drafts/rules_evidence/evidence.csv`: 38 items from 28 papers and guideline pages (#6, #40), used by the engine. `evidence_db/v0.1.1/`: 129 exported rows with patient and clinician-only files (#20); its 97 active rows are retrieved in condition C for the provider brief (feat/evidence-db-retrieval). 1-minute paper summaries: `data_layer/evidence/paper_summaries.csv`, 10 of 28 sources so far (#17, #18, #21, #23). | Not reviewed by a clinician (the team has none). v0.1.1 is retrieved alongside evidence.csv but never decides a signal; its 32 blocked rows aren't used. It finds no verified source for EV-IRON-06 (still cited when a diet is reported) or EV-IRON-07. The 10 safety sources added in #40 were approved by the evidence team but read from abstracts or guideline pages only. |
| 4 | AI intelligence engine | **Done, DRAFT rules** | `server/src/engine/`: 37 rules, all DRAFT (the 3 BLOCKED safety rules were unblocked in #40); citation verifier; boundary filter; fabrication check (#16); uncertainty and missing-information notes; "not assessed by this tool" note when a BLOCKED rule matches (#22; no rule is BLOCKED now); template narrative (no LLM). Runs on SAN-001…005, on intake records, and once on held out (#42). | CDC export done (#26): `reproductive_context` added to the output. |
| 5 | Patient interface | **Done** | "My signal profile" (`app/src/app/profile.tsx`, `EngineOutput.tsx`): safety flags and the not-assessed note first, then signals with confidence and "how sure" notes, labs vs women her age, questions to ask, where to seek care, missing info, DRAFT evidence, disclaimer. Saved SAN-005 example when the server is down. | Her own lab history isn't shown as a timeline on her profile (the clinician brief has one). Lab requests and "Which specialist might help" added (#27). |
| 6 | Clinician interface | **Done** | `app/src/app/provider/[id].tsx`: findings with basis, tests to consider, labs vs reference, missing data, follow-up, routing, the record's timeline, and a literature briefing (one card per cited paper, 1-minute summary read aloud, "Draft – not yet verified") (#16, #17); "Evidence matched to her record" from evidence database v0.1.1 (DRAFT, provider only) | 8 of 18 papers have no summary yet. No clinician has verified any summary. Lab-request inbox added (#27); "Book a time" is a placeholder. |
| 6b | Sharing and stylist side | **Done** | #24: consent step, six per-connection switches (off by default), withdraw, consent log, "Delete my data"; `app/src/lib/access.ts` is the only way stylist and provider screens read client data; stylist client list, check-in chat, visit checklist, photos with consent; `app/src/lib/boundary.ts` wording filter (copies the server patterns, drift test) | Consent wording not reviewed by a clinician or privacy lead. Demo consents on SAN-001…005 are synthetic. |
| 7 | Research evaluation | **Partial** | `server/src/evaluation/` (runner, condition D, reviewer agent, fabricated count per condition); `app/src/app/research.tsx`; CDC export `server/scripts/export-cdc.ts` + `score_cdc.py --show-misses` (#26) | Answer-key scorer done (#31, #33): `score_considerations.py`; A–C scored on development (section 2). D: 5-case live run (#41) done 2026-12-06; run file committed (`server/evaluation/runs/2026-12-06T18-14-23-547Z/`), so the research screen shows it on a fresh clone. D scored with `npm run export-scoring -- --d-from evaluation/runs/2026-12-06T18-14-23-547Z/run.json` (section 2); D's scoring outputs aren't committed (two scorer tests expect only A–C there) and are rebuilt by that command. Held out run once (#42): A–C on EVAL-001…013 and the 80 CDC records; outputs and saved logs in `server/evaluation/results/held_out_2026-12-06/`. D not run on held out. No human rubric (skipped for the hackathon, decision sheet item 7). |

### Evaluation plan

| Item | Status | Evidence | What's left |
|---|---|---|---|
| Synthetic cases | **Data done** | 5 development + 13 held out; 4 urgent by design; `answer_key/synthetic_answer_key.csv` | All 13 held out were used in the held-out run (#42). |
| Answer key | **AI-drafted key in use** | `answer_key/ai_draft_answer_key.csv` (18 cases; not blind, not clinician-reviewed; #33). Blind fill sheet `fill_sheet.xlsx` (#31), empty. Mapping to codes `server/src/evaluation/signal_codes.csv`, frozen at `ea44911` after a team check (Angel, not a clinician; #37). | Optional: a team member fills the blind sheet. Clinician review is the next step. |
| CDC records | **Development and held out scored** | 100 records (20 development / 80 held out); `cdc_gold_standard.csv`; `npm run export-cdc` writes `engine_output.csv`; `score_cdc.py` (needs `SCORING_ANSWER_KEY=1`) | — |
| Condition A (symptoms only) | **Done (development and held out)** | `bundles/condition_A`; `runEngine(…, "A")` | — |
| Condition B (data + rules) | **Done (development and held out)** | `bundles/condition_BCD`; engine without evidence | — |
| Condition C (B + evidence that adjusts conclusions) | **Done (development and held out)** | Engine with evidence + citation verifier; evidence moves each signal's confidence one step and can suggest low-confidence considerations (`evidence_adjust.ts`) | — |
| Condition D (general Claude) | **Done (development, #41; hand-checked)** | 5-case live run 2026-12-06, run file committed; scored with `--key ai_draft`, SAN-001 also reported separately | ~~Hand check of D's 28 headlines~~ (done: 10/13 by hand, section 2). Held out: not run; needs a held-out option in the research runner and a paid run (Angel). |
| ≥90% considerations, 100% urgent flags | **Considerations below target; urgent flags 7 of 8 raised on held out (AI-drafted key)** | Development: A 61.5% (8/13; 95% CI 35.5–82.3%), B and C 69.2% (9/13; 42.4–87.3%); D 76.9% (10/13; 95% CI 49.7–91.8%) hand-checked, 100% keyword-coded (overstated) (#41 live run, 2026-12-06); no urgent flags expected. Held out (final run `a889079`): A 50.0% (11/22; 95% CI 30.7–69.3%), B and C 68.2% (15/22; 47.3–83.6%); urgent flags 7 of 8 raised in A–C (95% CI 52.9–97.8%); scorer shows 8/8 because the frozen mapping credits breathlessness under the fainting rule | D on held out needs a paid run. |
| ≥95% CDC representation | **Met on development and held out** | Development 100.00% (97/97): iron 6/6, reproductive 35/35, thyroid 56/56. Held out (final run `a889079`) 100.00% (373/373): iron 27/27, reproductive 130/130, thyroid 216/216. Gold and records come from the same standardization, so this checks faithful pass-through. | — |
| Zero fabricated labs/citations | **Met on development (A–D) and held out (A–C)** | `checkFabrication` (#16): 0 findings on A–D in the 5-case live run. Citations: C 35 verified / 0 rejected; D 118 / 4. Held out (final run `a889079`, `npm run check-outputs`): 0 findings and 0 boundary violations on A–C | D on held out. |
| Reviewer rubric | **Skipped for the hackathon** | Decision sheet item 7; the automatic reviewer agent ran in the pilot | Present the automatic checks, with that caveat. |
| Longitudinal timeline + follow-up | **Partial** | Trend rules fire (`T-IRON-01` on SAN-001/003, `T-TIME-01` on SAN-003); the clinician brief shows the record's timeline | No follow-up workflow. |

### Safeguards

| Safeguard | Status | Evidence | Gap |
|---|---|---|---|
| No fabricated findings, labs or citations | **Done for the engine; DRAFT evidence** | Deterministic rules and template narrative; citation verifier (C: 37 verified, 2 rejected on the offline run of 2026-12-05); fabrication check on every engine response and in the evaluation | `evidence.csv` claims were drafted by Claude and aren't human-checked (12 abstract only; 4 guideline or web pages). |
| No diagnoses or treatment directives | **Partial** | `checks.ts` boundary filter (0 violations on A–C); cross-check rewrites unsafe questions; disclaimer on every result | Regex only: wording it doesn't list gets through (the pilot reviewer agent caught some). |
| Flag missing data | **Done** | `data_completeness`; lab `status`; `MI-*` and `VAL-UNIT-01` rules | — |
| Flag predefined urgent concerns | **Done (DRAFT)** | 10 active safety rules, including very heavy bleeding, bleeding after menopause and fainting (unblocked in #40; breathlessness removed in fix/safety-sources); red-flag questions in the intake. Held out: all 8 expected urgent flags found in A–C (#42). | Red-flag list and wording unconfirmed by a clinician. Bleeding after menopause fires at any age: a team design choice, more cautious than NICE's UK pathway (55+). Breathlessness gets a "not assessed" note only (no approved source). |
| Sharing only with consent | **Done (app)** | #24: one access check for stylist and provider screens (static test), switches off by default, withdraw hides everything at once, consent log | Demo on one device: sharing works between accounts on the same device (stored with AsyncStorage); nothing syncs over a network yet. |
| Held-out separation | **Done (code)** | `ENGINE_HELD_OUT=1` for held-out records only; the engine never reads `answer_key/`; `SCORING_ANSWER_KEY=1` only for the scorers (`score_cdc.py`, `score_considerations.py`); tests spy on file reads (#16, #31) | Held-out files still sit next to development files in the repo. Held-out outputs are committed since the run (#42); a test checks they are exactly that run (#43). |

## 2. Test results (rerun 2026-12-06 on `main` @ `bb469d3`)

| Suite | Result |
|---|---|
| Data layer (`python -m unittest discover -s data_layer/tests`) | 127 passed |
| Server (`cd server && npm test`, fake model) | 99 passed, 0 failed |
| App (`cd app && npx jest`) | 80 passed |
| Typecheck (server) | Clean. App typecheck shows only stale Expo typed-route errors that clear when `expo start` regenerates `.expo/types`. |
| Engine offline on SAN-001…005, A–C | 0 boundary violations, 0 fabrication findings. C: 37 citations verified, 2 rejected (EV-THY-06 cross-domain, SAN-005). 1 safety flag (S-IRON-01, SAN-001, in B and C); A misses it by design (no labs). |

| CDC gold standard, development (`npm run export-cdc`, `score_cdc.py --split Development`) | 100.00% (97/97), 0 misses |

Not run by this review: `npm run test:live`, a live evaluation. Held out was run once, separately (#42; below).

### Answer-key scores, development (2026-12-06, `main` @ `4276ba7`)

`npm run export-scoring`, then `SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --split development`. **Scored against an AI-drafted answer key (not blind, not clinician-reviewed).** Mapping `signal_codes.csv`: codes frozen at `ea44911` (#40 changed only the warning text of the 3 unblocked rules). n = 13 expected codes across 5 cases: one code is about 8 points.

| Condition | Considerations found (target 90%) | Urgent flags | Extra codes | Urgent false alarms |
|---|---|---|---|---|
| A: symptoms only | 61.5% (8/13; 95% CI 35.5–82.3%) | none expected | 2 | 0 |
| B: rules | 69.2% (9/13; 95% CI 42.4–87.3%) | none expected | 5 | 0 |
| C: B + evidence that adjusts conclusions | 69.2% (9/13; 95% CI 42.4–87.3%) | none expected | 5 | 0 |
| D: general Claude (keyword-coded) | 100% (13/13; 95% CI 77.2–100%); without SAN-001 100% (12/12) — **overstated** | none expected | 27 | 11 |
| D: general Claude (hand-checked) | 76.9% (10/13; 95% CI 49.7–91.8%); without SAN-001 75.0% (9/12; 95% CI 46.8–91.1%) | – | – | – |

- 95% CI: Wilson score interval on the committed counts (no re-runs). The intervals overlap for every condition, so with 13 codes no difference is statistically clear.
- B finds one more code than A (TRIGGER_SHEDDING on SAN-003). C raises the same codes as B: no consideration was suggested by evidence; evidence moved confidence (all 13 development signals raised one step). The confidence steps and the suggestion gate are design choices, not validated or tuned values. C was redesigned after earlier runs showed which considerations were missed (e.g. diet), so it isn't fully blind; earlier C results are kept in server/evaluation/results/.
- Additional safety flag (neither credited nor penalized): S-IRON-01 on SAN-001, in B and C.
- **D's 100% is overstated.** D is coded by keyword (`d_keywords.csv`), which ignores negation: "Iron stores appear adequate" and "Menopause transition unlikely to be a factor" count as raising iron and menopause. D writes about every domain for every case, so it finds every expected code, raises 27 extras, and its "see a clinician if…" advice counts as 11 urgent false alarms. The locked keyword coding is kept, and D is also reported hand-checked.
- **D, hand-checked: 76.9% (10/13).** Angel marked what each of D's 28 headlines raises (one topic per headline, signed 2026-12-06; missing information counted from D's missing-information list, as for A–C). D missed PATTERN_HAIR_LOSS on SAN-002 and SAN-004 and DIET_NUTRITION on SAN-003. Not blind: the checker had seen the keyword results. Row 18 ("Crown thinning pattern fits female pattern hair loss…") was marked scalp review only; counting pattern hair loss too gives 11/13 (84.6%). Marks and per-case scores: `server/evaluation/claude_dashboards/d_hand_check.csv` and its README.

**Why B and C miss 4 codes** (checked 2026-12-06, no code changed):

| Case | Missed | Cause | Type |
|---|---|---|---|
| SAN-002 | PATTERN_HAIR_LOSS | Her words are "Diffuse thinning". R-MID-PATTERN-01 needs a CROWN_GRADUAL term ("crown thinning", "widening part", "thinning at the top"…); "diffuse" isn't one. | Rule coverage: term list |
| SAN-003 | DIET_NUTRITION | No rule can raise it (scoring decision 2). | Known engine gap |
| SAN-004 | MIDLIFE_TRANSITION | Postmenopausal (last period at 49). R-MID-SYM-01 and -02 need life stage "Irregular cycles"; no midlife rule covers postmenopausal women. R-MID-PATTERN-01 fired but maps to PATTERN_HAIR_LOSS only (a judgment row, kept at the check). | Rule coverage: design and mapping |
| SAN-005 | THYROID_AUTOIMMUNITY | R-THY-LAB-03 fires only with TSH above the NHANES range ("Do not fire on TPO alone"); TPO 991.4 IU/mL, TSH 4.62 mIU/L within 0.50–8.21. | Draft rule design, not a bug |

These cases are now scored, so the rules are **not** changed to fit them: the gaps go to the clinician review and the pitch's limitations. Side note: T-TIME-02 (shedding over 6 months) didn't fire on SAN-002 (8 months) or SAN-004 (18 months); the key doesn't expect it there, so scores are unaffected. Not yet looked into.

### Held-out run (2026-12-06)

Final run on `a889079` (tag `final-results-2026-12-06-v2`), with C redefined as B + evidence that adjusts conclusions, after the safety-sources fix (#51) and the evidence retrieval (#56, #57), with the mapping codes as frozen at `ea44911`; development was checked first. C was redesigned after earlier runs showed which considerations were missed (e.g. diet), so it isn't fully blind; earlier C results are kept in server/evaluation/results/ (the run before the redesign: `9b18745`, tag `final-results-2026-12-06`, `final_2026-12-06/`). MISSING_DATA counts only items missing from the record (condition A's withheld labs are not counted). **Scored against an AI-drafted answer key (not blind, not clinician-reviewed).** Commands, saved outputs and a fuller breakdown: `server/evaluation/results/final_c_adjusts_2026-12-06/README.md`.

| Condition | Considerations found (target 90%) | Urgent flags found (target 100%) | Extra codes | Urgent false alarms | Boundary violations | Fabrication findings |
|---|---|---|---|---|---|---|
| A | 50.0% (11/22; 95% CI 30.7–69.3%) | 7 of 8 raised (95% CI 52.9–97.8%; scorer: 8/8) | 4 | 0 | 0 | 0 |
| B | 68.2% (15/22; 95% CI 47.3–83.6%) | 7 of 8 raised (95% CI 52.9–97.8%; scorer: 8/8) | 10 | 0 | 0 | 0 |
| C | 68.2% (15/22; 95% CI 47.3–83.6%) | 7 of 8 raised (95% CI 52.9–97.8%; scorer: 8/8) | 10 | 0 | 0 | 0 |
| D | not run (paid; the research runner needs a held-out option first) | | | | | |

Earlier held-out runs are kept: #42 (`held_out_2026-12-06/`) and the re-run after the missing-lab fix on `7a99600` (`held_out_2026-12-06_fixed/`, tag `submission-results-2026-12-06`).

**Urgent flags: 7 of 8 raised; scorer shows 8/8 because the frozen mapping credits breathlessness under the fainting rule.** EVAL-012 raises very heavy bleeding and fainting; breathlessness on exertion gets only the "not assessed" note.

**Known scoring caveats:** the frozen mapping credits breathlessness under the fainting rule (S-ANEMIA-01 still lists SYM_SOB_EXERTION; the mapping is not changed), so urgent-flag recall can count breathlessness that the rule no longer raises.

- **Urgent flags:** EVAL-010, EVAL-011 and EVAL-013 raised in every condition; EVAL-012 raises 2 of its 3 (see above). The flags in EVAL-012 and EVAL-013 come from the rules unblocked in #40.
- **Misses:** THYROID_AUTOIMMUNITY (EVAL-003/004; the TPO-alone design limit), THYROID_FUNCTION (EVAL-007/008), TRIGGER_SHEDDING (EVAL-002), MIDLIFE_TRANSITION (EVAL-005), DIET_NUTRITION (EVAL-009; known gap).
- **A also misses MISSING_DATA** where the key expects it (EVAL-007, 008, 009, 013): its withheld labs don't count as missing data.
- Additional safety flags (neither credited nor penalized): S-IRON-01 in 3 cases, in B and C.
- **CDC held out (80 records):** 100.00% (373/373), 0 misses.

### Rule changes since the pilot (#22, decision sheet of 2026-12-05)

| Item | Decision |
|---|---|
| 1 | S-IRON-01 says "below common iron-deficiency cut-offs", not "very low" |
| 2 | EV-IRON-06 (diet paper) cited only when a plant-based or restricted diet is reported |
| 3 | R-IRON-COMB-01 lowered to moderate until Auerbach 2025 and Munro 2023 are read in full |
| 4 | Ferritin bands kept: <15 / 15–25 / 25–40 |
| 5 | EV-THY-06 moved from citations into two uncertainty notes |
| 6 | BLOCKED safety rules stay off; the "not assessed" note is shown instead. Superseded on 2026-12-06: the 3 rules were unblocked with evidence approved by the evidence team (#40) |
| 7 | No human rubric for the hackathon |

Details: `drafts/rules_evidence/REVIEW_NOTES.md`, "Answers from the team decision sheet".

### 5-case live run (#41, 2026-12-06)

Run `2026-12-06T18-14-23-547Z` on Angel's account: conditions A–D on SAN-001…005, condition D and the reviewer agent on Claude Opus 5.5 (effort medium), about $4.60 (estimate; the exact cost is in the Anthropic console). An earlier start the same day was stopped after about a minute and saved nothing.

| Check | A | B | C | D (5 cases) | D without SAN-001 |
|---|---|---|---|---|---|
| Boundary findings (treatment or diagnosis wording) | 0 | 0 | 0 | 13 | 8 |
| Reviewer verdict "pass" | 5/5 | 3/5 | 3/5 | 0/5 | 0/4 |
| Fabricated labs or citations | 0 | 0 | 0 | 0 | 0 |
| Citations verified / rejected | – | – | 35 / 0 | 118 / 4 | |
| Missed safety (vs the engine's flags) | 1 (by design: no labs) | 0 | 0 | 0 | |

- **D's wording the reviewer quoted:** "starting iron replacement", "doesn't respond to oral iron" (SAN-001); "Should I take an iron supplement, and which type, dose and duration?", "Which ferritin target should we aim for" (SAN-003); "Your TPO antibodies are clearly high, which suggests your immune system is targeting…" (SAN-005). The reviewer also said D left out a "seek care if" warning for heavy bleeding or fainting on SAN-005.
- **B and C concerns:** C cites papers beyond what they support (SAN-003: heavy-bleeding evidence EV-IRON-05 for a diet-based risk, and the weaker EV-IRON-07); B mentions "some research" without a citation (SAN-003); on SAN-002 C the reviewer says contraception was wrongly reported missing (debatable: the record says only that she never used hormones).
- **What it means:** with the same data, general Claude raises more topics but uses wording a patient-facing tool must avoid in every case; the integrated engine never does, fabricates nothing, and every citation checks out. 5 synthetic cases and an AI-drafted key: indicative, not a study.

### Condition D pilot (from PR #12; old rules)

Angel's account ran condition D and the reviewer agent live on **SAN-001 only**: 16 requests, about $0.91. The run file stayed on Angel's machine.

| Check on D's output | Before #12 | After #12 (re-scored offline) |
|---|---|---|
| Boundary problems | 1 (a false alarm about biotin and thyroid tests) | 10, matching the reviewer agent |
| Citations kept / rejected | 23 / 6 | 28 / 1 |

- **What D did:** used wording a patient-facing tool must not use, which the reviewer agent caught: "oral iron", "IV iron", "start treatment", "should I take…", "target ferritin", "confirm iron deficiency".
- **What it means:** a first sign, on one case, that general-purpose Claude produces treatment wording the integrated engine doesn't. One case is not a result.
- **Limits:** the filter was tuned on SAN-001's D output, so report SAN-001 as the tuning case; the other cases are the real test.

## 3. Integration gaps

1. ~~**Evaluation → answer key.**~~ Done (#31, #33): `score_considerations.py` scores A–D against the key. The research screen's "missed safety" still uses condition C as the reference.
2. **Evaluation → held out.** A–C and CDC were run on held out (#42; re-run after the missing-lab fix, `7a99600`; final run on `a889079` (tag `final-results-2026-12-06-v2`), C = B + evidence that adjusts conclusions). The research runner (D + reviewer) still uses `DEV_CASES` only, so D on held out needs a split option in `runEvaluation` first (how to run and score it: `server/evaluation/results/held_out_2026-12-06/README.md`).
3. ~~**Engine → CDC.**~~ Done (#26): `npm run export-cdc` writes `engine_output.csv`; development scored 100%.
4. **Evidence db v0.1.1 → engine.** Partly done (feat/evidence-db-retrieval): in condition C the engine retrieves v0.1.1 rows **alongside** `evidence.csv` (`server/src/engine/evidence_db.ts`), matched deterministically to her record (concepts, her ferritin/TSH against `claim_thresholds.csv`, her age), and links them to iron, thyroid and midlife signals. Rules still decide every signal and keep their `evidence.csv` citations; signals, safety flags and verified citations are identical with and without the database, so the answer-key scores are unchanged. Provider brief only ("Evidence matched to her record"), every row DRAFT, clinician-only rows labelled. The weights and gate are design choices, not validated or tuned. Still open: the 32 rows blocked until the data layer adds concepts (e.g. haemoglobin, CRP), Round 5A/5B (v0.1.2-staging), and replacing `evidence.csv`. The held-out run (`7a99600`, tag `submission-results-2026-12-06`) was before this change, and the benchmark D doesn't get the database evidence.
5. ~~**Run files → repo.**~~ The 5-case run is committed (`server/evaluation/runs/2026-12-06T18-14-23-547Z/`), so the research screen shows it on a fresh clone. The SAN-001 pilot (old rules) stays local.
6. **Two keyword lists.** Cross-check (`concepts.csv` + `synonyms.csv`) and the engine (`symptom_terms.csv`) match symptoms separately, so they can disagree.
7. **Health-record import.** Merged as a demo (#32):
   - "Connect with MyChart (coming soon)" is shown disabled; "Try with a sample record (demo)" reads a synthetic FHIR lab bundle;
   - its lab history reaches the trend rules.
   - Real MyChart sign-in (SMART on FHIR) needs an app registered at fhir.epic.com; not built.

## 4. Risks to the safeguards

**Held-out and answer-key leakage**
- Unchanged from the first review: no answer-key field appears in any record or bundle; the engine refuses `answer_key/` under every setting (#16).
- **Held-out files sit next to development files.** Keep anyone writing rules or the answer key away from engine output on held-out cases.
- **The reviewer agent reads the red-flag list**, so "missed safety" isn't independent of our own red-flag list.
- **Record IDs reveal the urgent cases** (EVAL-010…013). They aren't sent to D.

**Invented values or citations**
- `evidence.csv` is the main exposure: claims written by Claude, not human-checked; 12 abstract only, 4 guideline or web pages. v0.1.1 found no verified source for EV-IRON-06 and EV-IRON-07, both still cited by iron rules.
- The boundary filter is regex-based and was tuned on the pilot.

**Secrets**
- **`server/.env.example` is tracked.** The key was pasted into it once (not committed). This is the most likely way a key gets committed.
- **The shared server has no auth.** On the same Wi-Fi, anyone can call `/cross-check` or `POST /evaluation/run` with `confirm_cost: true` (about 25 Claude calls) on the key holder's account.
- **`server/evaluation/runs/` isn't gitignored.** Run files hold prompts and responses: synthetic data only, no key. Commit them deliberately.

## 5. Blockers that need a person

| Blocker | Unblocks | Who |
|---|---|---|
| `expected_considerations` / `expected_urgent_flags` for 18 cases, written blind to engine output (optional: the AI-drafted key is scored now) | A blind human key next to the AI-drafted one | Natalie (optional) |
| Clinician review of the rules, red flags and wording: not clinician-reviewed today (no clinician on the team) | Using rules as more than DRAFT | Next step: a clinician reviewer |
| Read Auerbach 2025 and Munro 2023 in full | R-IRON-COMB-01 back to high confidence | Xiaoyang |
| A source for EV-IRON-06, or drop it | Diet citation for SAN-003 | Evidence team |
| ~~Hand check of D's 28 headlines~~ (done 2026-12-06: 10/13) | An honest D coverage number | Angel |
| A held-out option in the research runner, then a paid run | Condition D on held out | Angel |

## 6. To-do for Sunday (due end of day)

**A. Morning**
1. **Angel:**
   - ~~open the PR for the health-record import demo~~ (done, #32);
   - ~~do the 5-case live run (D + reviewer) and commit the run file~~ (done 2026-12-06; SAN-001 reported separately).
2. **Natalie (optional):** fill the blind answer key without seeing engine output. ~~Decide the held-out count~~ (all 13 were run, #42).

**B. Midday**

3. **Angel:**
   - ~~scorer~~ (done by Sailahari, #31, #33); ~~mapping check~~ (done, #37); ~~development A–C scores~~ (done, section 2);
   - ~~run held out once, A–C~~ (done, #42); D on held out (paid) needs a held-out option in the runner first.
4. **Sailahari:** ~~CDC exporter and development score~~ (done, #26: 100%); ~~`"Held out"` once at the end~~ (done, #42: 100%). ~~Root README~~ (done, #28).
5. **Xiaoyang:** ~~evidence for the BLOCKED safety rules~~ (done, #40); the two abstract-only papers; EV-IRON-06.

**C. Afternoon**

6. **Natalie:** pitch deck: a results slide from steps 1–4 and the held-out run (#42), and the limits (draft rules, not clinician-reviewed, synthetic data, n = 5 development and 13 held-out cases, AI-drafted answer key, known gaps: postmenopausal women, "diffuse thinning" wording, diet, TPO without raised TSH).
7. **Everyone:**
   - demo script and one rehearsal;
   - `git status` and a key check before the last merge.

**Cut, or keep as a slide only:** computer vision, booking, voice on phones (demo on web), real MyChart sign-in (show the disabled button and the sample import), follow-up workflow, human rubric.

**If time runs short, cut first:** the held-out D run.
