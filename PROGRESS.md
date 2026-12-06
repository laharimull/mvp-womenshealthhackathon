# Progress review: where the MVP stands

First reviewed 2026-12-05 (Saturday evening) against the project plan. **Updated late 2026-12-05 after PRs #14–#27.** Submission is due end of day Sunday.

**What was reviewed:**
- Every pull request #1–#27: all merged; none open. Merged branches are deleted; only `main` is on GitHub.
- `main` is at `a223970`. Every "done" below points to a file or PR in the repo.
- Unmerged work: `feat/health-record-import` (the MyChart lab-import demo) is on Angel's machine only, with no PR yet.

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
- **Can't be measured yet:**
  - the answer key is still empty;
  - there's no answer-key scorer and no held-out evaluation run;
  - condition D has run only once, as a pilot on SAN-001 with the old rules.

## 1. Status

### Architecture

| # | Component | Status | Evidence in repo | What's left |
|---|---|---|---|---|
| 1 | Patient intelligence | **Done** | `data_layer/intake/` (questionnaire v0.2, 33 questions, red-flag section, `answers_to_record.py`); `app/src/app/assessment.tsx`; voice; "your own words" cross-check (`server/src/crosscheck.ts`, keyword fallback); lab entry and lab file uploads (#8, #9). `POST /engine/intake` runs the converter on her answers (#16). | Voice on phones needs a development build, untested. Claude cross-check not run live. MyChart lab-import demo is on an unmerged branch (see section 3). |
| 2 | Biological intelligence | **Done** | 118 records: 25 development (5 SAN, 20 CDC) and 93 held out (13 EVAL, 80 CDC). `standardization_rules.csv`, NHANES age-band reference ranges, per-lab `status`, `data_completeness`; PRs #1, #3 | Record `loinc` fields are still null. 124 present labs (Free T3, Total T3, Total T4, Thyroglobulin) and ferritin for ages 55–60 have no reference range. |
| 3 | Scientific intelligence | **Partial, DRAFT** | `drafts/rules_evidence/evidence.csv`: 28 items from 18 papers (#6), used by the engine. `evidence_db/v0.1.1/`: 129 exported rows with patient and clinician-only files (#20). 1-minute paper summaries: `data_layer/evidence/paper_summaries.csv`, 10 of 18 papers so far (#17, #18, #21, #23). | Not reviewed by a clinician (the team has none). v0.1.1 isn't connected to the engine. It finds no verified source for EV-IRON-06 (still cited when a diet is reported) or EV-IRON-07. The 3 BLOCKED safety rules still have no evidence. |
| 4 | AI intelligence engine | **Done for development cases, DRAFT rules** | `server/src/engine/`: 37 rules (34 DRAFT, 3 BLOCKED); citation verifier; boundary filter; fabrication check (#16); uncertainty and missing-information notes; "not assessed by this tool" note when a BLOCKED rule matches (#22); template narrative (no LLM). Runs on SAN-001…005 and on intake records. | Can load held-out records (`ENGINE_HELD_OUT=1`), but nothing runs them yet. CDC export done (#26): `reproductive_context` added to the output. |
| 5 | Patient interface | **Done** | "My signal profile" (`app/src/app/profile.tsx`, `EngineOutput.tsx`): safety flags and the not-assessed note first, then signals with confidence and "how sure" notes, labs vs women her age, questions to ask, where to seek care, missing info, DRAFT evidence, disclaimer. Saved SAN-005 example when the server is down. | Her own lab history isn't shown as a timeline on her profile (the clinician brief has one). Lab requests and "Which specialist might help" added (#27). |
| 6 | Clinician interface | **Done** | `app/src/app/provider/[id].tsx`: findings with basis, tests to consider, labs vs reference, missing data, follow-up, routing, the record's timeline, and a literature briefing (one card per cited paper, 1-minute summary read aloud, "Draft – not yet verified") (#16, #17) | 8 of 18 papers have no summary yet. No clinician has verified any summary. Lab-request inbox added (#27); "Book a time" is a placeholder. |
| 6b | Sharing and stylist side | **Done** | #24: consent step, six per-connection switches (off by default), withdraw, consent log, "Delete my data"; `app/src/lib/access.ts` is the only way stylist and provider screens read client data; stylist client list, check-in chat, visit checklist, photos with consent; `app/src/lib/boundary.ts` wording filter (copies the server patterns, drift test) | Consent wording not reviewed by a clinician or privacy lead. Demo consents on SAN-001…005 are synthetic. |
| 7 | Research evaluation | **Partial** | `server/src/evaluation/` (runner, condition D, reviewer agent, fabricated count per condition); `app/src/app/research.tsx`; CDC export `server/scripts/export-cdc.ts` + `score_cdc.py --show-misses` (#26) | Only the SAN-001 pilot has run, with the old rules (before #22). The 5-case live run is ready (about $4.60) but not done. Run files aren't committed. No answer-key scorer, no human rubric (skipped for the hackathon, decision sheet item 7). |

### Evaluation plan

| Item | Status | Evidence | What's left |
|---|---|---|---|
| Synthetic cases | **Data done** | 5 development + 13 held out; 4 urgent by design; `answer_key/synthetic_answer_key.csv` | Team decision: 10 or 13 held out. |
| Answer key | **Missing** (not checked by this review: agents don't open `answer_key/`) | `expected_considerations`, `expected_urgent_flags` | Must be written by a person, without looking at engine output. |
| CDC records | **Development scored** | 100 records (20 development / 80 held out); `cdc_gold_standard.csv`; `npm run export-cdc` writes `engine_output.csv`; `score_cdc.py` (needs `SCORING_ANSWER_KEY=1`) | Held out not run (once, at the end). |
| Condition A (symptoms only) | **Done (development)** | `bundles/condition_A`; `runEngine(…, "A")` | Run on held out. |
| Condition B (data + rules) | **Done (development)** | `bundles/condition_BCD`; engine without evidence | Run on held out. |
| Condition C (B + evidence) | **Done (development)** | Engine with evidence + citation verifier | Run on held out. |
| Condition D (general Claude) | **Pilot only (SAN-001, old rules)** | `conditionD.ts`; pilot results in PR #12's description | Run on all 5 development cases with the current rules, commit the run file, then held out. |
| ≥90% considerations, 100% urgent flags | **Can't be measured** | No expected values; no scorer | Answer key first, then a scorer. |
| ≥95% CDC representation | **Met on development** | 100.00% (97/97): iron 6/6, reproductive 35/35, thyroid 56/56 (rerun 2026-12-05 @ `a223970`). Gold and records come from the same standardization, so this checks faithful pass-through. | Held-out run. |
| Zero fabricated labs/citations | **Done for A–C; checked for D** | `checkFabrication` (#16): 0 findings on A–C and the saved outputs; the research run counts D's | D's count on the full 5-case run is not known yet. |
| Reviewer rubric | **Skipped for the hackathon** | Decision sheet item 7; the automatic reviewer agent ran in the pilot | Present the automatic checks, with that caveat. |
| Longitudinal timeline + follow-up | **Partial** | Trend rules fire (`T-IRON-01` on SAN-001/003, `T-TIME-01` on SAN-003); the clinician brief shows the record's timeline | No follow-up workflow. |

### Safeguards

| Safeguard | Status | Evidence | Gap |
|---|---|---|---|
| No fabricated findings, labs or citations | **Done for the engine; DRAFT evidence** | Deterministic rules and template narrative; citation verifier (C: 37 verified, 2 rejected on the offline run of 2026-12-05); fabrication check on every engine response and in the evaluation | `evidence.csv` claims were drafted by Claude and aren't human-checked (8 abstract only). |
| No diagnoses or treatment directives | **Partial** | `checks.ts` boundary filter (0 violations on A–C); cross-check rewrites unsafe questions; disclaimer on every result | Regex only: wording it doesn't list gets through (the pilot reviewer agent caught some). |
| Flag missing data | **Done** | `data_completeness`; lab `status`; `MI-*` and `VAL-UNIT-01` rules | — |
| Flag predefined urgent concerns | **Partial** | 7 active safety rules; red-flag questions in the intake. Since #22, very heavy bleeding, bleeding after menopause, fainting and breathlessness show "This symptom isn't assessed by this tool. Please talk to a clinician." | Those 3 safety rules are still BLOCKED (no evidence). Red-flag list and wording unconfirmed by a clinician. |
| Sharing only with consent | **Done (app)** | #24: one access check for stylist and provider screens (static test), switches off by default, withdraw hides everything at once, consent log | Demo on one device: sharing works between accounts on the same device (stored with AsyncStorage); nothing syncs over a network yet. |
| Held-out separation | **Done (code)** | `ENGINE_HELD_OUT=1` for held-out records only; the engine never reads `answer_key/`; `SCORING_ANSWER_KEY=1` only for `score_cdc.py`; tests spy on file reads (#16) | Held-out files still sit next to development files in the repo. |

## 2. Test results (rerun 2026-12-05 on `main` @ `a223970`)

| Suite | Result |
|---|---|
| Data layer (`python -m unittest discover -s data_layer/tests`) | 94 passed |
| Server (`cd server && npm test`, fake model) | 89 passed, 0 failed |
| App (`cd app && npx jest`) | 74 passed |
| Typecheck (server, app) and app lint | Clean |
| Engine offline on SAN-001…005, A–C | 0 boundary violations, 0 fabrication findings. C: 37 citations verified, 2 rejected (EV-THY-06 cross-domain, SAN-005). 1 safety flag (S-IRON-01, SAN-001, in B and C); A misses it by design (no labs). |

| CDC gold standard, development (`npm run export-cdc`, `score_cdc.py --split Development`) | 100.00% (97/97), 0 misses |

Not run by this review: `npm run test:live`, a live evaluation, anything on held out.

### Rule changes since the pilot (#22, decision sheet of 2026-12-05)

| Item | Decision |
|---|---|
| 1 | S-IRON-01 says "below common iron-deficiency cut-offs", not "very low" |
| 2 | EV-IRON-06 (diet paper) cited only when a plant-based or restricted diet is reported |
| 3 | R-IRON-COMB-01 lowered to moderate until Auerbach 2025 and Munro 2023 are read in full |
| 4 | Ferritin bands kept: <15 / 15–25 / 25–40 |
| 5 | EV-THY-06 moved from citations into two uncertainty notes |
| 6 | BLOCKED safety rules stay off; the "not assessed" note is shown instead |
| 7 | No human rubric for the hackathon |

Details: `drafts/rules_evidence/REVIEW_NOTES.md`, "Answers from the team decision sheet".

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

1. **Evaluation → answer key.** No scorer compares engine output with `expected_considerations` / `expected_urgent_flags`. "Missed safety" uses the engine's own condition C as the reference, so it measures agreement with our rules, not correctness.
2. **Evaluation → held out.** The engine can load held-out records, but the runner only uses `DEV_CASES`.
3. ~~**Engine → CDC.**~~ Done (#26): `npm run export-cdc` writes `engine_output.csv`; development scored 100%.
4. **Evidence db v0.1.1 → engine.** The engine still reads `drafts/rules_evidence/`. v0.1.1 needs new concepts (e.g. haemoglobin, CRP) before 32 of its rows can be used.
5. **Run files → repo.** `server/evaluation/runs/` is neither committed nor gitignored, so the research screen shows nothing on a fresh clone.
6. **Two keyword lists.** Cross-check (`concepts.csv` + `synonyms.csv`) and the engine (`symptom_terms.csv`) match symptoms separately, so they can disagree.
7. **Health-record import.** A demo on `feat/health-record-import`, not merged:
   - "Connect with MyChart (coming soon)" is shown disabled; "Try with a sample record (demo)" reads a synthetic FHIR lab bundle;
   - its lab history reaches the trend rules.
   - Real MyChart sign-in (SMART on FHIR) needs an app registered at fhir.epic.com.

## 4. Risks to the safeguards

**Held-out and answer-key leakage**
- Unchanged from the first review: no answer-key field appears in any record or bundle; the engine refuses `answer_key/` under every setting (#16).
- **Held-out files sit next to development files.** Keep anyone writing rules or the answer key away from engine output on held-out cases.
- **The reviewer agent reads the red-flag list**, so "missed safety" isn't independent of our own red-flag list.
- **Record IDs reveal the urgent cases** (EVAL-010…013). They aren't sent to D.

**Invented values or citations**
- `evidence.csv` is the main exposure: claims written by Claude, not human-checked, 8 abstract only. v0.1.1 found no verified source for EV-IRON-06 and EV-IRON-07, both still cited by iron rules.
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
| Evidence for the 3 BLOCKED safety rules (v0.1.1 has NICE NG88 on heavy menstrual bleeding: a candidate for very heavy bleeding) | Very heavy bleeding, postmenopausal bleeding, fainting/anemia flags | Xiaoyang |
| Read Auerbach 2025 and Munro 2023 in full | R-IRON-COMB-01 back to high confidence | Xiaoyang |
| A source for EV-IRON-06, or drop it | Diet citation for SAN-003 | Evidence team |
| Held-out count: 10 (plan) or 13 (data, 4 urgent) | Final evaluation run | Natalie decides |
| Go-ahead for the 5-case live run (about $4.60) | D results with the current rules | Angel |

## 6. To-do for Sunday (due end of day)

**A. Morning**
1. **Angel:**
   - open the PR for the health-record import demo;
   - do the 5-case live run (D + reviewer) and commit the run file;
   - report SAN-001 separately as the tuning case.
2. **Natalie (optional):** fill the answer key without seeing engine output, before step 3. Decide the held-out count.

**B. Midday**

3. **Angel:**
   - scorer (% considerations matched, % urgent flags found, per condition);
   - let the runner take held-out cases (`ENGINE_HELD_OUT=1`, never `answer_key/`);
   - run held out once.
4. **Sailahari:** ~~CDC exporter and development score~~ (done, #26: 100%); `"Held out"` once at the end. Root README documents the whole project (`docs/readme-full`).
5. **Xiaoyang:** evidence for the BLOCKED safety rules; the two abstract-only papers; EV-IRON-06.

**C. Afternoon**

6. **Natalie:** pitch deck: a results slide from steps 1–4, and the limits (draft rules, synthetic data, n = 5 development cases, no human rubric).
7. **Everyone:**
   - demo script and one rehearsal;
   - `git status` and a key check before the last merge.

**Cut, or keep as a slide only:** computer vision, booking, voice on phones (demo on web), real MyChart sign-in (show the disabled button and the sample import), follow-up workflow, human rubric.

**If time runs short, cut first:** the held-out CDC run, then the held-out D run.
