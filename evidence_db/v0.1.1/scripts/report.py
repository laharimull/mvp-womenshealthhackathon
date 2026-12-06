import json, csv, collections, sys
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/evb/out'
s = json.load(open(OUT + '/_summary.json'))
C = {c['check_id']: c for c in s['checks']}
L = []; a = L.append
cnt = collections.Counter(c['result'] for c in s['checks'])
a('# Evidence database v0.1.1 (draft): validation report\n')
a('Built 2026-12-06. v0.1.1 applies targeted reviewer corrections to v0.1.0; only the entries listed under "Changes in v0.1.1" differ. Intended for internal MVP evaluation only, not validated clinical deployment.')
a('All evidence is awaiting human and clinical approval. Nothing in the team repository or the clinical rules was changed. All claims are AI-verified at most; none is human-approved or clinician-reviewed.\n')
a('## Summary\n')
a(f"- **Automated checks:** {cnt['PASS']} pass, {cnt['WARN']} warnings (reviewed by hand, see below), {cnt.get('FAIL',0)} fail.")
a(f"- **Inventory:** 123 AI-reviewed candidate claims ({s['inv']['Supported']} Supported, {s['inv']['Partially']} Partially supported, {s['inv']['Unable']} Unable to verify): R1 iron 20, R2 thyroid 37, R3 midlife 44 audited, R4 cross-domain 22. Also preserved: 83 unaudited R3 claims and the 28 legacy draft entries.")
a(f"- **Master database:** {s['n_claims']} evidence claims (175 curated atomic claims + 83 preserved unaudited R3 claims), {s['n_pubs']} canonical publications, {s['n_aliases']} publication aliases, {s['n_src']} original source rows kept verbatim, {s['n_issues']} review issues ({s['n_block']} block MVP use), {s['n_th']} structured thresholds, {s['n_rel']} claim relations, {s['n_exv']} excluded or flagged values.")
a(f"- **MVP export:** {s['n_mvp']} rows in the six agreed columns, in a separate file (99 patient-facing, 30 clinician-only, 32 depending on proposed concepts). `drafts/rules_evidence/evidence.csv` is untouched.")
a("- **Rules impact:** 16 of 33 evidence-citing rules cite at least one ID that is not exported; 6 of those would be left with no exported evidence (details below). Rules were not changed.\n")
a('## Changes in v0.1.1\n')
a('Compared field by field with v0.1.0. Nothing else changed: no claim, publication, source link or derivation was added or removed.\n')
for x in ['EV-IRON-14 (v2) and EV-IRON-04 (v3): ASH 2026 Rec 5 population corrected to adults with anaemia of inflammation (was "adults with inflammatory conditions"). LAB_HB added to their concepts. The correction was given by the reviewer; the R1 verified text had summarised the population as "adults with inflammation".',
          'Thresholds TH-003 (ferritin <100 ng/mL) and TH-004 (TSAT <20%): applies_when limited to adults with anaemia of inflammation.',
          'Proposed concept LAB_TSAT: relevance text, note and clinician-review prompt updated to the same population.',
          'New files in mvp/: evidence_mvp_patient.csv (99 rows), evidence_mvp_clinician_only.csv (30 rows), evidence_mvp_manifest.csv (129 rows). evidence_mvp.csv keeps all 129 rows.',
          'change_log: v0.1.0 rows kept unchanged; six rows appended (CHG-0279 to CHG-0284).']:
    a('- ' + x)
man = s['manifest']
dep = [m for m in man if m['depends_on_proposed_concepts'] == 'yes']
a(f"\n## Exported entries that depend on proposed concepts ({len(dep)})\n")
a('These need the data layer to add the proposed concepts before they can fire. activation_status = blocked_until_data_layer_adds_concepts in the manifest.\n')
a('| evidence_id | Proposed concepts | Audience |')
a('|---|---|---|')
for m in dep:
    a(f"| {m['evidence_id']} | {m['proposed_concept_ids'].replace(';', ', ')} | {m['output_scope']} |")
a('')
a('## Inventory by round\n')
a('| Round | Original claims | Audited | Preserved, unaudited | Evidence claims drawing on it |')
a('|---|---|---|---|---|')
br = s['by_round']
a(f"| R1 iron | 20 | {br.get('R1|audited',0)} | 0 | 40 |")
a(f"| R2 thyroid | 37 | {br.get('R2|audited',0)} | 0 | 36 |")
a(f"| R3 midlife | 127 | {br.get('R3|audited',0)} | {br.get('R3|preserved_unverified',0)} | 135 (52 curated + 83 kept as EV-MID-54 onward, research_only) |")
a(f"| R4 cross-domain | 22 | {br.get('R4|audited',0)} | 0 | 25 |")
a(f"| Legacy draft | 28 | 0 | 28 | 28 (all IDs kept) |\n")
a('Every original claim maps to at least one evidence claim or is recorded as metadata (check T08). Metadata rows (relevance-only notes, duplicates) are kept in claim_derivation but are not counted as independent evidence.\n')
a('## MVP export composition\n')
a('By domain: ' + ', '.join(f"{k} {v}" for k, v in sorted(s['mvp_by_dom'].items(), key=lambda x: -x[1])) + '.\n')
a('By type: ' + ', '.join(f"{k} {v}" for k, v in sorted(s['mvp_by_type'].items(), key=lambda x: -x[1])) + '.\n')
a('A claim is exported only if all of these hold (re-checked independently in S01):\n')
for x in ['it has display wording', 'record_status is active or legacy_bundle', 'AI status is Supported, or Partially supported with corrected wording',
          'readiness is ready_for_human_approval or requires_qualification', 'no treatment or dosing content', 'its display source was verified in full text',
          'no open blocking issue is linked to it', 'no excluded or disputed value appears in its wording']:
    a('- ' + x)
a('\nEach exported row cites exactly one publication, and its link points to that same publication (DOI, else PubMed, else the official guideline page). The master database keeps every supporting, qualifying and conflicting source in claim_sources.\n')
a('## Checks\n')
a('| ID | Area | Check | Result | Flagged |')
a('|---|---|---|---|---|')
for c in s['checks']:
    a(f"| {c['check_id']} | {c['area']} | {c['description']} | {c['result']} | {c['n_flagged']} |")
a('\n### Warnings reviewed by hand\n')
a(f"- **S06 causal or treatment words ({C['S06']['n_flagged']}):** {C['S06']['detail']}. All reviewed: \"causes\" is used as a noun (\"other causes\") or for the defining feature of a scarring alopecia; \"cause was not shown\" is a disclaimer; \"treated hypothyroidism\" describes the trial population. No change needed.")
a(f"- **S08 numbers without units ({C['S08']['n_flagged']}):** the flagged numbers are ages, study counts, years or odds ratios, or a second cut-off in a list whose unit is given once (EV-IRON-15). Every biomarker threshold carries a unit.")
a('- **T11 source location:** every claim-source link has a location. R1 locations are recorded at publication level (R1 files give one location per publication); R2, R3 and R4 are at claim level. Locations are copied from the round files and were not re-checked by a human.\n')
a('## Scientific QA done during curation\n')
for x in [
 'Read all 129 exported one-line claims against the master claim text. Rewrote 20 so that each stands alone (no "in the same study") and removed a dose from one (EV-THY-27: "high-dose biotin"; the 10 mg/day dose stays in the master claim text).',
 'Split multi-finding claims into atomic claims (for example ASH 2026 into seven claims, EV-IRON-10 to 16), and kept each piece traceable to its original claim and part letter.',
 'Kept null and conflicting findings as their own claims (17 null_association rows exported) and linked them with contradicts / qualifies / diverges_from relations.',
 'Excluded or flagged 34 disputed values from the review files (unit errors, abstract vs table mismatches, unverified errata, abstract-only figures). None appears in any exported one-liner (check S03 scans every exported row against every excluded value).',
 'Kept guideline divergences explicit rather than choosing a side: NICE vs BMJ on treating subclinical hypothyroidism (both held back as treatment content), ESHRE/ASRM single FSH vs NICE two FSH samples for POI (both exported, linked as diverges_from), ASH 30 ng/mL vs WHO 15 ug/L ferritin (both exported, linked).',
 'Garofalo 2023 (PMID 38004184) and X-004 (Maldonado-Araque 2018) are separate publications linked by includes_primary_study, and are never counted twice for one claim (S09).',
 'TSAT <20% and ferritin <100 ng/mL appear only with the ASH Rec 5 population, adults with anaemia of inflammation (corrected in v0.1.1) (C06).',
 'Eyebrow loss is exported only inside the frontal fibrosing alopecia claims, which require a receding front hairline and point to dermatology assessment; it is not a standalone urgent flag (C05).',
 'Biotin claims refer to biotin use, never to "hair vitamins" (C04).',
 'evidence_grade is blank for every row; no formal GRADE was applied (T17). source_reported_certainty is filled only where the source states it.',
]:
    a('- ' + x)
a('\n## Rules impact (rules.csv cites these IDs; nothing changed)\n')
a('| Rule | Cited IDs not exported | Reason |')
a('|---|---|---|')
for r in s['rules_impact']:
    if r['not_exported']:
        a(f"| {r['rule_id']} | {r['not_exported']} | {r['reasons']} |")
a('\nRules left with no exported evidence: R-THY-LAB-03, T-TIME-01, T-TIME-02, MI-IRON-01, S-RAPID-01, OOS-01. The TIME and diet gaps need a Round 5 search; the rest need a rules decision.\n')
a('**Integration note:** open PR #16 checks that cited evidence text exactly matches evidence.csv. 19 legacy IDs now have revised (v2) wording, so their text differs from the draft claim_supported text. That check will need to read from the new export when the team integrates it.\n')
a('## Legacy IDs (all 28 kept)\n')
a('| ID | Mapping | Exported | Related new evidence |')
a('|---|---|---|---|')
for l in s['LEG']:
    a(f"| {l['legacy_id']} | {l['mapping_type']} | {'yes' if l['mvp_export'] in (True,'yes') else 'no'} | {l['related_evidence_ids']} |")
a('\nLegacy entries without a verified source are kept with record_status active, readiness not_for_mvp, and are not exported (S10).\n')
a('## High-priority proposed concepts\n')
a('| Concept | Evidence in master | Exported rows tagged |')
a('|---|---|---|')
for c in s['cov']:
    if c['mvp_priority'] == 'High':
        a(f"| {c['concept_id']} | {c['n_evidence_master']} | {c['n_evidence_mvp']} |")
nz = [c['concept_id'] for c in s['cov'] if c['implementation_status'] == 'implemented' and c['n_evidence_mvp'] == 0]
a(f"\n{len(nz)} of the 72 implemented concepts have no exported evidence. Most are care-pathway or \"none reported\" concepts that need no literature. The scientific gaps are SYM_VERY_HEAVY_BLEEDING, SYM_POSTMENO_BLEEDING, SYM_FAINTING, SYM_SOB_EXERTION, SYM_PALPITATIONS, SYM_HEAT_INTOL, SYM_WEIGHT_LOSS, SYM_SCALP_ITCH_BURN, HAIR_PATCHY_INFLAMED, DIET_RESTRICTED, DIET_PLANT_BASED and HX_FAMILY_THINNING (see concept_coverage.csv).\n")
a('## Needs human review before integration\n')
for x in [
 'Approve, edit or reject each exported one-liner (human_review_status is not_reviewed for all rows).',
 'Decide the 7 blocking issues (R1 HR-004/005/006, R2 HR-02/03/09, R4 HR-008); the affected claims are held back until then.',
 'Spot-check the corrected ASH Rec 5 wording (adults with anaemia of inflammation) in EV-IRON-14 and EV-IRON-04 against the guideline text.',
 'Read the pending errata: AMY study (EV-MID-32, exported without numbers), Addo 2025, Kornum 2026 (T-007), ATA 2016 and ETA 2013.',
 'Fill the strength dimensions (methodological_credibility, precision, applicability) and confirm directness and consistency, which were set by rule.',
 'Decide what the 6 rules left without exported evidence should cite, or keep them blocked.',
 'Approve the 28 proposed concepts (marked implementation_status = proposed) before any are added to concepts.csv.',
]:
    a('- ' + x)
a('\n## Files\n')
for f, d in [('mvp/evidence_mvp.csv', 'Six-column MVP export (separate file)'), ('evidence_master_v0.1.1.xlsx', 'Workbook with every table plus validation sheets'), ('mvp/evidence_mvp_patient.csv, mvp/evidence_mvp_clinician_only.csv', 'Audience split, same six columns'), ('mvp/evidence_mvp_manifest.csv', 'Per-row output_scope, proposed-concept dependency, approval status'), ('INTEGRATION_HANDOFF.md', 'Handoff for Angel and Sailahari'),
             ('tables/*.csv', '16 master tables (claims, publications, claim_sources, source_claims, claim_derivation, thresholds, relations, issues, excluded values, legacy map, concept map, change log, vocab)'),
             ('concepts_proposed_additions.csv', '28 proposed concepts with the review fixes and implementation_status'),
             ('validation/', 'checks.csv, mvp_excluded_claims.csv, rules_impact.csv, concept_coverage.csv'), ('README.md', 'Data dictionary and build notes')]:
    a(f'- `{f}`: {d}')
open(OUT + '/VALIDATION_REPORT.md', 'w').write('\n'.join(L) + '\n')
print(len(L))
