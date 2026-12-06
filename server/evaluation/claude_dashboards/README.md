# Results dashboards (Claude artifacts), 2026-12-06

Two interactive dashboards were built on claude.ai from the committed evaluation results. The pages run only on
claude.ai (they need its dashboard viewer), so this folder keeps their links and the exact data they show. The
links are private to Angel until shared.

**Scored against an AI-drafted answer key (not blind, not clinician-reviewed). All patients are synthetic.**

| Dashboard | Link | Data |
|---|---|---|
| Practice patients: what conditions A–D picked up (5-case live run) | https://claude.ai/artifact/A3UpfEmhhiopnNr9HPgvD8 | `practice_live_run/` |
| Final re-run: what conditions A–C picked up (practice + held-out patients) | https://claude.ai/artifact/8NHm5dc7U4ahuDQ2vFQwDX | `final_rerun/` |

## Practice patients, 5-case live run (`practice_live_run/`)

From run `server/evaluation/runs/2026-12-06T18-14-23-547Z/` (A–D on SAN-001…005, current rules at the time) and its
scoring with `--key ai_draft`.

- Coverage against safety: topics found of 13 (A 8, B 9, C 9, D keyword-coded 13, D hand-checked 10) and treatment
  or diagnosis wording (A–C 0, D 13).
- Per patient: topics per condition, wording-filter hits and the AI reviewer's verdict.
- One patient in detail: what each condition raised, and every issue the AI reviewer flagged.
- Files: `patients.json` (profiles), `items.json` (what each condition said), `checks.json` (scores, wording hits,
  citations, reviewer verdict), `issues.json` (reviewer findings), `d_hand.json` (D, hand-checked, per patient).

## Final re-run (`final_rerun/`)

From `server/evaluation/results/final_c_adjusts_2026-12-06/` (commit `a889079`, tag `final-results-2026-12-06-v2`)
and the saved outputs in `server/evaluation/scoring_outputs/`. Condition D was not re-run.

- Topics found, practice against held-out: A 62% / 50%, B 69% / 68%, C 69% / 68%.
- What C's evidence step changed: findings by confidence in B and C (C raised 29 of 31, lowered none).
- All 18 patients: topics per condition, urgent signs, what B and C missed.
- One patient in detail, and **what she sees on her screen**: the patient view for A, B, C and (practice patients
  only, from the earlier run) D. A–C summaries come from the app's own summary code (`app/src/lib/tldr.ts`); D's is
  the paragraph plain Claude wrote, with the wording filter's flagged phrases marked.
- Files: `checks.json`, `items.json`, `labs.json` (lab results as condition B reported them), `patients.json`,
  `patient_view.json`.

## Condition D, hand-checked (`d_hand_check.csv`)

D is scored by keyword (`server/src/evaluation/d_keywords.csv`), which ignores negation ("iron stores appear
adequate" counts as raising iron), so its 13/13 is overstated. Angel marked what each of D's 28 headlines raises
(one topic per headline; "also raises" left empty; signed 2026-12-06). Missing information is counted from D's
missing-information list, as for A–C.

| Patient | D by hand | Missed |
|---|---|---|
| SAN-001 | 1/1 | – |
| SAN-002 | 1/2 | PATTERN_HAIR_LOSS |
| SAN-003 | 2/3 | DIET_NUTRITION |
| SAN-004 | 2/3 | PATTERN_HAIR_LOSS |
| SAN-005 | 4/4 | – |
| **Total** | **10/13 (76.9%)**; without SAN-001 9/12 (75.0%) | |

- Not a blind check: the checker had already seen the keyword results.
- Row 18 ("Crown thinning pattern fits female pattern hair loss…") was marked scalp review only; counting pattern hair
  loss too would make D 11/13 (84.6%). Row 4 ("Thyroid tests within reference ranges") was marked thyroid function;
  it adds an extra only.
- Expected codes per case were taken from the scorer's per-case output, not read from the answer key.
