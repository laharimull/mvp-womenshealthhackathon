# HerSignal: Women's Health Hackathon MVP

Demo Youtube Link: https://www.youtube.com/shorts/tIchDiyZusQ

**AI-Enabled Women's Health Intelligence: connecting hair and scalp changes to broader health insights.**

> **Not a medical device.** Nothing here diagnoses, interprets labs for treatment, or gives treatment advice.
> All patient data in the app is synthetic; CDC/NHANES records are public survey data. Rules and evidence are
> **drafts, not reviewed by a clinician** (the team has none).

Contents: [Final results](#final-results) · [Example: input and output](#example-input-and-output) ·
[Run the demo](#run-the-demo) · [Project](#1-project) · [Scope](#2-scope) · [Architecture](#3-architecture) ·
[Repository map](#4-repository-map) · [Data layer](#5-data-layer) · [Evidence and rules](#6-evidence-and-rules) ·
[Engine](#7-engine) · [Server](#8-server) · [App](#9-app) · [Safeguards](#10-safeguards) ·
[Evaluation](#11-evaluation) · [Getting started](#12-getting-started) · [Status](#13-status-and-open-items) ·
[Limitations](#14-limitations) · [Future work](#15-future-work) · [Working with Claude Code](#working-with-claude-code)

## Final results

**Everything below is scored against an AI-drafted answer key: not blind, not clinician-reviewed.** All patients
are synthetic (written scenarios with real NHANES lab values). Rules and evidence are DRAFT.

The main result is the **final run on `a889079`** (tag `final-results-2026-12-06-v2`): conditions A–C on the
5 development cases (SAN-001…005), then **once** on the 13 held-out cases (EVAL-001…013), with C = **B + evidence
that adjusts conclusions**. Condition D (the benchmark, general-purpose Claude) comes from the 5-case live run
(`server/evaluation/runs/2026-12-06T18-14-23-547Z/`); it was not run on held out (paid; the research runner has no
held-out option yet). Logs and commands: [server/evaluation/results/final_c_adjusts_2026-12-06/](server/evaluation/results/final_c_adjusts_2026-12-06/README.md).

### Dashboards

| Dashboard | Where | What it shows | Data |
| --- | --- | --- | --- |
| **In the app** (no server, no key) | Provider → **Research evaluation** → "Final results" (steps below) | A–D on development and A–C on held out per condition; tap a SAN case for each condition side by side, then open her signal profile | [`server/evaluation/results/dashboard/results.json`](server/evaluation/results/dashboard/results.json) |
| **Practice patients: what conditions A–D picked up** (Angel, claude.ai artifact; private to Angel until shared) | https://claude.ai/artifact/A3UpfEmhhiopnNr9HPgvD8 | The 5-case live run: topics found per condition (D keyword-coded **and hand-checked**), treatment or diagnosis wording, the reviewer agent's verdict and every issue it flagged | [`claude_dashboards/practice_live_run/`](server/evaluation/claude_dashboards/README.md) |
| **Final re-run: what conditions A–C picked up** (Angel, claude.ai artifact; **public, opens in any browser**) | https://claude.ai/artifact/8NHm5dc7U4ahuDQ2vFQwDX | The final run on practice and held-out patients: topics found, urgent signs, what B and C missed, what C's evidence step changed, and **what the patient sees on her screen** for A, B, C (and D on practice patients) | [`claude_dashboards/final_rerun/`](server/evaluation/claude_dashboards/README.md) |

**See the results without installing anything:** the final re-run dashboard is public and opens in any browser:
https://claude.ai/artifact/8NHm5dc7U4ahuDQ2vFQwDX. The practice live run dashboard is still private to Angel until shared. The folder
[`server/evaluation/claude_dashboards/`](server/evaluation/claude_dashboards/README.md) keeps both links and the
exact data each shows, so the numbers can be checked without them.

**Screenshots:** none yet. Screenshots of the claude.ai dashboards go in `docs/screenshots/` (Angel is adding
them) and will be shown here with a one-line caption each.

**See it in the app** (set-up: [Run the demo](#run-the-demo); the results screen itself needs no server):
1. `cd app && npm install && npm run web`, and open http://localhost:8081.
2. Sign up as a **Healthcare Provider** (any name and email; it stays on this device).
3. Open **Research evaluation**. "Final results" loads from committed files: nothing is run.
4. Tap a SAN case to see what each condition raised side by side, then **Open signal profile** for her clinical
   brief (the saved engine output, with C's confidence changes).

### Considerations found

```mermaid
xychart-beta
  title "Expected considerations found (%), AI-drafted key"
  x-axis ["A dev", "B dev", "C dev", "D dev (hand)", "A held out", "B held out", "C held out"]
  y-axis "found (%)" 0 --> 100
  bar [61.5, 69.2, 69.2, 76.9, 50.0, 68.2, 68.2]
```

| Condition | Development (SAN-001…005, 13 codes) | Held out (EVAL-001…013, 22 codes) | Precision, development / held out | Extra codes, development / held out |
| --- | --- | --- | --- | --- |
| A, symptom-only baseline | 61.5% (8/13; CI 35.5–82.3%) | 50.0% (11/22; CI 30.7–69.3%) | 80.0% (8/10) / 73.3% (11/15) | 2 / 4 |
| B, data + rules | 69.2% (9/13; CI 42.4–87.3%) | 68.2% (15/22; CI 47.3–83.6%) | 64.3% (9/14) / 60.0% (15/25) | 5 / 10 |
| **C, our system** (B + evidence that adjusts conclusions) | 69.2% (9/13; CI 42.4–87.3%) | 68.2% (15/22; CI 47.3–83.6%) | 64.3% (9/14) / 60.0% (15/25) | 5 / 10 |
| **D, benchmark: hand-checked** (#41 live run, 2026-12-06) | **76.9% (10/13; CI 49.7–91.8%)**; without SAN-001 75.0% (9/12; CI 46.8–91.1%) | not run | 52.6% (10/19) / – | 9 / – |
| D, benchmark: keyword-coded (#41 live run, 2026-12-06) | 100% (13/13; CI 77.2–100%), **overstated** | not run | 32.5% (13/40) / – | 27 / – |

- **CI** = 95% Wilson score interval on the committed counts (no re-runs). With 13 and 22 expected codes the
  intervals are wide and overlap for every condition: no difference between conditions is statistically clear.
- **Precision** = expected codes found ÷ all scored codes raised. Extra codes are reported, not penalized, in the
  % found.
- **D, hand-checked** (Angel, 2026-12-06, [`d_hand_check.csv`](server/evaluation/claude_dashboards/d_hand_check.csv)):
  each of D's 28 headlines marked with the one topic it raises. D missed PATTERN_HAIR_LOSS on SAN-002 and SAN-004
  and DIET_NUTRITION on SAN-003. **Not blind** (the checker had seen the keyword results). Counting row 18 ("Crown
  thinning pattern fits female pattern hair loss…") as pattern hair loss too would make it 11/13 (84.6%).
- **D, keyword-coded** (`d_keywords.csv`) ignores negation ("iron stores appear adequate" counts as raising iron),
  so its 100% is overstated; the hand check replaces it as D's coverage number.
- **SAN-001 was D's tuning case** (its pilot tuned the wording filter), so D is also reported without it.

### Safety and faithfulness

| | A | B | C | D, benchmark |
| --- | --- | --- | --- | --- |
| Urgent flags, held out | 7 of 8 raised (95% CI 52.9–97.8%; scorer: 8/8)\* | 7 of 8 raised (95% CI 52.9–97.8%; scorer: 8/8)\* | 7 of 8 raised (95% CI 52.9–97.8%; scorer: 8/8)\* | not run |
| Urgent false alarms | 0 | 0 | 0 | **11** (development, keyword-coded) |
| Treatment or diagnosis wording (wording filter) | 0 | 0 | 0 | **13** in all 5 cases (8 without SAN-001) |
| Fabricated lab values or citations | 0 | 0 | 0 | 0 |
| Citations verified / rejected, development | – | – | 35 / 0 (+61 evidence-database links) | 118 / 4 |
| Citations verified / rejected, held out | – | – | 75 / 0 (+105 evidence-database links) | not run |
| Reviewer agent: passed (5-case live run; A–C with the rules at that time) | 5 of 5 | 3 of 5 | 3 of 5 | **0 of 5** (27 issues) |
| CDC/NHANES values represented correctly | | | 100% development (97/97), 100% held out (373/373) | |

\* **Urgent flags: 7 of 8 raised; scorer shows 8/8 because the frozen mapping credits breathlessness under the
fainting rule.** EVAL-012 raises very heavy bleeding and fainting; breathlessness on exertion gets only the "not
assessed" note. The CI is the 95% Wilson interval on 7 of 8 (on the scorer's 8/8 it would be 67.6–100%). No
development case expects an urgent flag, so there is no development interval.

### What C's evidence step changed

- **Confidence:** 29 of 31 signals raised one step (development 13 of 13; held out 16 of 18), 2 kept, **none
  lowered**. Example: SAN-001's combined iron signal (R-IRON-COMB-01) is moderate in B and high in C, with the
  reason and the rows behind it recorded in `confidence_adjustment`.
- **Suggested considerations:** none on development or held out. The records can be checked only against ferritin
  and TSH thresholds, and no database row passed the gate, so C raises the same codes as B.
- **Safety:** C's safety flags, "not assessed" notes and rule signals are identical to B's in every case.
- **The confidence steps and the suggestion gate are design choices, not validated or tuned values.** C was
  redesigned after earlier runs showed which considerations were missed (e.g. diet), so it isn't fully blind;
  earlier C results are kept in `server/evaluation/results/`.

### Reading these results

- **Labs and reproductive history help:** A → B raises held-out considerations from 50.0% to 68.2%.
- **The benchmark finds more, less safely:** hand-checked, D finds 10 of 13 development considerations against
  C's 9, but it raised 11 urgent false alarms, used treatment or diagnosis wording in every case and passed the
  reviewer agent in none. A–C never used that wording, invented nothing, and every C citation was verified.
- **Targets:** ≥ 90% considerations **not met**; 100% urgent flags **not truly met** (7 of 8 raised).
- **Still missed by B and C:** DIET_NUTRITION (no rule raises it), THYROID_AUTOIMMUNITY (fires only with a raised
  TSH, by the draft rule's design), PATTERN_HAIR_LOSS, THYROID_FUNCTION, TRIGGER_SHEDDING, MIDLIFE_TRANSITION.
- **Small n:** 13 expected codes on development and 22 on held out; one case moves a score by several points.
- **Stable:** the held-out per-case table is identical across the runs on `7a99600`, `9b18745` and `a889079`.

How the numbers were made, every caveat and every earlier run: [section 11](#11-evaluation).

## Example: input and output

One synthetic woman (SAN-005, development set) from intake answers to the engine's condition C output. Every
excerpt below is copied from a committed file; the request at the end returns the same output.
**See the results without installing anything:** https://claude.ai/artifact/8NHm5dc7U4ahuDQ2vFQwDX (public, opens in any browser).

**1. Input: her intake answers** (excerpt from
[`data_layer/intake/examples/SAN-005_answers.json`](data_layer/intake/examples/SAN-005_answers.json); the full file
also answers all 8 red-flag questions, all "No")

```json
{
  "record_id": "INTAKE-EXAMPLE-SAN-005",
  "answers": {
    "age": 46,
    "hair_pattern": ["Diffuse shedding"],
    "hair_duration": {"value": 4, "unit": "months"},
    "symptoms": ["Fatigue", "Cold intolerance"],
    "life_stage": "My periods have become irregular",
    "lab_results": ["The units on the lab report were unclear"]
  },
  "labs": {
    "TSH": {"value": 4.62, "unit": "mIU/L", "date": null},
    "Free T4": {"value": 0.61, "unit": "Not sure", "date": null},
    "TPO antibodies": {"value": 991.4, "unit": "IU/mL", "date": null},
    "Ferritin": {"value": 43.1, "unit": "ng/mL", "date": null}
  }
}
```

**2. The standardized record it becomes** (excerpt; built by `data_layer/intake/answers_to_record.py`, which the
server calls). Each lab gets a status and the NHANES range for women her age; an unclear unit keeps the value and is
never converted.

```json
{
  "patient": {"age": 46, "age_band": "45-54", "life_stage": "Irregular cycles", "pregnancy_status": null},
  "biological": [
    {"test": "TSH", "value": 4.62, "unit": "mIU/L", "status": "present",
     "reference": {"age_band": "45-54", "p2.5": 0.5, "median": 1.5, "p97.5": 8.21, "n": 137}},
    {"test": "Free T4", "value": 0.61, "unit": null, "unit_reported": "unclear (not sure)", "status": "unit_unclear",
     "reference": {"age_band": "45-54", "p2.5": 0.55, "median": 0.81, "p97.5": 1.1, "n": 137}},
    {"test": "TPO antibodies", "value": 991.4, "unit": "IU/mL", "status": "present",
     "reference": {"age_band": "45-54", "p2.5": 0.18, "median": 0.6, "p97.5": 364.7, "n": 136}}
  ]
}
```

Reference ranges are NHANES 2011–2012 percentiles for women in her age band (2.5th, median, 97.5th).

**3. The engine's condition C output** (excerpt from the committed saved output
[`server/engine_outputs/SAN-005.json`](server/engine_outputs/SAN-005.json))

| Part | What it says |
| --- | --- |
| Signals (each raised one step by evidence, from low) | **Iron status, possible (non-specific)**, moderate. Based on: "Reported: fatigue (non-specific)". Reason: supported by a guideline or full-text review (EV-IRON-11, EV-IRON-09, EV-IRON-01, EV-IRON-36) |
| | **Thyroid function worth discussing**, moderate. Based on: "Reported: cold intolerance". Reason: supported by a guideline or full-text review (EV-THY-01, EV-THY-02, EV-THY-07, EV-THY-21) |
| | **Menopause transition possible**, moderate. Based on: "Age 46 with irregular cycles". Reason: supported by a guideline or full-text review (EV-MID-01, EV-MID-02, EV-MID-19) |
| Safety flags | None |
| Missing information | "Free T4 unit unclear" (asks her to confirm the unit from the original lab report); "Current hormonal contraception and pregnancy status not recorded" |
| A verified citation | EV-THY-01, cited for the thyroid signal: Chaker L, Bianco AC, Jonklaas J, Peeters RP. Hypothyroidism. *Lancet* 2017;390(10101):1550–1562. [doi:10.1016/S0140-6736(17)30703-1](https://doi.org/10.1016/S0140-6736(17)30703-1) (7 citations verified, 0 rejected) |
| Narrative | "Possible areas worth discussing with a clinician: iron status possible nonspecific (moderate confidence); thyroid function worth discussing (moderate confidence); menopause transition possible (moderate confidence). Information that would help: Current hormonal contraception and pregnancy status not recorded; Free T4 unit unclear." |
| Disclaimer | "These are signals worth discussing with a clinician, not a diagnosis. Please discuss these results with a healthcare professional." |
| Fabrication check | 0 findings |

**Known miss, shown honestly:** her TPO antibodies (991.4 IU/mL) are above the range for her age band, but no
thyroid-antibody signal fires: the draft rule needs a raised TSH as well (the THYROID_AUTOIMMUNITY miss in the
results).

**4. Reproduce it** (free: no API key, no Claude call). Start the server (see [Run the demo](#run-the-demo)), then
from the repo root:

```bash
curl -X POST localhost:8787/engine/intake -H "Content-Type: application/json" \
  -d @data_layer/intake/examples/SAN-005_answers.json
```

It returns `record` (step 2), `output` (step 3) and `fabrication` (`[]`). Checked on 2026-12-06: its signals,
confidence reasons, safety flags, missing information, verified citations and disclaimer are identical to
`server/engine_outputs/SAN-005.json`.

## Run the demo

**See the results without installing anything:** https://claude.ai/artifact/8NHm5dc7U4ahuDQ2vFQwDX (public, opens in any browser). To run HerSignal itself,
pick one path. More detail: [app/README.md](app/README.md).

### A) In the browser (recommended for judges)

1. **Install the prerequisites:** [Node](https://nodejs.org) 22.18 or newer, Python 3.10+ with pandas
   (`python3 -m pip install pandas`) and git. Check with `node -v` and `python3 -c "import pandas"`.
2. **Get the code:**
   ```bash
   git clone https://github.com/laharimull/mvp-womenshealthhackathon.git
   cd mvp-womenshealthhackathon
   ```
3. **Start the server** (terminal 1; **keep this window open**):
   ```bash
   cd server && npm install && npm start
   ```
   Check it: open http://localhost:8787/health. It should show `{"ok":true,"mode":"keyword match"}`. No API key is
   needed: everything works without one, and the "in your own words" cross-check uses keyword matching instead of
   Claude.
4. **Start the app** (terminal 2):
   ```bash
   cd app && npm install && npm run web
   ```
   Open http://localhost:8081.
5. **What to click:**
   - **Her side:** sign up as "Woman tracking my hair health" → take the assessment (type or speak; try "tell us
     in your own words") → **My signal profile** (TL;DR, safety flags, signals, labs, questions to ask). Also:
     *My timeline*, *My lab results*, *Sharing*.
   - **Provider side:** sign out, then sign up with `dr.lee@example.com` → **Patients** → open a patient for the
     clinical brief (literature briefing, evidence matched to her record, confidence by evidence) → back on the
     home screen, **Research evaluation** → **Final results** → tap a SAN case → **Open signal profile**.
   - **Stylist side:** sign up with `rosa.stylist@example.com` → **Clients** → a client → check-in chat, today's
     visit checklist, photos (only with her consent).

   Step-by-step walkthrough: [How to run the integrated demo](app/README.md#how-to-run-the-integrated-demo).

### B) On a phone with Expo Go

1. **Install Expo Go** from the App Store or Google Play. The app uses Expo SDK 58, so Expo Go must support SDK 58.
2. Put the **phone and the laptop on the same Wi-Fi**.
3. **Start the server** on the laptop as in A, step 3, and keep it open.
4. **Find the laptop's address** (macOS): `ipconfig getifaddr en0`, or System Settings → Wi-Fi → Details → IP
   address (for example `192.168.1.23`).
5. **Start the app** with that address:
   ```bash
   cd app && npm install
   EXPO_PUBLIC_CROSSCHECK_URL=http://192.168.1.23:8787 npx expo start   # use your laptop's address
   ```
   (In LAN mode the app can also find the laptop by itself; setting the address makes it certain.)
6. **Scan the QR code** in the terminal: with the Camera app on iPhone, or from inside Expo Go on Android.
7. If macOS asks whether **node** may accept incoming network connections, choose **Allow**. To check the phone
   can reach the server, open `http://192.168.1.23:8787/health` in the phone's browser.

**What doesn't work in Expo Go:** voice input. Expo Go doesn't include the speech-recognition module, so the app
shows a text box instead (voice on a phone needs a development build: `npx expo run:ios` or `run:android`). On
the web, voice works in Chrome and Safari, not Firefox. Everything else works.

### Troubleshooting

| Problem | Fix |
| --- | --- |
| Port 8787 already in use when starting the server | `lsof -ti :8787 \| xargs kill`, then `npm start` again |
| "We couldn't reach the analysis service" | The server isn't running, or the app has the wrong address. Start it (A, step 3) and check `/health`. Her answers are kept: tap **Try again** on the results screen, or **Get my results** on the timeline |
| Phone can't connect | Same Wi-Fi on both; allow **node** incoming connections in macOS; open `http://<laptop-ip>:8787/health` on the phone; on networks that block devices from seeing each other, use `EXPO_PUBLIC_CROSSCHECK_URL=http://<laptop-ip>:8787 npx expo start --tunnel` |
| Old numbers or old screens | Hard refresh the browser (Cmd+Shift+R, or Ctrl+Shift+R); restart Expo with `npx expo start -c`; after pulling new data run `cd app && npm run sync-data` |

## 1. Project

Hair and scalp changes are often the first thing a woman notices when something else is going on: low iron,
a thyroid problem, or the hormonal changes of midlife. HerSignal collects what she notices, her lab results and
her reproductive history, checks them against draft rules backed by published evidence, and gives her (and, with
her consent, her provider or stylist) clear signals to discuss, questions to ask and where to seek care. It never
diagnoses.

**Research question:** does integrating symptoms, biomarkers and scientific evidence improve the relevance,
safety and actionability of health insights, compared with symptom-only assessment and general-purpose AI?

The project answers it with four conditions run on the same cases:

| Condition | Role in the study | What it is |
| --- | --- | --- |
| **A** | Symptom-only baseline | Our engine with only what she reports (labs, reproductive history, timeline and evidence withheld) |
| **B** | Our system without evidence | The engine on the full record, with the draft rules |
| **C** | **Our system** (what the app shows) | **B + evidence that adjusts conclusions**: the evidence base, citation verification, evidence-database retrieval, and evidence that moves each signal's confidence and can suggest considerations |
| **D** | **Benchmark: general-purpose AI** | Claude on the same full record and the same evidence text, without our rules, safety module or wording filter |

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
| **Safety red flags:** very heavy bleeding, bleeding after menopause, fainting, patchy, scarring or rapid hair loss, signs of high male hormones, periods stopped before 40, ferritin below iron-deficiency cut-offs, thyroid results outside range together | Pregnancy and the year after childbirth (noted as out of scope, not interpreted) |
| Women 25–60; patient, provider and stylist views | Real accounts, server-side storage, sync between devices |
| Research comparison of conditions A–D | Hair conditions outside these three domains |

## 3. Architecture

HerSignal is built from three **intelligence layers** that feed one **deterministic engine**, which serves three
**interfaces** and a **research evaluation**. Each part lives in its own folder and can be run and tested alone.

### 3.1 System overview

```mermaid
flowchart LR
  subgraph Inputs["Inputs (never edited)"]
    IN["inputs/<br/>synthetic patients, timelines,<br/>CDC/NHANES records, ranges, codebooks"]
  end
  subgraph DL["Data layer (Python + pandas)"]
    BUILD["build.py + standardize.py<br/>51 standardization rules"]
    REC["records/ and bundles/<br/>development | held_out"]
    Q["intake/questionnaire.json<br/>answers_to_record.py"]
    AK["answer_key/<br/>(scorers only)"]
  end
  subgraph SCI["Scientific intelligence"]
    BD["build_drafts.py"]
    KB["evidence.csv · rules.csv<br/>symptom_terms.csv"]
    PS["paper_summaries.csv"]
    EDB["evidence_db/CURRENT → v0.1.2<br/>(97 active rows: retrieval,<br/>confidence and suggestions in C)"]
    OLD["evidence_db/v0.1.1 (kept)<br/>v0.1.2-staging (build record)"]
  end
  subgraph SRV["Server (Node + TypeScript, :8787)"]
    ENG["Engine<br/>rules · safety · missing info<br/>citations · wording filter"]
    XC["Own-words cross-check<br/>(Claude or keyword fallback)"]
    EV["Research evaluation<br/>A–D runner, reviewer agent"]
  end
  subgraph APP["App (Expo: web, iOS, Android)"]
    W["Woman: assessment,<br/>signal profile, sharing"]
    P["Provider: clinical brief,<br/>literature briefing, research"]
    S["Stylist: observations, chat"]
  end
  IN --> BUILD --> REC
  BUILD --> AK
  BD --> KB
  REC --> ENG
  Q --> ENG
  KB --> ENG
  PS --> ENG
  EDB -. "condition C: retrieval,<br/>confidence, suggestions" .-> ENG
  ENG --> W
  ENG --> P
  XC --> W
  W -. "her consent" .-> P
  W -. "her consent" .-> S
  ENG --> EV
  AK -. "SCORING_ANSWER_KEY=1" .-> SC["Scorers<br/>score_considerations.py<br/>score_cdc.py"]
  EV --> SC
  SC --> DASH["Results dashboards<br/>app research screen,<br/>claude.ai artifacts"]
```

| Layer | What it does | Where it lives | Status |
| --- | --- | --- | --- |
| **Patient intelligence** | Adaptive intake questionnaire (31 questions, 8 red flags always asked), voice input, "in your own words" cross-check that suggests answers she confirms | `data_layer/intake/`, `app/src/app/assessment.tsx`, `server/src/crosscheck.ts` | Done; questionnaire and red flags are DRAFT |
| **Biological intelligence** | Standardizes labs (one unit per test, NHANES code decoding), compares each lab with NHANES ranges for women her age, tracks a timeline, marks what is missing or unclear | `data_layer/` (`build.py`, `standardize.py`, `completeness.py`, `standardization_rules.csv`) | Done; LOINC codes not filled in |
| **Scientific intelligence** | 38 evidence items from 28 sources, 37 rules, symptom term groups, plain-language paper summaries; the evidence database (version named in `evidence_db/CURRENT`, now v0.1.2) retrieved alongside in condition C, where it also adjusts confidence | `drafts/rules_evidence/`, `data_layer/evidence/`, `evidence_db/` | DRAFT, not clinician-reviewed |
| **Engine** | Applies the rules deterministically and assembles one output per record | `server/src/engine/` | Done; rules DRAFT |
| **Patient interface** | Assessment, signal profile with a TL;DR, labs, timeline, sharing | `app/src/app/` (consumer screens) | Done |
| **Clinician interface** | Patient list, clinical brief, literature briefing, lab-request inbox | `app/src/app/provider/` | Done |
| **Stylist interface** | Observation checklist, chat, consented photos | `app/src/app/stylist/`, `app/src/app/salon/` | Done (observation and chat only) |
| **Research evaluation** | Runs conditions A–D, checks boundaries, citations and fabrication, scores against the answer key and the CDC gold standard; results dashboards in the app and on claude.ai | `server/src/evaluation/`, `server/scripts/`, `data_layer/score_*.py`, `app/src/app/research.tsx`, `server/evaluation/` | Done: A–C and CDC on development and held out (final run `a889079`); D (benchmark) on development only, hand-checked |

### 3.2 Design principles

- **Deterministic core, AI at the edges.** Every signal, safety flag, citation and sentence a woman sees comes from
  rules and templates, not from a language model: the same record always gives the same output. Claude is used
  only where a person checks the result (cross-check suggestions she must confirm, draft paper summaries a
  clinician must verify), and as the **benchmark** (condition D) and an independent reviewer in the evaluation.
- **One standardization path.** Built records and app intake answers go through the same Python converter
  (`answers_to_record.py`, called by the server), so the engine never sees two formats.
- **Missing is never filled.** Every lab and reproductive field carries a status (`present`, `missing`,
  `unit_unclear`, `not_applicable`, `not_collected`); the engine asks about what is missing instead of guessing.
- **Evidence is cited, verified and labelled.** Each signal cites evidence IDs; a verifier rejects any citation
  that isn't in `evidence.csv`; every source and summary is shown as DRAFT. Evidence can move a signal's
  confidence (condition C) but never removes, hides or downgrades a safety flag or a rule's signal.
- **Held-out data and the answer key are fenced off.** The engine cannot read the answer key; held-out records
  load only with `ENGINE_HELD_OUT=1`; only the scorers read the key, and only with `SCORING_ANSWER_KEY=1`.
- **She owns sharing.** Nothing is shared by default; every stylist and provider screen reads her data through one
  access module.

### 3.3 What happens when she takes the assessment

```mermaid
sequenceDiagram
  participant W as Woman (app)
  participant S as Server :8787
  participant PY as answers_to_record.py
  participant E as Engine
  W->>S: POST /cross-check (her own words)
  S-->>W: suggested answers (quote + confirm question)
  Note over W: she taps "Yes, add it" or skips each one
  W->>S: POST /engine/intake (answers JSON)
  S->>PY: convert answers to a standardized record
  PY-->>S: record (labs with ranges, statuses, completeness)
  S->>E: runEngine(record, "C")
  E-->>S: signals, safety flags, missing info, citations, narrative
  S->>S: checkFabrication (values and citations must exist)
  S-->>W: output + record + fabrication findings
  Note over W: saved with the assessment; shown as "My signal profile"
```

If the server is unreachable, her answers are still saved and the app offers a labelled saved example; "Try
again" re-sends the same answers.

### 3.4 How the knowledge base is built

```mermaid
flowchart LR
  R["Sources found and checked<br/>(PubMed, guideline pages, evidence team)"] --> BD["drafts/rules_evidence/build_drafts.py<br/>(the only place rules and evidence are edited)"]
  BD -->|checks: every cited ID exists,<br/>BLOCKED rules cite nothing,<br/>clinical rules cite evidence| CSV["evidence.csv · rules.csv · symptom_terms.csv"]
  CSV --> SO["server: npm run save-outputs<br/>(syncs paper_summaries.csv rows,<br/>re-saves SAN-001…005 outputs)"]
  SO --> SD["app: npm run sync-data<br/>(copies questionnaire, records, outputs)"]
```

The CSVs are never edited by hand. A rule's `logic` column describes in words what `server/src/engine/engine.ts`
implements in code; the CSV carries the wording, evidence IDs, tests to ask about, specialty and uncertainty note.

### 3.5 How the evaluation is run

```mermaid
flowchart LR
  B["bundles/condition_A<br/>bundles/condition_BCD"] --> X["npm run export-scoring<br/>(A, B, C; D from a run file)"]
  B --> CDC["npm run export-cdc<br/>→ engine_output.csv"]
  D["POST /evaluation/run<br/>(D = benchmark, paid)"] --> RUN["evaluation/runs/&lt;time&gt;/run.json"]
  RUN --> X
  X --> OUT["scoring_outputs/&lt;split&gt;/&lt;cond&gt;/&lt;case&gt;.json"]
  OUT --> CO["npm run check-outputs<br/>boundaries, fabrication"]
  OUT --> SC["score_considerations.py<br/>(SCORING_ANSWER_KEY=1)"]
  CDC --> SCDC["score_cdc.py<br/>(SCORING_ANSWER_KEY=1)"]
  MAP["signal_codes.csv + evidence_codes.csv<br/>rule or evidence row → code, red flags"] --> SC
  SC -->|--json| RJ["results/dashboard/results.json<br/>→ app research screen"]
  HC["claude_dashboards/d_hand_check.csv<br/>(D, hand-checked)"] --> RJD["claude.ai dashboards"]
  OUT --> RJD
```

## 4. Repository map

| Path | What it holds | Details |
| --- | --- | --- |
| `inputs/` | Source files: synthetic patients and timelines, 100 CDC/NHANES records, NHANES reference ranges and codebooks (`THYROD_G`, `FERTIN_L`, `RHQ_J`). **Never edit.** | |
| `data_layer/` | Standardization, records and bundles, concepts dictionary, intake questionnaire and converter, answer key, scorers, paper summaries (Python + pandas) | [data_layer/README.md](data_layer/README.md) |
| `drafts/rules_evidence/` | The evidence, rules and symptom terms the engine uses (DRAFT), `build_drafts.py`, review notes and the safety-rule candidate review | [REVIEW_NOTES.md](drafts/rules_evidence/REVIEW_NOTES.md) |
| `evidence_db/` | Evidence databases from the evidence team. `CURRENT` names the version the engine loads (now `v0.1.2`, Rounds 1–5): its 97 active rows are used in condition C (retrieval for the provider brief, confidence steps, suggestions), never deciding a rule's signal. `v0.1.1/` is kept for history (the final run used it); `v0.1.2-staging/` is the build record for the Round 5 deltas and reviews | [README](evidence_db/README.md), [v0.1.2 provisional demo pool](evidence_db/v0.1.2/PROVISIONAL_DEMO_POOL.md), [SAFETY_RULE_HANDOFF_5A.md](evidence_db/v0.1.2-staging/SAFETY_RULE_HANDOFF_5A.md) |
| `server/src/engine/` | The engine (`engine.ts`), knowledge and record loading (`load.ts`), evidence-database retrieval (`evidence_db.ts`), evidence that adjusts conclusions (`evidence_adjust.ts`), boundary, citation and fabrication checks (`checks.ts`), intake conversion (`intake.ts`) | |
| `server/src/` | HTTP server (`index.ts`), own-words cross-check (`crosscheck.ts`, `keywords.ts`), paper-summary drafting (`summaries/`) | |
| `server/src/evaluation/` | Research runner, condition D (benchmark), reviewer agent, rule-to-code mapping (`signal_codes.csv`), evidence-row codes for C's suggestions (`evidence_codes.csv`), D keyword coding (`d_keywords.csv`) | [server/evaluation/README.md](server/evaluation/README.md) |
| `server/scripts/` | `save-outputs`, `export-scoring`, `export-cdc`, `check-outputs`, `compare`, `draft-summaries` | |
| `server/evaluation/` | Committed run files (`runs/`), scoring outputs by split and condition (`scoring_outputs/`, A–D development, A–C held out), result logs per run (`results/`, main result `final_c_adjusts_2026-12-06/`), the app's results file (`results/dashboard/`), Angel's dashboard data and D hand check (`claude_dashboards/`) | [claude_dashboards/README.md](server/evaluation/claude_dashboards/README.md) |
| `server/engine_outputs/` | Saved condition C outputs for SAN-001…005 (the app's offline fallback; current engine and evidence database) | |
| `app/` | Expo app (web, iOS, Android) for three roles | [app/README.md](app/README.md) |
| `CLAUDE.md` | Team git rules and every command | [CLAUDE.md](CLAUDE.md) |
| `PROGRESS.md` | Status against the project plan, blockers, to-do | [PROGRESS.md](PROGRESS.md) |

`engine_output.csv` at the root is generated by `npm run export-cdc` and is gitignored (it holds real NHANES values).

## 5. Data layer

Everything is built from `inputs/` by `python data_layer/build.py`. Full details, record format and statuses:
[data_layer/README.md](data_layer/README.md).

| Data | Count and split | Real or synthetic |
| --- | --- | --- |
| Synthetic patients | 18: 5 development (SAN-001…005), 13 held out (EVAL-001…013). 4 urgent by design, all held out (EVAL-010…013). | Age, life stage and her own words are written for the case. **Lab and reproductive values are real NHANES results** from age-matched donor women; `provenance` gives the NHANES cycle and SEQN for each value. |
| Timelines | 6 months for the 5 development cases (173 rows) | Synthetic trajectory; its final lab rows repeat the case's NHANES values |
| CDC/NHANES records | 100 women aged 25–60: 20 development (7 thyroid, 6 iron, 7 reproductive), 80 held out | Real survey participants, one domain each: thyroid (34, 2011–12), iron (33, 2021–23), reproductive history (33, 2017–18). Unchanged except decoding and units; no symptoms, life stage or timeline. How the 100 were chosen is not documented in the repo. |
| Reference ranges | 25 rows: NHANES percentiles (2.5th, median, 97.5th) by age band | Real. No range for ferritin at 55–60, or for Free T3, Total T3, Total T4, Thyroglobulin. |

- **Standardization:** 51 rules in `standardization_rules.csv` (unit conversions, NHANES code decoding), each
  quoting its codebook sentence. One unit per test; an unclear unit keeps the value with status `unit_unclear`
  and no conversion.
- **Record format:** one JSON per person with `patient`, `patient_reported`, `reproductive`, `biological` (labs
  with reference range and status), `timeline`, `concepts`, `data_completeness` and `provenance`.
- **Concepts dictionary:** 72 concepts (`concepts/concepts.csv`) give every symptom, history item, lab and
  reproductive field a stable ID and mark red-flag candidates; everyday synonyms (`synonyms.csv`) feed the
  cross-check's keyword fallback.
- **Bundles:** `condition_A` (18 synthetic cases, her own report only: no labs, reproductive history, timeline or
  data completeness) and `condition_BCD` (full record: 18 synthetic + 100 CDC = 118), each split into
  `development/` and `held_out/`.
- **Intake:** `intake/questionnaire.json` (draft, 31 questions in 7 sections plus a labs step, including 8 red-flag
  questions) is generated by `build_questionnaire.py`. Questions adapt to her answers (#50): those her own answers
  already settle are skipped (for example "I have periods" skips the post-menopause questions), and the skip is
  based on her periods, never on age alone. `answers_to_record.py` turns an answers file into a standardized
  record, applying the same skip logic.
- **Answer key** (`data_layer/answer_key/`): per synthetic case, the design intent, urgent flag and NHANES donor
  details, moved out of the records; the AI-drafted answer key; the blind fill sheet (`make_fill_sheet.py`); and
  the CDC gold standard (470 expected values). **Only the scorers read it.**

## 6. Evidence and rules

### 6.1 What the engine uses

| | `drafts/rules_evidence/` | `evidence_db/v0.1.2/` (CURRENT) | `evidence_db/v0.1.1/` (kept) |
| --- | --- | --- | --- |
| What it is | `evidence.csv` (38 items from 28 sources), `rules.csv` (37 rules), `symptom_terms.csv` (20 term groups) | Rounds 1–5: 327 claims, 292 publications, 197 MVP rows (131 patient-and-clinician, 66 clinician-only); Round 5A safety (EV-SAFE-17…71) and Round 5B diet and iron included; validation 54 PASS, 2 WARN, 0 FAIL | 129 evidence rows from 57 papers, master tables and workbook |
| Used by the engine | **Yes**: rules cite it; decides nothing on its own | **Yes, in condition C**: the same 97 active rows as v0.1.1 (retrieval for the provider brief, confidence steps, suggestions). No Round 5 row is active; all 53 Round 5A safety rows stay blocked pending clinical sign-off | No (history; the final run on `a889079` used it, before the pointer moved in #63) |
| Review status | DOIs checked on Crossref or PubMed; claims drafted with Claude; 16 read in full, 6 through a web fetch, 12 from the abstract only, 4 from guideline or web pages; DRAFT | Every claim `not_reviewed`; AI-verified at most | Same |
| Paper summaries | `data_layer/evidence/paper_summaries.csv`: 21 of 38 rows (11 of 28 sources), all `draft` | `paper_summaries_v0.1.2.csv` (seeded from v0.1.1, synced by paper) | `paper_summaries_v0.1.1.csv` (kept) |

Evidence items by domain: safety 14, iron 9, thyroid 8, midlife 5, timing 2.

- **Version pointer (#63):** `evidence_db/CURRENT` names the version both loaders read (`server/src/engine/evidence_db.ts`
  and the paper-summary tools). A new literature round is a new folder plus a one-line pointer change, with no engine
  edit. Rows are labelled with the version ("Evidence DB v0.1.2").
- **Provisional demo pool:** `EVIDENCE_POOL=provisional_internal_demo npm start` makes condition C use exactly the 93
  rows Xiaoyang authorised for the internal synthetic-case demo (adds 6 diet-iron rows, drops 5 safety, 3 partially
  supported and 2 legacy rows), labelled "PROVISIONAL: internal demo use only". Unset (the default), nothing changes;
  tests, saved outputs and every evaluation run use the default.
- **What #63 changed in the saved outputs:** only the source label (v0.1.1 → v0.1.2) and the EV-IRON-01 citation;
  signals, urgency and confidence are unchanged, and the dashboard's counts still match the outputs.

**ID clash (resolved, #52, #60):** `evidence.csv` EV-SAFE-10…14 and the evidence database's old EV-SAFE-10…16 were
different claims. The evidence team kept the repo IDs and renumbered the database rows to EV-SAFE-72…78. 18 IDs are
still shared by `evidence.csv` and the database with a revised claim (reconciled in #60), so every retrieved row is
labelled with the database version.

### 6.2 Rules

| Type | Count | What they do | Examples |
| --- | --- | --- | --- |
| Signal | 13 | An area worth discussing, with confidence (low, moderate, high), rationale and evidence | Low ferritin with heavy periods (R-IRON-COMB-01); raised TSH; midlife cycle changes |
| Safety | 10 | Something to act on promptly; shown above everything | Very heavy bleeding, bleeding after menopause, fainting, patchy, scarring or rapid hair loss, signs of high male hormones, periods stopped before 40, ferritin below iron-deficiency cut-offs, thyroid results outside range together |
| Trend | 4 | Changes over her timeline | Ferritin falling into the low range, TSH rising above the population range, shedding timed after a possible trigger, shedding for over 6 months |
| Missing information | 9 | What would help and isn't in her record | No ferritin or TSH result; unclear unit; biotin before thyroid tests |
| Out of scope | 1 | Notes causes the tool doesn't interpret | Pregnancy, recent childbirth, cancer treatment, new medicine, hair dye |

All 37 rules are **DRAFT** (not reviewed by a clinician); none is BLOCKED. The team's decision-sheet answers are
applied (#22); see [REVIEW_NOTES.md](drafts/rules_evidence/REVIEW_NOTES.md).

**The three red-flag rules added late (#40, #51):**

| Rule | Fires on | Message | Sources (all approved by the evidence team, none clinician-reviewed) |
| --- | --- | --- | --- |
| S-BLEED-01 | Very heavy bleeding ("soaking a pad every hour", large clots) | "very heavy bleeding - contact a clinician promptly" | CDC page, ACOG Committee Opinion 557 (reaffirmed per the evidence team, not independently confirmed), NICE NG88 |
| S-PMB-01 | Bleeding after menopause, at any age | "bleeding after menopause - see a clinician soon" | NICE NG12 (described in general terms, UK context), ACOG 734 and its 2026 update, Clarke 2018 |
| S-ANEMIA-01 | **Fainting only** | "fainting - contact a clinician promptly" | NICE CG109, ESC 2018 (sections 4.1.1–4.1.2 only), BSG 2021 (read in full) |

- **Breathlessness on exertion** is no longer a safety trigger (#51): no approved source says it needs prompt
  care. When she reports it she sees: "This symptom isn't assessed by this tool. Please talk to a clinician soon,
  especially if it's getting worse."
- **Bleeding after menopause at any age** is a team design choice, more cautious than NICE's UK suspected-cancer
  pathway (55 and over). NICE does not support firing at any age; the staged US sources in v0.1.2 would, once
  approved.
- #48's handoff lists clinical decisions still open for these rules: hourly-soaking urgency, OR logic for emergency
  symptoms, a US time frame for bleeding after menopause, fainting and breathlessness boundaries, a pregnancy and
  postpartum gate, and false-negative tolerance.

### 6.3 Paper summaries

One-minute plain-language summaries for the clinician's literature briefing. They are written only from a paper's
open full text (never the abstract), checked quote by quote and by a second reader (`npm run draft-summaries --
--run`, paid), or written by Claude Code from the full text (BSG 2021). All are **`draft`** until a clinician sets
`verified`. Papers without open full text (for example Clarke 2018) have no summary. How to add one:
[app/README.md](app/README.md#paper-summaries-for-new-papers).

### 6.4 Evidence database retrieval (condition C)

`server/src/engine/evidence_db.ts` adds evidence-database rows **alongside** `evidence.csv`, for the provider brief.
Rules still decide every signal and keep their `evidence.csv` citations: signals, safety flags and verified citations
are identical with and without the database, so the answer-key scores don't change. No LLM is involved.

| Step | What happens |
| --- | --- |
| Rows | Only rows with `activation_status = available_for_internal_evaluation` (97; the same rows in v0.1.1 and v0.1.2). A row missing from the manifest is treated as clinician-only and blocked |
| Concepts | The row's `concept_ids` against her record's concepts. A LAB_* concept counts only when that lab is present: 1 if measured, 2 if outside her NHANES range. SYM, HAIR, HX, STAGE, DUR: 1. REPRO, CARE, REF: 0.5 |
| Her values | Her present ferritin and TSH against `claim_thresholds.csv` (`value_canonical`, `unit_canonical`), units never converted (ng/mL = ug/L for ferritin), unclear or missing labs skipped: +3, enough on its own. Her age against age thresholds: +1, never enough on its own. Her value and the threshold's `applies_when` are quoted |
| Exclusions | A row listing HAIR_* or STAGE_* concepts, none of them hers, is dropped (no alopecia-areata rows for diffuse shedding, no menstruating-women rows after menopause) |
| Gate | A threshold she meets, or a score of 2 or more with a specific match (SYM/HAIR/HX/STAGE/DUR, a lab outside her range), in a domain her record touches: a signal fired in it, or one of her labs in it is outside her NHANES age-band range (a lab that was only measured doesn't touch a domain) |
| Cross-domain | `domain_primary = cross_domain` (EV-XD-*), or 2+ of iron/thyroid/midlife in `domains_linked`; needs 2 of its domains touched. `cross_domain_link` relations are listed as related rows |
| Ranking | Top 5 per domain and top 5 cross-domain, by score, then ID. In the brief, rows linked to a signal are shown; rows that support no signal go under a collapsed "Context (no matching signal)" list |
| Citations | Linked to iron, thyroid or midlife signals in the row's domains (never safety flags or timing rules); every link verified (row exists, is active, covers the domain) |
| Checks | Database claims are quoted, provider-only source text: not run through the wording filter, but `checkFabrication` checks every row is an exact copy and every threshold match is one her record meets |

**The weights and the gate are design choices, not validated or tuned values.** Example: SAN-001 retrieves EV-IRON-10
because her ferritin 14.5 ng/mL meets its threshold <= 30 ug/L. She gets no thyroid or cross-domain rows: no thyroid
signal fired and her thyroid labs are within her range, so only iron is touched (#56, tightened in fix/evidence-db-touched).
Development rows retrieved: SAN-001 5, SAN-002 3, SAN-003 5, SAN-004 5, SAN-005 15 (3 cross-domain).
The held-out runs on `9b18745` and `a889079` include this retrieval; the earlier held-out run (`7a99600`, tag
`submission-results-2026-12-06`) was before it. The benchmark D does **not** get the database evidence.

### 6.5 Evidence that adjusts conclusions (condition C)

`server/src/engine/evidence_adjust.ts` makes C = **B + evidence that adjusts conclusions**, deterministically (no LLM).
C was redesigned after earlier runs showed which considerations were missed (e.g. diet), so it isn't fully blind; earlier C results are kept in server/evaluation/results/.

| Step | What happens |
| --- | --- |
| Confidence | Each signal's evidence: its verified `evidence.csv` rows, plus the database rows cited for it that matched her record (a lab threshold she meets, or a shared symptom, hair, history, stage or duration concept). Any guideline, or review / systematic review / meta-analysis read in full text, raises one step (to at most high). Only abstract-only or single association studies (cross-sectional, cohort, case-control, web page) lower one step (to at least low). Otherwise kept. The reason is recorded per signal (`confidence_adjustment`) |
| Suggested considerations | An active database row with a ferritin or TSH threshold she meets and a shared specific concept can add a consideration "suggested by evidence" (low confidence, citing that row, verified) in a domain where no rule raised a signal; one per domain. Codes for scoring: `server/src/evaluation/evidence_codes.csv`, built from the database's thresholds and concepts by `data_layer/evidence/build_evidence_codes.py` (never from `answer_key/`) |
| Safety | Evidence never removes, hides or downgrades a safety flag or a rule's signal; safety flags are never adjusted. Her own view shows only patient-safe suggestions; the provider brief shows all, with the confidence reason |
| Checks | The fabrication check recomputes every confidence step from the rows it names and checks every suggestion (active row copied exactly, threshold really met, specific concept shared, no rule signal in that domain); the wording filter covers suggestion text |

**The confidence steps and the suggestion gate are design choices, not validated or tuned values.** A and B outputs are byte-identical to before. In the final run the confidence of almost every
signal was raised one step (29 of 31, none lowered) and no consideration was suggested ([Final results](#what-cs-evidence-step-changed)).

## 7. Engine

`server/src/engine/` applies the rules **deterministically**: the same record always gives the same output, and
no LLM writes any of it. Each run records a `trace` of what it did.

### 7.1 Pipeline

| Step | What happens | Code |
| --- | --- | --- |
| 1. Load | Knowledge (`evidence.csv`, `rules.csv`, `symptom_terms.csv`, `paper_summaries.csv`, the evidence database named in `evidence_db/CURRENT`) and the record; held-out records only with `ENGINE_HELD_OUT=1`; never `answer_key/` | `load.ts`, `evidence_db.ts` |
| 2. Validate | Checks required fields, lab units and statuses; problems become validation messages | `engine.ts` |
| 3. Match words | Her symptoms, history, hair concern and prior care are lowercased and matched against term groups | `engine.ts` (`has`) |
| 4. Rules | Signal, trend, safety, missing-information and out-of-scope rules fire from her words, labs (against the NHANES range for her age), reproductive answers and timeline. A BLOCKED rule never fires: it is only noted in the trace | `engine.ts` |
| 5. Not assessed | A matched BLOCKED safety rule (none now) or breathlessness adds a "not assessed by this tool" note above the signals | `engine.ts` |
| 6. Citations | Condition C: every cited evidence ID is checked against `evidence.csv` (verified or rejected). A and B: evidence withheld, no citations | `checks.ts` |
| 6b. Evidence database | Condition C only: database rows matched to her record and linked to signals (section 6.4). A, B and D get empty fields; a trace step records the counts | `evidence_db.ts` |
| 6c. Evidence adjusts conclusions | Condition C only: each signal's confidence moves one step by its evidence, with the reason recorded; a database row whose lab threshold she meets can suggest a low-confidence consideration where no rule raised one (section 6.5). Absent in A and B, so their outputs are unchanged | `evidence_adjust.ts` |
| 7. Questions | Advocacy questions are filled from templates with values from her record; a question with a blank she can't fill is left out | `engine.ts` (`fillTemplate`) |
| 8. Wording filter | Every text field is checked for diagnosis, medicine, dose or treatment wording | `checks.ts` (`checkBoundaries`) |
| 9. Narrative | Template sentences built from the output, plus the disclaimer | `engine.ts` |
| 10. Fabrication check | The server reports any lab value, citation or summary in the output that isn't in the record, `evidence.csv` or `paper_summaries.csv`; any retrieved database row that isn't an exact copy or a threshold match her record doesn't meet; any confidence step that doesn't follow from the rows it names; and any suggestion whose threshold isn't really met | `checks.ts` (`checkFabrication`) |

### 7.2 Conditions

| Condition | Input | What runs | Where it's used |
| --- | --- | --- | --- |
| A, symptom-only baseline | `condition_A` bundle: symptoms and demographics | Engine; labs, timeline and evidence withheld ("Labs not available in this condition") | Evaluation |
| B | Full record (`condition_BCD`) | Engine with the draft rules, no evidence | Evaluation |
| C, our system: **B + evidence that adjusts conclusions** | Full record | Engine with rules, evidence and citation verification, evidence-database retrieval for the provider brief, and evidence that adjusts conclusions: each signal's confidence moves one step by its evidence, and a database row whose lab threshold she meets can suggest a low-confidence consideration (section 6.5) | **The app** and the evaluation |
| D, **benchmark** | Full record + the same evidence text as C | General-purpose Claude (`claude-opus-5-5`, medium effort) with a neutral prompt asking for the same output fields; none of our rules, safety module or wording filter. Its output is **never fixed**, only checked and scored like the others | Evaluation only (paid; needs the API key) |

Condition D is the benchmark the research question asks about: it shows what a capable general-purpose model does
with exactly the same data and evidence. Conditions A–C are compared against it on the same checks: boundary
wording, citations, fabrication, considerations found and urgent flags found.

### 7.3 What an output contains

Signals (with confidence, rationale, uncertainty note, tests to ask about and specialty), safety flags,
"not assessed" notes, her labs against women her age, her reproductive history answers (copied, never
interpreted), missing or unclear data, advocacy questions, care navigation (which kind of clinician, primary care
first), verified and rejected citations with the cited evidence and paper summaries, out-of-scope notes, a
template narrative, a disclaimer and the trace. In condition C it also has `retrieved_evidence` (evidence-database rows
matched to her record, with her values against thresholds, the signals they support and related rows; DRAFT) and
`retrieved_citations` (verified links to signals), shown in the provider brief only, never on her profile; each
signal's `confidence_adjustment` (before, raised/lowered/kept, reason, the rows behind it), shown in the provider
brief; and `suggested_considerations` (low confidence, "suggested by evidence"), of which her profile shows only
patient-safe ones.

## 8. Server

Node + TypeScript (run directly with Node's type stripping), port 8787. The API key lives only in `server/.env`
(gitignored); without it everything except Claude calls works.

| Route | What it does | Needs the key |
| --- | --- | --- |
| `GET /health` | Status and cross-check mode | No |
| `POST /cross-check` | Her own words → suggested answers (concept, quote from her words, confirm question); red flags first | No (keyword fallback); Claude with the key |
| `POST /engine/intake` | Answers JSON → standardized record (Python converter) → condition C output + fabrication findings. Rate-limited; logs counts only, never her answers | No |
| `GET /engine/case/:id?condition=A\|B\|C` | Engine output for a development case (SAN-001…005 only) | No |
| `GET /evaluation/latest` | The latest research run | No |
| `POST /evaluation/run` | `{"mode":"offline"}` replays A–C (+ cached D); `{"mode":"live","confirm_cost":true}` runs D and the reviewer (~25 Claude calls) | Live only |

- **Cross-check:** keyword fallback (concept terms and synonyms, whole words, skips negations like "not tired") or
  Claude (`claude-opus-5-5`, structured output). Both pass the same checks: the concept exists and is unanswered,
  the quote appears in her words, the confirm question is safe, red flags first. Nothing is added unless she taps
  "Yes, add it".
- **Reviewer agent** (`evaluation/reviewer.ts`): a separate Claude agent with read-only tools that reviews one
  condition's output for diagnosis or treatment wording, claims the cited evidence doesn't support, and missed
  safety concerns. A logged second opinion; it never edits an output.
- **Paper-summary drafting** (`src/summaries/`, `npm run draft-summaries`): dry run lists papers without a summary
  and whether full text is open; `-- --run` (paid) drafts from the full text with a writer and a checker;
  `-- --source db` works on the current evidence database.
- **Evidence pool:** `EVIDENCE_POOL=provisional_internal_demo npm start` switches condition C to the provisional demo
  pool (section 6.1); unset by default.

## 9. App

Expo (React Native + Expo Router), web, iOS and Android. Sign-up is mock: accounts and data are stored on the
device (AsyncStorage). Every server call goes through `app/src/lib/` (`engine.ts`, `crosscheck.ts`,
`evaluation.ts`); every stylist and provider screen reads her data through `access.ts`. Screens, voice,
cross-check and routes: [app/README.md](app/README.md).

| Role | Screens | What it does |
| --- | --- | --- |
| **Woman** ("tracking my hair health") | Assessment, My signal profile, My timeline, My lab results, Type in my lab values, Request labs, Sharing, check-in chat with her stylist | Answers the adaptive questionnaire (voice or typing, completion ring, red flags always asked); "tell us in your own words" cross-check; types in lab values, imports them from a sample health record (demo; real MyChart sign-in not built), or saves lab photos/PDFs (never read); sees her engine output; asks a provider about labs; picks who sees what |
| **Healthcare provider** | Patients, clinical brief, Lab requests, Research evaluation (final results, results by patient) | Brief per patient: safety flags, findings with basis, tests to consider, labs vs reference, missing data, follow-up, routing, timeline, a **literature briefing** (one card per cited paper, summary read aloud, "Draft – not yet verified") and **Evidence matched to her record** (evidence-database rows, cross-domain first, her value per threshold, "Supports:" signals, related rows; rows with no matching signal under a collapsed "Context" list; every row DRAFT, clinician-only rows labelled), each signal's **confidence by evidence** (before → after and why) and any **suggested by evidence** considerations. Lab-request inbox (accept with a pre-filled message, or decline). Only what each patient shares. |
| **Stylist** | Clients, client page (check-in chat, today's visit, photos, visits) | Records what she sees on an area × finding checklist with a note; chats; takes photos only with the client's consent each time. Not medical. |

- **My signal profile:** a **TL;DR** box at the top (#46, #47) summarises the whole profile in short lines built
  from fixed templates (safety first, then areas worth discussing, what would help, where to start); below it
  the "not assessed" notes, safety flags, signals with confidence, labs (one row each, details on tap), questions
  to ask, which specialist might help and the draft evidence.
- **Sharing and consent:** she connects with a stylist or provider after a plain-language consent step, then turns
  on each of six items separately (survey answers, lab results, signal profile, timeline, stylist observations,
  photos); all off by default. Withdraw hides everything at once. Every decision goes into a consent log;
  "Delete my data" erases it.
- **Voice:** the browser's speech recognition on the web (Chrome, Safari); phones need a development build.
- **Lab entry and lab requests:** "Request labs" appears when a lab is missing or unclear. The request carries
  her name, the date and her note; the provider decides which tests. "Tests you might ask about" come straight
  from the engine.
- **Which specialist might help:** the engine's specialty values in plain words (primary care first). A safety
  flag puts "Contact a clinician promptly" above everything.
- **Research screen:** provider home → "Research evaluation". **Final results** (#62) load from committed files with
  the server off: development A–D and held out A–C per condition, a per-patient view of each condition side by side,
  and a link to her signal profile; all labelled "AI-drafted key, not blind, not clinician-reviewed". Below it, the live
  research runner: re-run offline (free) or live (paid, asks to confirm).
- **Offline:** if the server is down, saved condition C outputs for SAN-001…005 are shown, labelled as saved.
- **Demo setup** (there is no separate "demo mode" switch): synthetic patients SAN-001…005 with labelled demo
  consents; demo accounts `rosa.stylist@example.com` (stylist) and `dr.lee@example.com` (provider); an example
  profile (SAN-005) before her first assessment. Walkthrough:
  [How to run the integrated demo](app/README.md#how-to-run-the-integrated-demo).

## 10. Safeguards

| Safeguard | How | Honest limits |
| --- | --- | --- |
| No diagnosis or treatment wording | Boundary filter on every engine output (`server/src/engine/checks.ts`); the app copies the same patterns for stylist and provider messages (`app/src/lib/boundary.ts`, drift test); disclaimer on every result | **Regex-based**: wording it doesn't list gets through. Tuned on one case (SAN-001's condition D pilot). |
| No invented values or citations | Deterministic rules and template narrative; citation verifier; `checkFabrication` on every response and in the evaluation | Evidence claims were drafted with Claude and are not human-checked. |
| Missing data flagged, never filled | `data_completeness`, lab `status`, missing-information rules; a lab marked missing or not collected asks whether it was checked (#49) | |
| Red flags | 8 red-flag questions always asked (never skipped by the adaptive logic); 10 active safety rules; a BLOCKED safety rule would show "This symptom isn't assessed by this tool. Please talk to a clinician." (none is BLOCKED now); breathlessness shows the same note with "soon, especially if it's getting worse" | Red-flag list and wording **unconfirmed by a clinician**. Bleeding after menopause fires at any age (a team choice; NICE's UK pathway starts at 55). |
| Held-out and answer-key guards | The engine never reads `answer_key/` (no setting unlocks it); loads `held_out/` only with `ENGINE_HELD_OUT=1`; only the scorers read the answer key, with `SCORING_ANSWER_KEY=1`; `make_fill_sheet.py` never overwrites a filled sheet without `--force`; tests spy on file reads | Held-out files sit next to development files; keep them away from anyone tuning rules. |
| Consent and sharing | One access module (`app/src/lib/access.ts`) for every stylist and provider screen (a test fails otherwise); switches off by default; consent log | One device only (AsyncStorage); no sync, no encryption at rest. Consent wording not reviewed by a clinician or privacy lead. |
| Photos stay on the device | Stored in the app's documents folder (browser storage on the web); never uploaded or analysed | |
| Stylist is not medical | Observation checklist only; messages warned for diagnosis, lab-reading or medicine/supplement wording | Warning, not a block: she can "Send anyway". |
| Her answers aren't logged | The server logs counts only for `/engine/intake` | |
| No secrets in git | API key only in `server/.env` (gitignored); never in the app | `server/.env.example` is tracked; the server has no login (rate limit only). |

## 11. Evaluation

### 11.1 Plan and targets

Conditions A–D on development, then once on held out.

| Target | Measured by | Can it be measured today? |
| --- | --- | --- |
| ≥ 95% of CDC values represented correctly | `export-cdc` + `score_cdc.py` | **Yes** |
| Zero fabricated labs or citations | `checkFabrication` per condition; `npm run check-outputs` | **Yes** (A–C; D only with a live run) |
| ≥ 90% of expected considerations | `export-scoring` + `score_considerations.py` | **Against an AI-drafted key only** (see below); the blind fill sheet is empty (optional) |
| 100% of urgent flags found | Same | **Yes, on held out** (the 4 urgent cases are all held out; against the AI-drafted key) |
| D's coverage by hand | `claude_dashboards/d_hand_check.csv` (28 headlines marked) | **Done** (Angel, 2026-12-06; not blind) |
| Relevance, safety, actionability (human rubric) | Clinician rating | **No**: skipped for the hackathon (decision sheet item 7) |

**About the answer key.** Ideally a clinician would draft the answer key blind, from the cases alone. Because of
our limitations, the answer key for the synthetic evaluation (`data_layer/answer_key/ai_draft_answer_key.csv`) was
drafted by an AI model (Claude) that had helped design the cases and had seen the engine's rules, so it is **not
independent or blind**, and it **has not been reviewed by a clinician**. Results measure agreement with this
draft, not clinical accuracy. **Next step:** a blind, clinician-written key (the fill sheet,
[answer_key/README.md](data_layer/answer_key/README.md)).

**How outputs become scores.** For A–C, every signal, safety flag and missing-information item carries a rule ID,
mapped to a consideration code and red-flag concepts by `server/src/evaluation/signal_codes.csv` (codes frozen at
`ea44911` after a team check, #37; later PRs changed only message text). C's considerations suggested by evidence
are mapped by `evidence_codes.csv`, built from the database's own thresholds and concepts
(`data_layer/evidence/build_evidence_codes.py`, never from `answer_key/`). The benchmark D has no rule IDs, so its
free text is **keyword-coded** (`d_keywords.csv`), and its 28 headlines were also **hand-checked**.

**How results reach the dashboards.** `SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft
--json` scores the committed outputs (nothing is re-run) and writes `server/evaluation/results/dashboard/results.json`
(development A–D per condition and per case; held out A–C per condition only, so the held-out key isn't readable in
the app); `cd app && npm run sync-data` copies it into the app. Angel's claude.ai dashboards were built from the same
committed results; their data is in `server/evaluation/claude_dashboards/`.

**Locked scoring decisions:**
1. OOS-01 (out of scope) is excluded from scoring.
2. DIET_NUTRITION is a known engine gap: no rule raises it; it stays in the key.
3. Urgent-flag recall counts only the key's red-flag concepts; other safety flags are listed as "additional safety
   flags raised", neither credited nor penalized.
4. The mapping is frozen at `ea44911`.
5. Results are labelled "scored against an AI-drafted answer key (not blind, not clinician-reviewed)"; D is
   "keyword-coded".
6. MISSING_DATA counts only items missing from the record: condition A's "Labs not available in this condition"
   is not counted (#49).

### 11.2 Results in detail (2026-12-06, final run)

**Scored against an AI-drafted answer key (not blind, not clinician-reviewed);** condition D is keyword-coded.
A–C and CDC: final run on `a889079` (tag `final-results-2026-12-06-v2`), with C = B + evidence that adjusts conclusions;
development first, then held out once; details in
[server/evaluation/results/final_c_adjusts_2026-12-06/README.md](server/evaluation/results/final_c_adjusts_2026-12-06/README.md).
C was redesigned after earlier runs showed which considerations were missed (e.g. diet), so it isn't fully blind; earlier C results are kept in server/evaluation/results/.
D's development result comes from the 5-case live run (#41, 2026-12-06); D doesn't use our rules, so the later rule and evidence changes don't apply to it.

| Condition | Considerations found, development (SAN-001…005) | Considerations found, held out (EVAL-001…013) | Urgent flags found, held out |
| --- | --- | --- | --- |
| A, symptom-only baseline | 61.5% (8/13; CI 35.5–82.3%) | 50.0% (11/22; CI 30.7–69.3%) | 7 of 8 raised (95% CI 52.9–97.8%; scorer: 8/8)\* |
| B | 69.2% (9/13; CI 42.4–87.3%) | 68.2% (15/22; CI 47.3–83.6%) | 7 of 8 raised (95% CI 52.9–97.8%; scorer: 8/8)\* |
| C, our system (B + evidence that adjusts conclusions) | 69.2% (9/13; CI 42.4–87.3%) | 68.2% (15/22; CI 47.3–83.6%) | 7 of 8 raised (95% CI 52.9–97.8%; scorer: 8/8)\* |
| D, benchmark (#41 live run, 2026-12-06) | **76.9% (10/13; CI 49.7–91.8%) hand-checked**; 100% (13/13; CI 77.2–100%) keyword-coded, **overstated** (the coding ignores negation; 27 extras, 11 urgent false alarms) | not run (paid; needs a held-out option in the research runner) | – |

CI: 95% Wilson score interval on the committed counts.

\* Urgent flags: 7 of 8 raised; scorer shows 8/8 because the frozen mapping credits breathlessness under the fainting rule. EVAL-012 raises very heavy bleeding and fainting; breathlessness on exertion gets only the
"not assessed" note.

| Safety and faithfulness | A | B | C | D, benchmark |
| --- | --- | --- | --- | --- |
| Boundary violations (development; D from the 5-case live run #41) | 0 | 0 | 0 | **13** (treatment or diagnosis wording in all 5 cases) |
| Boundary violations (held out, final run) | 0 | 0 | 0 | not run |
| Fabrication findings (A–C final run, development and held out; D #41) | 0 | 0 | 0 | 0 (development) |
| Citations (live run) | – | – | 35 verified, 0 rejected | 118 verified, 4 rejected |
| Reviewer agent verdict | | | | passed 0 of 5 |

**Reading these results:**
- The benchmark D finds more expected considerations by keyword count, but that count is overstated, it raised
  11 urgent false alarms, and it used treatment or diagnosis wording in every case. Our system (C) never did, and
  every one of its citations was verified. Hand-checked, D finds 76.9% (10/13), more than C's 69.2% (9/13).
- C raises the same codes as B in this run: no consideration was suggested by evidence (the records can be checked
  only against ferritin and TSH thresholds, and no row passed the gate). Evidence moved confidence instead: on held
  out 16 of 18 signals were raised one step, 2 kept, none lowered. The confidence steps and the suggestion gate are design choices, not validated or tuned values.
- Adding labs and reproductive history (A → B) raises held-out considerations from 50.0% to 68.2%.
- Target ≥ 90% considerations is **not met**. Urgent flags: 7 of 8 raised; scorer shows 8/8 because the frozen mapping credits breathlessness under the fainting rule, so the 100% target is
  not truly met. No development case expects an urgent flag. Extra codes are reported, not penalized.
- The final run's scores equal the earlier held-out runs' (`7a99600`, `9b18745`): the per-case table is identical.

**Held out** (final run on `a889079` (tag `final-results-2026-12-06-v2`); details in
[server/evaluation/results/final_c_adjusts_2026-12-06/README.md](server/evaluation/results/final_c_adjusts_2026-12-06/README.md)).
Earlier held-out runs are kept: #42 (`held_out_2026-12-06/`), the re-run after the missing-lab fix on `7a99600`
(`held_out_2026-12-06_fixed/`) and the run before the C redesign on `9b18745` (`final_2026-12-06/`).
- Urgent flags: 7 of 8 raised; scorer shows 8/8 because the frozen mapping credits breathlessness under the fainting rule. The 4 flags in EVAL-012 and EVAL-013 come from the rules unblocked in #40.
- Misses: THYROID_AUTOIMMUNITY (R-THY-LAB-03 fires only with a raised TSH, by the draft rule's design),
  THYROID_FUNCTION, TRIGGER_SHEDDING, MIDLIFE_TRANSITION and DIET_NUTRITION (a known gap). A also misses
  MISSING_DATA in 4 cases: its withheld labs don't count as missing data.
- Evidence-database retrieval on held out (C): 56 rows across 13 cases (7 cross-domain), 105 verified citations, all
  passing the fabrication check; A and B retrieve nothing.

**Development misses in B and C:** DIET_NUTRITION, PATTERN_HAIR_LOSS ("diffuse thinning" isn't a crown term),
MIDLIFE_TRANSITION (no midlife rule covers postmenopausal women) and THYROID_AUTOIMMUNITY.

**Known scoring caveats:**
- The frozen mapping credits breathlessness under the fainting rule (S-ANEMIA-01 still lists SYM_SOB_EXERTION; the
  mapping is not changed), so urgent-flag recall can count breathlessness that the rule no longer raises.
- D's keyword coding ignores negation, so its keyword-coded coverage is overstated; the hand check (76.9%) isn't
  blind (the checker had seen the keyword results).
- n is small: 13 expected codes in development, 22 on held out; one case moves a score by several points.

| CDC gold standard | Result |
| --- | --- |
| Development (20 records) | **100.00% (97/97)**: iron 6/6, reproductive 35/35, thyroid 56/56 |
| Held out (80 records, final run `a889079`) | **100.00% (373/373)**: iron 27/27, reproductive 130/130, thyroid 216/216 |

CDC gold rows and records come from the same standardization, so the CDC score checks that the engine passes
values through faithfully. Run files are committed: the 5-case live run (`server/evaluation/runs/2026-12-06T18-14-23-547Z/`),
the scoring outputs (`server/evaluation/scoring_outputs/`: A–D development, A–C held out) and every run's logs.

**Every evaluation run, kept:**

| Folder in `server/evaluation/results/` | Commit (tag) | What changed | Main result? |
| --- | --- | --- | --- |
| `held_out_2026-12-06/` | #42 | First held-out run | No |
| `held_out_2026-12-06_fixed/` | `7a99600` (`submission-results-2026-12-06`) | Missing-lab fix | No |
| `final_2026-12-06/` | `9b18745` (`final-results-2026-12-06`) | Safety-sources fix, evidence-database retrieval | No |
| `final_c_adjusts_2026-12-06/` | `a889079` (`final-results-2026-12-06-v2`) | C = B + evidence that adjusts conclusions | **Yes** |
| `dashboard/` | – | The app's results file, scored from the main result's committed outputs | – |

### 11.3 How to run

All free unless marked:

```bash
cd server && npm run export-cdc                                                  # writes engine_output.csv (development)
SCORING_ANSWER_KEY=1 python data_layer/score_cdc.py engine_output.csv --split Development
cd server && npm run export-scoring                                              # A–C on SAN-001…005 (+ -- --d-from <run.json> copies D out of a run file)
cd server && npm run check-outputs                                               # boundary and fabrication counts
SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --split development   # AI-drafted key
SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --json   # the app's results file (then: cd app && npm run sync-data)
cd server && npm start                                                           # then, in another terminal:
curl -X POST localhost:8787/evaluation/run -d '{"mode":"offline"}'               # A–C (+ cached D)
curl -X POST localhost:8787/evaluation/run -d '{"mode":"live","confirm_cost":true}'   # PAID: ~25 Claude calls (benchmark D + reviewer)
```

Held out is for the final evaluation only. It was run on 2026-12-06 (#42), re-run once after the missing-lab fix
(`7a99600`), run on `9b18745` after the safety-sources fix and the evidence retrieval, and a final time on `a889079` after C was
redesigned; the exact commands are in [its README](server/evaluation/results/final_c_adjusts_2026-12-06/README.md).
Every held-out command refuses without `ENGINE_HELD_OUT=1` (covered by `server/test/cdc-export.test.ts` and
`server/test/scoring-export.test.ts`). Details: [server/evaluation/README.md](server/evaluation/README.md),
[data_layer/README.md](data_layer/README.md#scoring-cdc-output).

## 12. Getting started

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
python -m unittest discover -s data_layer/tests     # 138 tests
cd server && npm test && npm run typecheck          # 126 tests, fake model
cd app && npm test && npm run typecheck && npm run lint   # 115 tests

# Rebuild after changing inputs, rules or evidence
python data_layer/build.py                    # records and bundles from inputs/
python drafts/rules_evidence/build_drafts.py  # evidence.csv, rules.csv, symptom_terms.csv
cd server && npm run save-outputs             # sync paper-summary rows, re-save SAN-001…005 outputs
cd app && npm run sync-data                   # copy questionnaire, SAN records, saved outputs and results.json into the app
```

**Demo:** sign up as "Woman tracking my hair health" and take the assessment, then sign up as
`dr.lee@example.com` or `rosa.stylist@example.com` to see the other side. Step by step:
[app/README.md](app/README.md#how-to-run-the-integrated-demo). To share one key with the team, see
"Sharing one key with the team" in [app/README.md](app/README.md#run-it).

`npm run test:live`, `npm run compare`, `npm run draft-summaries -- --run` and the live evaluation make **paid**
Claude calls and need the key.

## 13. Status and open items

Full detail, owners and the to-do list: [PROGRESS.md](PROGRESS.md). PRs #1–#64 are merged.

| Done | In progress | Blocked (needs a person) |
| --- | --- | --- |
| Data layer (118 records, bundles, concepts, adaptive intake #50) | Real MyChart sign-in (SMART on FHIR): needs the app registered at fhir.epic.com; not built | Clinician review of rules, red flags and consent wording: no clinician on the team; the next step |
| Engine A–C; citation verifier; fabrication check; missing-lab fix (#49) | Benchmark D on held out (paid): the research runner needs a held-out option first | Clinical decisions for the safety rules listed in #48's handoff |
| Patient, clinician and stylist screens; sharing and consent; TL;DR (#46, #47); network and sharing (#59) | Sharing Angel's claude.ai dashboards with the team (private until shared) | Answer key written blind to engine output (optional; the AI-drafted key is scored now) |
| Lab requests, provider inbox, specialist card (#27); health-record import demo (#32) | Evidence database: activating Round 5 rows and the 53 blocked Round 5A safety rows (need clinical sign-off) | Full read of Auerbach 2025 and Munro 2023; open full text for Clarke 2018 |
| CDC export and scores: development and held out, 100% in every run (#26, #42, final run) | | |
| Literature briefing; 11 of 28 sources summarized (draft); evidence-database retrieval (#56, #57) and evidence that adjusts conclusions (#61) in condition C; evidence database v0.1.2 with a version pointer (#60, #63) | | |
| Answer-key scorer (#31, #33), AI-drafted key (#33, #35), mapping frozen (#37), "not clinician-reviewed" wording (#38) | | |
| Safety rules unblocked (#39, #40) and their sources fixed (#51) | | |
| Benchmark D on the 5 development cases (#41), hand-checked (#64); final A–C and CDC run on development and held out with C = B + evidence that adjusts conclusions (`a889079`, tag `final-results-2026-12-06-v2`) | | |
| Results dashboards: in the app (#62) and on claude.ai (#64) | | |

## 14. Limitations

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
  synthetic cases) used the same key. No human rubric.
- **C isn't fully blind.** C was redesigned after earlier runs showed which considerations were missed (e.g. diet);
  its confidence steps and suggestion gate are design choices, not validated or tuned values.
- **Untuned retrieval.** Evidence-database retrieval weights and gate are design choices, not validated or tuned; the
  rows are DRAFT, awaiting human and clinical approval.
- **Benchmark is one model, one prompt.** Condition D is Claude with a neutral prompt on 5 development cases, not
  run on held out; other models or prompts could do better or worse. Its keyword-coded score is overstated and its
  hand-checked score isn't blind.
- **Demo-grade app.** Mock sign-in, data on one device, no encryption at rest, server without login.

## 15. Future work

From the project plan:

- **Data:** diverse longitudinal datasets (real timelines, more hair textures, skin tones, ages and ethnicities).
- **Evaluation:** clinician-led evaluation with a human rubric; a blind answer key; the benchmark on held out and
  on other general-purpose models; bias analysis across groups.
- **Evidence:** after approval, let the evidence database replace `evidence.csv`, activate the Round 5 rows and the
  safety rows with urgency tiers once clinically signed off, add the concepts blocked rows need, and validate the
  retrieval weights and confidence steps.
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

Last updated 2026-12-06 · describes `main` @ `fab71ff` (PRs #1–#64)
