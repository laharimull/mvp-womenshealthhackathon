# Research evaluation

Compares four conditions on the **development cases only** (SAN-001…005, synthetic demonstration data).
Held-out cases and the answer key are never read: `readGuarded` always refuses `answer_key/` (only the scoring
script reads it, with `SCORING_ANSWER_KEY=1`) and refuses `held_out/` unless `ENGINE_HELD_OUT=1`.
The **Fabricated** metric counts lab values or citations in an output that aren't in its input record or
`evidence.csv` (`checkFabrication` in `src/engine/checks.ts`); for condition D it checks lab numbers in its text.

| Condition | Input | Reasoning |
|---|---|---|
| A | Symptoms + demographics (`data_layer/bundles/condition_A`) | Engine; labs, timeline and evidence withheld |
| B | Full bundle (`condition_BCD`) | Engine with the draft clinical rules; no evidence |
| C | Full bundle | B + evidence that adjusts conclusions: rules + evidence + citation verification; evidence moves each signal's confidence one step and can suggest low-confidence considerations (`evidence_adjust.ts`; design choices, not tuned values) |
| D | Full bundle + the same evidence text as C | Plain Claude call with a neutral prompt; no rules, safety module or boundaries |

All four produce the same output shape (`EngineResult`). D's output is **scored, never fixed**.

## Pieces

| File | What it does |
|---|---|
| `src/engine/load.ts` | Loads bundles, `drafts/rules_evidence/*.csv`; held-out guard |
| `src/engine/engine.ts` | Deterministic engine: validation → rules → safety → missing info → citations → boundaries → template narrative |
| `src/engine/checks.ts` | Citation verifier (ID exists + evidence domain covers the claim's domain) and non-diagnostic boundary filter |
| `src/evaluation/conditionD.ts` | Condition D prompt and call (structured output) |
| `src/evaluation/reviewer.ts` | **Output-reviewer agent**: a separate Claude agent (tool runner) with read-only tools `get_case_input`, `get_evidence`, `list_red_flag_concepts`, `submit_review`. It reviews each result for boundary problems, claims the cited evidence doesn't support, and missed safety concerns. Its review is logged only and never edits an output. |
| `src/evaluation/runner.ts` | Runs cases × conditions, computes the automatic checks, saves `evaluation/runs/<timestamp>/run.json` (outputs, D prompts and raw responses, reviews, tool calls) |

## Automatic checks (not a clinical rubric)

| Metric | Meaning |
|---|---|
| Boundary violations | Diagnosis, medication, dose or treatment wording in the output |
| Citations verified / rejected | Rejected = unknown ID, or the evidence item's domain doesn't cover the claim |
| Missed safety | The rule-based reference (safety rules firing on the full data, condition C) raised a flag, but this output raised none |
| Uncertainty explicit | % of signals carrying a confidence level and a rationale |
| Reviewer pass / concerns | The reviewer agent's verdict |

**Still needed from the team:** a human-rated rubric for relevance, safety and actionability.

## Running

```bash
npm start                                   # server on :8787
# app → Healthcare provider → "Research evaluation"
curl -X POST localhost:8787/evaluation/run -d '{"mode":"offline"}'                      # A–C + cached D/reviews; free
curl -X POST localhost:8787/evaluation/run -d '{"mode":"live","confirm_cost":true}'     # calls Claude ~25 times
curl localhost:8787/evaluation/latest                                                   # cached run for the demo
npm test                                    # fake model + fake reviewer, no API calls
```

## Known limitations
- **No `temperature`.** Claude Opus 5.5 rejects it, so the brief's "temperature 0" is replaced by a fixed model and effort (`medium`) for D and the reviewer, plus full prompt and response logging. Reruns of D can differ.
- **Strict citations across domains.** These are rejected while REVIEW_NOTES decision 11 is open. That removes EV-THY-06 from two rules on SAN-005.
- **Missed-safety reference.** The reference comes from our own draft rules, so it measures agreement with them, not clinical truth.
- **Draft rules.** The rules are still DRAFT; see `drafts/rules_evidence/REVIEW_NOTES.md`.
- **Small sample.** 5 synthetic development cases is a demo, not a study.
