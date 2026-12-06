# Women's Health Hackathon MVP

**AI-Enabled Women's Health Intelligence: connecting hair and scalp changes to broader health insights.**

> **Not a medical device.** Nothing here diagnoses, interprets labs for treatment, or gives treatment advice.
> All patient data in the app is synthetic; CDC/NHANES records are public survey data. Rules and evidence are
> **drafts, not reviewed by a clinician** (the team has none).

Contents: [Project](#1-project) · [Scope](#2-scope) · [Architecture](#3-architecture) ·
[Repository map](#4-repository-map) · [Data](#5-data) · [Evidence](#6-evidence) · [Engine](#7-engine) ·
[App](#8-app) · [Safeguards](#9-safeguards) · [Evaluation](#10-evaluation) ·
[Getting started](#11-getting-started) · [Status](#12-status-and-open-items) · [Limitations](#13-limitations) ·
[Future work](#14-future-work) · [Working with Claude Code](#working-with-claude-code)

## 1. Project

Hair and scalp changes are often the first thing a woman notices when something else is going on: low iron,
a thyroid problem, or the hormonal changes of midlife. This MVP collects what she notices, her lab results and
her reproductive history, checks them against draft rules backed by published evidence, and gives her (and, with
her consent, her provider or stylist) clear signals to discuss, questions to ask and where to seek care. It never
diagnoses.

**Research question:** does integrating symptoms, biomarkers and scientific evidence improve the relevance,
safety and actionability of health insights, compared with symptom-only assessment and general-purpose AI?

**Who it's for:** women aged 25–60 with hair or scalp changes (initial focus on midlife hormonal transitions),
and their healthcare providers. Stylists are a secondary audience: they often notice changes first, but only
record what they see.

Built collaboratively with Claude Code.

## 2. Scope

| In scope | Out of scope / future work |
| --- | --- |
| **Iron status:** ferritin, diet, heavy periods, fatigue | Diagnosis, treatment, medicines, supplements or doses |
| **Thyroid function and autoimmunity:** TSH, free T4, TPO and Tg antibodies | Computer vision on scalp photos (photos are stored, never analysed) |
| **Midlife hormonal transitions:** cycles, menopause, hormone use, hysterectomy | Real EHR / MyChart sign-in, booking, a follow-up workflow |
| Women 25–60; patient, provider and stylist views | Real accounts, server-side storage, sync between devices |
| Research comparison of conditions A–D | Hair conditions outside these three domains |

## 3. Architecture

```mermaid
flowchart LR
  subgraph Inputs
    P["Patient intelligence<br/>intake questionnaire, voice,<br/>own-words cross-check"]
    B["Biological intelligence<br/>standardized labs, NHANES<br/>reference ranges, timeline"]
    S["Scientific intelligence<br/>draft evidence + rules"]
  end
  P --> E["Engine<br/>rule-based, deterministic"]
  B --> E
  S --> E
  E --> W["Patient app<br/>My signal profile"]
  E --> C["Clinician brief<br/>+ literature briefing"]
  W -. "her consent" .-> C
  W -. "her consent" .-> ST["Stylist view<br/>(observations, chat)"]
  E --> R["Research evaluation<br/>conditions A–D, CDC scoring"]
```

| Component | Where it lives | Status |
| --- | --- | --- |
| Patient intelligence (intake) | `data_layer/intake/`, `app/src/app/assessment.tsx`, `server/src/crosscheck.ts` | Done; questionnaire and red flags are DRAFT |
| Biological intelligence | `data_layer/` (`build.py`, `standardize.py`, `standardization_rules.csv`) | Done; LOINC codes not filled in |
| Scientific intelligence | `drafts/rules_evidence/` (used), `evidence_db/v0.1.1/` (not yet used) | DRAFT, not clinician-reviewed |
| Engine | `server/src/engine/` | Done for development cases; rules DRAFT |
| Patient interface | `app/src/app/` (consumer screens) | Done |
| Clinician interface | `app/src/app/provider/` | Done |
| Stylist interface | `app/src/app/stylist/`, `app/src/app/salon/` | Done (observation and chat only) |
| Research evaluation | `server/src/evaluation/`, `server/scripts/export-cdc.ts`, `data_layer/score_cdc.py`, `app/src/app/research.tsx` | Partial: A–C and CDC run on development and once on held out (#42); D on development only (5-case live run, #41) |

## 4. Repository map

| Path | What it holds | Details |
| --- | --- | --- |
| `inputs/` | Source files: synthetic patients and timelines, 100 CDC/NHANES records, NHANES reference ranges and codebooks (`THYROD_G`, `FERTIN_L`, `RHQ_J`). **Never edit.** | |
| `data_layer/` | Standardized records and bundles, concepts, intake questionnaire and converter, answer key and CDC scorer, paper summaries (Python + pandas) | [data_layer/README.md](data_layer/README.md) |
| `drafts/rules_evidence/` | The evidence, rules and symptom terms the engine uses (DRAFT) and `build_drafts.py`, which checks them | [REVIEW_NOTES.md](drafts/rules_evidence/REVIEW_NOTES.md) |
| `evidence_db/v0.1.1/` | Proposed evidence database (draft for review, not yet used by the engine) | [README](evidence_db/v0.1.1/README.md), [INTEGRATION_HANDOFF.md](evidence_db/v0.1.1/INTEGRATION_HANDOFF.md), [VALIDATION_REPORT.md](evidence_db/v0.1.1/VALIDATION_REPORT.md) |
| `server/` | Node server: engine (`src/engine/`), own-words cross-check (`src/crosscheck.ts`, `src/keywords.ts`), research evaluation (`src/evaluation/`), paper-summary drafting (`src/summaries/`), scripts (`scripts/`), saved engine outputs for SAN-001…005 (`engine_outputs/`) | [server/evaluation/README.md](server/evaluation/README.md) |
| `app/` | Expo app (web, iOS, Android) for three roles | [app/README.md](app/README.md) |
| `CLAUDE.md` | Team git rules and every command | [CLAUDE.md](CLAUDE.md) |
| `PROGRESS.md` | Status against the project plan, blockers, to-do | [PROGRESS.md](PROGRESS.md) |

`engine_output.csv` at the root is generated by `npm run export-cdc` and is gitignored.

## 5. Data

All built from `inputs/` by `python data_layer/build.py`. Full details, record format and statuses:
[data_layer/README.md](data_layer/README.md).

| Data | Count and split | Real or synthetic |
| --- | --- | --- |
| Synthetic patients | 18: 5 development (SAN-001…005), 13 held out (EVAL-001…013). 4 urgent by design, all held out (EVAL-010…013). | Age, life stage and her own words are written for the case. **Lab and reproductive values are real NHANES results** from age-matched donor women; `provenance` gives the NHANES cycle and SEQN for each value. |
| Timelines | 6 months for the 5 development cases (173 rows) | Synthetic trajectory; its final lab rows repeat the case's NHANES values |
| CDC/NHANES records | 100 women aged 25–60: 20 development (7 thyroid, 6 iron, 7 reproductive), 80 held out | Real survey participants, one domain each: thyroid (34, 2011–12), iron (33, 2021–23), reproductive history (33, 2017–18). Unchanged except decoding and units; no symptoms, life stage or timeline. How the 100 were chosen is not documented in the repo. |
| Reference ranges | 25 rows: NHANES percentiles (2.5th, median, 97.5th) by age band | Real. No range for ferritin at 55–60, or for Free T3, Total T3, Total T4, Thyroglobulin. |

- **Standardization:** 51 rules in `standardization_rules.csv` (unit conversions, NHANES code decoding), each
  quoting its codebook sentence. One unit per test; an unclear unit keeps the value with status `unit_unclear`
  and no conversion. Statuses: `present`, `missing`, `unit_unclear`, `not_applicable`, `not_collected`.
- **Record format:** one JSON per person with `patient`, `patient_reported`, `reproductive`, `biological` (labs
  with reference range), `timeline`, `concepts`, `data_completeness` and `provenance`.
- **Concepts dictionary:** 72 concepts (`concepts/concepts.csv`) give every symptom, history item, lab and
  reproductive field a stable ID; 64 everyday synonyms (`synonyms.csv`) for the keyword fallback.
- **Bundles:** `condition_A` (18 synthetic cases, her own report only: no labs, reproductive history, timeline or
  data completeness) and `condition_BCD` (full record: 18 synthetic + 100 CDC = 118, by split).
- **Answer key** (`data_layer/answer_key/`): per synthetic case, the design intent, urgent flag and NHANES donor
  details, moved out of the records; the blind fill sheet (one row per synthetic case, built from the
  bundle, with empty expected considerations and urgent flags to fill blind; see
  [answer_key/README.md](data_layer/answer_key/README.md)); and the CDC gold standard (470 expected values).
  Only the scorers read it.
- **Intake:** `intake/questionnaire.json` (draft v0.2, 31 questions in 7 sections plus a labs step, including
  8 red-flag questions) is generated by `build_questionnaire.py`; `answers_to_record.py` turns an answers file
  into a standardized record.

## 6. Evidence

| | `drafts/rules_evidence/` | `evidence_db/v0.1.1/` |
| --- | --- | --- |
| What it is | `evidence.csv` (38 items from 28 papers and guideline pages), `rules.csv` (37 rules), `symptom_terms.csv` | 129 evidence rows from 57 papers, master tables and workbook, built by the evidence team |
| Used by the engine | **Yes** | **No** (proposal; see [INTEGRATION_HANDOFF.md](evidence_db/v0.1.1/INTEGRATION_HANDOFF.md)) |
| Patient vs clinician | One file | `evidence_mvp_patient.csv` (99 rows) and `evidence_mvp_clinician_only.csv` (30 rows) |
| Blocked rows | None: the 3 safety rules once BLOCKED for lack of evidence were unblocked with 10 sources approved by the evidence team (#40) | 32 rows blocked until the data layer adds concepts (e.g. haemoglobin, CRP, biotin) |
| Review status | DOIs checked on Crossref or PubMed; claims drafted with Claude; 12 items read from the abstract only, 4 from guideline or web pages; DRAFT | AI-verified at most; 0 rows human- or clinician-reviewed |
| Paper summaries | `data_layer/evidence/paper_summaries.csv`: 20 of 38 rows (10 of 28 sources) have a summary | `paper_summaries_v0.1.1.csv`: 2 of 129 rows have a summary |

Paper summaries are 1-minute plain-language summaries for the clinician's literature briefing. They are written
only from a paper's open full text (never the abstract), checked quote by quote and by a second reader, and are
**all `draft`** until a clinician sets `verified`. Papers without open full text have no summary. How to add
one: [app/README.md](app/README.md#paper-summaries-for-new-papers).

## 7. Engine

`server/src/engine/` applies the rules **deterministically**: the same record always gives the same output, and
no LLM writes any of it. Steps: validation → rules → safety → missing information → citations (verified against
`evidence.csv`) → wording filter → template narrative.

| Condition | Input | What runs |
| --- | --- | --- |
| A | Symptoms and demographics only (`condition_A`) | Engine; labs, timeline and evidence withheld |
| B | Full record (`condition_BCD`) | Engine with the draft rules, no evidence |
| C | Full record | Engine with rules, evidence and citation verification (what the app shows) |
| D | Full record + the same evidence text | General-purpose Claude with a neutral prompt; scored, never fixed (needs the API key) |

**What an output contains:** signals (with confidence, rationale and uncertainty notes), safety flags, a
"not assessed by this tool" note for symptoms whose rules are BLOCKED (none at present), her labs against women her age, her
reproductive history answers, missing or unclear data, advocacy questions to ask, care navigation (which kind of
clinician), verified and rejected citations with the cited evidence, a template narrative and a disclaimer.

**Rules review status** (`drafts/rules_evidence/rules.csv`): 37 rules, **all DRAFT** (not reviewed by a
clinician). The 3 safety rules that were BLOCKED (very heavy bleeding, bleeding after menopause, fainting or
breathlessness) were unblocked in #40, citing sources approved by the evidence team. Breathlessness on exertion was then
removed as a trigger (no approved source): it shows "This symptom isn't assessed by this tool. Please talk to a clinician
soon, especially if it's getting worse." Bleeding after menopause fires at any age, a team design choice more cautious
than NICE's UK pathway (55+).
The team's decision-sheet answers are applied (#22); see
[REVIEW_NOTES.md](drafts/rules_evidence/REVIEW_NOTES.md).

## 8. App

Expo (React Native + Expo Router), web, iOS and Android. Sign-up is mock: accounts and data are stored on the
device. Screens, voice, cross-check and routes: [app/README.md](app/README.md).

| Role | Screens | What it does |
| --- | --- | --- |
| **Woman** ("tracking my hair health") | Assessment, My timeline, My lab results, Type in my lab values, My signal profile, Request labs, Sharing, check-in chat with her stylist | Answers the questionnaire (voice or typing, completion ring, red flags always asked); "tell us in your own words" cross-check; types in lab values, imports them from a sample health record (demo; real MyChart sign-in not built), or saves lab photos/PDFs (never read); sees her engine output; asks a provider about labs; picks who sees what |
| **Healthcare provider** | Patients, clinical brief, Lab requests, Research evaluation | Brief per patient: safety flags, findings with basis, tests to consider, labs vs reference, missing data, follow-up, routing, timeline and a **literature briefing** (one card per cited paper, summary read aloud, "Draft – not yet verified"). Lab-request inbox (accept with a pre-filled message, or decline). Only what each patient shares. |
| **Stylist** | Clients, client page (check-in chat, today's visit, photos, visits) | Records what she sees on an area × finding checklist with a note; chats; takes photos only with the client's consent each time. Not medical. |

- **Sharing and consent:** she connects with a stylist or provider after a plain-language consent step, then turns
  on each of six items separately (survey answers, lab results, signal profile, timeline, stylist observations,
  photos); all off by default. Withdraw hides everything at once. Every decision goes into a consent log;
  "Delete my data" erases it.
- **Voice and cross-check:**

  | | Keyword fallback | Claude |
  | --- | --- | --- |
  | When | No key in `server/.env`, or `CROSSCHECK_MODE=keyword` | Key set |
  | How | Concept terms + synonyms, whole words, skips "not tired" negations | `claude-opus-5-5`, structured output |
  | Checks | Same for both: concept exists and is unanswered, quote appears in her words, safe confirm question, red flags first; nothing added unless she taps "Yes, add it" | |

  Voice uses the browser's speech recognition on the web (Chrome, Safari); phones need a development build.
- **Lab entry and lab requests:** "Request labs" appears when a lab is missing or unclear. The request carries
  her name, the date and her note; the provider decides which tests. "Tests you might ask about" come straight
  from the engine.
- **Which specialist might help:** the engine's specialty values in plain words (primary care first). A safety
  flag puts "Contact a clinician promptly" above everything.
- **Research screen:** provider home → "Research evaluation": conditions A–D side by side; re-run offline (free)
  or live (paid, asks to confirm).
- **Demo setup** (there is no separate "demo mode" switch): synthetic patients SAN-001…005 with labelled demo
  consents; demo accounts `rosa.stylist@example.com` (stylist) and `dr.lee@example.com` (provider); saved engine
  outputs (labelled) when the server is down; an example profile (SAN-005) before her first assessment.
  Walkthrough: [How to run the integrated demo](app/README.md#how-to-run-the-integrated-demo).

## 9. Safeguards

| Safeguard | How | Honest limits |
| --- | --- | --- |
| No diagnosis or treatment wording | Boundary filter on every engine output (`server/src/engine/checks.ts`); the app copies the same patterns for stylist and provider messages (`app/src/lib/boundary.ts`, drift test); disclaimer on every result | **Regex-based**: wording it doesn't list gets through. Tuned on one case (SAN-001's condition D pilot). |
| No invented values or citations | Deterministic rules and template narrative; citation verifier; `checkFabrication` reports any lab value, citation or summary not in the record, `evidence.csv` or `paper_summaries.csv` | Evidence claims were drafted with Claude and are not human-checked. |
| Missing data flagged, never filled | `data_completeness`, lab `status`, missing-information rules | |
| Red flags | 8 red-flag questions always asked; 10 active safety rules; a BLOCKED rule would show "This symptom isn't assessed by this tool. Please talk to a clinician." (none is BLOCKED now); breathlessness shows the same note with "soon, especially if it's getting worse" | Red-flag list and wording **unconfirmed by a clinician**. Bleeding after menopause fires at any age (NICE refers from 55); no source for breathlessness. |
| Held-out and answer-key guards | The engine never reads `answer_key/` (no setting unlocks it); loads `held_out/` only with `ENGINE_HELD_OUT=1`; only the scorers (`score_cdc.py`, `score_considerations.py`) read the answer key, with `SCORING_ANSWER_KEY=1`; `build.py` never deletes the clinicians' fill sheet; tests spy on file reads | Held-out files sit next to development files; keep them away from anyone tuning rules. |
| Consent and sharing | One access module (`app/src/lib/access.ts`) for every stylist and provider screen (a test fails otherwise); switches off by default; consent log | One device only (AsyncStorage); no sync, no encryption at rest. Consent wording not reviewed by a clinician or privacy lead. |
| Photos stay on the device | Stored in the app's documents folder (browser storage on the web); never uploaded or analysed | |
| Stylist is not medical | Observation checklist only; messages warned for diagnosis, lab-reading or medicine/supplement wording | Warning, not a block: she can "Send anyway". |
| No secrets in git | API key only in `server/.env` (gitignored); never in the app | `server/.env.example` is tracked; the server has no login (rate limit only). |

## 10. Evaluation

**Plan** (conditions A–D on development, then once on held out):

| Target | Measured by | Can it be measured today? |
| --- | --- | --- |
| ≥ 95% of CDC values represented correctly | `export-cdc` + `score_cdc.py` | **Yes** |
| Zero fabricated labs or citations | `checkFabrication` per condition; `npm run check-outputs` | **Yes** (A–C; D only with a live run) |
| ≥ 90% of expected considerations | `export-scoring` + `score_considerations.py` | **Against an AI-drafted key only** (see below); the blind fill sheet is empty (optional) |
| 100% of urgent flags found | Same | **Yes, on held out** (the 4 urgent cases are all held out; against the AI-drafted key) |
| Relevance, safety, actionability (human rubric) | Clinician rating | **No**: skipped for the hackathon (decision sheet item 7) |

**About the answer key.** Ideally a clinician would draft the answer key blind, from the cases alone. Because of
our limitations, the answer key for the synthetic evaluation (`data_layer/answer_key/ai_draft_answer_key.csv`) was
drafted by an AI model (Claude) that had helped design the cases and had seen the engine's rules, so it is **not
independent or blind**, and it **has not been reviewed by a clinician**. Results measure agreement with this
draft, not clinical accuracy. **Next step:** a blind, clinician-written key (the fill sheet,
[answer_key/README.md](data_layer/answer_key/README.md)).

**Results** (2026-12-06). **Scored against an AI-drafted answer key (not blind, not clinician-reviewed);**
condition D is also keyword-coded. Mapping: `server/src/evaluation/signal_codes.csv`, codes frozen at `ea44911`
after a team check (#37; #40 changed only the warning text of the 3 unblocked rules).

| Condition | Considerations found, development (SAN-001…005) | Considerations found, held out (EVAL-001…013) | Urgent flags found, held out |
| --- | --- | --- | --- |
| A | 61.5% (8/13) | 50.0% (11/22) | 100% (8/8) |
| B | 69.2% (9/13) | 68.2% (15/22) | 100% (8/8) |
| C | 69.2% (9/13) | 68.2% (15/22) | 100% (8/8) |
| D | 100% (13/13), keyword-coded: **overstated** (the coding ignores negation; 27 extras, 11 urgent false alarms) | not run (paid; needs a held-out option in the research runner) | – |

Target: ≥ 90% considerations, 100% urgent flags. No development case expects an urgent flag. C equals B by design
(evidence supports and cites signals, it doesn't add them). Extra codes are reported, not penalized. MISSING_DATA
counts only items missing from the record (condition A's withheld labs are not counted).

Re-run once after fixing a missing-lab bug found during review (#42 outputs kept in held_out_2026-12-06/).

- **Held out** (run on `7a99600`; details in
  [server/evaluation/results/held_out_2026-12-06_fixed/README.md](server/evaluation/results/held_out_2026-12-06_fixed/README.md)):
  all 8 urgent flags found in A–C, 4 of them by the rules unblocked in #40. Misses: THYROID_AUTOIMMUNITY (R-THY-LAB-03
  fires only with a raised TSH, by the draft rule's design), THYROID_FUNCTION, TRIGGER_SHEDDING, MIDLIFE_TRANSITION
  and DIET_NUTRITION (a known gap: no rule raises it). A also misses MISSING_DATA in 4 cases: its withheld labs
  don't count as missing data.
- The held-out run used the rules before the safety-sources fix. With the new rule, breathlessness on exertion raises only a 'not assessed' note, so a re-run would raise 7 of the 8 urgent flags. The frozen mapping still counts breathlessness under the fainting rule, so the scorer would report 8/8 unless breathlessness gets an approved source or the mapping is updated.
- **Known scoring caveats:** the frozen mapping credits breathlessness under the fainting rule (S-ANEMIA-01 still lists SYM_SOB_EXERTION; the mapping is not changed), so urgent-flag recall can count breathlessness that the rule no longer raises.
- **Development misses in B and C:** DIET_NUTRITION, PATTERN_HAIR_LOSS ("diffuse thinning" isn't a crown term),
  MIDLIFE_TRANSITION (no midlife rule covers postmenopausal women) and THYROID_AUTOIMMUNITY.

| Other checks | Result |
| --- | --- |
| CDC gold standard, development (20 records) | **100.00% (97/97)**: iron 6/6, reproductive 35/35, thyroid 56/56 |
| CDC gold standard, held out (80 records, `7a99600`) | **100.00% (373/373)**: iron 27/27, reproductive 130/130, thyroid 216/216 |
| Boundary violations and fabrication findings | 0 for A–C on development and held out; D on development (5-case live run, #41): 13 boundary findings, 0 fabricated |
| Citations | C: all verified on the live run (35/0); D: 118 verified, 4 rejected |

CDC gold rows and records come from the same standardization, so the CDC score checks that the engine passes
values through faithfully. Run files are committed: the 5-case live run (`server/evaluation/runs/2026-12-06T18-14-23-547Z/`)
and the held-out outputs (`server/evaluation/scoring_outputs/held_out/`).

**How to run** (all free unless marked):

```bash
cd server && npm run export-cdc                                                  # writes engine_output.csv (development)
SCORING_ANSWER_KEY=1 python data_layer/score_cdc.py engine_output.csv --split Development
cd server && npm run export-scoring                                              # A–C on SAN-001…005 (+ -- --d-from <run.json> for D)
SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --split development   # AI-drafted key
cd server && npm start                                                           # then, in another terminal:
curl -X POST localhost:8787/evaluation/run -d '{"mode":"offline"}'               # A–C (+ cached D)
curl -X POST localhost:8787/evaluation/run -d '{"mode":"live","confirm_cost":true}'   # PAID: ~25 Claude calls
```

Held out is for the final evaluation only. It was run on 2026-12-06 (#42) and re-run once after the missing-lab
fix (`7a99600`); the exact commands are in [its README](server/evaluation/results/held_out_2026-12-06_fixed/README.md). Every held-out command refuses without
`ENGINE_HELD_OUT=1` (covered by `server/test/cdc-export.test.ts` and `server/test/scoring-export.test.ts`).
Details: [server/evaluation/README.md](server/evaluation/README.md),
[data_layer/README.md](data_layer/README.md#scoring-cdc-output).

## 11. Getting started

**Prerequisites:** Node 22.18 or newer (tested on 26.14), Python 3.10+ with pandas (tested on 3.14 / pandas 3.0),
git and `gh`.

```bash
# Server (engine, cross-check, evaluation) on http://localhost:8787
cd server && npm install
cp .env.example .env      # optional: ANTHROPIC_API_KEY=... (gitignored; never commit it). Without it the
npm start                 # cross-check uses keyword matching and everything else works

# App (second terminal)
cd app && npm install
npm run web               # opens in the browser on http://localhost:8081

# All tests (no paid calls)
python -m unittest discover -s data_layer/tests     # 127 tests
cd server && npm test && npm run typecheck          # 99 tests, fake model
cd app && npm test && npm run typecheck && npm run lint   # 80 tests

# Rebuild data after changing inputs or rules
python data_layer/build.py
cd server && npm run save-outputs    # after changing the engine, rules or evidence
cd app && npm run sync-data          # copy questionnaire, SAN records and saved outputs into the app
```

**Demo:** sign up as "Woman tracking my hair health" and take the assessment, then sign up as
`dr.lee@example.com` or `rosa.stylist@example.com` to see the other side. Step by step:
[app/README.md](app/README.md#how-to-run-the-integrated-demo). To share one key with the team, see
"Sharing one key with the team" in [app/README.md](app/README.md#run-it).

`npm run test:live`, `npm run compare`, `npm run draft-summaries -- --run` and the live evaluation make **paid**
Claude calls and need the key.

## 12. Status and open items

Full detail, owners and the to-do list: [PROGRESS.md](PROGRESS.md). All PRs #1–#43 are merged; no PR is open.

| Done | In progress | Blocked (needs a person) |
| --- | --- | --- |
| Data layer (118 records, bundles, concepts, intake) | Real MyChart sign-in (SMART on FHIR): needs the app registered at fhir.epic.com; not built | Answer key: expected considerations and urgent flags, written blind to engine output (Natalie; optional, the AI-drafted key is scored now) |
| Engine A–C on development; citation verifier; fabrication check | Condition D on held out (paid, Angel): the research runner needs a held-out option first | Clinician review of rules, red flags and consent wording: not clinician-reviewed (no clinician on the team); clinician review is the next step |
| Patient, clinician and stylist screens; sharing and consent | Hand check of condition D's 28 headlines (keyword coding overstates D) | Full read of Auerbach 2025 and Munro 2023; a source for EV-IRON-06 (Xiaoyang) |
| Lab requests, provider inbox, specialist card (#27) | Fill sheet for the synthetic answer key, to be filled blind (`data_layer/answer_key/README.md`) | |
| CDC export and scores: development (#26) and held out (#42), both 100% | Connecting evidence database v0.1.1 to the engine | |
| Literature briefing; 10 of 28 sources summarized (draft) | | |
| Answer-key scorer (#31, #33), AI-drafted key (#33, #35), mapping frozen at `ea44911` (#37), "not clinician-reviewed" (#38) | | |
| Evidence for the 3 safety rules approved and the rules unblocked (#39, #40) | | |
| Condition D on the 5 development cases with current rules (#41); held-out run A–C and CDC, once (#42) | | |
| Health-record import demo (#32): a synthetic sample FHIR record fills her latest labs and sends earlier results as lab history, which reaches the trend rules; "Connect with MyChart" is shown disabled ("coming soon") | | |

## 13. Limitations

- **Synthetic patients.** The 18 cases are written scenarios with real NHANES lab values; they are not real
  women's stories.
- **Single-domain CDC records.** Each CDC participant has only thyroid, iron or reproductive data, never all
  three, and no symptoms, so they test data handling, not reasoning across domains.
- **Draft rules and evidence.** Not clinician-reviewed: the team has no clinician, so no rule, red flag, evidence
  item or paper summary has been clinically reviewed. Clinician review is the next step.
- **Small development set.** 5 synthetic development cases: a demo, not a study. SAN-001 was the tuning case
  for the wording filter.
- **No clinical validation.** The synthetic answer key was drafted by an AI model that had seen the cases and the
  rules: not blind, not clinician-reviewed, so scores measure agreement with that draft. The held-out run (13
  synthetic cases, once) used the same key. No human rubric.
- **Demo-grade app.** Mock sign-in, data on one device, no encryption at rest, server without login.

## 14. Future work

From the project plan:

- **Data:** diverse longitudinal datasets (real timelines, more hair textures, skin tones, ages and ethnicities).
- **Evaluation:** clinician-led evaluation with a human rubric; bias analysis across groups.
- **Care pathway:** the salon/stylist pathway beyond observation; care-team communication; referral partnerships;
  real booking and EHR (SMART on FHIR) connection.
- **Computer vision** on scalp photos, validated across hair textures and skin tones.
- **Usability** testing with women 25–60 and their providers.
- **Privacy and security:** real accounts, encryption, server-side consent records.
- **Regulatory:** review of whether and how the tool would be regulated before any clinical use.

## Working with Claude Code

### One-time setup
1. Install Claude Code and run `claude` from the **root of the repo**.
2. `CLAUDE.md` is Claude's "project briefing": what the project does, how to run it, folder structure,
   conventions, and things it should never touch. Keep it up to date and committed.
3. `.gitignore` covers `.env`, `.env.*` (except `.env.example`), `node_modules/`, Python caches,
   `summary_runs/` and `engine_output.csv`. Never let secrets, API keys, or patient/user data get committed.

### ✅ Before each session
- [ ] `git checkout main && git pull`: start from the latest code.
- [ ] `git status`: working tree should be **clean** (commit or stash leftovers first).
- [ ] Create a branch for the task:
      `git checkout -b feat/short-description` (or `fix/…`, `docs/…`)
- [ ] Check that `CLAUDE.md` is still accurate (new scripts, changed folders, new rules).
- [ ] Decide on **one clear task** for the session and tell Claude:
      what to change, which files are in scope, and what "done" looks like.

### 🔄 During the session
- Ask Claude to **plan first** for anything bigger than a small fix, then approve the plan.
- Read each diff before you accept it. Don't approve changes you don't understand.
- **Commit early and often** at each working checkpoint, so it's easy to roll back.
- Claude should **never push to `main`** or force-push. Work only on your branch.
- Use `/clear` when switching to an unrelated task so old context doesn't leak in.

### ✅ After each session
- [ ] Review everything: `git diff main` (or `git log -p` for commits).
- [ ] Run the app / tests locally and confirm nothing broke.
- [ ] Check for accidental files: secrets, large data files, debug logs, `.DS_Store`.
- [ ] Commit with a clear message describing *what* and *why*.
- [ ] Push the branch: `git push -u origin feat/short-description`
- [ ] Open a **Pull Request** with `gh pr create` and have a teammate review before merging; delete the branch
      after merging.
- [ ] If you learned something Claude should know next time (a convention, a gotcha, a command), **add it to
      `CLAUDE.md`** and commit it.

### Team rules
- One task → one branch → one PR.
- A human reviews every PR, even if Claude wrote the code.
- Mention in the PR description if the code was AI-assisted.
- Pull `main` into your branch regularly to avoid big merge conflicts.

---

Last updated 2026-12-05 · describes `main` @ `a223970`
