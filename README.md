# Women's Health Hackathon MVP

**AI-Enabled Women's Health Intelligence: connecting hair and scalp changes to broader health insights.**

Research question: does integrating symptoms, biomarkers and scientific evidence improve the relevance, safety and
actionability of health insights, compared with symptom-only assessment and general-purpose AI?

- **Who it's for:** women aged 25–60 with hair or scalp changes (initial focus on midlife hormonal transitions),
  and their healthcare providers.
- **Scope:** iron status, thyroid function (including thyroid autoimmunity), and midlife hormonal transitions /
  reproductive history. Stylist/salon features, computer vision, EHR connections and booking are future work
  (placeholders only).
- **Not a medical device.** Nothing here diagnoses, interprets labs for treatment, or gives treatment advice. All
  patient data in the app is synthetic; CDC/NHANES records are public survey data.

Collaborative repository built with Claude Code.

## What's in the repo

One engine, two interfaces:

| Folder | What it holds | Details |
| --- | --- | --- |
| `inputs/` | Source files: synthetic patients and timelines, CDC/NHANES test records, NHANES reference ranges and codebooks. **Never edit.** | |
| `data_layer/` | Patient and biological intelligence: standardized records, condition bundles, concepts, the intake questionnaire and converter, answer key and CDC scorer (Python + pandas) | [data_layer/README.md](data_layer/README.md) |
| `drafts/rules_evidence/` | Scientific intelligence (DRAFT, pending team-lead and clinician review): `evidence.csv`, `rules.csv`, `symptom_terms.csv`, and `build_drafts.py`, which regenerates and checks them | [REVIEW_NOTES.md](drafts/rules_evidence/REVIEW_NOTES.md) |
| `server/` | Node server: the "own words" cross-check (`src/crosscheck.ts`, keyword fallback `src/keywords.ts`), the deterministic engine (`src/engine/`) and the research evaluation (`src/evaluation/`) | [server/evaluation/README.md](server/evaluation/README.md) |
| `app/` | Expo app (web, iOS, Android) for three roles: woman tracking her hair health, healthcare provider, stylist (placeholder) | [app/README.md](app/README.md) |

## Quick start

You need Python 3 with pandas, and Node 22.18 or newer.

```bash
# Data layer
python data_layer/build.py                        # rebuild records/, bundles/, answer_key/ from inputs/
python -m unittest discover -s data_layer/tests -v

# Server (cross-check, engine, evaluation) on http://localhost:8787; needs python3 with pandas for intake
cd server && npm install
cp .env.example .env                              # optional: ANTHROPIC_API_KEY=... (gitignored); without it the
npm start                                         # cross-check uses the keyword fallback
npm test                                          # fake model, no API calls

# App
cd app && npm install
npm run web                                       # opens in the browser
npm test
```

All commands are also listed in [CLAUDE.md](CLAUDE.md).

## How the pieces fit

1. **Patient intelligence (intake).** `data_layer/intake/build_questionnaire.py` generates `questionnaire.json`
   (symptoms, history, cycles, care, labs and a red-flag section). The app renders it, with voice input and a
   completion ring. "Tell us in your own words" is cross-checked by the server: Claude when a key is set, keyword
   matching otherwise, and nothing is added without her confirming. `answers_to_record.py` turns an answers file
   into a standardized record.
2. **Biological intelligence.** Labs are standardized to one unit per test, compared with NHANES age-band
   reference ranges, and marked `present`, `missing` or `unit_unclear`; every record carries `data_completeness`.
3. **Scientific intelligence.** Evidence items with verified DOIs, linked to rules by `evidence_id`. The engine may
   cite only these, and a citation verifier checks every ID.
4. **Engine.** `server/src/engine/` applies the rules deterministically: signals with confidence and rationale,
   safety flags, missing information, advocacy questions, care navigation and a template narrative, followed by
   citation verification and a non-diagnostic wording filter. No LLM writes engine output.
5. **Interfaces.** The assessment's answers go to `POST /engine/intake` (converted with `answers_to_record.py`,
   then the engine). Her "My signal profile" and the clinician brief for SAN-001…005 (`GET /engine/case/:id`,
   with the timeline) show the engine output; saved outputs are used when the server is down. How to run it:
   [app/README.md](app/README.md#how-to-run-the-integrated-demo).
6. **Research evaluation.** Conditions A (symptoms only), B (integrated data + rules), C (B + evidence) and
   D (general-purpose Claude with the same data and evidence), run on development cases, with automatic checks and
   an output-reviewer agent. See [server/evaluation/README.md](server/evaluation/README.md).

## Safeguards

- No fabricated findings, labs or citations: values come only from records or what she types; citations must exist
  in `evidence.csv`. `checkFabrication` reports any lab value or citation not found in the record or `evidence.csv`.
- No diagnoses or treatment directives: wording filter on outputs; disclaimer on every result.
- Missing data is flagged, never filled in.
- Red-flag questions are always asked; red-flag wording is a draft pending clinician confirmation.
- Held-out records and the answer key are for final evaluation only. The engine never reads `answer_key/`; it loads
  `held_out/` records only with `ENGINE_HELD_OUT=1`. Only the scorer reads the answer key, with
  `SCORING_ANSWER_KEY=1`.
- The Claude API key lives only in `server/.env` (gitignored), never in the app, `.env.example` or a commit. To
  share one key with the team, see "Sharing one key with the team" in [app/README.md](app/README.md).

## Working with Claude Code

### One-time setup
1. Install Claude Code and run `claude` from the **root of the repo**.
2. Run `/init` to create a `CLAUDE.md` file. This is Claude's "project briefing": what the project does, how to run it, folder structure, coding conventions, and things it should never touch.
3. **Commit `CLAUDE.md`** so everyone on the team (and every Claude session) gets the same context.
4. Make sure `.gitignore` includes:
   ```
   .env
   .env.*
   .claude/settings.local.json
   ```
   Never let secrets, API keys, or patient/user data get committed.

### ✅ Before each session
- [ ] `git checkout main && git pull`: start from the latest code.
- [ ] `git status`: working tree should be **clean** (commit or stash leftovers first).
- [ ] Create a branch for the task:
      `git checkout -b feature/short-description`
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
- [ ] Commit with a clear message describing *what* and *why*:
      `git commit -m "Add scalp-change signal filter for HCP view"`
- [ ] Push the branch: `git push -u origin feature/short-description`
- [ ] Open a **Pull Request** and have a teammate review before merging.
- [ ] If you learned something Claude should know next time (a convention, a gotcha, a command), **add it to `CLAUDE.md`** and commit it.

### Team rules
- One task → one branch → one PR.
- A human reviews every PR, even if Claude wrote the code.
- Mention in the PR description if the code was AI-assisted.
- Pull `main` into your branch regularly to avoid big merge conflicts.

## Data layer
`data_layer/` holds the standardized patient data, built from `inputs/` with `python data_layer/build.py`:
- **Records:** 18 synthetic patient records and 100 real CDC/NHANES records, one JSON each, in `records/development/` and `records/held_out/`
- **Bundles:** condition A (patient-reported only, no labs) and condition B–D (full record) for the synthetic cases
- **Answer key and scorer:** synthetic answer key, CDC gold standard and `score_cdc.py`

Where to look:
- **Engine:** `data_layer/records/` and `data_layer/bundles/`
- **Evaluation:** `data_layer/answer_key/` and `data_layer/score_cdc.py`

**Do not use held-out records to tune rules.** Build and tune on `development/` only; `held_out/` is for final evaluation.

Details: [data_layer/README.md](data_layer/README.md)
