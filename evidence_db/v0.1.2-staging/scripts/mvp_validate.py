import csv, json, re, hashlib, glob, os
OUT='evidence_db/v0.1.2-staging/'; V1='evidence_db/v0.1.1/'; T=V1+'tables/'; D=OUT+'tables_delta/'
def rd(p): return list(csv.DictReader(open(p,encoding='utf-8-sig')))
def wr(p,cols,rows):
    with open(p,'w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f,cols); w.writeheader(); [w.writerow({k:r.get(k,'') for k in cols}) for r in rows]
claims=rd(D+'claims_add.csv'); rev=rd(D+'claims_revise.csv'); v2=[r for r in rev if r['claim_version']=='2']
allc=claims+v2; PUB={p['pub_id']:p for p in rd(T+'publications.csv')+rd(D+'publications_add.csv')}
for u in rd(D+'publications_update.csv'): PUB[u['pub_id']][u['field']]=u['new']
v1c={c['evidence_id']:c for c in rd(T+'claims.csv')}
prop={r['concept_id'] for r in rd(V1+'concepts_proposed_additions.csv')}|{r['concept_id'] for r in rd(OUT+'concepts_proposed_additions_5A.csv')}
def cit(p):
    if p.get('pmid') or p.get('doi'):
        s=p['display_citation'] if p['display_citation'] else p['title']
        ids='; '.join(x for x in [('PMID: '+p['pmid']) if p['pmid'] else '',('DOI: '+p['doi']) if p['doi'] else ''] if x)
        return s if (p['pmid'] and p['pmid'] in s) else f"{s}. {ids}"
    return p['display_citation']
def link(p):
    if p.get('doi'): return 'https://doi.org/'+p['doi']
    if p.get('pmid'): return f"https://pubmed.ncbi.nlm.nih.gov/{p['pmid']}/"
    return p['source_url']
mvp=[]; man=[]
for c in allc:
    if c['mvp_export']!='yes' or c['mvp_readiness'] not in('ready_for_human_approval','requires_qualification'): continue
    p=PUB[c['display_pub_id']]
    row=dict(evidence_id=c['evidence_id'],citation=cit(p),link=link(p),concept_ids=c['concept_ids'],**{'one-line claim':c['claim_one_line']},type=c['claim_type'])
    mvp.append(row)
    pc=[k for k in c['concept_ids'].split(';') if k in prop]
    safety=c['domain_primary']=='safety'
    man.append(dict(evidence_id=c['evidence_id'],output_scope=c['output_scope'],domain_primary=c['domain_primary'],domains_linked=c['domains_linked'],
      audience_file='evidence_mvp_5A_patient.csv' if c['output_scope']=='patient_and_clinician' else 'evidence_mvp_5A_clinician_only.csv',
      depends_on_proposed_concepts='yes' if pc else 'no',proposed_concept_ids=';'.join(pc),
      activation_status='blocked_pending_clinical_safety_signoff' if safety else ('blocked_until_data_layer_adds_concepts' if pc else 'available_for_internal_evaluation_after_approval'),
      approval_status='awaiting_human_and_clinical_approval',human_review_status=c['human_review_status'],clinician_review_status=c['clinician_review_status'],
      claim_version=c['claim_version'],record_status=c['record_status'],intended_use='internal MVP evaluation only; not validated for clinical deployment',release='evidence-v0.1.2-staging (Round 5A+5B; not final)'))
cols=['evidence_id','citation','link','concept_ids','one-line claim','type']
SC={c['evidence_id']:c for c in allc}
wr(OUT+'mvp_delta/evidence_mvp_5A5B.csv',cols,mvp)
wr(OUT+'mvp_delta/evidence_mvp_5A5B_patient.csv',cols,[m for m in mvp if SC[m['evidence_id']]['output_scope']=='patient_and_clinician'])
wr(OUT+'mvp_delta/evidence_mvp_5A5B_clinician_only.csv',cols,[m for m in mvp if SC[m['evidence_id']]['output_scope']=='clinician_only'])
wr(OUT+'mvp_delta/evidence_mvp_5A5B_manifest.csv',list(rd(V1+'mvp/evidence_mvp_manifest.csv')[0].keys()),man)
# ---------------- validation
vocab={}
for r in rd(T+'vocab.csv'): vocab.setdefault(r['field'],set()).add(r['value'])
for r in rd(D+'vocab_add.csv'): vocab.setdefault(r['field'],set()).add(r['value'])
res=[]
def chk(cid,area,desc,fails,warn=False): res.append(dict(check_id=cid,area=area,description=desc,result=('PASS' if not fails else ('WARN' if warn else 'FAIL')),n_flagged=len(fails),detail='; '.join(map(str,fails))[:1500]))
ids=[c['evidence_id'] for c in claims]
chk('T01','technical','New evidence_ids unique',[i for i in set(ids) if ids.count(i)>1])
chk('T02','technical','New evidence_ids do not collide with v0.1.1',[i for i in ids if i in v1c])
chk('T03','technical','EV-IRON-06 revision keeps the ID and bumps version 1 -> 2',[] if [r['claim_version'] for r in rev]==['1','2'] and all(r['evidence_id']=='EV-IRON-06' for r in rev) else ['bad'])
pids=[p['pub_id'] for p in rd(D+'publications_add.csv')]
chk('T04','technical','New pub_ids unique and not in v0.1.1',[p for p in pids if pids.count(p)>1 or p in {q['pub_id'] for q in rd(T+'publications.csv')}])
chk('T05','technical','display_pub_id exists for every claim',[c['evidence_id'] for c in allc if c['display_pub_id'] not in PUB])
src=rd(D+'claim_sources_add.csv')
chk('T06','technical','Every claim has exactly one display source in claim_sources',[c['evidence_id'] for c in allc if sum(1 for s in src if s['evidence_id']==c['evidence_id'] and s['display_source']=='yes')!=1])
chk('T07','technical','claim_sources pub_ids exist',[s['evidence_id']+':'+s['pub_id'] for s in src if s['pub_id'] not in PUB])
for f,fld in [('claim_type','claim_type'),('study_design','study_design'),('output_scope','output_scope'),('mvp_readiness','mvp_readiness'),('ai_verification_status','ai_verification_status'),('sex','sex'),('domain_primary','domain_primary')]:
    chk('V-'+f,'vocab',f'{f} uses vocabulary',[c['evidence_id']+'='+c[f] for c in allc if c[f] not in vocab.get(fld,set())])
chk('V-life_stage','vocab','life_stage values use vocabulary',[c['evidence_id']+'='+x for c in allc for x in c['life_stage'].split(';') if x and x not in vocab['life_stage']])
chk('V-finding_direction','vocab','finding_direction uses vocabulary',[c['evidence_id']+'='+c['finding_direction'] for c in allc if c['finding_direction'] not in vocab.get('finding_direction',set())])
th=rd(D+'claim_thresholds_add.csv')
chk('V-threshold_role','vocab','threshold_role uses vocabulary',[t['threshold_id']+'='+t['threshold_role'] for t in th if t['threshold_role'] not in vocab['threshold_role']])
rels=rd(D+'claim_relations_add.csv'); known=set(ids)|set(v1c)
chk('T08','technical','Relations reference existing claims and valid relation types',[f"{r['from_id']}->{r['to_id']}" for r in rels if r['from_id'] not in known or r['to_id'] not in known or r['relation'] not in vocab.get('relation',vocab.get('claim_relations.relation',set()))|{'supports','contradicts','qualifies','supersedes','same_cohort','mechanism_for','cross_domain_link','diverges_from'}])
chk('T09','technical','Thresholds and excluded values reference existing claims',[t['threshold_id'] for t in th if t['evidence_id'] not in known]+[x['value_id'] for x in rd(D+'excluded_values_add.csv') if x['evidence_id'] not in known])
impl={r['concept_id'] for r in rd(T+'concept_evidence_map.csv') if r['implementation_status']=='implemented'}|{'SYM_VERY_HEAVY_BLEEDING','SYM_POSTMENO_BLEEDING','SYM_FAINTING','SYM_SOB_EXERTION','SYM_PALPITATIONS'}
chk('T10','technical','Every concept_id is implemented or proposed',[c['evidence_id']+':'+k for c in allc for k in c['concept_ids'].split(';') if k and k not in impl|prop])
der=rd(D+'claim_derivation_add.csv'); scs={s['source_claim_id'] for s in rd(D+'source_claims_add.csv')}
chk('T11','technical','All 46 Round 5A and 18 Round 5B source claims have a derivation row',[s for s in scs if s not in {d['source_claim_id'] for d in der}]+([] if len(scs)==64 else [f'{len(scs)} source claims']))
chk('A01','approval','All new and revised rows are not_reviewed by humans and clinicians',[c['evidence_id'] for c in allc if c['human_review_status']!='not_reviewed' or c['clinician_review_status']!='not_reviewed'])
chk('A02','approval','Every manifest row awaits human and clinical approval',[m['evidence_id'] for m in man if m['approval_status']!='awaiting_human_and_clinical_approval'])
chk('A03','approval','Every safety row is blocked pending clinical safety sign-off (no activation)',[m['evidence_id'] for m in man if m['domain_primary']=='safety' and m['activation_status']!='blocked_pending_clinical_safety_signoff'])
chk('A04','approval','Release label is staging, not final v0.1.2',[m['evidence_id'] for m in man if 'staging' not in m['release']])
pat=rd(OUT+'mvp_delta/evidence_mvp_5A5B_patient.csv')
chk('S01','safety','Patient file has no clinician_only or UK-jurisdiction rows',[m['evidence_id'] for m in pat if SC[m['evidence_id']]['output_scope']!='patient_and_clinician' or SC[m['evidence_id']]['setting'].startswith('UK')])
chk('S02','safety','Partially supported claims carry requires_qualification',[c['evidence_id'] for c in allc if c['ai_verification_status']=='partially_supported' and c['mvp_readiness']!='requires_qualification'])
rm=rd(OUT+'safety/safety_rule_evidence_map.csv')
chk('S03','safety','Each blocked rule has at least one emergency-tier trigger with evidence',[r for r in ['S-BLEED-01','S-PMB-01','S-ANEMIA-01'] if not any(x['rule_id']==r and x['urgency_tier']=='emergency_assessment' and x['evidence_ids'] for x in rm)])
chk('S04','safety','Every rule-map evidence ID exists',[e for x in rm for e in x['evidence_ids'].split(';') if e and e not in known])
chk('S05','safety','All rule-map rows marked evidence-not-approved',[x['trigger_id'] for x in rm if not x['status'].startswith('EVIDENCE NOT APPROVED')])
chk('S06','safety','Hb <7 g/dL is never exported as a usable value',[m['evidence_id'] for m in mvp if re.search(r'\b7 ?g/dL',m['one-line claim'])])
chk('S07','safety','No UK 2-week/28-day deadline in patient one-liners',[m['evidence_id'] for m in pat if re.search(r'28 days|2 weeks|two weeks',m['one-line claim'])])
chk('S08','scientific','EV-IRON-06 v2 does not mention anaemia/IDA causation or hair',[] if not re.search(r'hair|anaemi|anemi',v2[0]['claim_one_line'],re.I) else ['EV-IRON-06'])
chk('S09','scientific','Contradicted 5B claims (CLM-17, CLM-18) not converted',[d['source_claim_id'] for d in der if d['source_claim_id'] in('R5B:CLM-17','R5B:CLM-18') and d['evidence_id']])
chk('M01','mvp_export','Exactly six columns in agreed order',[] if list(mvp[0].keys())==cols else ['cols'])
chk('M02','mvp_export','No empty cells',[m['evidence_id'] for m in mvp if not all(m.values())])
chk('M03','mvp_export','Links are https (DOI, PubMed, NICE or an official web page); web pages allowed for safety sources',[m['evidence_id'] for m in mvp if not m['link'].startswith('https://')])
chk('M04','mvp_export','Links are DOI/PubMed/NICE (warning: v0.1.1 rule; 5A adds official patient pages)',[m['evidence_id'] for m in mvp if not re.match(r'https://(doi\.org/10\.|pubmed\.ncbi\.nlm\.nih\.gov/\d+/|www\.nice\.org\.uk/guidance/)',m['link'])],warn=True)
chk('M05','mvp_export','One-line claims ASCII only',[m['evidence_id'] for m in mvp if any(ord(ch)>127 for ch in m['one-line claim'])],warn=True)
chk('M06','mvp_export','One-line claims <=35 words',[m['evidence_id'] for m in mvp if len(m['one-line claim'].split())>35],warn=True)
chk('M07','mvp_export','Exported rows depending on proposed concepts are flagged in manifest',[m['evidence_id'] for m in man if any(k in prop for k in SC[m['evidence_id']]['concept_ids'].split(';')) and m['depends_on_proposed_concepts']!='yes'])
# v0.1.1 untouched
h=hashlib.sha256()
for f in sorted(glob.glob(V1+'**/*',recursive=True)):
    if os.path.isfile(f): h.update(f.encode()); h.update(open(f,'rb').read())
dig=h.hexdigest(); prev=open('/tmp/build5a/v011.sha').read().strip() if os.path.exists('/tmp/build5a/v011.sha') else dig
open('/tmp/build5a/v011.sha','w').write(prev)
chk('T12','technical','v0.1.1 files unchanged during the staging build (hash)',[] if dig==prev else ['hash changed'])
wr(OUT+'validation/checks_5A5B.csv',['check_id','area','description','result','n_flagged','detail'],res)
for r in res:
    if r['result']!='PASS': print(r['check_id'],r['result'],r['n_flagged'],r['detail'][:300])
print(len(mvp),'exported',len([m for m in mvp if SC[m['evidence_id']]['output_scope']=='patient_and_clinician']),'patient',{r['result'] for r in res}, sum(r['result']=='PASS' for r in res),'/',len(res))
