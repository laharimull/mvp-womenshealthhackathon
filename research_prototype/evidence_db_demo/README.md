# Evidence DB demo for condition C (RESEARCH PROTOTYPE, SYNTHETIC DATA, NOT CLINICALLY APPROVED)

An **offline demonstration** that condition C can read the structured evidence DB (`evidence_db/v0.1.1` plus the
`evidence_db/v0.1.2-staging` delta) and pick evidence using her whole record. Synthetic cases only. It is **not** a
patient report, not a clinical validation, and not wired into the app or the server.

**Nothing shared is changed.** The engine (`server/src/engine/`), `rules.csv`, `evidence.csv`, the citation check for
rules and safety flags, and every safety rule are untouched; the demo only imports and calls them.

## Run

```bash
node research_prototype/evidence_db_demo/run.ts            # writes results/demo_output.json and results/DEMO_REPORT.md
node --test research_prototype/evidence_db_demo/demo.test.ts
```

The demo uses only rows ticked `x` in `allowlist.csv` (evidence-team review, **not clinical approval**). Safety rows
(red flags, EV-SAFE-*) and rows with treatment content are refused even if ticked. The tests use
`test_fixtures/allowlist_all_candidates_TEST_ONLY.csv` (every candidate ticked) to check the mechanics only; that
file is never used for demo output.

## What it does (`match.ts`)

For each allowlisted row and each case:
1. **Labs the claim is about** must be present, finite, non-negative and in a convertible unit (ferritin ng/mL = ug/L,
   Hb g/dL x 10 = g/L, ...). Missing, unit-unclear or implausible labs give `insufficient_data`, never "normal".
2. **Thresholds stored with the claim** (`claim_thresholds`) are checked against her value. None are invented.
   Population limits stated with a threshold are checked too: "no inflammation" (CRP), "only with inflammation",
   "without thyroid disease".
3. **Context**: hair pattern, symptoms, life stage, diet, history (medication, supplements, family history),
   reproductive answers and duration, derived from her record with the data layer's concept terms
   (`concepts.csv` + proposed additions). "No known anemia" is a negation, not a match.
4. **Longitudinal change**: lab series in her timeline are shown with the finding (e.g. ferritin fell 44 to 27).
5. **Cross-domain (explanatory output only)**: allowed when the claim's own `domains_linked` names the domains and
   she has data in each one. The engine's citation check for rules and safety flags is unchanged.

Each finding shows: tier (established guidance / research association / emerging), the claim word for word, why it
may apply to her (her values and inputs), the key limitation, related or contradicting evidence, citation and link,
and the review badge. Findings are ranked: her own lab values first, then cross-domain, then study design.

## Cases

`cases/DEMO-01..09` (functional demonstration cases, not clinical validation cases) plus the 5 development cases
SAN-001..005: low ferritin with normal Hb; menstrual history and iron; vegetarian diet and iron; thyroid markers and
hair; midlife transition and iron; postmenopause with iron and thyroid context; missing labs; incompatible data
(unclear unit, implausible value); negative control.
