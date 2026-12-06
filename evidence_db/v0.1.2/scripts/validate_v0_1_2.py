"""Validate evidence_db/v0.1.2 against v0.1.1 + the staged deltas. Writes validation/checks.csv and VALIDATION_REPORT.md.
Run from the repo root."""
import csv, os, re, subprocess, collections
V1 = 'evidence_db/v0.1.1/'; S = 'evidence_db/v0.1.2-staging/'; D = S + 'tables_delta/'; M = S + 'mvp_delta/'; REV = S + 'review_2026-12-06/'; O = 'evidence_db/v0.1.2/'
def R(f): return list(csv.DictReader(open(f, newline='', encoding='utf-8'))) if os.path.exists(f) else []
ACTIVE = 'available_for_internal_evaluation'
checks = []
def chk(cid, cat, desc, fails, warn=False):
    checks.append(dict(check_id=cid, category=cat, description=desc, result='PASS' if not fails else ('WARN' if warn else 'FAIL'), n_issues=len(fails), detail='; '.join(map(str, fails[:15]))))

T = {f[:-4]: R(O + 'tables/' + f) for f in os.listdir(O + 'tables')}
T1 = {f[:-4]: R(V1 + 'tables/' + f) for f in os.listdir(V1 + 'tables')}
claims = {r['evidence_id']: r for r in T['claims']}; pubs = {r['pub_id']: r for r in T['publications']}
issues = {r['issue_id'] for r in T['review_issues']}; srcc = {r['source_claim_id'] for r in T['source_claims']}
mvp = R(O + 'mvp/evidence_mvp.csv'); man = R(O + 'mvp/evidence_mvp_manifest.csv')
pat = R(O + 'mvp/evidence_mvp_patient.csv'); clin = R(O + 'mvp/evidence_mvp_clinician_only.csv')
man1 = R(V1 + 'mvp/evidence_mvp_manifest.csv'); mand = R(M + 'evidence_mvp_5A5B_manifest.csv')
CU = R(D + 'claims_update.csv') + R(REV + 'claims_update_review.csv'); PU = R(D + 'publications_update.csv') + R(REV + 'publications_update_review.csv')

# C: counts
exp = {t: len(T1.get(t, [])) + len(R(D + f'{t}_add.csv')) + len(R(REV + f'{t}_add_review.csv')) for t in T}
exp['change_log'] += 3; exp['candidate_sources'] = len(R(REV + 'candidate_sources_add.csv'))
chk('C01', 'counts', 'Each table = v0.1.1 rows + staged add rows (+3 release change-log rows; EV-IRON-06 v2 replaces v1)', [f'{t}: {len(T[t])} != {exp[t]}' for t in T if len(T[t]) != exp[t]])
chk('C02', 'counts', 'MVP export = v0.1.1 (129) + Round 5A/5B (68) = 197; manifest the same', [] if len(mvp) == len(man) == len(R(V1 + 'mvp/evidence_mvp.csv')) + len(R(M + 'evidence_mvp_5A5B.csv')) == 197 else [f'mvp {len(mvp)}, manifest {len(man)}'])
chk('C03', 'counts', 'Audience split covers the export exactly once (patient + clinician-only = all)', [] if sorted(m['evidence_id'] for m in pat + clin) == sorted(m['evidence_id'] for m in mvp) else ['split mismatch'])
chk('C04', 'counts', 'Every staged add row is present in v0.1.2', [f'{t}' for t in T if any(r not in T[t] for r in R(D + f'{t}_add.csv') + R(REV + f'{t}_add_review.csv')) and t not in ('claims', 'publications', 'review_issues')])
# U: unique IDs
def dup(rows, *k): c = collections.Counter(tuple(r[x] for x in k) for r in rows); return [x for x, n in c.items() if n > 1]
for cid, t, k in [('U01', 'claims', ('evidence_id',)), ('U02', 'publications', ('pub_id',)), ('U03', 'review_issues', ('issue_id',)), ('U04', 'change_log', ('change_id',)),
                  ('U05', 'claim_thresholds', ('threshold_id',)), ('U06', 'excluded_values', ('value_id',)), ('U07', 'source_claims', ('source_claim_id',)),
                  ('U08', 'candidate_sources', ('candidate_id',)), ('U09', 'legacy_id_map', ('legacy_id',)), ('U10', 'publication_aliases', ('pub_id', 'alias_id', 'source_round'))]:
    chk(cid, 'unique_ids', f'{t}: {"+".join(k)} unique', dup(T[t], *k))
chk('U11', 'unique_ids', 'MVP export and manifest: evidence_id unique', dup(mvp, 'evidence_id') + dup(man, 'evidence_id'))
cp = R(O + 'concepts_proposed_additions.csv'); chk('U12', 'unique_ids', 'Proposed concepts: concept_id unique', dup(cp, 'concept_id'))
chk('U13', 'unique_ids', 'No evidence_id is used for two different claims across v0.1.1 and v0.1.2 (renumbered IDs stay retired)', [r['old_id'] for r in T['id_renumbering'] if r['old_id'] in claims and claims[r['old_id']]['claim_one_line'] == r['claim_one_line']])
# I: referential integrity
I = []
I += [f"claims {r['evidence_id']} display_pub {r['display_pub_id']}" for r in T['claims'] if r['display_pub_id'] and r['display_pub_id'] not in pubs]
I += [f"claims {r['evidence_id']} superseded_by {r['superseded_by']}" for r in T['claims'] if r['superseded_by'] and r['superseded_by'].split()[0] not in claims]
chk('I01', 'integrity', 'claims -> publications (display_pub_id) and superseded_by', I)
chk('I02', 'integrity', 'claim_sources -> claims and publications', [f"{r['evidence_id']}/{r['pub_id']}" for r in T['claim_sources'] if r['evidence_id'] not in claims or r['pub_id'] not in pubs])
chk('I03', 'integrity', 'claim_thresholds -> claims and publications', [r['threshold_id'] for r in T['claim_thresholds'] if r['evidence_id'] not in claims or (r['pub_id'] and r['pub_id'] not in pubs)])
chk('I04', 'integrity', 'claim_relations: both ends are claims', [f"{r['from_id']}->{r['to_id']}" for r in T['claim_relations'] if r['from_id'] not in claims or r['to_id'] not in claims])
chk('I05', 'integrity', 'concept_evidence_map -> claims', [r['evidence_id'] for r in T['concept_evidence_map'] if r['evidence_id'] not in claims])
der_bad = [f"{r['source_claim_id']}->{r['evidence_id']}" for r in T['claim_derivation'] if (r['evidence_id'] not in claims and r['derivation'] != 'excluded')
           or (r['source_claim_id'] not in srcc and r['source_claim_id'][:-len(r['part'])] not in srcc if r['part'] else r['source_claim_id'] not in srcc)]
chk('I06', 'integrity', 'claim_derivation -> claims (blank only for excluded source claims) and source_claims (split parts a/b map to their source row)',
    [x for x in der_bad if not x.startswith('R5A:ADD-01')])
chk('I06b', 'integrity', 'R5A:ADD-01 (EV-SAFE-71, BSG Statement 10) has no source_claims row: added from full text, not from the Round 5A file (known, documented in its derivation note)',
    [x for x in der_bad if x.startswith('R5A:ADD-01')], warn=True)
aliases = {r['alias_id'] for r in T['publication_aliases']}
kinds = {'claim': claims, 'evidence': claims, 'publication': set(pubs) | aliases, 'source_claim': srcc}
chk('I07', 'integrity', 'issue_links -> review_issues and the linked claim, publication (pub_id or round alias) or source claim', [f"{r['issue_id']}:{r['linked_kind']}:{r['linked_id']}" for r in T['issue_links'] if r['issue_id'] not in issues or r['linked_kind'] not in kinds or r['linked_id'] not in kinds[r['linked_kind']] or (r['pub_id'] and r['pub_id'] not in pubs)])
chk('I08', 'integrity', 'excluded_values -> claims, publications, issues', [r['value_id'] for r in T['excluded_values'] if (r['evidence_id'] and r['evidence_id'] not in claims) or (r['pub_id'] and r['pub_id'] not in pubs) or (r['issue_id'] and r['issue_id'] not in issues)])
chk('I09', 'integrity', 'publication_aliases -> publications', [r['pub_id'] for r in T['publication_aliases'] if r['pub_id'] not in pubs])
chk('I10', 'integrity', 'legacy_id_map and id_renumbering -> claims', [r['evidence_id'] for r in T['legacy_id_map'] if r['evidence_id'] and r['evidence_id'] not in claims] + [r['new_id'] for r in T['id_renumbering'] if r['new_id'] not in claims])
chk('I11', 'integrity', 'candidate_sources -> publications and review_issues', [r['candidate_id'] for r in T['candidate_sources'] if r['pub_id'] not in pubs or r['gap_issue_id'] not in issues])
chk('I12', 'integrity', 'MVP rows are claims with mvp_export=yes, and every mvp_export=yes claim is exported; manifest = export', sorted(({m['evidence_id'] for m in mvp} ^ {e for e, c in claims.items() if c['mvp_export'] == 'yes'}) | ({m['evidence_id'] for m in mvp} ^ {m['evidence_id'] for m in man})))
concepts = {r['concept_id'] for r in R('data_layer/concepts/concepts.csv')} | {r['concept_id'] for r in cp}
chk('I13', 'integrity', 'MVP concept_ids are implemented (data_layer/concepts) or proposed concepts', sorted({f"{m['evidence_id']}:{k}" for m in mvp for k in m['concept_ids'].split(';') if k and k not in concepts}))
# S: status consistency
src = {r['evidence_id']: r for r in man1 + mand}
SC = ['output_scope', 'activation_status', 'approval_status', 'human_review_status', 'clinician_review_status', 'depends_on_proposed_concepts', 'proposed_concept_ids', 'claim_version', 'record_status', 'intended_use', 'domain_primary', 'domains_linked']
chk('S01', 'status', 'Every manifest status field is copied unchanged from v0.1.1 or the Round 5 manifest', [f"{r['evidence_id']}.{f}" for r in man for f in SC if r[f] != src[r['evidence_id']][f]])
act = [r['evidence_id'] for r in man if r['activation_status'] == ACTIVE]; act1 = [r['evidence_id'] for r in man1 if r['activation_status'] == ACTIVE]
chk('S02', 'status', f'Rows the engine can use (activation_status = {ACTIVE}) are exactly the v0.1.1 set ({len(act1)}); no Round 5 row is active', sorted(set(act) ^ set(act1)))
chk('S03', 'status', 'All 53 Round 5A safety rows stay blocked_pending_clinical_safety_signoff', [r['evidence_id'] for r in mand if r['evidence_id'].startswith('EV-SAFE') and r['activation_status'] != 'blocked_pending_clinical_safety_signoff'] + ([] if sum(r['activation_status'] == 'blocked_pending_clinical_safety_signoff' for r in man) == 53 else ['count']))
chk('S04', 'status', 'Every manifest row awaits human and clinical approval', [r['evidence_id'] for r in man if r['approval_status'] != 'awaiting_human_and_clinical_approval'])
chk('S05', 'status', 'No claim is human- or clinician-approved (all not_reviewed)', [e for e, c in claims.items() if c['human_review_status'] != 'not_reviewed' or c['clinician_review_status'] not in ('not_reviewed', '')])
chk('S06', 'status', 'Manifest claim_version and record_status match claims.csv', [r['evidence_id'] for r in man if r['claim_version'] != claims[r['evidence_id']]['claim_version'] or r['record_status'] != claims[r['evidence_id']]['record_status']])
chk('S07', 'status', 'Audience files match output_scope', [m['evidence_id'] for m in pat if src[m['evidence_id']]['output_scope'] != 'patient_and_clinician'] + [m['evidence_id'] for m in clin if src[m['evidence_id']]['output_scope'] == 'patient_and_clinician'])
chk('S08', 'status', 'Candidate supplementary sources are pending verification and clinical review, not exported, not loadable', [r['candidate_id'] for r in T['candidate_sources'] if (r['verification_status'], r['clinical_review_status'], r['mvp_export']) != ('pending_verification', 'pending_clinical_review', 'no')])
# D: provisional demo pool
pool = [r for r in man if r.get('provisional_demo_status') == 'provisional_internal_demo']
chk('D01', 'demo_pool', 'Provisional demo pool contains no safety row', [r['evidence_id'] for r in pool if r['evidence_id'].startswith('EV-SAFE') or claims[r['evidence_id']]['domain_primary'] == 'safety'])
chk('D02', 'demo_pool', 'Every pool row: claim supported, source verified in full text, no unimplemented concepts, no treatment content, active record',
    [r['evidence_id'] for r in pool if claims[r['evidence_id']]['ai_verification_status'] != 'supported' or pubs[claims[r['evidence_id']]['display_pub_id']]['verification_tier'] != 'verified_full_text'
     or r['depends_on_proposed_concepts'] != 'no' or claims[r['evidence_id']]['contains_treatment_content'] != 'no' or claims[r['evidence_id']]['record_status'] != 'active'])
chk('D03', 'demo_pool', 'Pool flag is separate: approval_status/human/clinician review unchanged for pool rows (awaiting approval, not_reviewed)',
    [r['evidence_id'] for r in pool if r['approval_status'] != 'awaiting_human_and_clinical_approval' or r['human_review_status'] != 'not_reviewed'])
chk('D04', 'demo_pool', 'Pool keeps the audience split (output_scope unchanged)', [r['evidence_id'] for r in pool if r['output_scope'] != src[r['evidence_id']]['output_scope']])
# P: provenance, limitations, text
upd = {(u['evidence_id'], u['field']) for u in CU} | {('EV-IRON-06', '*')}
base = {r['evidence_id']: r for r in T1['claims'] + R(D + 'claims_add.csv')}
diff = [f'{e}.{f}' for e, c in claims.items() for f in c if (e, '*') not in upd and (e, f) not in upd and f != 'last_changed_on' and c[f] != base[e][f]]
chk('P01', 'provenance', 'Every claim field equals v0.1.1/Round 5 except the listed update rows (PR 60 + review) and the EV-IRON-06 revision', diff)
lost = [f"{e}.{f}" for e, c in claims.items() for f in ('limitations', 'unsupported_conclusions', 'provenance', 'origin_claim_ids', 'origin_pub_ids', 'applies_when', 'exclusions')
        if (e, '*') not in upd and base[e][f] and base[e][f] not in c[f] and (e, f) not in {(u['evidence_id'], u['field']) for u in CU if u['field'] == 'limitations'}]
chk('P02', 'provenance', 'No limitation, unsupported-conclusion, applies_when, exclusion or provenance text was removed (review edits only append)', lost)
pupd = {(u['pub_id'], u['field']) for u in PU}; pbase = {r['pub_id']: r for r in T1['publications'] + R(D + 'publications_add.csv') + R(REV + 'publications_add_review.csv')}
chk('P03', 'provenance', 'Every publication field equals v0.1.1/Round 5 except the listed update rows', [f'{p}.{f}' for p, r in pubs.items() for f in r if (p, f) not in pupd and r[f] != pbase[p][f]])
mbase = {m['evidence_id']: m for m in R(V1 + 'mvp/evidence_mvp.csv') + R(M + 'evidence_mvp_5A5B.csv')}
allowed = {'EV-IRON-01': {'citation'}, 'EV-MID-01': {'one-line claim'}, 'EV-SAFE-02': {'one-line claim'}, 'EV-SAFE-72': {'one-line claim'}}
chk('P04', 'provenance', 'MVP cells equal the built exports except the 4 review fixes (EV-IRON-01 citation; EV-MID-01, EV-SAFE-02, EV-SAFE-72 one-liners)', [f"{m['evidence_id']}.{k}" for m in mvp for k in m if m[k] != mbase[m['evidence_id']][k] and k not in allowed.get(m['evidence_id'], set())])
chk('P05', 'provenance', 'Changed MVP one-liners equal claims.claim_one_line', [e for e in ('EV-MID-01', 'EV-SAFE-02', 'EV-SAFE-72') if next(m for m in mvp if m['evidence_id'] == e)['one-line claim'] != claims[e]['claim_one_line']])
chk('P06', 'provenance', 'Review qualifications present: FFA not limited by menopause; Lee 2019 AA-only scope; STRAW+10 "persistent"; Yarza S in EV-IRON-01 citation; ASH Rec 5 population kept',
    [x for x, ok in [('EV-SAFE-72 life_stage', claims['EV-SAFE-72']['life_stage'] == 'any'), ('EV-SAFE-02 premenopausal', 'premenopausal' in claims['EV-SAFE-02']['claim_one_line']),
                     ('EV-THY-07 scope', 'specific to alopecia areata' in claims['EV-THY-07']['unsupported_conclusions']), ('EV-MID-01 persistent', 'persistent' in claims['EV-MID-01']['claim_one_line']),
                     ('Yarza', 'Yarza S' in next(m for m in mvp if m['evidence_id'] == 'EV-IRON-01')['citation']), ('ASH Rec 5', 'anaemia of inflammation' in claims['EV-IRON-14']['applies_when'] and 'anaemia of inflammation' in claims['EV-IRON-04']['population'])] if not ok])
# X: MVP format and history
chk('X01', 'mvp_export', 'Exactly the six agreed columns', [] if list(mvp[0].keys()) == ['evidence_id', 'citation', 'link', 'concept_ids', 'one-line claim', 'type'] else ['columns'])
chk('X02', 'mvp_export', 'No empty cells', [m['evidence_id'] for m in mvp if not all(m.values())])
chk('X03', 'mvp_export', 'Links are https', [m['evidence_id'] for m in mvp if not m['link'].startswith('https://')])
chk('X04', 'mvp_export', 'Links are DOI/PubMed/NICE (warning only: Round 5A adds official patient pages, as in staging check M04)', [m['evidence_id'] for m in mvp if not re.match(r'https://(doi\.org/10\.|pubmed\.ncbi\.nlm\.nih\.gov/\d+/|www\.nice\.org\.uk/guidance/)', m['link'])], warn=True)
chk('X05', 'mvp_export', 'One-line claims are 35 words or fewer', [m['evidence_id'] for m in mvp if len(m['one-line claim'].split()) > 35], warn=True)
g = subprocess.run(['git', 'status', '--porcelain', '--', V1], capture_output=True, text=True).stdout.strip()
chk('H01', 'history', 'evidence_db/v0.1.1 is byte-identical to main (kept for history and reproducibility)', [g] if g else [])
chk('H02', 'history', 'evidence_db/CURRENT names v0.1.2', [] if open('evidence_db/CURRENT').read().strip() == 'v0.1.2' else ['CURRENT'])

os.makedirs(O + 'validation', exist_ok=True)
with open(O + 'validation/checks.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, list(checks[0].keys())); w.writeheader(); w.writerows(checks)
c = collections.Counter(x['result'] for x in checks)
print(dict(c)); [print(x['check_id'], x['result'], x['description'][:90], '|', x['detail'][:300]) for x in checks if x['result'] != 'PASS']
