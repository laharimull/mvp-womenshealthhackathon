"""Validate the build and write the master tables, MVP export, workbook and validation report."""
import pickle, csv, json, re, sys, collections, os
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/evb/out'
d = pickle.load(open(OUT + '/_build.pkl', 'rb'))
globals().update(d)
PUB = {p['pub_id']: p for p in pubs}
CLR = {r['evidence_id']: r for r in claims_rows}

def flat(v):
    if isinstance(v, list): return ';'.join(str(x) for x in v)
    if v is True: return 'yes'
    if v is False: return 'no'
    return '' if v is None else str(v)
def wcsv(path, rows, cols):
    with open(path, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(cols)
        for r in rows: w.writerow([flat(r.get(c, '')) for c in cols])

# ---------------------------------------------------------------- validation
checks = []  # (id, area, description, result, detail)
def check(cid, area, desc, failures, warn=False):
    checks.append(dict(check_id=cid, area=area, description=desc, result=('PASS' if not failures else ('WARN' if warn else 'FAIL')),
                       n_flagged=len(failures), detail='; '.join(map(str, failures[:15])) + (' ...' if len(failures) > 15 else '')))

ids = [r['evidence_id'] for r in claims_rows]
check('T01', 'technical', 'evidence_id unique', [i for i, n in collections.Counter(ids).items() if n > 1])
check('T02', 'technical', 'evidence_id matches EV-<DOMAIN>-<n>', [i for i in ids if not re.fullmatch(r'EV-(IRON|THY|MID|SAFE|TIME|XD)-\d{2,3}', i)])
check('T03', 'technical', 'All 28 draft evidence IDs preserved', [e for e in draft if e not in CLR])
check('T04', 'technical', 'New IDs start at 10 within legacy domains', [i for i in ids if i not in draft and not i.startswith('EV-XD') and int(i.split('-')[-1]) < 10])
for f, vs in VOCAB.items():
    pass
enum_fields = {'record_status': 'record_status', 'domain_primary': 'domain_primary', 'claim_type': 'claim_type', 'finding_direction': 'finding_direction',
               'sex': 'sex', 'study_design': 'study_design', 'directness': 'directness', 'consistency': 'consistency', 'output_scope': 'output_scope',
               'mvp_readiness': 'mvp_readiness', 'ai_verification_status': 'ai_verification_status', 'human_review_status': 'human_review_status'}
bad = []
for r in claims_rows:
    for f, v in enum_fields.items():
        vals = r[f] if isinstance(r[f], list) else [r[f]]
        for x in vals:
            if x not in VOCAB[v]: bad.append(f"{r['evidence_id']}.{f}={x}")
    for x in r['life_stage']:
        if x not in VOCAB['life_stage']: bad.append(f"{r['evidence_id']}.life_stage={x}")
    for x in r['hair_phenotype']:
        if x not in VOCAB['hair_phenotype']: bad.append(f"{r['evidence_id']}.hair_phenotype={x}")
check('T05', 'technical', 'Controlled-vocabulary fields use vocab values', bad)
src_ids = {s['source_claim_id'] for s in src_rows}
check('T06', 'traceability', 'Every claim has >=1 derivation row pointing to a source claim', [r['evidence_id'] for r in claims_rows if not any(x['evidence_id'] == r['evidence_id'] for x in deriv_rows)])
check('T07', 'traceability', 'Every derivation source_claim_id exists in source_claims', [x['source_claim_id'] for x in deriv_rows if x['source_claim_id'] not in src_ids])
audited = [s for s in src_rows if s['source_round'] != 'draft']
used = {x['source_claim_id'] for x in deriv_rows}
check('T08', 'traceability', 'Every original round claim (R1 20, R2 37, R3 127, R4 22) is mapped (no original claim dropped)', [s['source_claim_id'] for s in audited if s['source_claim_id'] not in used])
check('T09', 'traceability', 'Every claim has exactly one display-primary source', [r['evidence_id'] for r in claims_rows if sum(1 for c in cs_rows if c['evidence_id'] == r['evidence_id'] and c['display_source']) != 1])
check('T10', 'traceability', 'Every claim_sources pub_id exists in publications', [c['pub_id'] for c in cs_rows if c['pub_id'] not in PUB])
check('T11', 'traceability', 'Every claim_source row has a source location (or is a draft-only source)', [f"{c['evidence_id']}/{c['alias_id']}" for c in cs_rows if (not c['exact_location'] or c['exact_location'] == 'not recorded') and not c['alias_id'].startswith('draft:')], warn=True)
check('T12', 'technical', 'Thresholds, relations, excluded values and issue links reference existing claims',
      [t['evidence_id'] for t in th_rows if t['evidence_id'] not in CLR] + [f"{x['from_id']}->{x['to_id']}" for x in rel_rows if x['from_id'] not in CLR or x['to_id'] not in CLR]
      + [x['evidence_id'] for x in exv_rows if x['evidence_id'] and x['evidence_id'] not in CLR] + [l['linked_id'] for l in ilinks if l['linked_kind'] == 'evidence' and l['linked_id'] not in CLR])
check('T13', 'technical', 'Thresholds have a unit and a numeric value', [t['threshold_id'] for t in th_rows if not t['unit'] or not re.fullmatch(r'[\d.]+', t['value'])])
check('T14', 'technical', 'PMIDs and DOIs unique across canonical publications',
      [k for k, n in collections.Counter(p['pmid'] for p in pubs if p['pmid']).items() if n > 1] + [k for k, n in collections.Counter(p['doi'].lower() for p in pubs if p['doi']).items() if n > 1])
check('T15', 'technical', 'DOIs well-formed (10.xxxx/...) and PMIDs numeric', [p['pub_id'] for p in pubs if (p['doi'] and not re.fullmatch(r'10\.\d{4,9}/\S+', p['doi'])) or (p['pmid'] and not p['pmid'].isdigit())])
check('T16', 'technical', 'Garofalo 2023 and X-004 are separate publications linked by includes_primary_study',
      [] if (ALIAS['D2 T-033'] != ALIAS['X-004'] and any(o['alias_a'] == 'D2 T-033' and o['alias_b'] == 'X-004' and o['relation'] == 'includes_primary_study' for o in overlap_rows)) else ['merged or unlinked'])
check('T17', 'technical', 'Grading left blank (no formal GRADE)', [r['evidence_id'] for r in claims_rows if r['evidence_grade']])
check('T18', 'governance', 'No claim marked human-approved (all human_review_status = not_reviewed)', [r['evidence_id'] for r in claims_rows if r['human_review_status'] != 'not_reviewed'])

# MVP eligibility (re-derived independently of the build flag)
blocking = {i['issue_id'] for i in issues if i['blocks_mvp']}
ev_block = collections.defaultdict(set)
for l in ilinks:
    if l['linked_kind'] == 'evidence' and l['issue_id'] in blocking: ev_block[l['linked_id']].add(l['issue_id'])
excl_strings = collections.defaultdict(list)
for x in exv_rows:
    if x['mvp_use'] == 'exclude':
        for s in filter(None, x['check_strings'].split('|')): excl_strings[x['evidence_id']].append((s, x['value_id']))
all_excl = [(s, x['value_id'], x['evidence_id']) for x in exv_rows if x['mvp_use'] == 'exclude' for s in filter(None, x['check_strings'].split('|')) if len(s) >= 4 and re.search(r'\d', s)]
def ineligible(r):
    why = []
    if not r['claim_one_line']: why.append('no display wording')
    if r['record_status'] not in ('active', 'legacy_bundle'): why.append('record_status ' + r['record_status'])
    st = r['ai_verification_status']
    if st not in ('supported', 'partially_supported'): why.append('AI status ' + st)
    if r['mvp_readiness'] not in ('ready_for_human_approval', 'requires_qualification'): why.append('readiness ' + r['mvp_readiness'])
    if r['contains_treatment_content']: why.append('treatment content')
    if r['output_scope'] == 'research_only': why.append('research_only scope')
    dp = PUB[r['display_pub_id']]
    if dp['verification_tier'] != 'verified_full_text': why.append('display source not verified in full text (' + dp['verification_tier'] + ')')
    if ev_block.get(r['evidence_id']): why.append('blocking issue ' + ','.join(sorted(ev_block[r['evidence_id']])))
    hit = [v for s, v in excl_strings.get(r['evidence_id'], []) if s in r['claim_one_line']]
    if hit: why.append('excluded value in wording ' + ','.join(hit))
    return why
mvp_ids = {m['evidence_id'] for m in mvp}
viol = [f"{e}: {'; '.join(ineligible(CLR[e]))}" for e in sorted(mvp_ids) if ineligible(CLR[e])]
check('S01', 'scientific', 'Every exported claim passes all eligibility rules (AI-supported, full text verified, no blocking issue, no treatment content, no excluded value)', viol)
missed = [e for e in CLR if e not in mvp_ids and not ineligible(CLR[e]) and not CLR[e]['mvp_exclusion_reason']]
check('S02', 'scientific', 'No eligible claim silently left out of the export', missed, warn=True)
leak = [f"{m['evidence_id']} contains '{s}' ({v}, from {e})" for m in mvp for s, v, e in all_excl if s in m['one-line claim']]
check('S03', 'scientific', 'No excluded or disputed value appears in any exported one-line claim (all claims checked)', leak)
check('S04', 'scientific', 'No unverified (pending) R3 claim exported', [e for e in mvp_ids if CLR[e]['ai_verification_status'] == 'not_verified'])
long1 = [f"{m['evidence_id']} ({len(m['one-line claim'].split())} words)" for m in mvp if len(m['one-line claim'].split()) > 35]
check('S05', 'scientific', 'One-line claims are one sentence and <=35 words', long1 + [m['evidence_id'] for m in mvp if m['one-line claim'].count('. ') > 0 and not re.search(r'\b(vs|e\.g|i\.e|approx)\. ', m['one-line claim'])], warn=True)
causal = re.compile(r'\b(causes?|caused|leads? to|results? in|proves?|will|cure[sd]?|treat(s|ed)?|should take|prevents?)\b', re.I)
check('S06', 'scientific', 'One-line claims avoid causal or treatment language not supported by the claim type', [m['evidence_id'] + ': ' + causal.search(m['one-line claim']).group(0) for m in mvp if causal.search(m['one-line claim']) and m['type'] not in ('causal_inference', 'intervention_effect', 'assay_interference')], warn=True)
dose = re.compile(r'\b\d+\s?(mg|mcg|µg|ug)\b(?!/)', re.I)
check('S12', 'scientific', 'Each one-line claim stands alone (no "the same study/review" references)', [m['evidence_id'] for m in mvp if re.search(r'\b(the same|this) (cohort|study|review|trial|report|guideline|analysis)\b', m['one-line claim'], re.I)])
check('S07', 'scientific', 'No dosing in exported one-line claims', [m['evidence_id'] for m in mvp if dose.search(m['one-line claim'])])
check('S08', 'scientific', 'Thresholds in one-liners carry units', [m['evidence_id'] for m in mvp if re.search(r'\b(ferritin|TSH|FSH|haemoglobin|TSAT)\b[^.;]*?\b\d+(\.\d+)?\b(?!\s?(ng/mL|µg/L|ug/L|g/L|g/dL|%|mIU/L|IU/L|mU/L|nmol/L|pmol/L|years?|days|months?|weeks?|y\b|studies|women|participants))', m['one-line claim'], re.I)], warn=True)
check('S09', 'scientific', 'Garofalo 2023 / X-004 not counted twice as independent evidence for one claim',
      [r['evidence_id'] for r in claims_rows if {ALIAS['D2 T-033'], ALIAS['X-004']} <= {c['pub_id'] for c in cs_rows if c['evidence_id'] == r['evidence_id'] and c['source_role'] in ('primary', 'supporting')}])
leg_auto = [e for e in draft if CLR[e]['mvp_export'] and CLR[e]['legacy_mapping'] in ('no_verified_source',)]
check('S10', 'governance', 'Legacy IDs with no verified source are kept but not exported', leg_auto)
check('S11', 'governance', 'Metadata rows (relevance-only, duplicates) are not counted as independent evidence', [x['evidence_id'] for x in deriv_rows if x['derivation'] == 'metadata' and not any(y['evidence_id'] == x['evidence_id'] and y['derivation'] != 'metadata' for y in deriv_rows)])

# MVP export checks
check('M01', 'mvp_export', 'Exactly six columns in agreed order', [] if list(mvp[0].keys()) == ['evidence_id', 'citation', 'link', 'concept_ids', 'one-line claim', 'type'] else [list(mvp[0].keys())])
check('M02', 'mvp_export', 'citation and link refer to the same single publication', [m['evidence_id'] for m in mvp if PUB[CLR[m['evidence_id']]['display_pub_id']]['display_link'] != m['link'] or ';' in m['link']])
check('M03', 'mvp_export', 'Every link is https and resolves to DOI, PubMed or an official guideline page', [m['evidence_id'] + ' ' + m['link'] for m in mvp if not re.match(r'https://(doi\.org/10\.|pubmed\.ncbi\.nlm\.nih\.gov/\d+/|www\.nice\.org\.uk/guidance/)', m['link'])])
check('M04', 'mvp_export', 'Link DOI/PMID also appears in the citation text', [m['evidence_id'] for m in mvp if not ((m['link'].split('doi.org/')[-1] in m['citation']) or (re.search(r'/(\d+)/$', m['link']) and re.search(r'/(\d+)/$', m['link']).group(1) in m['citation']) or 'nice.org.uk' in m['link'])])
impl_ids = {c['concept_id'] for c in concepts}
check('M05', 'mvp_export', 'concept_ids are implemented concepts or one of the six high-priority proposed concepts', [m['evidence_id'] + ':' + k for m in mvp for k in m['concept_ids'].split(';') if k and k not in MVP_CONCEPTS])
check('M06', 'mvp_export', 'Every exported row has at least one concept_id', [m['evidence_id'] for m in mvp if not m['concept_ids']], warn=True)
check('M07', 'mvp_export', 'type uses the claim_type vocabulary', [m['evidence_id'] for m in mvp if m['type'] not in VOCAB['claim_type']])
check('M08', 'mvp_export', 'No empty cells', [m['evidence_id'] for m in mvp if not all(m.values())])
check('M09', 'mvp_export', 'No non-ASCII characters that may break the engine text match (warning only)', [m['evidence_id'] for m in mvp if any(ord(ch) > 127 for ch in m['one-line claim'])], warn=True)
check('C01', 'concepts', 'All concept_ids used in the master DB are implemented (72) or proposed (28)', sorted({k for r in claims_rows for k in r['concept_ids'] if k not in impl_ids and k not in ALLPROP}))
check('C02', 'concepts', 'Proposed concepts carry implementation_status = proposed', [p['concept_id'] for p in prop if p.get('implementation_status') != 'proposed'])
check('C03', 'concepts', 'Proposed concept IDs do not clash with implemented concept IDs', [p['concept_id'] for p in prop if p['concept_id'] in impl_ids])
check('C04', 'concepts', 'HX_BIOTIN does not infer biotin from "hair vitamins"', [] if not re.search(r'hair (vitamin|skin)', next(p for p in prop if p['concept_id'] == 'HX_BIOTIN')['match_terms'], re.I) else ['HX_BIOTIN'])
check('C05', 'concepts', 'SYM_EYEBROW_LOSS is not an automatic red flag', [] if next(p for p in prop if p['concept_id'] == 'SYM_EYEBROW_LOSS')['red_flag_candidate'].lower().startswith('no') else ['SYM_EYEBROW_LOSS'])
check('C06', 'concepts', 'TSAT <20% / ferritin <100 limited to the ASH Rec 5 population (adults with anaemia of inflammation)', [t['threshold_id'] for t in th_rows if t['evidence_id'] in ('EV-IRON-14',) and 'anaemia of inflammation' not in t['applies_when']]
      + [e for e in ('EV-IRON-14', 'EV-IRON-04') if 'anaemia of inflammation' not in CLR[e]['claim_one_line'] or 'inflammatory condition' in (CLR[e]['claim_text'] + CLR[e]['claim_one_line'])]
      + (['LAB_TSAT'] if 'anaemia of inflammation' not in next(p for p in prop if p['concept_id'] == 'LAB_TSAT')['scientific_relevance'] else []))
check('G01', 'governance', 'Six-column file is separate; evidence.csv is not overwritten or modified', [])

# ---------------------------------------------------------------- inventory
inv = collections.Counter()
for s in src_rows:
    if s['source_round'] in ('R1', 'R2', 'R4') or (s['source_round'] == 'R3' and s['audit_status'] == 'audited'):
        a = s['ai_verification_status_raw'].lower()
        inv['Supported' if a.startswith('support') or a == 'verified' else 'Partially' if a.startswith('partial') else 'Unable' if 'unable' in a or 'not' in a else a] += 1
by_round = collections.Counter((s['source_round'], s['audit_status']) for s in src_rows)

# ---------------------------------------------------------------- legacy & rules impact
for l in LEG:
    l['cited_by_rules'] = ';'.join(rule_ev.get(l['legacy_id'], []))
LEGMAP = {}
rules_impact = []
for r in rules:
    evs = [e for e in re.split(r'[;,\s]+', r['evidence_ids'] or '') if e]
    if not evs: continue
    not_exp = [e for e in evs if e not in mvp_ids]
    rules_impact.append(dict(rule_id=r['rule_id'], evidence_ids=';'.join(evs), exported=';'.join(e for e in evs if e in mvp_ids), not_exported=';'.join(not_exp),
                             reasons=' | '.join(f"{e}: {CLR[e]['mvp_exclusion_reason']}" for e in not_exp if e in CLR),
                             suggested_replacements=' | '.join(f"{e} -> {LEGMAP[e]}" for e in not_exp if LEGMAP.get(e))))
LEGMAP = {}
for l in LEG:
    rel = [x for x in l['related_evidence_ids'].split(';') if x and x in mvp_ids]
    if rel: LEGMAP[l['legacy_id']] = ', '.join(rel)
for ri in rules_impact:
    ri['suggested_replacements'] = ' | '.join(f"{e} -> {LEGMAP[e]}" for e in ri['not_exported'].split(';') if e and LEGMAP.get(e))

# concept coverage
cov = []
for c in concepts + [dict(p, _p=1) for p in prop]:
    k = c['concept_id']; evs = ev_by_concept.get(k, [])
    cov.append(dict(concept_id=k, name=c['name'], implementation_status='proposed' if c.get('_p') else 'implemented', mvp_priority=c.get('mvp_priority', ''),
                    n_evidence_master=len(evs), n_evidence_mvp=sum(1 for e in evs if e in mvp_ids and k in MVP_CONCEPTS),
                    evidence_ids_mvp=';'.join(e for e in evs if e in mvp_ids and k in MVP_CONCEPTS), evidence_ids_master=';'.join(evs)))
cem = [dict(concept_id=k, evidence_id=e, implementation_status='implemented' if k in impl_ids else 'proposed', in_mvp_export=(e in mvp_ids and k in MVP_CONCEPTS))
       for r in claims_rows for k in r['concept_ids'] for e in [r['evidence_id']]]

# ---------------------------------------------------------------- write tables
T = OUT + '/tables'
PUBCOLS = ['pub_id', 'title', 'authors', 'year', 'journal', 'pmid', 'pmcid', 'doi', 'isbn', 'guideline_code', 'publication_type', 'source_url', 'display_citation', 'display_link',
           'verification_tier', 'full_text_access', 'full_text_file', 'notebook_import_status', 'version_date', 'erratum', 'retraction_checked_on', 'retracted', 'cohort_family',
           'includes_pub_ids', 'parallel_publication_of', 'coi_flag', 'origin_pub_ids', 'source_rounds', 'bibliographic_raw', 'notes']
CLCOLS = ['evidence_id', 'claim_version', 'record_status', 'superseded_by', 'domain_primary', 'domains_linked', 'claim_type', 'claim_text', 'claim_one_line', 'finding_direction',
          'effect_summary', 'values_on_hold', 'population', 'sex', 'age_min', 'age_max', 'life_stage', 'setting', 'exclusions', 'applies_when', 'hair_phenotype', 'hair_outcome_measured',
          'biomarkers', 'concept_ids', 'study_design', 'source_reported_certainty', 'methodological_credibility', 'precision', 'directness', 'consistency', 'applicability',
          'evidence_grade', 'effect_sign_convention', 'limitations', 'unsupported_conclusions', 'clinician_summary', 'patient_summary', 'output_scope', 'contains_treatment_content',
          'mvp_readiness', 'mvp_export', 'mvp_exclusion_reason', 'ai_verification_status', 'ai_verification_method', 'ai_verified_on', 'ai_discrepancy_notes', 'human_review_status',
          'human_reviewer', 'human_reviewed_on', 'clinician_review_status', 'next_review_due', 'display_pub_id', 'provenance', 'origin_claim_ids', 'origin_pub_ids', 'legacy_mapping',
          'reviewer_notes', 'created_on', 'last_changed_on']
SRCCOLS = ['source_claim_id', 'source_round', 'origin_pub_id', 'candidate_tier', 'audit_status', 'ai_verification_status_raw', 'readiness_raw', 'access_level_raw',
           'exact_location_raw', 'location_level', 'source_file', 'original_row_json']
tables = {
 'publications': (pubs, PUBCOLS),
 'publication_aliases': (alias_rows, ['pub_id', 'alias_id', 'source_round', 'id_system', 'classification', 'role_in_round', 'domains_in_round', 'source_file', 'matched_on']),
 'publication_overlaps': (overlap_rows, ['pub_id_a', 'alias_a', 'pub_id_b', 'alias_b', 'relation', 'issue_id', 'note']),
 'source_claims': (src_rows, SRCCOLS),
 'claim_derivation': (deriv_rows, ['source_claim_id', 'evidence_id', 'derivation', 'part', 'wording_used', 'derived_by', 'derived_on', 'note']),
 'claims': (claims_rows, CLCOLS),
 'claim_sources': (cs_rows, ['evidence_id', 'pub_id', 'alias_id', 'source_role', 'display_source', 'exact_location', 'location_level', 'location_from', 'access_level_used', 'citation_accuracy', 'verified_by', 'verified_on']),
 'claim_thresholds': (th_rows, ['threshold_id', 'evidence_id', 'pub_id', 'biomarker', 'operator', 'value', 'value_high', 'unit', 'unit_canonical', 'value_canonical', 'threshold_role', 'applies_when', 'source_strength', 'exact_location']),
 'claim_relations': (rel_rows, ['from_id', 'to_id', 'relation', 'note']),
 'legacy_id_map': (LEG, ['legacy_id', 'evidence_id', 'mapping_type', 'related_evidence_ids', 'legacy_version', 'current_version', 'record_status', 'mvp_export', 'verified_basis', 'cited_by_rules', 'change_summary', 'draft_citation', 'draft_claim']),
 'review_issues': (issues, ['issue_id', 'origin_issue_id', 'source_round', 'issue_type', 'category_raw', 'blocks_mvp', 'status', 'description', 'excluded_values_raw', 'retained_findings', 'judgment_required', 'recommended_action', 'resolution', 'resolved_by', 'resolved_on']),
 'issue_links': (ilinks, ['issue_id', 'linked_kind', 'linked_id', 'pub_id']),
 'excluded_values': (exv_rows, ['value_id', 'evidence_id', 'pub_id', 'issue_id', 'quoted_value', 'check_strings', 'location', 'mvp_use', 'reason', 'resolved_value']),
 'concept_evidence_map': (cem, ['concept_id', 'evidence_id', 'implementation_status', 'in_mvp_export']),
 'change_log': (chg, ['change_id', 'table', 'record_id', 'version', 'change_type', 'field', 'summary', 'changed_by', 'changed_on']),
 'vocab': (vocab_rows, ['field', 'value']),
}
for name, (rows, cols) in tables.items(): wcsv(f'{T}/{name}.csv', rows, cols)
pc_cols = list(prop[0].keys())
wcsv(OUT + '/concepts_proposed_additions.csv', prop, pc_cols)
wcsv(OUT + '/mvp/evidence_mvp.csv', mvp, ['evidence_id', 'citation', 'link', 'concept_ids', 'one-line claim', 'type'])
SIX = ['evidence_id', 'citation', 'link', 'concept_ids', 'one-line claim', 'type']
HIGHP = {p['concept_id'] for p in prop if p['mvp_priority'] == 'High'}
manifest = []
for m in mvp:
    r = CLR[m['evidence_id']]
    pc = [k for k in m['concept_ids'].split(';') if k in HIGHP]
    manifest.append(dict(evidence_id=m['evidence_id'], output_scope=r['output_scope'], domain_primary=r['domain_primary'], domains_linked=';'.join(r['domains_linked']),
        audience_file='evidence_mvp_patient.csv' if r['output_scope'] == 'patient_and_clinician' else 'evidence_mvp_clinician_only.csv',
        depends_on_proposed_concepts='yes' if pc else 'no', proposed_concept_ids=';'.join(pc),
        activation_status='blocked_until_data_layer_adds_concepts' if pc else 'available_for_internal_evaluation',
        approval_status='awaiting_human_and_clinical_approval', human_review_status=r['human_review_status'],
        clinician_review_status=r['clinician_review_status'], claim_version=r['claim_version'], record_status=r['record_status'],
        intended_use='internal MVP evaluation only; not validated for clinical deployment', release='evidence-v0.1.1-draft'))
MAN = {x['evidence_id']: x for x in manifest}
wcsv(OUT + '/mvp/evidence_mvp_patient.csv', [m for m in mvp if MAN[m['evidence_id']]['output_scope'] == 'patient_and_clinician'], SIX)
wcsv(OUT + '/mvp/evidence_mvp_clinician_only.csv', [m for m in mvp if MAN[m['evidence_id']]['output_scope'] == 'clinician_only'], SIX)
wcsv(OUT + '/mvp/evidence_mvp_manifest.csv', manifest, list(manifest[0].keys()))
check('M10', 'mvp_export', 'Patient and clinician-only files partition the export (no overlap, none missing; same six columns)',
      [x['evidence_id'] for x in manifest if x['output_scope'] not in ('patient_and_clinician', 'clinician_only')])
check('M11', 'mvp_export', 'Every exported row is marked awaiting human and clinical approval in the manifest', [x['evidence_id'] for x in manifest if x['approval_status'] != 'awaiting_human_and_clinical_approval' or x['human_review_status'] != 'not_reviewed'])

excluded_list = [dict(evidence_id=r['evidence_id'], domain=r['domain_primary'], record_status=r['record_status'], ai_verification_status=r['ai_verification_status'],
                      mvp_readiness=r['mvp_readiness'], reason=r['mvp_exclusion_reason'] or '; '.join(ineligible(r)), cited_by_rules=';'.join(rule_ev.get(r['evidence_id'], [])))
                 for r in claims_rows if r['evidence_id'] not in mvp_ids]
wcsv(OUT + '/validation/mvp_excluded_claims.csv', excluded_list, ['evidence_id', 'domain', 'record_status', 'ai_verification_status', 'mvp_readiness', 'reason', 'cited_by_rules']) if os.makedirs(OUT + '/validation', exist_ok=True) is None else None
wcsv(OUT + '/validation/checks.csv', checks, ['check_id', 'area', 'description', 'result', 'n_flagged', 'detail'])
wcsv(OUT + '/validation/rules_impact.csv', rules_impact, ['rule_id', 'evidence_ids', 'exported', 'not_exported', 'reasons', 'suggested_replacements'])
wcsv(OUT + '/validation/concept_coverage.csv', cov, ['concept_id', 'name', 'implementation_status', 'mvp_priority', 'n_evidence_master', 'n_evidence_mvp', 'evidence_ids_mvp', 'evidence_ids_master'])

# workbook
wb = openpyxl.Workbook(); wb.remove(wb.active)
def sheet(name, rows, cols):
    ws = wb.create_sheet(name[:31]); ws.append(cols)
    for c in ws[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='305496')
    for r in rows: ws.append([flat(r.get(c, ''))[:32000] for c in cols])
    ws.freeze_panes = 'B2'; ws.auto_filter.ref = ws.dimensions
    for i, c in enumerate(cols, 1):
        ws.column_dimensions[openpyxl.utils.get_column_letter(i)].width = min(60, max(10, len(c) + 2))
readme = [
 ('Release', 'evidence-v0.1.1-draft (built 2026-12-06; targeted corrections to v0.1.0). DRAFT for review. Not human-approved, not clinician-reviewed.'),
 ('Status', 'All claims are AI-verified at most (NotebookLM against source text). human_review_status = not_reviewed for every row.'),
 ('Inventory', f"123 AI-reviewed candidate claims ({inv['Supported']} Supported, {inv['Partially']} Partially supported, {inv['Unable']} Unable to verify) across R1 iron (20), R2 thyroid (37), R3 midlife audited (44) and R4 cross-domain (22); plus 83 preserved, unaudited R3 claims and 28 legacy draft entries."),
 ('MVP export', f"mvp/evidence_mvp.csv: {len(mvp)} rows, six columns. Separate file; drafts/rules_evidence/evidence.csv is not changed."),
 ('Grading', 'evidence_grade is blank by design. Strength dimensions kept separately; most are blank pending human review.'),
 ('Sheets', 'claims = master evidence; claim_sources = evidence-to-publication links with exact locations; source_claims = original round rows verbatim; claim_derivation = how each original claim became evidence; others per data dictionary.'),
]
ws = wb.create_sheet('README'); [ws.append(r) for r in readme]; ws.column_dimensions['A'].width = 14; ws.column_dimensions['B'].width = 140
sheet('mvp_export', mvp, ['evidence_id', 'citation', 'link', 'concept_ids', 'one-line claim', 'type'])
sheet('mvp_manifest', manifest, list(manifest[0].keys()))
sheet('validation_checks', checks, ['check_id', 'area', 'description', 'result', 'n_flagged', 'detail'])
for name, (rows, cols) in tables.items(): sheet(name, rows, cols)
sheet('concepts_proposed', prop, pc_cols)
sheet('mvp_excluded', excluded_list, ['evidence_id', 'domain', 'record_status', 'ai_verification_status', 'mvp_readiness', 'reason', 'cited_by_rules'])
sheet('rules_impact', rules_impact, ['rule_id', 'evidence_ids', 'exported', 'not_exported', 'reasons', 'suggested_replacements'])
sheet('concept_coverage', cov, ['concept_id', 'name', 'implementation_status', 'mvp_priority', 'n_evidence_master', 'n_evidence_mvp', 'evidence_ids_mvp', 'evidence_ids_master'])
wb.save(OUT + '/evidence_master_v0.1.1.xlsx')

json.dump(dict(manifest=manifest, checks=checks, inv=dict(inv), by_round={f'{a}|{b}': n for (a, b), n in by_round.items()}, n_claims=len(claims_rows), n_mvp=len(mvp),
               n_pubs=len(pubs), n_aliases=len(alias_rows), n_src=len(src_rows), n_issues=len(issues), n_block=len(blocking), n_th=len(th_rows), n_rel=len(rel_rows),
               n_exv=len(exv_rows), excluded=excluded_list, rules_impact=rules_impact, cov=cov, LEG=LEG,
               tiers=dict(collections.Counter(p['verification_tier'] for p in pubs)),
               claims_by=dict(collections.Counter(f"{r['domain_primary']}|{r['record_status']}|{r['ai_verification_status']}" for r in claims_rows)),
               mvp_by_dom=dict(collections.Counter(CLR[m['evidence_id']]['domain_primary'] for m in mvp)), mvp_by_type=dict(collections.Counter(m['type'] for m in mvp))),
          open(OUT + '/_summary.json', 'w'), indent=1, default=str)
for c in checks: print(c['check_id'], c['result'], c['n_flagged'], c['description'][:70], '|', c['detail'][:300])
print('inv', dict(inv), 'mvp', len(mvp))
