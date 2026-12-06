"""Build evidence_db/v0.1.2: the complete database (Rounds 1-5) in the same layout as v0.1.1.

v0.1.2 = v0.1.1 (unchanged, kept for history)
       + Round 5A/5B staged rows (v0.1.2-staging/tables_delta, mvp_delta)
       + EV-IRON-06 v2 (claims_revise.csv; replaces v1, which stays in v0.1.1)
       + PR 60 reconciliation fixes (claims_update.csv, publications_update.csv)
       + Xiaoyang's review of the reconciliation (v0.1.2-staging/review_2026-12-06/)
No approval, activation or review status is changed. Run from the repo root, then validate_v0_1_2.py."""
import csv, os, shutil
V1 = 'evidence_db/v0.1.1/'; S = 'evidence_db/v0.1.2-staging/'; D = S + 'tables_delta/'; M = S + 'mvp_delta/'
REV = S + 'review_2026-12-06/'; OUT = 'evidence_db/v0.1.2/'; TODAY = '2026-12-06'; RELEASE = 'evidence-v0.1.2-draft'
WHO = "Claude (evidence build), pending human review"

def R(f): return list(csv.DictReader(open(f, newline='', encoding='utf-8'))) if os.path.exists(f) else []
def H(f): return next(csv.reader(open(f, newline='', encoding='utf-8')))
def W(f, rows, cols):
    os.makedirs(os.path.dirname(f), exist_ok=True)
    with open(f, 'w', newline='', encoding='utf-8') as fh:  # csv default \r\n, as in v0.1.1
        w = csv.DictWriter(fh, cols); w.writeheader(); w.writerows(rows)

for sub in ('tables', 'mvp'):  # regenerated; README, SCHEMA, reports, workbook and scripts are kept
    if os.path.exists(OUT + sub): shutil.rmtree(OUT + sub)
tables = sorted(f[:-4] for f in os.listdir(V1 + 'tables') if f.endswith('.csv'))
T, COLS = {}, {}
for t in tables:
    COLS[t] = H(V1 + f'tables/{t}.csv')
    T[t] = R(V1 + f'tables/{t}.csv') + R(D + f'{t}_add.csv') + R(REV + f'{t}_add_review.csv')
    for extra in (D + f'{t}_add.csv', REV + f'{t}_add_review.csv'):
        if os.path.exists(extra): assert H(extra) == COLS[t], (extra, 'header differs')

# EV-IRON-06: v2 replaces v1 (one row per evidence_id, as in v0.1.1; v1 is kept in v0.1.1 and change_log CHG-0397)
rev = [r for r in R(D + 'claims_revise.csv') if r['record_status'] == 'active']
assert len(rev) == 1 and rev[0]['evidence_id'] == 'EV-IRON-06'
T['claims'] = [rev[0] if r['evidence_id'] == 'EV-IRON-06' else r for r in T['claims']]

def apply(rows, key, updates, stamp=None):
    idx = {r[key]: r for r in rows}
    for u in updates:
        r = idx[u[key]]
        assert r[u['field']] == u['old'], f"{u[key]}.{u['field']}: current value is not the expected 'old' value"
        r[u['field']] = u['new']
        if stamp and stamp in r: r[stamp] = TODAY
CU = R(D + 'claims_update.csv') + R(REV + 'claims_update_review.csv')
PU = R(D + 'publications_update.csv') + R(REV + 'publications_update_review.csv')
IU = R(REV + 'review_issues_update_review.csv')
apply(T['claims'], 'evidence_id', CU, 'last_changed_on')
apply(T['publications'], 'pub_id', PU)
apply(T['review_issues'], 'issue_id', IU)

# New table: supplementary candidate sources (not claims; never exported or loaded by the engine)
cand = R(REV + 'candidate_sources_add.csv'); T['candidate_sources'] = cand; COLS['candidate_sources'] = H(REV + 'candidate_sources_add.csv')

# MVP export: v0.1.1 rows + Round 5 rows; text re-derived from claims/publications so the review fixes reach it
claims = {r['evidence_id']: r for r in T['claims']}; pubs = {r['pub_id']: r for r in T['publications']}
mvp = R(V1 + 'mvp/evidence_mvp.csv') + R(M + 'evidence_mvp_5A5B.csv')
mvp_changes = []
# Only the fields changed by an update row are re-derived; every other MVP cell is copied as built (the Round 5 export
# formats citations and links its own way: DOI link preferred, PMID/DOI appended).
one_line = {u['evidence_id'] for u in CU if u['field'] == 'claim_one_line'}
pub_fix = [(u['pub_id'], u['field'], u['old'], u['new']) for u in PU if u['field'] in ('display_citation', 'display_link')]
for m in mvp:
    c = claims[m['evidence_id']]
    if m['evidence_id'] in one_line and m['one-line claim'] != c['claim_one_line']:
        m['one-line claim'] = c['claim_one_line']; mvp_changes.append((m['evidence_id'], 'one-line claim'))
    for pid, field, o, nw in pub_fix:
        col = 'citation' if field == 'display_citation' else 'link'
        if c['display_pub_id'] == pid and o and o in m[col]:
            m[col] = m[col].replace(o, nw); mvp_changes.append((m['evidence_id'], col))
man = R(V1 + 'mvp/evidence_mvp_manifest.csv') + R(M + 'evidence_mvp_5A5B_manifest.csv')
for r in man:
    r['release'] = RELEASE
    r['audience_file'] = 'evidence_mvp_patient.csv' if r['output_scope'] == 'patient_and_clinician' else 'evidence_mvp_clinician_only.csv'

# Provisional demo evidence pool (Xiaoyang, 2026-12-06): for internal synthetic-case evaluation only. A separate flag;
# activation_status, approval_status and human/clinician review status are NOT changed.
PROV = 'provisional_internal_demo'
PROV_NOTE = 'Provisionally approved for internal demo use only (synthetic cases); not individually human-reviewed, not clinically validated'
blocking = {}
for l in T['issue_links']:
    i = next((x for x in T['review_issues'] if x['issue_id'] == l['issue_id']), None)
    if i and i['status'] == 'open' and i['blocks_mvp'] == 'yes' and l['linked_kind'] in ('claim', 'evidence'):
        blocking.setdefault(l['linked_id'], []).append(l['issue_id'])
# EV-IRON-06 v2: its blocking issues are wording/deployment conditions that v2 meets (ferritin/iron stores only, no IDA,
# no hair-loss link: DISC-06/10; DIET_PLANT_BASED matches only "Vegan diet|Vegetarian diet", not flexitarian: DISC-08;
# no rule cites it for escalation, C uses it as context only: DISC-09). Source verified in full text (Slywitch 2021, Table 4).
IRON06_OK = {'ISS-R5B-DISC-06', 'ISS-R5B-DISC-08', 'ISS-R5B-DISC-09', 'ISS-R5B-DISC-10'}
screen = []
for r in man:
    e = r['evidence_id']; c = claims[e]; p = pubs[c['display_pub_id']]
    fails = []
    if c['domain_primary'] == 'safety' or e.startswith('EV-SAFE') or r['activation_status'] == 'blocked_pending_clinical_safety_signoff': fails.append('safety_row')
    if c['ai_verification_status'] != 'supported': fails.append('claim_not_fully_supported:' + c['ai_verification_status'])
    if p['verification_tier'] != 'verified_full_text': fails.append('source_not_verified_in_full_text:' + p['verification_tier'])
    if r['depends_on_proposed_concepts'] != 'no': fails.append('needs_unimplemented_concepts:' + r['proposed_concept_ids'])
    if c['contains_treatment_content'] != 'no': fails.append('treatment_content')
    if c['record_status'] != 'active': fails.append('record_status:' + c['record_status'])
    open_block = [i for i in blocking.get(e, []) if not (e == 'EV-IRON-06' and i in IRON06_OK)]
    if open_block: fails.append('open_blocking_issue:' + ';'.join(open_block))
    ok = not fails
    r['provisional_demo_status'] = PROV if ok else ''
    r['provisional_demo_note'] = PROV_NOTE if ok else ''
    screen.append(dict(evidence_id=e, output_scope=r['output_scope'], domain_primary=c['domain_primary'], activation_status=r['activation_status'],
                       ai_verification_status=c['ai_verification_status'], source_verification_tier=p['verification_tier'], depends_on_proposed_concepts=r['depends_on_proposed_concepts'],
                       contains_treatment_content=c['contains_treatment_content'], record_status=c['record_status'], open_blocking_issues=';'.join(blocking.get(e, [])),
                       eligible=('yes' if ok else 'no'), provisional_demo_status=r['provisional_demo_status'], exclusion_reasons=' | '.join(fails)))
W(OUT + 'mvp/provisional_demo_eligibility.csv', screen, list(screen[0].keys()))
MC = H(V1 + 'mvp/evidence_mvp.csv'); MANC = H(V1 + 'mvp/evidence_mvp_manifest.csv')
MANC = MANC + ['provisional_demo_status', 'provisional_demo_note']
scope = {r['evidence_id']: r['output_scope'] for r in man}
W(OUT + 'mvp/evidence_mvp.csv', mvp, MC)
W(OUT + 'mvp/evidence_mvp_manifest.csv', man, MANC)
W(OUT + 'mvp/evidence_mvp_patient.csv', [m for m in mvp if scope[m['evidence_id']] == 'patient_and_clinician'], MC)
W(OUT + 'mvp/evidence_mvp_clinician_only.csv', [m for m in mvp if scope[m['evidence_id']] != 'patient_and_clinician'], MC)

# Change log: one row per table for the consolidation
n = max(int(r['change_id'].split('-')[1]) for r in T['change_log'] if r['change_id'].split('-')[1].isdigit()) + 1
for t, summ in [('release', 'v0.1.2: complete database (v0.1.1 + Round 5A/5B + EV-IRON-06 v2 + PR 60 reconciliation fixes + review 2026-12-06); v0.1.1 kept unchanged'),
                ('mvp_export', 'v0.1.2: MVP export = v0.1.1 rows + Round 5A/5B rows; one-line/citation/link re-derived from claims/publications (' + '; '.join(f'{e} {c}' for e, c in mvp_changes) + ')'),
                ('mvp_manifest', 'v0.1.2: provisional_demo_status column added (' + str(sum(x['eligible'] == 'yes' for x in screen)) + ' rows provisional_internal_demo; internal synthetic-case demo only); release set to evidence-v0.1.2-draft and audience_file to the merged file names; every activation/approval/review status copied unchanged')]:
    T['change_log'].append(dict(change_id=f'CHG-{n:04d}', table=t, record_id='*', version='', change_type='release', field='', summary=summ, changed_by=WHO, changed_on=TODAY)); n += 1

for t in T: W(OUT + f'tables/{t}.csv', T[t], COLS[t])
cp = R(V1 + 'concepts_proposed_additions.csv') + R(S + 'concepts_proposed_additions_5A.csv')
W(OUT + 'concepts_proposed_additions.csv', cp, H(V1 + 'concepts_proposed_additions.csv'))
os.makedirs(OUT + 'scripts', exist_ok=True)
print('tables', {t: len(T[t]) for t in T}); print('mvp', len(mvp), 'manifest', len(man), 'concepts_proposed', len(cp)); print('mvp text changes', mvp_changes)
