"""Build the master evidence database and the six-column MVP export.

Inputs: /tmp/evb/in (round files, copied unchanged), team-repo drafts (evidence.csv, rules.csv, concepts.csv),
PROVISIONAL candidate workbooks. Output: /tmp/evb/out. Python stdlib + openpyxl only.
"""
import csv, json, re, sys, os, datetime, collections
import openpyxl
sys.path.insert(0, os.path.dirname(__file__))
import curation_iron, curation_thy, curation_mid, curation_xd
from common import C

IN = '/tmp/evb/in'; OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/evb/out'
BUILD_DATE = '2026-12-06'; AI_DATE = '2026-12-05'; RELEASE = 'evidence-v0.1.1-draft'
os.makedirs(OUT + '/tables', exist_ok=True); os.makedirs(OUT + '/mvp', exist_ok=True)

def rcsv(name):
    return list(csv.DictReader(open(f'{IN}/{name}', encoding='utf-8-sig')))
def rxlsx(path, sheet=0, header_row=0):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb.worksheets[sheet] if isinstance(sheet, int) else wb[sheet]
    rows = [['' if c is None else str(c) for c in r] for r in ws.iter_rows(values_only=True)]
    h = rows[header_row]
    return [dict(zip(h, r)) for r in rows[header_row + 1:] if any(r)]
def wcsv(path, rows, cols):
    with open(path, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction='ignore'); w.writeheader()
        for r in rows:
            w.writerow({k: (';'.join(v) if isinstance(v, list) else ('yes' if v is True else 'no' if v is False else v)) for k, v in r.items()})

F = {  # raw file names
 'R1c': '07c48194-01_Verified_Claims_and_Evidence.csv', 'R1p': '83a944ed-02_Publication_References.csv',
 'R1i': 'a967abaf-04_Human_Review_and_Discrepancies.csv',
 'R2c': '03c7f67e-1_Verified_Claims_and_Evidence.csv', 'R2p': '08afac7c-2_Publication_References.csv',
 'R2i': '50ab2b6d-4_Human_Review_and_Discrepancies.csv',
 'R3c': '4beed936-Round3_02_Candidate_Claims_and_Evidence.xlsx', 'R3p': '2d4cda88-Round3_01_Publication_List.xlsx',
 'R3i': '93eeea95-Round3_03_Reconciliation_Summary.xlsx', 'R3n': '1e52da53-Round3_04_NotebookLM_Source_Import_List.xlsx',
 'R4c': '0bd37825-01_Verified_Claims_and_Evidence.csv', 'R4p': 'aaafb5c1-02_Publication_References.csv',
 'R4i': '89a25e21-04_Human_Review_and_Discrepancies.csv',
}
CAND = {'R1': '/mnt/project-files/iron-round1/Iron_Status_Round1_Candidates_and_Search_Log.xlsx',
        'R2': '/mnt/project-files/thyroid-round2/Thyroid_Round2_Candidates_and_Search_Log.xlsx',
        'R3': '/mnt/project-files/midlife-round3/Midlife_Round3_Candidates_and_Search_Log.xlsx',
        'R4': '/mnt/project-files/cross-domain-round4/CrossDomain_Round4_Candidates_and_Search_Log.xlsx'}

AI_METHOD = {'R1': 'ChatGPT + Claude literature search, team reconciliation, NotebookLM claim-level check against source text (Round 1)',
             'R2': 'ChatGPT + Claude literature search, team reconciliation, NotebookLM claim-level check against source text (Round 2)',
             'R3': 'ChatGPT + Claude literature search, merged screening v1, targeted source checks, NotebookLM review of H-001..H-020 (Round 3)',
             'R4': 'Claude cross-domain search, team reconciliation, NotebookLM claim-level check against source text (Round 4)',
             'draft': 'none (team draft AM-UW 2026-12-05; not AI-verified)'}

# ------------------------------------------------------------------ source claims (verbatim)
src_rows = []
def add_src(cid, rnd, pub, tier, audit, ai, ready, access, loc, loc_level, fname, row, design='', pop='', lim='', unsup='', disc='', title=''):
    src_rows.append(dict(source_claim_id=cid, source_round=rnd, origin_pub_id=pub, candidate_tier=tier, audit_status=audit,
        ai_verification_status_raw=ai, readiness_raw=ready, access_level_raw=access, exact_location_raw=loc,
        location_level=loc_level, source_file=fname, original_row_json=json.dumps(row, ensure_ascii=False),
        _design=design, _pop=pop, _lim=lim, _unsup=unsup, _disc=disc))
R1p = {r['Publication ID']: r for r in rcsv(F['R1p'])}
for r in rcsv(F['R1c']):
    add_src(r['Claim ID'], 'R1', r['Publication ID'], r['Classification'], 'audited', r['Verification Status'], r['MVP Usage Guidance'],
            r['Source Access Level'], R1p[r['Publication ID']]['Exact Supporting Source Location'], 'publication', F['R1c'], r,
            r['Study Design'], r['Study Population'], r['Limitations & Uncertainty'], r['Unsupported Conclusions'], r['MVP Usage Guidance'])
for r in rcsv(F['R2c']):
    add_src(r['Claim ID'], 'R2', r['Publication ID'], 'Core', 'audited', r['Verification Status'], r['Readiness Tier'],
            r['Source Access Level'], r['Exact Supporting Source Location'], 'claim', F['R2c'], r,
            r['Study Design'], r['Study Population'], r['Limitations & Confounding Factors'], r['Unsupported Conclusions'], '')
R3p = {r['Publication ID']: r for r in rxlsx(f"{IN}/{F['R3p']}")}
for r in rxlsx(f"{IN}/{F['R3c']}"):
    st = r['Verification Status']; pend = st.startswith('Pending')
    ctx = r['Study Population and Clinical Context']; m = re.search(r'Design:\s*([^|]+)', ctx)
    add_src(r['Claim ID'], 'R3', r['Publication ID'], R3p[r['Publication ID']]['Classification'], 'preserved_unverified' if pend else 'audited',
            st, '', 'Full text' if not pend else 'not examined', r['Original Source Location'], 'claim', F['R3c'], r,
            m.group(1).strip() if m else '', ctx.split('|')[0].strip(), r['Limitations and Confounding Factors'], r['Unsupported Conclusions'],
            r['Discrepancies Between AI Interpretations'].replace('\n', ' / '))
for r in rcsv(F['R4c']):
    add_src(r['Claim ID'], 'R4', r['Publication ID'], 'Core', 'audited', r['Verification Status'], r['MVP Readiness Tier'],
            r['Source Access Level'], r['Exact Source Location'], 'claim', F['R4c'], r,
            r['Study Design'], r['Study Population'], r['Limitations & Confounders'], r['Unsupported Conclusions'],
            ('Citation accuracy: ' + r['Citation Accuracy']) if r['Citation Accuracy'] else '')
draft = {r['evidence_id']: r for r in rcsv('draft_evidence.csv')}
for eid, r in draft.items():
    add_src('draft:' + eid, 'draft', 'draft:' + eid, 'draft', 'not_audited', 'not verified', '', r['read_status'], '', 'none',
            'drafts/rules_evidence/evidence.csv @ main be54ab0', r, r['strength'], r['population'], r['notes'], '', '')
SRC = {s['source_claim_id']: s for s in src_rows}

# ------------------------------------------------------------------ publications
def digits(s):
    m = re.match(r'\s*(\d{5,9})\b', s or ''); return m.group(1) if m else ''
def doi_of(s):
    m = re.search(r'(10\.\d{4,9}/[^\s;|]+)', s or '')
    if not m: return ''
    d = m.group(1).rstrip('.,;')
    while d.endswith(')') and d.count(')') > d.count('('): d = d[:-1]
    return d.rstrip('.,;')
def norm_title(t): return re.sub(r'[^a-z0-9]+', ' ', (t or '').lower()).strip()
def guideline_code(s):
    m = re.search(r'\bNICE\b.*?\b(NG\d+)\b|\b(NG\d+)\b', s or '');
    return ('NICE ' + (m.group(1) or m.group(2))) if m else ''

pubs = []; alias_rows = []; key_index = {}
def find_or_add(rec, alias, rnd, id_system, classification='', role='', domains='', fname=''):
    keys = []
    if rec.get('pmid'): keys.append('pmid:' + rec['pmid'])
    if rec.get('doi'): keys.append('doi:' + rec['doi'].lower())
    if rec.get('guideline_code'): keys.append('code:' + rec['guideline_code'])
    if rec.get('isbn'): keys.append('isbn:' + rec['isbn'])
    nt = norm_title(rec.get('title'))
    if nt and not nt.startswith('publication h'): keys.append('title:' + nt)
    hit = next((key_index[k] for k in keys if k in key_index), None)
    if hit is None:
        hit = dict(pub_id=f'PUB-{len(pubs)+1:04d}', match_basis='', **{k: '' for k in PUBCOLS_DATA})
        pubs.append(hit)
    for k in PUBCOLS_DATA:  # fill blanks only; never overwrite
        if rec.get(k) and not hit.get(k): hit[k] = rec[k]
    for k in keys: key_index.setdefault(k, hit)
    hit.setdefault('_aliases', []).append(alias)
    hit['_rounds'] = sorted(set(hit.get('_rounds', [])) | {rnd})
    alias_rows.append(dict(pub_id=hit['pub_id'], alias_id=alias, source_round=rnd, id_system=id_system, classification=classification,
                           role_in_round=role, domains_in_round=domains, source_file=fname,
                           matched_on=(keys[0].split(':')[0] if keys else 'new')))
    return hit
PUBCOLS_DATA = ['title', 'authors', 'year', 'journal', 'pmid', 'pmcid', 'doi', 'isbn', 'guideline_code', 'publication_type',
                'source_url', 'full_text_file', 'notebook_import_status', 'version_date', 'bibliographic_raw', 'full_text_access',
                'erratum', 'verification_tier']
def tier_of(access):
    a = (access or '').lower()
    return 'verified_full_text' if 'full text' in a else 'abstract_only' if 'abstract' in a else 'unavailable' if 'unavail' in a else ''

for r in rcsv(F['R1p']):
    find_or_add(dict(title=r['Publication Title'], authors=r['Authors'], year=r['Year'][:4], pmid=digits(r['PMID']),
        doi=doi_of(r['DOI / Identifier']), isbn=r['DOI / Identifier'] if 'ISBN' in r['DOI / Identifier'] else '',
        guideline_code=guideline_code(r['Publication Title'] + ' ' + r['DOI / Identifier']), source_url=r['Original Source URL'],
        notebook_import_status=r['Notebook Import Status'], full_text_access=r['Source Access Level'],
        version_date='2026-07-07' if 'NG88' in r['DOI / Identifier'] else '',
        erratum='Erratum PMID 40617242' if 'Erratum' in r['PMID'] else '', verification_tier=tier_of(r['Source Access Level'])),
        r['Publication ID'], 'R1', 'verification file (R1)', 'Core', 'verified core publication', 'Iron', F['R1p'])
for r in rcsv(F['R2p']):
    find_or_add(dict(title=r['Publication Title'], authors=r['Authors'], year=r['Year'], pmid=digits(r['PMID']), doi=doi_of(r['DOI']),
        guideline_code=guideline_code(r['Publication Title'] + ' ' + r['PMID']), source_url=r['Original Source URL'],
        full_text_file=r['Imported Full-Text URL / File'], full_text_access=r['Source Access Level'],
        version_date='2023-10' if 'NG145' in r['PMID'] else '', verification_tier=tier_of(r['Source Access Level'])),
        r['Publication ID'], 'R2', 'verification file (R2)', 'Core', 'verified core publication', 'Thyroid', F['R2p'])
r3n = {r['Publication ID']: r for r in rxlsx(f"{IN}/{F['R3n']}")}
for pid, r in R3p.items():
    b = r['Bibliographic Information']; parts = [p.strip() for p in b.split('|')]
    title = parts[0] if not parts[0].startswith('Publication H-') else ''
    g = lambda lab: next((p.split(':', 1)[1].strip() for p in parts if p.startswith(lab + ':')), '')
    src = g('Source'); m = re.search(r'\((\d{4})[^)]*\)\s*$', src); yr = m.group(1) if m else ''
    ver = r['Source Verification Status']
    find_or_add(dict(title=title, authors=g('Authors'), year=yr, journal=re.sub(r'\s*\(\d{4}[^)]*\)\s*$', '', src), pmid=digits(g('PMID')),
        doi=doi_of(g('DOI')), guideline_code=guideline_code(b) if 'NICE' in b and 'PMID: N/A' in b else '', source_url=r['Direct Full-Text URL'],
        full_text_file=r['PDF URL'], bibliographic_raw=b, notebook_import_status=r3n.get(pid, {}).get('NotebookLM Source Action', ''),
        full_text_access='Full text' if ver.startswith('Verified') else '',
        verification_tier='verified_full_text' if ver.startswith('Verified') else 'listed_unverified'),
        pid, 'R3', 'verification file (R3)', r['Classification'], ver, 'Midlife', F['R3p'])
for r in rcsv(F['R4p']):
    find_or_add(dict(title=r['Publication Title'], authors=r['Authors'], year=r['Year'], journal=r['Journal / Source'], pmid=digits(r['PMID']),
        doi=doi_of(r['DOI']), source_url=r['Original Source URL'], full_text_access=r['Source Access Level'],
        verification_tier=tier_of(r['Source Access Level']) if not r['Publication ID'].startswith('D2') else 'reference_only'),
        r['Publication ID'], 'R4', 'verification file (R4)', 'Core' if not r['Publication ID'].startswith('D2') else 'cross-domain core reference',
        r['Cross-Domain References & Overlapping Publications'][:300], r['Cross-Domain References & Overlapping Publications'].split('.')[0][:120], F['R4p'])
for eid, r in draft.items():
    find_or_add(dict(title=re.split(r'\.\s', r['citation'], maxsplit=2)[1] if r['citation'].count('. ') >= 2 else r['citation'],
        authors=r['citation'].split('. ')[0], pmid=(re.search(r'PMID:(\d+)', r['identifier']) or [None, ''])[1],
        doi=doi_of(r['identifier']), bibliographic_raw=r['citation'], full_text_access=r['read_status'], verification_tier='draft_only'),
        'draft:' + eid, 'draft', 'team draft evidence.csv (AM-UW)', 'draft', 'cited by draft entry ' + eid, r['domain'], 'drafts/rules_evidence/evidence.csv')
# candidate workbooks (PROVISIONAL)
for rnd, path in CAND.items():
    for r in rxlsx(path, 'Candidates'):
        if not r.get('ID'): continue
        find_or_add(dict(title=r['Title'], authors=r['Authors'], year=r['Year'][:4], journal=r['Journal / Source'], pmid=digits(r['PMID']),
            doi=doi_of(r['DOI']), pmcid=r.get('PMCID', ''), source_url=r['Source URL'], publication_type=r['Publication type'],
            guideline_code=guideline_code(r['Title'] + ' ' + r['Journal / Source']), verification_tier='candidate_only'),
            r['ID'], rnd, 'Claude candidate workbook (PROVISIONAL)', r.get('MVP tier', ''), r.get('Subdomain', ''), r.get('Domains linked', r.get('Subdomain', '')), path.split('/')[-1])
    if rnd == 'R4':
        for r in rxlsx(path, 'Overlap_R1-R3'):
            if r.get('PMID') and digits(r['PMID']) and ('pmid:' + digits(r['PMID'])) in key_index:
                p = key_index['pmid:' + digits(r['PMID'])]
                alias_rows.append(dict(pub_id=p['pub_id'], alias_id=r['Prior ID'], source_round=r['Round'], id_system='prior-round candidate ID (from R4 overlap sheet)',
                    classification='', role_in_round='Retrieved again by Round 4 query ' + r['Retrieved again by Round 4 query'] + '; ' + r['Cross-domain role'][:200],
                    domains_in_round='cross-domain', source_file=path.split('/')[-1], matched_on='pmid'))
# aliases confirmed in review discussion but not present in the uploaded files
gar = key_index['pmid:38004184']
for a, rnd in [('THY-026', 'R2'), ('A01', 'R4')]:
    alias_rows.append(dict(pub_id=gar['pub_id'], alias_id=a, source_round=rnd, id_system='reconciliation ID (confirmed by user 2026-12-06)',
        classification='Supplementary (R2); Core reference (R4)', role_in_round='supplementary in R2; prioritised as cross-domain core reference in R4',
        domains_in_round='Iron x Thyroid', source_file='not in uploaded files; recorded from review discussion', matched_on='manual'))
# dedupe alias rows
seen = set(); alias_rows = [a for a in alias_rows if not ((a['pub_id'], a['alias_id'], a['source_round']) in seen or seen.add((a['pub_id'], a['alias_id'], a['source_round'])))]
ALIAS = {}
for a in alias_rows: ALIAS.setdefault(a['alias_id'], a['pub_id'])
PUB = {p['pub_id']: p for p in pubs}
# verification tier: best evidence across aliases
rank = ['verified_full_text', 'abstract_only', 'unavailable', 'listed_unverified', 'reference_only', 'draft_only', 'candidate_only', '']
for a in alias_rows:
    pass
for p in pubs:
    tiers = []
    for al in p['_aliases']:
        if al.startswith('IRON-R1') or al.startswith('T-') or al.startswith('X-') or al.startswith('H-') or al.startswith('D2'):
            pass
    p['verification_tier'] = p['verification_tier'] or 'candidate_only'
# overlaps / cohort families (from review files)
def P(alias): return ALIAS[alias]
overlaps = [
 ('IRON-R1-011', 'IRON-R1-013', 'includes_primary_study', 'ISS-R1-HR-011', 'Houston 2018 pools Vaucher 2012 (negative SMD = improvement)'),
 ('IRON-R1-012', 'IRON-R1-013', 'includes_primary_study', 'ISS-R1-HR-011', 'Yokoi 2017 pools Vaucher 2012 (positive ES = improvement); opposite sign convention to Houston'),
 ('IRON-R1-009', 'IRON-R1-010', 'includes_primary_study', 'ISS-R1-HR-011', 'Shamiya 2026 includes Beatrix 2022'),
 ('IRON-R1-009', 'IRON-R1-020', 'includes_primary_study', 'ISS-R1-HR-011', 'Shamiya 2026 includes Olsen 2010'),
 ('IRON-R1-017', 'IRON-R1-020', 'includes_primary_study', 'ISS-R1-HR-011', 'Treister-Goltzman 2022 includes Olsen 2010'),
 ('X-002', 'X-003', 'includes_primary_study', 'ISS-R4-HR-001', 'EPIC-Norfolk is one of the 16 cohorts in the IPD meta-analysis'),
 ('D2 T-033', 'X-004', 'includes_primary_study', 'ISS-R4-HR-002', 'Garofalo 2023 meta-analysis includes Di@bet.es (Maldonado-Araque 2018); separate publications, do not count twice'),
 ('H-011', 'H-012', 'includes_primary_study', 'ISS-R3-HR-06', 'Roster 2026 SR includes Endo 2023'),
 ('H-011', 'H-013', 'includes_primary_study', 'ISS-R3-HR-06', 'Roster 2026 SR includes Chaikittisilpa 2022'),
 ('H-011', 'H-016', 'includes_primary_study', 'ISS-R3-HR-06', 'Roster 2026 SR includes Ali 2011'),
 ('H-008', 'H-010', 'same_cohort', 'ISS-R3-HR-06', 'Both SWAN'),
 ('H-008', 'H-006', 'same_cohort', 'ISS-R3-HR-06', 'H-006 AMH review includes SWAN AMH sub-study'),
 ('T-010', 'T-013', 'same_cohort', 'ISS-R2-HR-07', 'Both DanThyr'),
 ('T-012', 'T-013', 'same_cohort', 'ISS-R2-HR-07', 'Same DanThyr overt hypothyroidism case-control cohort (140 vs 560); one evidence unit'),
 ('H-005', 'draft:EV-MID-01', 'parallel_publication', 'ISS-R3-HR-06', 'STRAW+10 JCEM (canonical) and Menopause 2012 (PMID 22343510) publish the same consensus; also Fertil Steril (22341880) and Climacteric (22338612)'),
 ('IRON-R1-016', 'T-015', 'same_publication', '', 'Durusu Turkoglu 2024 verified in both R1 and R2 (one pub_id)'),
]
overlap_rows = [dict(pub_id_a=P(a), alias_a=a, pub_id_b=P(b), alias_b=b, relation=rel, issue_id=iss, note=n) for a, b, rel, iss, n in overlaps]
for a, b, rel, iss, n in overlaps:
    pa, pb = PUB[P(a)], PUB[P(b)]
    if rel == 'includes_primary_study': pa['includes_pub_ids'] = ';'.join(filter(None, [pa.get('includes_pub_ids', ''), pb['pub_id']]))
    if rel == 'parallel_publication': pb['parallel_publication_of'] = pa['pub_id']
for al, fam in [('H-008', 'SWAN'), ('H-010', 'SWAN'), ('T-010', 'DanThyr'), ('T-012', 'DanThyr'), ('T-013', 'DanThyr'), ('X-001', 'UK Biobank'),
                ('IRON-R1-008', 'NHANES'), ('X-013', 'NHANES'), ('X-003', 'EPIC-Norfolk'), ('X-004', 'Di@bet.es'), ('X-012', 'CoLaus; PREVEND')]:
    PUB[P(al)]['cohort_family'] = fam
PUB[P('H-015')]['coi_flag'] = 'Industry-funded supplement (Procter & Gamble); ISS-R3-HR-08'
PUB[P('H-001')]['notes'] = 'Uploaded PDF is the Version of Record (Arch Gynecol Obstet 2026;313:326); web page had shown an accepted-manuscript notice (MC-127, ISS-R3-HR-07)'
PUB[P('H-009')]['erratum'] = 'Erratum PMID 40780237 not yet read (ISS-R3-HR-05)'
PUB[P('H-017')]['erratum'] = 'Comment PMID 12000401 not yet read (ISS-R3-HR-04)'
PUB[P('T-004')]['erratum'] = '2017 and 2025 errata; scope not checked (ISS-R2-HR-08)'
PUB[P('T-005')]['erratum'] = '2013 erratum; scope not checked (ISS-R2-HR-08)'
PUB[P('T-007')]['erratum'] = '3 correspondence letters (July 2026) not read (ISS-R2-HR-08)'
for al, code in [('IRON-R1-005', 'NICE NG88'), ('T-002', 'NICE NG145'), ('H-004', 'NICE NG23'), ('IRON-R1-002', 'WHO 2024 Hb guideline'), ('IRON-R1-004', 'WHO 2020 ferritin guideline')]:
    PUB[P(al)]['guideline_code'] = code
# journal fill from candidate workbooks already done via find_or_add (blank-only fill)
JOURNAL_FIX = {'IRON-R1-002': ('World Health Organization (Geneva)', ''), 'IRON-R1-004': ('World Health Organization (Geneva)', ''),
    'IRON-R1-005': ('NICE guideline NG88', 'updated 2021'), 'T-002': ('NICE guideline NG145', 'updated 2023'), 'H-004': ('NICE guideline NG23', 'updated 2024'),
    'IRON-R1-011': ('Nutrients', ''), 'IRON-R1-013': ('CMAJ', ''), 'T-001': ('Br J Dermatol', ''), 'T-003': ('Eur Thyroid J', ''),
    'T-008': ('Thyroid', ''), 'T-013': ('Eur J Endocrinol', '')}
def short_authors(a):
    a = re.sub(r'\s*\(.*?\)', '', a or '').strip().rstrip('.')
    etal = bool(re.search(r'\bet al\b', a)); a = re.sub(r',?\s*\bet al\b\.?', '', a).strip()
    parts = [x.strip() for x in a.split(',') if x.strip() and not x.strip().lower().startswith('et al')]
    if not parts: return ''
    if len(parts) == 1: return parts[0] + (', et al' if etal else '')
    return ', '.join(parts[:3]) + (', et al' if len(parts) > 3 or etal else '')
def link_of(p):
    if p.get('doi'): return 'https://doi.org/' + p['doi']
    if p.get('pmid'): return f"https://pubmed.ncbi.nlm.nih.gov/{p['pmid']}/"
    return p.get('source_url', '')
def journal_parts(p):
    for al in p['_aliases']:
        if al in JOURNAL_FIX: return JOURNAL_FIX[al]
    j = re.sub(r'\s*\((PMCID|Erratum|also|online|updated)[^)]*\)', '', p['journal'] or '').strip()
    m = re.match(r'(.*?[A-Za-z.\])])\s+(\d.*)$', j)
    return (m.group(1).strip(), m.group(2).strip()) if m else (j, '')
def citation_of(p):
    au = short_authors(p['authors']); t = (p['title'] or '').strip()
    if t and t[-1] not in '.?!': t += '.'
    j, vol = journal_parts(p)
    tail = (j + '. ' if j else '') + (p['year'] or '') + ((';' + vol) if vol and not vol.startswith('updated') else (' (' + vol + ')' if vol else ''))
    s = ' '.join(x for x in [au + '.' if au else '', t, tail.strip() + '.' if tail.strip() else ''] if x)
    ids = []
    if p.get('pmid'): ids.append('PMID: ' + p['pmid'])
    if p.get('doi'): ids.append('DOI: ' + p['doi'])
    return s + (' ' + '; '.join(ids) if ids else '')
PUB[P('T-002')]['year'] = '2019'
for p in pubs:
    p['display_link'] = link_of(p); p['display_citation'] = citation_of(p)
    p['origin_pub_ids'] = ';'.join(dict.fromkeys(a['alias_id'] for a in alias_rows if a['pub_id'] == p['pub_id']))
    p['source_rounds'] = ';'.join(p.get('_rounds', []))
    p['retraction_checked_on'] = AI_DATE if p['verification_tier'] in ('verified_full_text', 'candidate_only', 'abstract_only', 'unavailable') else ''
    p['retracted'] = 'no (per round verification sheets)' if p['retraction_checked_on'] else 'not checked'

# ------------------------------------------------------------------ claims
CUR = (curation_iron.CLAIMS + curation_iron.LEGACY + curation_thy.CLAIMS + curation_thy.LEGACY +
       curation_mid.CLAIMS + curation_mid.SAFETY + curation_mid.LEGACY + curation_xd.CLAIMS)
METADATA = curation_thy.METADATA + curation_mid.METADATA + curation_xd.METADATA
used = {s for c in CUR for s, *_ in c['src']} | {m[0] for m in METADATA}
# auto claims for preserved, unaudited R3 rows (no splitting until verified)
n = 54
for s in src_rows:
    if s['source_round'] == 'R3' and s['audit_status'] == 'preserved_unverified' and s['source_claim_id'] not in used:
        row = json.loads(s['original_row_json'])
        CUR.append(C(f'EV-MID-{n}', src=[(s['source_claim_id'], 'as_is', '', 'original')], pubs=[(s['origin_pub_id'], 'primary')],
            type='unclassified', dir='not_assessed', text='UNVERIFIED (preserved, not audited): ' + row['Candidate Scientific or Clinical Claim'],
            ready='not_audited', ai='not_verified', dom='midlife', scope='research_only',
            noexport='Preserved non-Core claim; not audited (atomic splitting deferred until verification)'))
        n += 1
# legacy entries derive from their draft rows
for c in CUR:
    if c['evidence_id'] in draft:
        c['src'].append(('draft:' + c['evidence_id'], 'as_is', '', 'original' if c['claim_version'] == 1 else 'revised_v2'))

# standalone wording: each exported row is displayed on its own, so no "in the same study" references
ONE_FIX = {
 'EV-IRON-30': 'In 554 non-anaemic menstruating women, ferritin of 50 ug/L or less was not linked to recent hair loss after adjustment.',
 'EV-IRON-31': 'In 554 non-anaemic menstruating women, fatigue was not linked to ferritin at any cut-off studied.',
 'EV-IRON-32': 'In 554 non-anaemic menstruating women, ferritin of 50 ug/L or less was linked to restless legs (OR 2.82).',
 'EV-IRON-42': 'In Chinese women aged 15 to 40, ferritin in female pattern hair loss did not differ from healthy controls.',
 'EV-IRON-43': 'In Chinese women aged 15 to 40, ferritin separated telogen effluvium from healthy controls only moderately (AUC 0.735); no validated diagnostic cut-off resulted.',
 'EV-THY-34': 'In a Danish case-control study, the more hypothyroid symptoms a person had, the more likely overt hypothyroidism was; single symptoms were weak signals.',
 'EV-MID-27': 'A systematic review found that very low or undetectable AMH can help in diagnosing premature ovarian insufficiency.',
 'EV-MID-30': 'In the US SWAN cohort, oestradiol stayed stable until about 2 years before the final period, so FSH and oestradiol do not change together.',
 'EV-MID-31': 'In the US SWAN cohort, obesity blunted the FSH rise and changed oestradiol levels across the menopause transition.',
 'EV-MID-33': 'In Australian women aged 40 to 69, low mood, poor memory, anxiety, aches and low energy were already common before menopause and did not mark the start of the transition.',
 'EV-MID-35': 'In the US SWAN cohort, the odds of prolonged and heavy bleeding episodes rose with each stage of the menopause transition.',
 'EV-MID-40': 'In Thai postmenopausal women aged 50 to 65, a BMI of 25 or more was linked to female pattern hair loss after adjustment (aOR 2.65).',
 'EV-MID-41': 'In Thai postmenopausal women aged 50 to 65, years since menopause were not significantly linked to female pattern hair loss after adjustment.',
 'EV-MID-42': 'In Thai postmenopausal women aged 50 to 65, testosterone levels did not differ between those with and without female pattern hair loss.',
 'EV-MID-48': 'In 758 postmenopausal northern European women, frontal or temple hair loss went with more facial hair, while diffuse thinning went with older age.',
 'EV-MID-53': 'A systematic review concluded that many cases labelled chronic telogen effluvium are likely early female pattern hair loss or shedding from an unidentified cause.',
 'EV-MID-44': 'An Androgen Excess and PCOS Society report advises clinical assessment of female pattern hair loss with a check for androgen excess; iron and thyroid tests are optional.',
 'EV-XD-05': 'In pooled cohorts followed for about 6 years, thyroid dysfunction did not clearly increase the risk of developing anaemia (borderline for subclinical hypothyroidism).',
 'EV-XD-13': 'In a small trial in menopausal women with treated hypothyroidism, oestradiol gel through the skin did not change thyroid test results.',
 'EV-THY-27': 'In adults taking high-dose biotin, some thyroid immunoassay platforms gave falsely altered results, worst 2 hours after a dose; mass spectrometry was unaffected.',
}
CONCEPT_ADD = {'EV-MID-17': ['STAGE_IRREGULAR'], 'EV-MID-26': ['STAGE_IRREGULAR'], 'EV-MID-31': ['STAGE_IRREGULAR', 'STAGE_POSTMENO']}
for c in CUR:
    e = c['evidence_id']
    if e in ONE_FIX: c['claim_one_line'] = ONE_FIX[e]
    for k in CONCEPT_ADD.get(e, []):
        if k not in c['concept_ids']: c['concept_ids'].append(k)
CL = {c['evidence_id']: c for c in CUR}

DESIGN_MAP = [('mendelian', 'MR'), ('individual participant', 'IPD_MA'), ('ipd', 'IPD_MA'), ('cochrane', 'systematic_review_MA'),
    ('meta-analysis', 'systematic_review_MA'), ('systematic review', 'systematic_review_MA'), ('rapid recommendation', 'guideline'),
    ('guideline', 'guideline'), ('committee', 'expert_consensus'), ('consensus', 'expert_consensus'), ('task force', 'expert_consensus'),
    ('randomi', 'RCT'), ('rct', 'RCT'), ('case-control', 'case_control'), ('case control', 'case_control'), ('controlled', 'case_control'),
    ('cohort', 'cohort'), ('prospective', 'cohort'), ('longitudinal', 'cohort'), ('cross-sectional', 'cross_sectional'),
    ('survey', 'cross_sectional'), ('case series', 'case_series'), ('case report', 'case_series'), ('review', 'narrative_review'),
    ('cme', 'narrative_review'), ('retrospective', 'cohort')]
def design_of(text, pubtype=''):
    t = (text + ' ' + pubtype).lower()
    for k, v in DESIGN_MAP:
        if k in t: return v
    return 'not_recorded'
OVERRIDE_DESIGN = {'T-009': 'lab_method', 'X-009': 'RCT', 'X-008': 'expert_consensus', 'H-014': 'expert_consensus', 'H-018': 'narrative_review',
                   'H-019': 'narrative_review', 'H-015': 'narrative_review', 'H-005': 'expert_consensus', 'T-006': 'guideline', 'X-014': 'cohort'}
SEX_MIXED = re.compile(r'\b(men|male|adults?|patients|individuals|children|participants|people|persons)\b', re.I)

claims_rows = []; deriv_rows = []; cs_rows = []
for c in CUR:
    eid = c['evidence_id']; srcs = [SRC[s] for s, *_ in c['src']]
    real = [s for s in srcs if s['source_round'] != 'draft'] or srcs
    prim_alias = next((a for a, r in c['pubs'] if r == 'primary'), None)
    prim_pid = ALIAS[prim_alias]
    design_src = next((s for s in real if s['origin_pub_id'] == prim_alias), None)
    design = OVERRIDE_DESIGN.get(prim_alias) or design_of(design_src['_design'] if design_src else (draft.get(prim_alias.replace('draft:', ''), {}).get('strength', '') if prim_alias.startswith('draft:') else ''),
                                                       PUB[prim_pid].get('publication_type', ''))
    pop = ' | '.join(dict.fromkeys(s['_pop'] for s in real if s['_pop']))
    lim = c['lim'] or ' | '.join(dict.fromkeys(s['_lim'] for s in real if s['_lim']))
    uns = ' | '.join(dict.fromkeys(([c['unsup']] if c['unsup'] else []) + [s['_unsup'] for s in real if s['_unsup']]))
    disc = ' | '.join(dict.fromkeys(s['_disc'] for s in real if s['_disc']))
    rounds = sorted({s['source_round'] for s in srcs})
    sex = 'mixed' if SEX_MIXED.search(pop) and not re.search(r'^\s*(women|female)', pop, re.I) else ('female' if re.search(r'women|female|menstruat|menopaus', pop + ' ' + c['claim_text'], re.I) else 'mixed')
    prov = '; '.join(f"{s} ({d}{(' ' + p) if p else ''}, {w})" for s, d, p, w in c['src'])
    export = bool(c['claim_one_line']) and not c['noexport']
    claims_rows.append(dict(
        evidence_id=eid, claim_version=c['claim_version'], record_status=c['record_status'], superseded_by='',
        domain_primary=c['domain_primary'], domains_linked=c['domains_linked'], claim_type=c['claim_type'], claim_text=c['claim_text'],
        claim_one_line=c['claim_one_line'], finding_direction=c['finding_direction'], effect_summary=c['effect_summary'], values_on_hold='',
        population=pop, sex=sex, age_min='', age_max='', life_stage=c['life_stage'] or ['not_stated'], setting='', exclusions='',
        applies_when=c['applies_when'], hair_phenotype=c['hair_phenotype'], hair_outcome_measured=bool(c['hair_phenotype']) or any(x.startswith('HAIR_') for x in c['concept_ids']),
        biomarkers=c['biomarkers'], concept_ids=c['concept_ids'],
        study_design=design, source_reported_certainty=c['source_reported_certainty'], methodological_credibility='', precision='',
        directness='direct' if c['ai_verification_status'] in ('supported', 'partially_supported') else 'not_assessed',
        consistency='', applicability='', evidence_grade='', effect_sign_convention=c['effect_sign_convention'],
        limitations=lim, unsupported_conclusions=uns, clinician_summary='', patient_summary='',
        output_scope=c['output_scope'], contains_treatment_content=c['contains_treatment_content'],
        mvp_readiness=c['mvp_readiness'], mvp_export=export, mvp_exclusion_reason=c['noexport'] or ('' if export else 'No display wording'),
        ai_verification_status=c['ai_verification_status'], ai_verification_method='; '.join(AI_METHOD[r] for r in rounds),
        ai_verified_on='' if c['ai_verification_status'] == 'not_verified' else AI_DATE, ai_discrepancy_notes=disc,
        human_review_status='not_reviewed', human_reviewer='', human_reviewed_on='', clinician_review_status='not_reviewed', next_review_due='',
        provenance=prov, origin_claim_ids=[s for s, *_ in c['src']], origin_pub_ids=list(dict.fromkeys(a for a, _ in c['pubs'])),
        display_pub_id=prim_pid, reviewer_notes=c['reviewer_notes'], legacy_mapping=c['legacy'] or '',
        created_on=BUILD_DATE, last_changed_on=BUILD_DATE))
    for s, d, p, w in c['src']:
        deriv_rows.append(dict(source_claim_id=s, evidence_id=eid, derivation=d, part=p, wording_used=w, derived_by='Claude (evidence build), pending human review', derived_on=BUILD_DATE, note=''))
    for a, role in c['pubs']:
        pid = ALIAS[a]; srow = next((s for s in srcs if s['origin_pub_id'] == a), None)
        if srow:
            loc, lvl, frm, acc = srow['exact_location_raw'], srow['location_level'], srow['source_file'], srow['access_level_raw']
        elif a in R1p:
            loc, lvl, frm, acc = R1p[a]['Exact Supporting Source Location'], 'publication', F['R1p'], R1p[a]['Source Access Level']
        else:
            other = next((s for s in src_rows if s['origin_pub_id'] == a and s['audit_status'] == 'audited'), None)
            loc, lvl, frm, acc = (other['exact_location_raw'], 'publication', other['source_file'] + ' (location of a sibling claim row)', other['access_level_raw']) if other else ('not recorded', 'none', '', '')
        acc_r4 = json.loads(srow['original_row_json']).get('Citation Accuracy', '') if srow else ''
        cs_rows.append(dict(evidence_id=eid, pub_id=pid, alias_id=a, source_role=role, display_source=(role == 'primary' and pid == prim_pid),
            exact_location=loc, location_level=lvl, location_from=frm, access_level_used=acc, citation_accuracy=acc_r4,
            verified_by='NotebookLM (AI); not human-verified' if (srow and srow['audit_status'] == 'audited') else ('not verified' if a.startswith('draft:') else 'AI-verified via sibling row' if lvl == 'publication' else 'not verified'),
            verified_on=AI_DATE if lvl in ('claim', 'publication') and not a.startswith('draft:') else ''))
for s, note, targets in METADATA:
    for t in targets:
        deriv_rows.append(dict(source_claim_id=s, evidence_id=t, derivation='metadata', part='', wording_used='original', derived_by='Claude (evidence build), pending human review', derived_on=BUILD_DATE, note=note))
CLR = {r['evidence_id']: r for r in claims_rows}

# ------------------------------------------------------------------ review issues
ISSUE_TYPE = [('unit', 'unit_error'), ('relevance-only', 'scope_reformulation'), ('scope', 'scope_reformulation'), ('erratum', 'errata_pending'),
    ('errata', 'errata_pending'), ('abstract-only', 'full_text_unavailable'), ('unavailable', 'full_text_unavailable'), ('paywall', 'full_text_unavailable'),
    ('guideline', 'guideline_divergence'), ('conflicting', 'conflicting_evidence'), ('overlap', 'overlapping_studies'), ('selection bias', 'selection_bias'),
    ('unsupported wording', 'unsupported_wording'), ('coi', 'coi'), ('mismatch', 'disputed_value'), ('disputed', 'disputed_value'),
    ('inconsistency', 'internal_inconsistency'), ('discrepancy', 'internal_inconsistency'), ('typo', 'internal_inconsistency'),
    ('publisher', 'internal_inconsistency'), ('population', 'scope_reformulation'), ('print anomaly', 'disputed_value')]
def itype(cat):
    c = cat.lower()
    return next((v for k, v in ISSUE_TYPE if k in c), 'other')
BLOCKING = {'ISS-R1-HR-004', 'ISS-R1-HR-005', 'ISS-R1-HR-006', 'ISS-R2-HR-02', 'ISS-R2-HR-03', 'ISS-R2-HR-09', 'ISS-R4-HR-008'}
issues = []; ilinks = []
def expand_ids(s):
    out = []
    for tok in re.split(r'[,;/]|\bvs\b|&', s):
        tok = tok.strip()
        m = re.match(r'(R\d-C)(\d{3})\.\.(\d{3})$', tok)
        if m:
            out += [f'{m.group(1)}{i:03d}' for i in range(int(m.group(2)), int(m.group(3)) + 1)]; continue
        for x in re.findall(r'R\d-C\d{3}|MC-\d{3}|X-\d{3}-C[LG]|IRON-R1-\d{3}|\bT-\d{3}\b|\bH-\d{3}\b|\bX-\d{3}\b(?!-C)|D2 T-033', tok):
            out.append(x)
    return out
def add_issue(rnd, oid, cat, pubs_s, claims_s, desc, excl, retained, judg, action):
    iid = f'ISS-{rnd}-{oid}'
    issues.append(dict(issue_id=iid, origin_issue_id=oid, source_round=rnd, issue_type=itype(cat), category_raw=cat, description=desc,
        excluded_values_raw=excl, retained_findings=retained, judgment_required=judg, recommended_action=action,
        blocks_mvp=iid in BLOCKING, status='open', resolution='', resolved_by='', resolved_on=''))
    for x in expand_ids(pubs_s) + expand_ids(claims_s):
        kind = 'source_claim' if (x in SRC) else 'publication'
        ilinks.append(dict(issue_id=iid, linked_kind=kind, linked_id=x, pub_id=ALIAS.get(x, '') if kind == 'publication' else ALIAS.get(SRC[x]['origin_pub_id'], '')))
for r in rcsv(F['R1i']):
    add_issue('R1', r['Issue ID'], r['Category'], r['Publication ID(s)'], r['Claim ID(s)'], r['Discrepancy / Issue Description'], r['Do Not Use in MVP'], '', r['Recommended Resolution / Clinical Judgment Required'], '')
for r in rcsv(F['R2i']):
    add_issue('R2', r['Issue ID'], r['Issue Type'], r['Affected Publication(s)'], r['Affected Claim ID(s)'], r['Discrepancy / Conflict Summary'], r['Disputed Values Excluded from MVP'], r['Independently Supported Findings Retained'], r['Required Human / Clinical Judgment'], '')
wb = openpyxl.load_workbook(f"{IN}/{F['R3i']}", read_only=True)
grab = False
for row in wb.worksheets[0].iter_rows(values_only=True):
    row = ['' if v is None else str(v) for v in row]
    if row[0].startswith('4. UNRESOLVED'): grab = True; continue
    if grab and row[0].startswith('HR-'):
        handling = row[4]
        add_issue('R3', row[0], row[1], row[2], row[2], row[3], handling.split('| Action:')[0], '', handling, handling.split('| Action:')[-1].strip())
for r in rcsv(F['R4i']):
    add_issue('R4', r['Issue ID'], r['Category'], r['Related Publication ID(s)'], r['Related Claim ID(s)'], r['Description of Issue / Discrepancy'], r['Disputed Values (Exclude from MVP)'], r['Independently Supported Qualitative Finding (Retain)'], r['Clinical / Scientific Judgment Required'], r['Recommended Action for Claude Dataset'])
# evidence-level links
src2ev = collections.defaultdict(set)
for d in deriv_rows: src2ev[d['source_claim_id']].add(d['evidence_id'])
for l in list(ilinks):
    if l['linked_kind'] == 'source_claim':
        for e in sorted(src2ev[l['linked_id']]):
            ilinks.append(dict(issue_id=l['issue_id'], linked_kind='evidence', linked_id=e, pub_id=l['pub_id']))
seen = set(); ilinks = [l for l in ilinks if not (tuple(l.values()) in seen or seen.add(tuple(l.values())))]

# ------------------------------------------------------------------ excluded values
EXV = [  # (evidence_id or '', pub alias, issue, quoted value, check strings, location, mvp_use, reason)
 ('EV-IRON-01', 'IRON-R1-017', 'ISS-R1-HR-001', 'MD = -18.51 ng/dL (95% CI -25.85 to -11.16); outlier-excluded -18.23; premenopausal -20.65', ['18.51', '18.5', '18.23', '20.65', 'ng/dL'], 'Abstract; Results', 'exclude', 'Printed unit ng/dL almost certainly ng/mL; do not silently convert'),
 ('EV-IRON-02', 'IRON-R1-017', 'ISS-R1-HR-001', 'Cut-offs printed as 10-15 ng/dL and 30-40 ng/dL', ['ng/dL'], 'Abstract; Results', 'exclude', 'Unit error on cut-offs'),
 ('EV-IRON-33', 'IRON-R1-011', 'ISS-R1-HR-002', 'Secondary ferritin MD 9.23 umol/L (6.48 to 11.97)', ['9.23'], 'Abstract', 'exclude', 'Implausible ferritin unit'),
 ('EV-IRON-39', 'IRON-R1-015', 'ISS-R1-HR-003', 'Unadjusted p-value: narrative "P = 049" vs Table II 0.032', ['049', '0.032'], 'Results text vs Table II', 'exclude', 'Internal discrepancy'),
 ('EV-IRON-25', 'IRON-R1-006', 'ISS-R1-HR-004', 'Threshold 24.8 ug/L (24.4-25.2) in women; 22.1 ug/L in children; ID prevalence 36.0% vs 20.1%', ['24.8', '36.0%', '20.1%'], 'Abstract (erratum unread)', 'exclude', 'Erratum PMID 40617242 unverified'),
 ('EV-IRON-38', 'IRON-R1-014', 'ISS-R1-HR-005', 'Ferritin SMD -0.57 (-1.01 to -0.12); vitamin D SMD -0.87', ['-0.57', '0.57'], 'Abstract', 'exclude', 'Abstract only; full text embargoed'),
 ('EV-IRON-45', 'IRON-R1-021', 'ISS-R1-HR-006', 'Full-text details (treatment duration, dosing, biopsy)', [], 'Full text not read', 'exclude', 'Abstract only; n=5'),
 ('EV-IRON-15', 'IRON-R1-001', 'ISS-R1-HR-007', 'Sensitivity/specificity 38%/88% and 91%/70% (evidence profile)', ['38%/88%', '91%/70%'], 'Supplemental evidence profiles', 'exclude', 'Do not match main text; supplement unread'),
 ('EV-IRON-09', 'IRON-R1-009', 'ISS-R1-HR-008', 'VO2max P=0.05 (abstract) vs p=0.053 (Table 1); Cochran Q P=0.38 vs 0.682', ['P=0.05'], 'Abstract vs Table 1', 'use_with_flag', 'Rounding/inconsistency; cite Table 1 if quoted'),
 ('EV-IRON-43', 'IRON-R1-019', 'ISS-R1-HR-008', 'Table 3 OR = 1.027 with B = -0.026 (TE vs FAGA)', ['1.027'], 'Table 3', 'exclude', 'Reference-group coding ambiguous'),
 ('EV-IRON-26', 'IRON-R1-007', 'ISS-R1-HR-009', 'Table 2 caption 981 participants (true n=964)', ['981'], 'Table 2 caption', 'exclude', 'Typo; use 964'),
 ('EV-IRON-37', 'IRON-R1-013', 'ISS-R1-HR-009', 'Age range 18-53 (abstract) vs 18-50 (methods)', ['18-53'], 'Abstract vs Methods', 'use_with_flag', 'Minor inconsistency'),
 ('EV-IRON-44', 'IRON-R1-020', 'ISS-R1-HR-009', 'Postmenopausal CTE n=40 in text (Table I n=38)', ['n=40'], 'Results text', 'exclude', 'Typo; use 38'),
 ('EV-THY-29', 'T-009', 'ISS-R2-HR-01', 'Table 4 Abbott Architect fT4 D1 2h: 0.15 (0.09), 1%, p<0.001', ['0.15 (0.09)'], 'Table 4', 'exclude', 'Conflicts with narrative and Table 1'),
 ('EV-THY-38', 'T-017', 'ISS-R2-HR-02', 'Adjusted OR for hair-shaft abnormalities 3.24 (abstract) vs 2.02 (results)', ['3.24', '2.02'], 'Abstract vs Results', 'exclude', 'Internal discrepancy'),
 ('EV-THY-35', 'T-014', 'ISS-R2-HR-03', '50.4% of TE patients with thyroid dysfunction; "common cause of TE"', ['50.4%', 'common cause'], 'Abstract; title', 'exclude', 'Selection artefact; causal overreach'),
 ('EV-THY-24', 'T-007', 'ISS-R2-HR-09', 'Abstract values: 48.5% SCH and 31.2% subclinical hyperthyroidism reclassified', ['48.5%', '31.2%'], 'Abstract only', 'exclude', 'Full text unavailable'),
 ('EV-THY-32', 'T-012', 'ISS-R2-HR-09', 'DOR 1.99 (women) vs 7.99 (men)', ['1.99', '7.99'], 'Abstract only', 'exclude', 'Full text unavailable'),
 ('EV-THY-41', 'T-019', 'ISS-R2-HR-09', 'Abstract metrics (17 studies; 262,581 vs 1,302,655)', ['262,581'], 'Abstract only', 'exclude', 'Full text unavailable'),
 ('EV-THY-43', 'T-043', 'ISS-R2-HR-09', '4.6% thyroid dysfunction in 3,028 TE patients', ['4.6%'], 'Abstract only', 'exclude', 'Full text unavailable'),
 ('EV-THY-26', 'T-008', 'ISS-R2-HR-08', 'Exact age-band TSH cut-offs (Supplementary Tables S1-S6)', [], 'Online supplement (unread)', 'exclude', 'Not extracted'),
 ('EV-MID-52', 'H-020', 'ISS-R3-HR-02', '18 studies / 1,628 cases (abstract) vs 20 articles / 1,758 patients (results)', ['1,628', '1,758', '18 studies', '20 articles'], 'Abstract vs Section 3.2 / Fig 1', 'exclude', 'Internal count discrepancy'),
 ('EV-MID-51', 'H-017', 'ISS-R3-HR-04', 'Dispersion +/-61.3 and +/-55.1 hairs/cm2 (printed as SEM)', ['61.3', '55.1'], 'Results', 'exclude', 'SEM vs SD print anomaly'),
 ('EV-MID-32', 'H-009', 'ISS-R3-HR-05', 'Hot flushes 8.8% -> 37.3% (aPR 4.74); vaginal dryness aPR 2.54', ['8.8%', '37.3%', '4.74', '2.54'], 'Summary; Tables 1-2', 'use_with_flag', 'Erratum PMID 40780237 unread'),
 ('EV-MID-18', 'H-003', 'ISS-R3-HR-01', 'Candidate wording "women 25-39" (guideline: <40 years)', ['25-39', '25–39'], 'Candidate claim MC-005', 'exclude', 'Citation error'),
 ('EV-XD-04', 'X-002', 'ISS-R4-HR-005', '51.0% women (text) vs 52.9% (Table 1)', ['51.0%', '52.9%'], 'Results vs Table 1', 'exclude', 'Internal discrepancy'),
 ('EV-XD-07', 'X-004', 'ISS-R4-HR-005', '1,793 men (text) vs 1,767 (Table 1)', ['1,793', '1,767'], 'Results p.3 vs Table 1', 'exclude', 'Internal discrepancy'),
 ('EV-XD-18', 'X-011', 'ISS-R4-HR-003', 'Ferritin slopes 2.10/20.27/9.34 (abstract) vs 1.945/20.732/9.354 (Table 2)', ['20.27', '20.732', '9.354', '9.34', '1.945'], 'Abstract vs Table 2', 'exclude', 'Internal discrepancy'),
 ('EV-XD-20', 'X-012', 'ISS-R4-HR-004', 'Table 2 header "CoLaus (n = 1967)"', ['1967', '1,967'], 'Table 2 header', 'exclude', 'Typo; true N=1,679'),
 ('EV-XD-12', 'X-009', 'ISS-R4-HR-006', 'Units printed as mg/dL and mg/mL for total T4/TBG', ['mg/dL', 'mg/mL'], 'Abstract; Table 2', 'exclude', 'Unit misprint; figures use ug/dL'),
 ('EV-XD-06', 'X-003', 'ISS-R4-HR-008', 'Abstract values (Hb -0.22 g/dL; HR 0.99)', ['-0.22'], 'Abstract only', 'exclude', 'Full text unavailable'),
 ('EV-XD-08', 'X-005', 'ISS-R4-HR-008', 'TSH 1.6 to 5.4 mU/L', ['5.4'], 'Abstract only', 'exclude', 'Full text unavailable'),
 ('EV-XD-25', 'X-016', 'ISS-R4-HR-008', '59% vs 48% ferritin <40 ug/L', ['59%'], 'Abstract only', 'exclude', 'Full text unavailable'),
 ('EV-XD-02', 'X-001', '', 'Suppl. Table 2 (lowest-tertile reference): TSH highest tertile OR 1.04 [1.00-1.08]', ['1.04'], 'Supplementary Table 2', 'use_with_flag', 'Different reference category; DIO3OS exploratory'),
]
exv_rows = [dict(value_id=f'XV-{i+1:03d}', evidence_id=e, pub_id=ALIAS[a], issue_id=iss, quoted_value=q, check_strings='|'.join(cs), location=loc, mvp_use=u, reason=rsn, resolved_value='')
            for i, (e, a, iss, q, cs, loc, u, rsn) in enumerate(EXV)]
for x in exv_rows:
    if x['evidence_id'] in CLR:
        r = CLR[x['evidence_id']]; r['values_on_hold'] = '; '.join(filter(None, [r['values_on_hold'], f"{x['value_id']}: {x['quoted_value']} ({x['mvp_use']})"]))

# ------------------------------------------------------------------ thresholds
TH = [  # evidence_id, alias, biomarker, op, value, high, unit, role, applies_when, strength, location
 ('EV-IRON-10', 'IRON-R1-001', 'Ferritin', '<=', '30', '', 'ng/mL', 'diagnostic', 'Adults incl. menstruating; no inflammation', 'Conditional; low certainty', 'Rec 2-3'),
 ('EV-IRON-11', 'IRON-R1-001', 'Ferritin', '<=', '50', '', 'ng/mL', 'diagnostic', 'Symptoms of iron deficiency or ongoing risk factors', 'Remark; low certainty', 'Rec 2-3 remarks; Table 1'),
 ('EV-IRON-14', 'IRON-R1-001', 'Ferritin', '<', '100', '', 'ng/mL', 'diagnostic', 'Adults with anaemia of inflammation (ASH Rec 5); with TSAT', 'Conditional; very low certainty', 'Rec 5'),
 ('EV-IRON-14', 'IRON-R1-001', 'TSAT', '<', '20', '', '%', 'diagnostic', 'Adults with anaemia of inflammation (ASH Rec 5); with ferritin', 'Conditional; very low certainty', 'Rec 5'),
 ('EV-IRON-17', 'IRON-R1-002', 'Hb', '<', '120', '', 'g/L', 'diagnostic', 'Non-pregnant women 15-65 y', 'WHO guideline', 'Table 2'),
 ('EV-IRON-20', 'IRON-R1-004', 'Ferritin', '<', '15', '', 'ug/L', 'diagnostic', 'Apparently healthy, age >=5 y', 'Strong; low certainty', 'Rec 1.1; Table 1'),
 ('EV-IRON-21', 'IRON-R1-004', 'Ferritin', '<', '70', '', 'ug/L', 'diagnostic', 'Adults with infection or inflammation', 'Conditional; low certainty', 'Rec 1.2; Table 1'),
 ('EV-IRON-21', 'IRON-R1-004', 'CRP', '>', '5', '', 'mg/L', 'definition_of_inflammation', 'Used with AGP to flag inflammation', 'WHO guideline', 'Rec 4'),
 ('EV-IRON-03', 'IRON-R1-008', 'Ferritin', '<', '25.2', '', 'ug/L', 'population_percentile', 'Healthy non-pregnant women 15-49; CRP <=5 mg/L (Hb plateau)', 'Population analysis', 'Results'),
 ('EV-IRON-03', 'IRON-R1-008', 'Ferritin', '<', '24.0', '', 'ug/L', 'population_percentile', 'As above (sTfR minimum)', 'Population analysis', 'Results'),
 ('EV-IRON-29', 'IRON-R1-010', 'Ferritin', '<=', '20', '', 'ug/L', 'hair_study_cutoff', 'Non-anaemic menstruating women 18-50', 'Single cross-sectional study', 'Multivariate analysis'),
 ('EV-IRON-30', 'IRON-R1-010', 'Ferritin', '<=', '50', '', 'ug/L', 'hair_study_cutoff', 'Same study; null for hair loss', 'Single cross-sectional study', 'Multivariate analysis'),
 ('EV-IRON-43', 'IRON-R1-019', 'Ferritin', '<', '24.45', '', 'ng/mL', 'research_only', 'TE vs healthy controls, Chinese women 15-40', 'ROC in one cohort; not validated', 'ROC analysis'),
 ('EV-IRON-46', 'T-016', 'Ferritin', '<', '40', '', 'ng/mL', 'hair_study_cutoff', 'Women with diffuse hair loss', 'Single study', 'Results'),
 ('EV-XD-07', 'X-004', 'Ferritin', '<', '30', '', 'ug/L', 'research_only', 'Adults without thyroid disease (association with low FT4/FT3)', 'Cross-sectional', 'Results'),
 ('EV-MID-01', 'H-005', 'Cycle length difference', '>=', '7', '', 'days', 'staging_criterion', 'Persistent; stage -2', 'Consensus', 'Fig. 2'),
 ('EV-MID-01', 'H-005', 'Amenorrhoea interval', '>=', '60', '', 'days', 'staging_criterion', 'Stage -1', 'Consensus', 'Fig. 2'),
 ('EV-MID-24', 'H-005', 'FSH', '>', '25', '', 'IU/L', 'supportive_criterion', 'Random draw; stage -1; supportive only', 'Consensus', 'Fig. 2'),
 ('EV-MID-17', 'H-002', 'FSH', '>', '25', '', 'IU/L', 'diagnostic', 'Suggestive of perimenopause when testing is indicated; not definitive', 'Good clinical practice', 'R1.6'),
 ('EV-MID-18', 'H-003', 'FSH', '>', '25', '', 'IU/L', 'diagnostic', 'POI <40 y with >=4 months disordered cycles; repeat if uncertain', 'Strong; moderate-low certainty', 'Diagnosis PICO'),
 ('EV-MID-19', 'H-004', 'Age', '>=', '45', '', 'years', 'testing_eligibility', 'No laboratory tests needed to identify (peri)menopause', 'NICE recommendation', '1.3.1'),
 ('EV-MID-22', 'H-004', 'Age', 'range', '40', '45', 'years', 'testing_eligibility', 'Consider FSH with symptoms and cycle change', 'NICE recommendation', '1.3.6'),
 ('EV-SAFE-15', 'H-019', 'Testosterone', '>', '5', '', 'nmol/L', 'red_flag', 'Postmenopausal women; prompt imaging', 'Expert review', 'Endocrine evaluation; Fig. 3'),
 ('EV-THY-15', 'T-002', 'TSH', '>=', '10', '', 'mIU/L', 'research_only', 'SCH treatment threshold (clinician only; diverges from BMJ)', 'NICE recommendation', '1.5.3'),
 ('EV-IRON-27', 'IRON-R1-007', 'PBAC score', '>=', '150', '', 'points', 'research_only', 'Study definition of heavy menstrual bleeding', 'Single study', 'Methods'),
]
th_rows = [dict(threshold_id=f'TH-{i+1:03d}', evidence_id=e, pub_id=ALIAS[a], biomarker=b, operator=o, value=v, value_high=h, unit=u,
               unit_canonical={'ng/mL': 'ug/L'}.get(u, u), value_canonical=v, threshold_role=role, applies_when=w, source_strength=st, exact_location=loc)
           for i, (e, a, b, o, v, h, u, role, w, st, loc) in enumerate(TH)]

# ------------------------------------------------------------------ relations
REL = [
 ('EV-IRON-44', 'EV-IRON-01', 'contradicts', 'Prevalence of iron deficiency vs controls is null, while mean ferritin is lower in the meta-analysis'),
 ('EV-IRON-40', 'EV-IRON-01', 'contradicts', 'Chronic TE case-control null for ferritin'),
 ('EV-IRON-42', 'EV-IRON-41', 'qualifies', 'Lower ferritin in TE but not in FPHL'),
 ('EV-IRON-30', 'EV-IRON-29', 'qualifies', 'Association at <=15/20 but not at <=50 ug/L'),
 ('EV-IRON-30', 'EV-IRON-11', 'qualifies', 'Hair loss not associated at <=50 in non-anaemic women'),
 ('EV-IRON-36', 'EV-IRON-35', 'qualifies', 'Observational null vs RCT benefit for fatigue'),
 ('EV-IRON-31', 'EV-IRON-35', 'qualifies', 'Fatigue not associated with ferritin cross-sectionally'),
 ('EV-IRON-45', 'EV-IRON-39', 'contradicts', 'Hair loss did not resolve with iron in n=5 (abstract only)'),
 ('EV-IRON-03', 'EV-IRON-20', 'qualifies', 'Physiological threshold ~25 ug/L above WHO 15 ug/L'),
 ('EV-IRON-25', 'EV-IRON-03', 'supports', 'Multi-country replication (numbers pending)'),
 ('EV-IRON-10', 'EV-IRON-20', 'diverges_from', 'ASH <=30 ng/mL vs WHO <15 ug/L in healthy adults'),
 ('EV-IRON-19', 'EV-IRON-10', 'qualifies', 'No single ferritin cut-off works across all groups'),
 ('EV-IRON-46', 'EV-IRON-29', 'supports', 'Ferritin <40 linked to higher telogen ratio'),
 ('EV-XD-24', 'EV-IRON-01', 'qualifies', 'Ferritin does not track FPHL severity'),
 ('EV-XD-23', 'EV-IRON-41', 'contradicts', 'Abnormal ferritin less common in TE in a large matched dataset'),
 ('EV-THY-30', 'EV-THY-33', 'qualifies', 'Excess hair loss in overt but not subclinical hypothyroidism'),
 ('EV-THY-36', 'EV-THY-35', 'contradicts', 'No TSH/FT4 difference in chronic TE vs controls'),
 ('EV-THY-37', 'EV-THY-35', 'contradicts', 'TSH does not track hair parameters'),
 ('EV-THY-41', 'EV-THY-39', 'qualifies', 'Second meta-analysis reportedly antibody-only (unverified)'),
 ('EV-THY-42', 'EV-THY-15', 'diverges_from', 'BMJ strong against vs NICE conditional LT4 in SCH (ISS-R2-HR-05)'),
 ('EV-THY-31', 'EV-THY-42', 'supports', 'Evidence base for BMJ recommendation'),
 ('EV-THY-26', 'EV-XD-09', 'supports', 'TSH rises with age in women'),
 ('EV-THY-27', 'EV-THY-14', 'supports', 'Biotin interference evidence behind NICE advice'),
 ('EV-THY-22', 'EV-THY-27', 'supports', 'Guideline on interference'),
 ('EV-MID-18', 'EV-MID-23', 'diverges_from', 'ESHRE/ASRM single FSH vs NICE two FSH samples for POI (ISS-R3-HR-01)'),
 ('EV-MID-16', 'EV-MID-23', 'supports', 'ESE also tests for POI <40'),
 ('EV-MID-15', 'EV-MID-19', 'supports', 'ESE and NICE: no labs at >45/>=45'),
 ('EV-MID-29', 'EV-MID-30', 'same_cohort', 'SWAN'),
 ('EV-MID-34', 'EV-MID-29', 'same_cohort', 'SWAN'),
 ('EV-MID-41', 'EV-MID-36', 'qualifies', 'Time since menopause not significant after adjustment'),
 ('EV-MID-49', 'EV-MID-36', 'qualifies', 'FPHL rises with age; menopause not separable'),
 ('EV-MID-43', 'EV-SAFE-14', 'qualifies', 'Isolated FPHL is not hyperandrogenism; virilisation is'),
 ('EV-MID-53', 'EV-MID-52', 'supports', 'Same review'),
 ('EV-XD-01', 'EV-XD-02', 'qualifies', 'Observational association vs null MR (ISS-R4-HR-001)'),
 ('EV-XD-04', 'EV-XD-02', 'diverges_from', 'Cross-sectional co-occurrence vs no causal effect in normal range'),
 ('EV-XD-06', 'EV-XD-04', 'contradicts', 'EPIC-Norfolk prospective null (abstract only; included in X-002)'),
 ('EV-XD-10', 'EV-IRON-27', 'cross_domain_link', 'Thyroid -> heavier periods -> anaemia pathway (inferred; iron not measured)'),
 ('EV-XD-10', 'EV-IRON-23', 'cross_domain_link', 'Heavy bleeding assessment'),
 ('EV-XD-12', 'EV-XD-16', 'supports', 'Oral oestrogen raises TBG/TT4 in two studies'),
 ('EV-XD-13', 'EV-XD-12', 'qualifies', 'Route matters: transdermal no effect'),
 ('EV-XD-18', 'EV-XD-20', 'supports', 'Ferritin higher after menopause'),
 ('EV-XD-19', 'EV-IRON-10', 'qualifies', 'After menopause, ferritin may reflect metabolic factors'),
 ('EV-XD-22', 'EV-XD-20', 'qualifies', 'Hormone therapy linked to lower ferritin'),
 ('EV-XD-25', 'EV-IRON-44', 'cross_domain_link', 'Ferritin-hair link possibly premenopausal only (abstract)'),
 ('EV-XD-07', 'EV-THY-12', 'cross_domain_link', 'Low ferritin associated with low FT4/FT3, not TSH'),
 ('EV-MID-34', 'EV-IRON-13', 'cross_domain_link', 'Transition bleeding relevant to iron assessment (synthesis note, not measured in H-010)'),
 ('EV-SAFE-12', 'EV-SAFE-10', 'supports', 'FFA mainly postmenopausal'),
 ('EV-SAFE-13', 'EV-SAFE-10', 'cross_domain_link', 'MHT exposure associated with FFA/LPP'),
]
rel_rows = [dict(from_id=a, to_id=b, relation=r, note=n) for a, b, r, n in REL]
for a, b, r, n in REL:
    for e in (a, b):
        cur = CLR[e]['consistency']
        new = 'conflicting' if r in ('contradicts', 'diverges_from') else 'mixed' if r == 'qualifies' else 'consistent' if r == 'supports' else ''
        order = ['', 'consistent', 'mixed', 'conflicting']
        if new and order.index(new) > order.index(cur): CLR[e]['consistency'] = new
for r in claims_rows:
    if not r['consistency']: r['consistency'] = 'single_source' if r['ai_verification_status'] != 'not_verified' else 'not_assessed'

# ------------------------------------------------------------------ legacy map
LEG = []
for c in CUR:
    if c['evidence_id'] in draft:
        rel = c['legacy']; eid = c['evidence_id']
        succ = sorted({b for a, b, *_ in []})
        refs = re.findall(r'EV-[A-Z]+-\d+', c['claim_text'])
        LEG.append(dict(legacy_id=eid, evidence_id=eid, mapping_type=rel, related_evidence_ids=';'.join(dict.fromkeys(x for x in refs if x != eid)),
                        legacy_version=1, current_version=c['claim_version'], record_status=c['record_status'],
                        mvp_export=CLR[eid]['mvp_export'], verified_basis='; '.join(f"{a}" for a, r in c['pubs'] if r == 'primary' and not a.startswith('draft:')) or 'none',
                        draft_citation=draft[eid]['citation'], draft_claim=draft[eid]['claim_supported'], change_summary=c['change'] or 'unchanged (v1 kept as draft)'))
# rules impact
rules = rcsv('rules.csv')
rule_ev = collections.defaultdict(list)
for r in rules:
    for e in re.split(r'[;,\s]+', r['evidence_ids'] or ''):
        if e: rule_ev[e].append(r['rule_id'])

# ------------------------------------------------------------------ concepts
concepts = rcsv('concepts.csv')
impl = {c['concept_id'] for c in concepts}
prop = list(csv.DictReader(open('/tmp/evb/proposed_concepts_v2.csv', encoding='utf-8')))
HIGH = {p['concept_id'] for p in prop if p['mvp_priority'] == 'High'}
ALLPROP = {p['concept_id'] for p in prop}
MVP_CONCEPTS = impl | HIGH
ev_by_concept = collections.defaultdict(list)
for r in claims_rows:
    for k in r['concept_ids']: ev_by_concept[k].append(r['evidence_id'])

# ------------------------------------------------------------------ change log
chg = []
for r in claims_rows:
    c = CL[r['evidence_id']]
    if r['evidence_id'] in draft:
        chg.append(dict(change_id='', table='claims', record_id=r['evidence_id'], version=1, change_type='imported', field='*', summary='Imported unchanged from team draft evidence.csv (main be54ab0)', changed_by='AM-UW (draft); imported by Claude', changed_on='2026-12-05'))
        if c['claim_version'] > 1:
            chg.append(dict(change_id='', table='claims', record_id=r['evidence_id'], version=c['claim_version'], change_type='revised', field='claim_text;claim_one_line;sources', summary=c['change'], changed_by='Claude (evidence build), pending human review', changed_on=BUILD_DATE))
    else:
        chg.append(dict(change_id='', table='claims', record_id=r['evidence_id'], version=1, change_type='created', field='*', summary='Created from ' + ', '.join(r['origin_claim_ids']), changed_by='Claude (evidence build), pending human review', changed_on=BUILD_DATE))
chg.append(dict(change_id='', table='publications', record_id='*', version=1, change_type='created', field='*', summary=f'{len(pubs)} canonical publications from round files, draft and candidate workbooks', changed_by='Claude (evidence build)', changed_on=BUILD_DATE))
for i, x in enumerate(chg): x['change_id'] = f'CHG-{i+1:04d}'
# v0.1.0 change log is frozen: keep its rows exactly as released and append later changes (append-only)
PREV_CHG = '/tmp/evb/out_v010/tables/change_log.csv'
if os.path.exists(PREV_CHG):
    chg = list(csv.DictReader(open(PREV_CHG, encoding='utf-8')))
    V011 = [
     ('claims', 'EV-IRON-14', 2, 'revised', 'claim_text;claim_one_line;applies_when;unsupported_conclusions;concept_ids;biomarkers;reviewer_notes',
      'v0.1.1: ASH Rec 5 population corrected from "adults with inflammatory conditions" to "adults with anaemia of inflammation"; LAB_HB added'),
     ('claims', 'EV-IRON-04', 3, 'revised', 'claim_text;claim_one_line;concept_ids;biomarkers', 'v0.1.1: ASH Rec 5 population corrected to adults with anaemia of inflammation; LAB_HB added'),
     ('claim_thresholds', 'TH-003', 2, 'revised', 'applies_when', 'v0.1.1: ferritin <100 ng/mL limited to adults with anaemia of inflammation (ASH Rec 5)'),
     ('claim_thresholds', 'TH-004', 2, 'revised', 'applies_when', 'v0.1.1: TSAT <20% limited to adults with anaemia of inflammation (ASH Rec 5)'),
     ('concepts_proposed', 'LAB_TSAT', 2, 'revised', 'scientific_relevance;note;needs_clinician_review;rules_affected', 'v0.1.1: threshold use limited to adults with anaemia of inflammation'),
     ('mvp_export', '*', 2, 'added', 'evidence_mvp_patient.csv;evidence_mvp_clinician_only.csv;evidence_mvp_manifest.csv', 'v0.1.1: audience split files (same six columns) and manifest with output_scope, proposed-concept dependency and approval status'),
    ]
    n = len(chg)
    for i, (t, rid, v, ct, f, sm) in enumerate(V011):
        chg.append(dict(change_id=f'CHG-{n+i+1:04d}', table=t, record_id=rid, version=v, change_type=ct, field=f, summary=sm,
                        changed_by='Claude, on reviewer correction by Xiaoyang (2026-12-06)', changed_on=BUILD_DATE))

# ------------------------------------------------------------------ vocab
VOCAB = {
 'record_status': ['active', 'superseded', 'retired', 'legacy_bundle'],
 'domain_primary': ['iron', 'thyroid', 'midlife', 'cross_domain', 'hair_scalp', 'safety', 'timing'],
 'claim_type': ['association', 'null_association', 'diagnostic_threshold', 'diagnostic_accuracy', 'guideline_recommendation', 'definition', 'prevalence',
                'causal_inference', 'intervention_effect', 'assay_interference', 'natural_history', 'red_flag', 'unclassified'],
 'finding_direction': ['positive', 'negative', 'null', 'mixed', 'inconclusive', 'not_applicable', 'not_assessed'],
 'sex': ['female', 'mixed', 'male'],
 'life_stage': ['reproductive', 'perimenopause', 'postmenopause', 'pregnancy_postpartum', 'any', 'not_stated'],
 'hair_phenotype': ['TE', 'chronic_TE', 'FPHL', 'AA', 'FFA', 'LPP', 'nonscarring_unspecified', 'none'],
 'study_design': ['guideline', 'systematic_review_MA', 'IPD_MA', 'RCT', 'cohort', 'case_control', 'cross_sectional', 'MR', 'case_series',
                  'narrative_review', 'expert_consensus', 'lab_method', 'not_recorded'],
 'directness': ['direct', 'indirect', 'extrapolated', 'not_assessed'],
 'consistency': ['consistent', 'mixed', 'conflicting', 'single_source', 'not_assessed'],
 'output_scope': ['patient_and_clinician', 'clinician_only', 'research_only'],
 'mvp_readiness': ['ready_for_human_approval', 'requires_qualification', 'pending_full_text', 'not_for_mvp', 'not_audited'],
 'ai_verification_status': ['supported', 'partially_supported', 'unable_to_verify', 'contradicted', 'not_verified'],
 'human_review_status': ['not_reviewed', 'approved', 'approved_with_edits', 'rejected'],
 'derivation': ['as_is', 'split', 'merged', 'metadata', 'excluded'],
 'wording_used': ['original', 'corrected', 'formalized', 'revised_v2'],
 'source_role': ['primary', 'supporting', 'contradicting', 'qualifying', 'secondary_citation'],
 'location_level': ['claim', 'publication', 'none'],
 'relation': ['supports', 'contradicts', 'qualifies', 'supersedes', 'same_cohort', 'mechanism_for', 'cross_domain_link', 'diverges_from'],
 'mapping_type': ['same_claim', 'strengthened_by', 'split', 'qualified_by', 'contradicted_by', 'related_to', 'no_verified_source'],
 'mvp_use': ['exclude', 'use_with_flag', 'use'],
 'issue_status': ['open', 'resolved', 'accepted_as_is'],
 'verification_tier': ['verified_full_text', 'abstract_only', 'unavailable', 'listed_unverified', 'reference_only', 'draft_only', 'candidate_only'],
 'threshold_role': ['diagnostic', 'population_percentile', 'hair_study_cutoff', 'red_flag', 'research_only', 'definition_of_inflammation', 'staging_criterion', 'supportive_criterion', 'testing_eligibility'],
}
vocab_rows = [dict(field=f, value=v) for f, vs in VOCAB.items() for v in vs]

# ------------------------------------------------------------------ MVP export
mvp = []
for r in claims_rows:
    if not r['mvp_export']: continue
    p = PUB[r['display_pub_id']]
    mvp.append({'evidence_id': r['evidence_id'], 'citation': p['display_citation'], 'link': p['display_link'],
                'concept_ids': ';'.join(k for k in r['concept_ids'] if k in MVP_CONCEPTS), 'one-line claim': r['claim_one_line'], 'type': r['claim_type']})

# ------------------------------------------------------------------ write
import pickle
pickle.dump(dict(src_rows=src_rows, pubs=pubs, alias_rows=alias_rows, overlap_rows=overlap_rows, claims_rows=claims_rows, deriv_rows=deriv_rows,
                 cs_rows=cs_rows, issues=issues, ilinks=ilinks, exv_rows=exv_rows, th_rows=th_rows, rel_rows=rel_rows, LEG=LEG, chg=chg,
                 vocab_rows=vocab_rows, mvp=mvp, rule_ev=dict(rule_ev), rules=rules, concepts=concepts, prop=prop, MVP_CONCEPTS=MVP_CONCEPTS,
                 ALLPROP=ALLPROP, HIGH=HIGH, ev_by_concept=dict(ev_by_concept), VOCAB=VOCAB, BLOCKING=BLOCKING, draft=draft, CL=CL, ALIAS=ALIAS),
            open(OUT + '/_build.pkl', 'wb'))
print('claims', len(claims_rows), 'export', len(mvp), 'pubs', len(pubs), 'aliases', len(alias_rows), 'src', len(src_rows), 'issues', len(issues))
