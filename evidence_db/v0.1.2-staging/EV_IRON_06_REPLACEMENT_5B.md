# EV-IRON-06 replacement (Round 5B)

**Recommendation: keep the ID EV-IRON-06 and replace its claim (version 1 to version 2). Do not remove it.** The replacement is staged in `tables_delta/claims_revise.csv` and awaits human and clinical approval.

## Qualified claim (v2)
Vegetarian and vegan dietary patterns may be associated with lower serum ferritin (reduced iron stores) in adult women, particularly those who menstruate.

**Patient text:** Your dietary pattern may be relevant to your iron stores, especially if you menstruate. Iron status also depends on dietary composition, iron absorption, supplementation, and blood loss. A vegetarian or vegan diet alone does not mean you have iron deficiency or anemia.

## Verified sources
| Role | Source | Key finding | Access |
|---|---|---|---|
| Primary (display) | Slywitch 2021, Nutrients, PMID 34578841, PMC8468774 (PUB-0277) | Menstruating women with normal BMI and low hs-CRP: ferritin <30 in 51.46% (159/309) of vegetarians vs 31.85% (50/157) of omnivores, p<0.0001. No significant gap in non-menstruating women (p=0.1062) or men. | Full text; Table 4 checked by Claude in PMC |
| Supporting | Haider 2018, Crit Rev Food Sci Nutr, PMID 27880062 (PUB-0124) | Meta-analysis: premenopausal women MD -17.70 ug/L (-29.80 to -5.60); all women -13.50 ug/L | Abstract only (paywalled) |
| Supporting (guideline) | ASH 2026, Blood Adv, PMID 42747316 (PUB-0001) | Table 1 lists "Restricted diet (including vegan or vegetarian)" under low iron intake | Full text; Table 1 checked by Claude in PMC |

Crossref shows no retractions for any of the 14 Round 5B DOIs. Raj 2025 (AND) has a published erratum.

## What changed from v1
- The scope is narrowed to women and to ferritin and iron stores. v1's headline figure (-29.7 ug/L in all adults) pooled men, whose gap was -61.9; it is now an excluded value.
- No diagnostic ferritin cut-off is built into the claim (DISC-05).
- The claim never refers to iron-deficiency anaemia (DISC-06) or hair loss (DISC-10). None of the 15 studies measured hair.

## Engine boundaries
- Supported: diet works as a qualitative context flag plus qualified education, read together with menstrual history, blood donation, inflammation, supplements and lab ferritin/Hb.
- Not supported: diagnosing iron deficiency from diet, numerical risk weights, supplement advice, escalation, or diet-to-hair-loss messaging.

## Needs a human decision
- **DISC-08:** Confirm the app's diet question separates vegetarian and vegan from flexitarian. Otherwise the flag will produce false positives.
- **DISC-09:** Audit any rule that cites EV-IRON-06 so it only records context.
- **DISC-02:** Obtain the Haider full text if I2 and risk of bias are needed for grading.

## Related staged claims
EV-IRON-47 to EV-IRON-60 hold the supporting and qualifying 5B findings: confounders, the distinction between iron deficiency and IDA, and vegan vs lacto-ovo. CLM-13 and CLM-14 could not be verified and were not converted. CLM-17 and CLM-18 were contradicted and are recorded as unsupported conclusions.
