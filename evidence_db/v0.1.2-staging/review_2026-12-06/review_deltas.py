"""Xiaoyang's scientific review of the 18-ID reconciliation (2026-12-06): staged deltas.
Writes evidence_db/v0.1.2-staging/review_2026-12-06/*.csv. Applied by build_v0_1_2.py. Run from the repo root."""
import csv, os
REV = 'evidence_db/v0.1.2-staging/review_2026-12-06/'
V1 = 'evidence_db/v0.1.1/tables/'; DEL = 'evidence_db/v0.1.2-staging/tables_delta/'
os.makedirs(REV, exist_ok=True)
R = lambda f: list(csv.DictReader(open(f, newline='', encoding='utf-8')))
C = {r['evidence_id']: r for r in R(V1 + 'claims.csv')}
for r in R(DEL + 'claims_add.csv'): C[r['evidence_id']] = r
P = {r['pub_id']: r for r in R(V1 + 'publications.csv')}
TODAY = '2026-12-06'; WHO = "Claude (evidence build) on Xiaoyang's scientific review"
F1 = 'Review 2026-12-06 (Xiaoyang), finding 1: FFA mainly affects postmenopausal women but also occurs before menopause; menopause must not be an exclusion criterion'
F2 = 'Review 2026-12-06 (Xiaoyang), finding 2: Lee 2019 is specific to alopecia areata and does not exclude other documented thyroid-hair loss associations'
F5 = 'Review 2026-12-06 (Xiaoyang), finding 5: keep the STRAW+10 persistence criterion'
F6 = 'Review 2026-12-06 (Xiaoyang), finding 6: missing co-author Shaked Yarza (matches the team draft citation in evidence.csv)'

def app(old, add): return (old + ' | ' + add) if old else add
cu = []
def upd(e, field, new, reason):
    cu.append(dict(evidence_id=e, field=field, old=C[e][field], new=new, reason=reason))

# Finding 1: FFA
upd('EV-SAFE-72', 'claim_one_line', 'A receding front hairline with eyebrow loss warrants a dermatology assessment for frontal fibrosing alopecia, which mostly begins after menopause but also occurs before it.', F1)
upd('EV-SAFE-72', 'claim_text', 'Frontal fibrosing alopecia predominantly affects postmenopausal women but also occurs in premenopausal women and in men; it presents with progressive frontotemporal hairline recession and bilateral eyebrow loss (which precedes hairline recession in over a third of cases). A receding frontal hairline with eyebrow loss warrants dermatology assessment; menopausal status should not be used to exclude it.', F1)
upd('EV-SAFE-72', 'life_stage', 'any', F1)
upd('EV-SAFE-72', 'unsupported_conclusions', app(C['EV-SAFE-72']['unsupported_conclusions'], 'Premenopausal status excludes FFA.'), F1)
upd('EV-SAFE-02', 'claim_one_line', 'Frontal fibrosing alopecia mainly affects women after menopause, typically starting between ages 56 and 63, but it also occurs in premenopausal women.', F1)
upd('EV-SAFE-02', 'claim_text', C['EV-SAFE-02']['claim_text'] + ' FFA also occurs in premenopausal women (same source, EV-SAFE-72); menopause is not an exclusion criterion.', F1)
upd('EV-SAFE-02', 'life_stage', 'any', F1)
upd('EV-SAFE-02', 'unsupported_conclusions', 'Premenopausal status excludes FFA.', F1)
upd('EV-SAFE-73', 'population', 'Predominantly postmenopausal women; also premenopausal women and men', F1)
upd('EV-SAFE-74', 'life_stage', 'any', F1)
upd('EV-SAFE-74', 'unsupported_conclusions', app(C['EV-SAFE-74']['unsupported_conclusions'], 'Menopause is required for FFA (up to 16% of women in these series were premenopausal at onset).'), F1)
# Finding 2: Lee 2019 scope
LEE = 'Lee 2019 is specific to alopecia areata; it does not exclude other, independently documented links between thyroid dysfunction and hair loss (e.g. EV-THY-01: hair loss more common in newly diagnosed overt hypothyroidism).'
upd('EV-THY-07', 'claim_text', C['EV-THY-07']['claim_text'] + ' The null findings concern TSH/free T4 and diffuse shedding in those studies; they do not exclude other documented associations (EV-THY-01).', F2)
upd('EV-THY-07', 'unsupported_conclusions', LEE, F2)
upd('EV-SAFE-04', 'unsupported_conclusions', LEE, F2)
upd('EV-THY-39', 'unsupported_conclusions', app(C['EV-THY-39']['unsupported_conclusions'], 'Does not show that thyroid dysfunction is unrelated to other types of hair loss; other associations are documented independently (e.g. EV-THY-01).'), F2)
# Finding 5: STRAW+10 persistence
upd('EV-MID-01', 'claim_one_line', 'STRAW+10: the early menopause transition starts with a persistent difference of 7 days or more in consecutive cycle lengths; the late transition with 60 days or more without a period.', F5)

for u in cu: assert u['old'] != u['new'], u
with open(REV + 'claims_update_review.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, ['evidence_id', 'field', 'old', 'new', 'reason']); w.writeheader(); w.writerows(cu)

# Finding 6: PUB-0017 author
p = P['PUB-0017']
pu = [dict(pub_id='PUB-0017', field='authors', old=p['authors'], new='Treister-Goltzman Y, Yarza S, Peleg R', reason=F6),
      dict(pub_id='PUB-0017', field='display_citation', old=p['display_citation'], new=p['display_citation'].replace('Treister-Goltzman Y, Peleg R.', 'Treister-Goltzman Y, Yarza S, Peleg R.'), reason=F6)]
assert pu[1]['old'] != pu[1]['new']
with open(REV + 'publications_update_review.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, ['pub_id', 'field', 'old', 'new', 'reason']); w.writeheader(); w.writerows(pu)

# Finding 4: supplementary sources (pending verification and clinical review). New publication records hold only the
# identifiers Xiaoyang gave; title/authors are filled in when the source is verified.
PCOLS = list(P['PUB-0017'].keys())
def pub(**k):
    d = {c: '' for c in PCOLS}; d.update(k); d.update(verification_tier='candidate_only', retracted='', source_rounds='review_2026-12-06', version_date=TODAY,
        notes='Supplementary source named by Xiaoyang (review 2026-12-06). NOT VERIFIED: metadata as provided; title, authors and retraction status to be checked at verification.'); return d
newpubs = [
    pub(pub_id='PUB-0290', title='Lichen planopilaris (NIH Genetic and Rare Diseases Information Center page)', authors='NIH GARD', publication_type='Patient information web page',
        source_url='https://rarediseases.info.nih.gov/', display_citation='NIH Genetic and Rare Diseases Information Center (GARD). Lichen planopilaris.', display_link='https://rarediseases.info.nih.gov/'),
    pub(pub_id='PUB-0291', title='EADV 2026 position statement (lichen planopilaris / primary cicatricial alopecia; title to confirm)', authors='EADV', year='2026', pmid='41848299', publication_type='Position statement',
        source_url='https://pubmed.ncbi.nlm.nih.gov/41848299/', display_citation='European Academy of Dermatology and Venereology (EADV) position statement. 2026. PMID: 41848299', display_link='https://pubmed.ncbi.nlm.nih.gov/41848299/'),
    pub(pub_id='PUB-0292', title='(title to confirm) van der Spoel et al. 2021, Front Endocrinol', authors='van der Spoel E, et al', year='2021', journal='Front Endocrinol', pmid='33716972', doi='10.3389/fendo.2021.619568',
        source_url='https://doi.org/10.3389/fendo.2021.619568', display_citation='van der Spoel E, et al. Front Endocrinol. 2021. PMID: 33716972; DOI: 10.3389/fendo.2021.619568', display_link='https://doi.org/10.3389/fendo.2021.619568'),
]
with open(REV + 'publications_add_review.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, PCOLS); w.writeheader(); w.writerows(newpubs)

CS = ['candidate_id', 'gap_issue_id', 'rule_id', 'legacy_evidence_id', 'pub_id', 'pmid', 'doi', 'intended_claim_scope', 'existing_db_coverage',
      'verification_status', 'clinical_review_status', 'activation_status', 'mvp_export', 'suggested_by', 'recorded_on', 'note']
base = dict(verification_status='pending_verification', clinical_review_status='pending_clinical_review', activation_status='not_a_claim_not_loadable',
            mvp_export='no', suggested_by='Xiaoyang (scientific review)', recorded_on=TODAY)
cands = [
    dict(candidate_id='CS-001', gap_issue_id='ISS-R5-REC-01', rule_id='S-SCAR-01', legacy_evidence_id='EV-SAFE-01', pub_id='PUB-0290', pmid='', doi='',
         intended_claim_scope='Lichen planopilaris symptoms (scalp itch, pain, burning; perifollicular redness and scale)', existing_db_coverage='none (FFA part only: EV-SAFE-01/72/73)',
         note='Exact GARD page URL to confirm at verification.'),
    dict(candidate_id='CS-002', gap_issue_id='ISS-R5-REC-01', rule_id='S-SCAR-01', legacy_evidence_id='EV-SAFE-01', pub_id='PUB-0291', pmid='41848299', doi='',
         intended_claim_scope='Lichen planopilaris symptoms and when to refer (specialist position statement)', existing_db_coverage='none', note=''),
    dict(candidate_id='CS-003', gap_issue_id='ISS-R5-REC-02', rule_id='R-MID-PATTERN-01', legacy_evidence_id='EV-MID-03', pub_id='PUB-0054', pmid='30785992', doi='10.1210/jc.2018-02548',
         intended_claim_scope='Female pattern hair loss clinical pattern (central/crown thinning with preserved frontal hairline)', existing_db_coverage='same paper already in DB (verified full text) for the androgen claim EV-MID-03/EV-MID-43; pattern description not yet extracted',
         note='Extraction gap, not absence of evidence (review 2026-12-06).'),
    dict(candidate_id='CS-004', gap_issue_id='ISS-R5-REC-03', rule_id='T-THY-01', legacy_evidence_id='EV-THY-05', pub_id='PUB-0292', pmid='33716972', doi='10.3389/fendo.2021.619568',
         intended_claim_scope='TSH diurnal (and seasonal) variation and its effect on test timing', existing_db_coverage='none', note=''),
    dict(candidate_id='CS-005', gap_issue_id='ISS-R5-REC-04', rule_id='S-VIRIL-01', legacy_evidence_id='EV-SAFE-03', pub_id='PUB-0130', pmid='29522147', doi='10.1210/jc.2018-00241',
         intended_claim_scope='Premenopausal women: virilising signs or rapid-onset hirsutism suggest an androgen-secreting tumour', existing_db_coverage='publication already in DB (tier draft_only); premenopausal claim not extracted (EV-SAFE-03 v2 covers postmenopausal women, Hirschberg 2023)',
         note='Team draft evidence.csv cites this guideline (read via guideline web page).'),
]
for c in cands: c.update(base)
with open(REV + 'candidate_sources_add.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, CS); w.writeheader(); w.writerows(cands)

# Review issues: three new, and updates to REC-01..05
IC = list(R(DEL + 'review_issues_add.csv')[0].keys())
def iss(i, typ, desc, action, judge='Rules owner + clinical reviewer'):
    d = {c: '' for c in IC}; d.update(issue_id=i, origin_issue_id=i.replace('ISS-R5-', ''), source_round='reconciliation_review', issue_type=typ,
        category_raw='18-ID reconciliation review (Xiaoyang 2026-12-06)', blocks_mvp='no', status='open', description=desc, judgment_required=judge, recommended_action=action); return d
newiss = [
    iss('ISS-R5-REC-07', 'rule_support', 'Using the DB v2 text as the authoritative claim and citation does not mean the rules that cite these IDs remain supported. Each citing rule (reconciliation table, cited_by_rules) must be re-checked against the v2 claim.',
        'Rules owner and clinical reviewer confirm, re-cite or narrow each citing rule; evidence side does not change rules.'),
    iss('ISS-R5-REC-08', 'scientific_qualification', 'FFA: menopause must not be used as an exclusion criterion. DB wording of EV-SAFE-02/72/73/74 qualified in v0.1.2 (FFA also occurs before menopause). S-SCAR-01 and the red-flag review trigger (temple recession with eyebrow loss) should not require postmenopausal status.',
        'Rules owner checks S-SCAR-01 and red-flag criteria for any menopause gate.'),
    iss('ISS-R5-REC-09', 'scientific_qualification', 'Lee 2019 (EV-THY-07, EV-SAFE-04, EV-THY-39) supports the alopecia areata - thyroid autoimmunity link only; it does not exclude other independently documented thyroid-hair loss associations (e.g. EV-THY-01, overt hypothyroidism).',
        'When re-citing thyroid rules, use EV-THY-39 for alopecia areata and the matching specific claims (e.g. EV-THY-01) for other presentations.'),
]
iu = []
SUP = {'ISS-R5-REC-01': 'CS-001 (NIH GARD lichen planopilaris) and CS-002 (EADV 2026, PMID 41848299)', 'ISS-R5-REC-02': 'CS-003 (Carmina 2019, PMID 30785992; already in DB)',
       'ISS-R5-REC-03': 'CS-004 (van der Spoel 2021, PMID 33716972)', 'ISS-R5-REC-04': 'CS-005 (Endocrine Society 2018, PMID 29522147; already in DB)'}
old = {r['issue_id']: r for r in R(DEL + 'review_issues_add.csv')}
for k, v in SUP.items():
    iu.append(dict(issue_id=k, field='recommended_action', old=old[k]['recommended_action'],
                   new=f'Likely an extraction gap, not an absence of evidence (review 2026-12-06). Candidate source: {v}; tables/candidate_sources.csv, pending verification and clinical review. Do not change rules from the evidence side.',
                   reason='Review 2026-12-06 (Xiaoyang), finding 4'))
iu.append(dict(issue_id='ISS-R5-REC-05', field='description', old=old['ISS-R5-REC-05']['description'],
               new='R-THY-SYM-01, R-THY-LAB-02 and R-THY-COMB-01 cite EV-THY-07, whose legacy text links thyroid disease to hair loss generally; the verified v2 text (Lee 2019) covers alopecia areata only. Two diffuse-loss studies found no TSH/free T4 association (EV-THY-36, EV-THY-37), but this does not exclude other documented associations (e.g. EV-THY-01, overt hypothyroidism).',
               reason='Review 2026-12-06 (Xiaoyang), finding 2'))
with open(REV + 'review_issues_add_review.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, IC); w.writeheader(); w.writerows(newiss)
with open(REV + 'review_issues_update_review.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, ['issue_id', 'field', 'old', 'new', 'reason']); w.writeheader(); w.writerows(iu)

recon = [r['evidence_id'] for r in R('evidence_db/v0.1.2-staging/reconciliation/evidence_id_reconciliation_18.csv')]
links = [dict(issue_id='ISS-R5-REC-07', linked_kind='claim', linked_id=e, pub_id='') for e in recon]
links += [dict(issue_id='ISS-R5-REC-08', linked_kind='claim', linked_id=e, pub_id='') for e in ['EV-SAFE-02', 'EV-SAFE-72', 'EV-SAFE-73', 'EV-SAFE-74']]
links += [dict(issue_id='ISS-R5-REC-09', linked_kind='claim', linked_id=e, pub_id='') for e in ['EV-THY-07', 'EV-SAFE-04', 'EV-THY-39']]
links += [dict(issue_id=c['gap_issue_id'], linked_kind='publication', linked_id=c['pub_id'], pub_id=c['pub_id']) for c in cands]
with open(REV + 'issue_links_add_review.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, ['issue_id', 'linked_kind', 'linked_id', 'pub_id']); w.writeheader(); w.writerows(links)

# Change log
n = 445; cl = []
def chg(table, rid, typ, field, summ):
    global n; cl.append(dict(change_id=f'CHG-{n:04d}', table=table, record_id=rid, version='', change_type=typ, field=field, summary=summ, changed_by=WHO, changed_on=TODAY)); n += 1
for u in cu: chg('claims', u['evidence_id'], 'update', u['field'], u['reason'])
for u in pu: chg('publications', u['pub_id'], 'update', u['field'], u['reason'])
for p_ in newpubs: chg('publications', p_['pub_id'], 'add', '', 'Supplementary source (finding 4), candidate_only, pending verification')
for c in cands: chg('candidate_sources', c['candidate_id'], 'add', '', f"{c['rule_id']} gap {c['gap_issue_id']}: pending verification and clinical review")
for i in newiss: chg('review_issues', i['issue_id'], 'add', '', i['description'][:120])
for u in iu: chg('review_issues', u['issue_id'], 'update', u['field'], u['reason'])
with open(REV + 'change_log_add_review.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, list(cl[0].keys())); w.writeheader(); w.writerows(cl)
print(len(cu), 'claim updates;', len(pu), 'pub updates;', len(newpubs), 'new pubs;', len(cands), 'candidates;', len(newiss), 'issues;', len(iu), 'issue updates;', len(links), 'links;', len(cl), 'changes, last', cl[-1]['change_id'])
