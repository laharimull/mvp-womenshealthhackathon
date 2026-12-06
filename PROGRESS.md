# Progress review: where the MVP stands

Reviewed 2026-12-05 (Saturday evening) against the project plan; updated the same evening for the condition D pilot run (PR #12). Submission is due end of day Sunday.

**What was reviewed:**
- Every branch and pull request (#1–#13). #1–#12 are merged; #13 (root README) is open.
- `feat/friendlier-role-label` and `feat/upload-labs` still exist on GitHub but add nothing that isn't already in `main`.
- `main` is at `3b59a6d`.

No code or data was changed. Every "done" below points to a file or PR found in the repo.

**Headline.**
- **What works:** the data layer, the intake, and a deterministic engine that runs on the 5 development cases (offline, conditions A–C).
- **Not connected:** none of the app screens a patient or clinician sees shows engine output.
- **Not runnable yet:**
  - None of the plan's evaluation targets can be measured: the answer-key fields are empty, nothing runs on held-out cases, and nothing produces CDC engine output.
  - Condition D has had one live pilot, on SAN-001 only. Its run file is not in the repo.

## 1. Status

### Architecture

| # | Component | Status | Evidence in repo | What's left |
|---|---|---|---|---|
| 1 | Patient intelligence | **Done** (Claude cross-check untested live) | `data_layer/intake/` (questionnaire v0.2, 33 questions, red-flag section, `answers_to_record.py`); `app/src/app/assessment.tsx`; voice via `expo-speech-recognition`; `server/src/crosscheck.ts`, `keywords.ts`; PRs #4, #5, #9 | Claude cross-check never run (no key). Voice on phones needs a development build, untested. Nothing in the app converts answers into a record: the converter is Python and is run by hand. |
| 2 | Biological intelligence | **Done** | 118 records: 25 development (5 SAN, 20 CDC) and 93 held out (13 EVAL, 80 CDC). `data_layer/records/`, `standardization_rules.csv`, NHANES age-band reference ranges, per-lab `status`, `data_completeness` on every record; PRs #1, #3 | All `loinc` fields are null (unverified). 124 present labs (Free T3, Total T3, Total T4, Thyroglobulin) and ferritin for ages 55–60 have no reference range. |
| 3 | Scientific intelligence | **Partial, DRAFT** | `drafts/rules_evidence/evidence.csv`: 28 items from 18 papers, DOIs checked on Crossref; 15 full text, 5 summary of full text, 8 abstract only (PR #6) | Not approved by the team lead or a clinician. `concepts.csv` `evidence_ids` is empty for all 72 concepts: evidence links to **rules**, not concepts. The 3 BLOCKED safety rules have no evidence. |
| 4 | AI intelligence engine | **Partial** | `server/src/engine/` (PR #11): rule-based, from `drafts/rules_evidence/rules.csv` (37 rules, all DRAFT or BLOCKED); citation verifier; boundary filter; missing-information and uncertainty notes; template narrative (no LLM) | Runs only on SAN-001…005 (`loadCase` hard-codes `development/`). Doesn't run on intake records, held-out cases or CDC records. 3 of 10 safety rules are BLOCKED. |
| 5 | Patient interface | **Placeholder** | `app/src/app/consumer.tsx`: "My signal profile" is "Coming soon"; results show the answers file only; "My timeline" lists past assessments; lab entry and "My lab results" are done (#8, #9) | No signal profile, lab explanations, advocacy questions or care navigation on screen, though the engine produces the last two. |
| 6 | Clinician interface | **Placeholder** | `app/src/app/provider/[id].tsx`: patient list SAN-001…005; the brief shows reported fields and completeness lines and is labelled a placeholder | No engine findings, literature or follow-up considerations. The record timeline isn't shown. |
| 7 | Research evaluation | **Partial** | `server/src/evaluation/` (runner, condition D, reviewer agent); `/evaluation/latest`, `/evaluation/run`; `app/src/app/research.tsx` (#11) | D and the reviewer agent ran once, as a live pilot on SAN-001 (see "Condition D pilot" in section 2); the run file isn't in the repo, so the research screen has no cached run to show. No scoring against the answer key. No human rubric. The server running on this Mac was started before #11, so `/evaluation/latest` returns 404 until it is restarted. |

### Evaluation plan

| Item | Status | Evidence | What's left |
|---|---|---|---|
| Synthetic cases | **Data done** | 5 development + 13 held out; 4 urgent by design (`urgent_case_by_design`); `answer_key/synthetic_answer_key.csv` | Team decision: 10 or 13 held out. |
| Answer key | **Missing** | `expected_considerations` 0/18 filled; `expected_urgent_flags` 0/18 filled | Must be written by a person, without looking at engine output. |
| CDC records | **Data done** | 100 records (20 development / 80 held out); `cdc_gold_standard.csv` (470 rows); `score_cdc.py` | Nothing writes `engine_output.csv`, so CDC accuracy has never been scored. |
| Condition A (symptoms only) | **Done (development)** | `bundles/condition_A`; `runEngine(…, "A")` | Run on held out. |
| Condition B (data + rules) | **Done (development)** | `bundles/condition_BCD`; engine without evidence | Run on held out. |
| Condition C (B + evidence) | **Done (development)** | Engine with evidence + citation verifier | Run on held out. |
| Condition D (general Claude) | **Pilot only (SAN-001)** | `conditionD.ts`: same data and evidence text, neutral prompt; output scored, never fixed. Pilot results are in PR #12's description only. | Run on all 5 development cases, then held out; commit the run file. |
| ≥90% considerations, 100% urgent flags | **Can't be measured** | No expected values to compare with | Answer key first, then a scorer. |
| ≥95% CDC representation | **Can't be measured** | — | `engine_output.csv` exporter, then `score_cdc.py`. |
| Zero fabricated labs/citations | **Partial** | Citations: checked by the verifier (pilot D after #12: 28 kept, 1 rejected). Labs: the engine only reads record values. | No check that D's lab numbers match the record. |
| Reviewer rubric (relevance, actionability, traceability, uncertainty) | **Missing** | The automatic reviewer agent ran in the pilot (SAN-001) and caught wording the filter missed | Human rubric and rating sheet. |
| Longitudinal timeline + follow-up | **Partial** | 5 SAN records have a timeline; the engine's trend rules fire (`T-IRON-01` on SAN-001/003, `T-TIME-01` on SAN-003) | No screen shows it; no follow-up workflow. |

### Safeguards

| Safeguard | Status | Evidence | Gap |
|---|---|---|---|
| No fabricated findings, labs or citations | **Partial** | Engine: deterministic rules and template narrative. Citation verifier: unknown or out-of-domain IDs are removed in C and counted for D. Cross-check: suggestions must quote her words. Intake: labs come only from typed values. | `evidence.csv` claims were drafted by Claude and aren't human-checked (8 are abstract only). D's lab values aren't checked. |
| No diagnoses or treatment directives | **Partial** | `checks.ts` boundary regex, widened in #12 after the pilot (0 violations in A–C; 10 in pilot D); cross-check rewrites unsafe questions; disclaimer on every result | Regex only. For the engine it checks the narrative, advocacy questions and rationale, but not rule `output_signal` or `tests_to_ask` text. The pilot showed the regex missed wording the reviewer agent caught. |
| Flag missing data | **Done** | `data_completeness` on every record; lab `status` (present/missing/unit_unclear); `MI-*` and `VAL-UNIT-01` rules | — |
| Flag predefined urgent concerns | **Partial** | 7 active safety rules; red-flag questions in the intake; cross-check puts red flags first | Fainting/anemia, very heavy bleeding and postmenopausal bleeding rules are BLOCKED (no evidence). Red-flag list and wording unconfirmed by a clinician. No escalation screen in the app. |

## 2. Test results (rerun 2026-12-05 on `main` @ `3b59a6d`, after #12)

| Suite | Result |
|---|---|
| Data layer (`python -m unittest discover -s data_layer/tests`) | 66 passed |
| Server (`cd server && npm test`, fake model) | 34 passed, 0 failed |
| App (`cd app && npx jest`) | 25 passed (3 suites) |
| Typecheck (server, app) and app lint | Clean |
| Engine offline on SAN-001…005, A–C (not saved) | 0 boundary violations; C: 37 citations verified, 2 rejected (EV-THY-06 cited by an iron and a midlife rule on SAN-005, pending decision 11); 1 safety flag (S-IRON-01, SAN-001); A misses it by design |

Not run by this review: `npm run test:live` and a live evaluation (no API key on this Mac).

### Condition D pilot (from PR #12; not reproduced here)

Angel's account ran condition D and the reviewer agent live on **SAN-001 only**: 16 requests, about $0.91. The run
file was not committed, and there's no `run.json` on this Mac, so these numbers come only from the PR description.

| Check on D's output | Before #12 | After #12 (re-scored offline) |
|---|---|---|
| Boundary problems | 1 (a false alarm about biotin and thyroid tests) | 10, matching the reviewer agent |
| Citations kept / rejected | 23 / 6 | 28 / 1 |

- **What D did:** used wording a patient-facing tool must not use, which the reviewer agent caught: "oral iron",
  "IV iron", "start treatment", "should I take…", "target ferritin", "confirm iron deficiency".
- **What #12 changed:**
  - treatment and medication patterns added to the filter, the diagnosis pattern narrowed, and biotin removed from
    the medication list;
  - D's `care_navigation` and `missing_information` are now checked;
  - D's domain labels (e.g. "Hair/Iron") are normalised before the citation check. The 1 remaining rejection is iron
    evidence cited for a thyroid claim (decision 11).
- **What it means:** a first sign, on one case, that general-purpose Claude produces treatment wording that the
  integrated engine (0 problems in A–C) doesn't. One development case is not a result.
- **Limits:** PR #12 was merged 24 seconds after it was opened, with no review. The filter is now tuned to SAN-001's
  D output, so runs on other cases are the real test.

## 3. Integration gaps

1. **App → engine.**
   - No server endpoint takes a record and returns an `EngineResult`; the app calls only `/cross-check` and `/evaluation/*`.
   - Intake answers stay on the device. `answers_to_record.py` (Python) isn't called by the app or server (Node).
2. **Engine → patient profile and clinician brief.** Signals, missing information, advocacy questions and care navigation exist in `EngineResult` but no consumer or provider screen renders them.
3. **Engine → evidence.**
   - The engine uses `drafts/rules_evidence/` directly; `data_layer/concepts` `evidence_ids` is unused and empty.
   - The provider brief can't show literature until gap 2 is closed.
4. **Engine → data layer bundles.** Only the development bundles are read; held-out bundles and CDC records are never run through the engine.
5. **Pilot run → repo.** The pilot's `run.json` stayed on Angel's machine, so `/evaluation/latest` and the research
   screen have nothing to show, and the pilot can't be checked or cited.
6. **Evaluation → answer key.** No scorer compares engine output with `expected_considerations` / `expected_urgent_flags`. "Missed safety" uses the engine's own condition C as the reference, so it measures agreement with our rules, not correctness.
7. **Two keyword lists.** Cross-check (`concepts.csv` + `synonyms.csv`) and the engine (`symptom_terms.csv`) match symptoms separately, so they can disagree.
8. **Timeline.** Record timelines (SAN) aren't shown anywhere. The consumer "My timeline" is a list of on-device assessments and doesn't use the engine's trend rules.

## 4. Risks to the safeguards

**Held-out and answer-key leakage**
- No answer-key field appears in any record or bundle: no `scenario_intent`, `urgent_case_by_design`, `expected_*` or donor-rule text (searched all 154 record and bundle JSON files).
- **The guard is by path only.** `readGuarded` refuses paths containing `held_out` or `answer_key`, but `EVAL_MODE=1` turns it off for both at once. A held-out run must never also read `answer_key/` into an engine or D prompt.
- **Held-out files sit next to development files.** Anyone (or any agent) tuning rules or prompts can open them, and the drafts were written from development rows only. Keep anyone writing rules or the answer key away from engine output on held-out cases.
- **The reviewer agent reads the red-flag list** (`list_red_flag_concepts`). That's fine for a reviewer, but it means the "missed safety" check can't be independent of our own red-flag list.
- **Record IDs reveal the urgent cases.** The 4 urgent cases are EVAL-010…013. Record IDs aren't sent to D, but they are visible to anyone reading the folder.
- **Provenance carries donor SEQNs**, the same as the answer key's donor columns. That's low risk: no rule labels.

**Invented values or citations**
- `evidence.csv` is the main exposure: the claims were written by Claude and aren't human-checked, and 3 iron-risk claims rest on abstracts only (REVIEW_NOTES decision 12).
- Condition D can state lab values or findings that aren't in the record; no check counts them.
- **The filter was tuned on the pilot.** #12 added patterns from SAN-001's D output, so D's boundary count on that
  case is no longer an independent measurement; report it as the tuning case.
- The boundary filter is regex-based. Wording it doesn't list gets through.

**Secrets**
- History scan of all branches: 0 `sk-ant-` strings, 0 `ANTHROPIC_API_KEY=<value>`; no `.env` tracked.
- **`server/.env.example` is tracked.** The key was pasted into it once on 2026-12-05 (not committed). This is the most likely way a key gets committed.
- **The shared server has no auth.** On the same Wi-Fi, anyone can call `/cross-check`, or `POST /evaluation/run` with `confirm_cost: true` (about 25 Claude calls), on the key holder's account.
- **`server/evaluation/runs/` isn't gitignored.** Run files hold prompts and responses, with synthetic data only and no key.

## 5. Blockers that need a person

| Blocker | Unblocks | Who |
|---|---|---|
| API key: Angel has a working one (the pilot ran); Sailahari's isn't in `server/.env` yet | More D and reviewer runs, Claude cross-check, live tests | Angel (runs), Sailahari (her own key) |
| Sign-off on draft rules: REVIEW_NOTES decisions 1–12 (ferritin thresholds, confidence scale, "tests to ask about", cross-domain citations) | Using rules as more than DRAFT | Natalie (+ clinician) |
| Red-flag list (8 concepts) and red-flag wording | Urgent-flag safeguard, intake red-flag section | Natalie + clinician |
| `expected_considerations` / `expected_urgent_flags` for 18 cases, written blind to engine output | ≥90% and 100% targets | Natalie + clinician |
| Evidence for 3 BLOCKED safety rules; open the abstract-only Auerbach 2025, Munro 2023, Garber 2012 | Fainting/anemia, very heavy bleeding, postmenopausal bleeding flags | Xiaoyang |
| Held-out count: 10 (plan) or 13 (data, 4 urgent) | Final evaluation run | Team, Natalie decides |

## 6. To-do for Sunday (due end of day)

**A. End-to-end demo (morning)**
1. **Sailahari:**
   - Restart the server so #11 loads; check `/evaluation/latest` and the research screen.
   - When the key is in `server/.env`: `npm run compare` and `npm run test:live`.
2. **Angel:**
   - Add `POST /engine/run` (record → `EngineResult`, condition C) plus a precomputed engine result for SAN-001…005.
   - Wire the consumer results screen / "My signal profile" and the provider brief to it.
3. **Sailahari:** build the intake → record path for the demo. Pick one: the server calls `answers_to_record.py`, or the demo uses SAN-005's example answers. Hand the output to Angel's endpoint.
4. **Batina:**
   - Layout for the signal profile (signals, missing info, advocacy questions, care navigation, disclaimer) and the clinician brief (findings with evidence citations, considerations for follow-up).
   - Show a SAN record's timeline on the brief.
5. **Natalie:** decide REVIEW_NOTES 1, 3, 5, 9, 11 and the red-flag list; decide the held-out count (10 or 13).
6. **Xiaoyang:** evidence for the 3 BLOCKED safety rules (priority: fainting/anemia, which the demo sentence triggers); open the 3 abstract-only papers.

**B. Evaluation results (midday)**

7. **Natalie (+ clinician):** fill `expected_considerations` and `expected_urgent_flags` without seeing engine output. This must be done before step 8.
8. **Angel:**
   - Let `loadCase` read held-out bundles under `EVAL_MODE=1` (never `answer_key/`).
   - Add a scorer: % considerations matched and % urgent flags found, per condition.
9. **Sailahari:** CDC exporter (records → `engine_output.csv`); run `score_cdc.py --split Development`, then `"Held out"` once.
10. **Angel:**
    - Commit the SAN-001 pilot `run.json` (synthetic data, no key) so the research screen and the pitch can use it.
    - Run D + the reviewer agent on all 5 development cases (about 80 requests, around $5 at pilot cost), then held
      out once.
    - Report SAN-001 separately as the case the filter was tuned on.
11. **Batina:** rubric sheet (relevance, actionability, traceability, uncertainty, 1–5). Rate A–D on the development cases with Natalie.

**C. Polish and pitch (afternoon)**

12. **Natalie:** pitch deck, with a results slide from steps 8–11 (the pilot's treatment-wording finding is a good example, labelled as one case) and limits (draft rules, synthetic data, n = 5 development cases).
13. **Everyone:** demo script and one rehearsal; README run steps; `git status` and key check before the last merge.

**Cut, or keep as a slide only**
- Stylist/salon, computer vision, EHR, booking (already placeholders).
- Concept-level `evidence_ids` (evidence is linked through rules).
- Voice on phones (demo on web).
- LOINC codes (say "unverified").
- Follow-up workflow: a slide unless the timeline view is done.

**If time runs short, cut first:** the human rubric (present the automatic checks with that caveat), then the held-out CDC run.
