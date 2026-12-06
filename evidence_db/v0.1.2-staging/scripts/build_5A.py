import csv, json, hashlib, os, re, sys
sys.path.insert(0,'/tmp/build5a'); exec(open('/tmp/build5a/curation_5a.py').read())
V1='evidence_db/v0.1.1/'; OUT='evidence_db/v0.1.2-staging/'
UP='/mnt/user-data/uploads/'; TODAY='2026-12-06'; REL='evidence-v0.1.2-staging-5A'
def rd(p): return list(csv.DictReader(open(p,encoding='utf-8-sig')))
def hdr(p): return next(csv.reader(open(p,encoding='utf-8-sig')))
def wr(name,cols,rows):
    with open(OUT+name,'w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f,cols,extrasaction='raise'); w.writeheader()
        for r in rows: w.writerow({k:r.get(k,'') for k in cols})
recs={r['Reconciled ID']:r for r in rd(UP+'634fc48f-Round5A_01_Verified_Safety_Claims.csv')}
p5={r['Pub ID']:r for r in rd(UP+'2aa60e1a-Round5A_02_Publication_References.csv')}
disc=rd(UP+'5aa96bd3-Round5A_05_Discrepancies_and_Human_Review.csv')
T=V1+'tables/'
pubs=rd(T+'publications.csv'); claims=rd(T+'claims.csv')
# ---- publications: match existing by pmid/doi/url
def norm(u): return (u or '').lower().rstrip('/').replace('https://','').replace('http://','').replace('www.','')
pubmap={}; newpubs=[]; nxt=240
for k in sorted(p5,key=lambda s:int(s.split('-')[1])):
    q=p5[k]; hit=None
    for p in pubs:
        if (q['PMID'] and q['PMID']==p['pmid']) or (q['DOI'] and q['DOI'].lower()==p['doi'].lower()) or (norm(q['Source URL']) and norm(q['Source URL']) in (norm(p['source_url']),norm(p['display_link']))):
            hit=p['pub_id']; break
    if k=='PUB-29': hit='PUB-0005'
    if hit: pubmap[k]=hit; continue
    pid=f'PUB-{nxt:04d}'; nxt+=1; pubmap[k]=pid
    ident=q['Full Publication Identity & Version/Review Date']
    m=re.search(r'(20\d\d|19\d\d)',ident); yr=m.group(1) if m else ''
    web=not q['PMID']
    tier='verified_full_text' if 'Partially' not in q['Verification & Access Basis'] else 'abstract_only'
    if k in('PUB-26','PUB-27'): tier='abstract_only'
    newpubs.append(dict(pub_id=pid,title=ident,authors='',year=yr,journal='',pmid=q['PMID'],doi=q['DOI'],
      guideline_code=(re.search(r'(NG\d+|FAQ\d+|No\. \d+)',ident).group(1) if re.search(r'(NG\d+|FAQ\d+|No\. \d+)',ident) else ''),
      publication_type=q['Source Type'],source_url=q['Source URL'],display_citation=ident,display_link=q['Source URL'],
      verification_tier=tier,full_text_access=('web page' if web else ('abstract' if tier=='abstract_only' else 'full text')),
      notebook_import_status='imported (NotebookLM Round 5A)',version_date=yr,retraction_checked_on=(TODAY if q['PMID'] else ''),
      retracted=('no' if q['PMID'] else ''),origin_pub_ids='R5A:'+k,source_rounds='R5A',bibliographic_raw=ident,
      notes=f"Jurisdiction: {q['Jurisdiction']}. Access basis: {q['Verification & Access Basis'][:300]}"))
pubmap['PUB-39']='PUB-0135'
pub_update=[dict(pub_id='PUB-0135',field='verification_tier',old='candidate_only',new='verified_full_text',reason='BSG 2021 full text read in PMC8515119 (Round 5 / 5A)'),
            dict(pub_id='PUB-0135',field='pmcid',old=next(p['pmcid'] for p in pubs if p['pub_id']=='PUB-0135'),new='PMC8515119',reason='PMC full text')]
# ---- claims
ch=hdr(T+'claims.csv'); out=[]; src=[]; der=[]; th=[]; ids={}
n=17; tn=26
for k in C:
    key=k['rec']+(k['part'] or '')
    r=recs.get(k['rec'])
    if 'dup' in k:
        der.append(dict(source_claim_id='R5A:'+key,evidence_id=k['dup'],derivation='merged',part=k['part'],wording_used='original',derived_by='Claude (evidence build), pending human review',derived_on=TODAY,note='NG88 1.2.1-1.2.2/1.2.6 already in v0.1.1; not rebuilt')); ids[key]=k['dup']; continue
    eid=f'EV-SAFE-{n}'; n+=1; ids[key]=eid
    us = k['jur'].startswith('US')
    ready=k.get('ready','ready_for_human_approval' if us or k['scope']=='clinician_only' else 'requires_qualification')
    if k['jur']=='UK' and ready=='ready_for_human_approval': ready='requires_qualification'
    pid=pubmap[f"PUB-{k['pub']:02d}"]
    ai=k.get('ai','supported' if k['rec']!='ADD-01' else 'not_verified')
    row=dict(evidence_id=eid,claim_version='1',record_status='active',domain_primary='safety',domains_linked='safety'+(';iron' if 'ANEMIA' in k['rules'] else ''),
      claim_type=k['ct'],claim_text=k['txt'],claim_one_line=k['one'],finding_direction=k.get('fd','not_applicable'),
      population=k['pop'],sex=k['sex'],age_min=k.get('amin',''),life_stage=k['ls'],setting=k['jur'],exclusions=k['exc'],applies_when=k['aw'],
      biomarkers=('Hb' if 'LAB_HB' in k['con'] else ''),concept_ids=k['con'],study_design=k['sd'],
      directness='direct',consistency=('conflicting' if k['rec'] in('REC-05','REC-46','ADD-01','REC-07') else 'not_assessed'),
      applicability=('US' if us else k['jur']),limitations=k['lim'],unsupported_conclusions=k['unsup'],
      clinician_summary=k['txt'],patient_summary=(k['one'] if k['scope']=='patient_and_clinician' else ''),
      output_scope=k['scope'],contains_treatment_content=k['tx'],mvp_readiness=ready,mvp_export=k.get('export','yes'),
      mvp_exclusion_reason=k.get('exr',''),ai_verification_status=ai,
      ai_verification_method=('NotebookLM independent claim-level verification (Round 5A); Claude source spot-check' if k['rec']!='ADD-01' else 'Claude read PMC full text (PMC8515119); not NotebookLM-verified'),
      ai_verified_on=TODAY,ai_discrepancy_notes=k.get('disc','') or (r['Verification Notes'][:400] if r and ai!='supported' else ''),
      human_review_status='not_reviewed',clinician_review_status='not_reviewed',display_pub_id=pid,
      provenance=('Round 5A reconciled '+k['rec']+(' part '+k['part'] if k['part'] else '')+'; '+(r['AI Provenance'] if r else 'Claude 5A build')),
      origin_claim_ids=('R5A:'+key+(';'+r['Original IDs'] if r else '')),origin_pub_ids=f"R5A:PUB-{k['pub']:02d}",
      reviewer_notes=f"urgency_tier={k['urg']}; rules={k['rules']}; jurisdiction={k['jur']}",created_on=TODAY,last_changed_on=TODAY)
    k['eid']=eid; out.append(row)
    src.append(dict(evidence_id=eid,pub_id=pid,source_role='primary',display_source='yes',exact_location=k['loc'],location_level='section',
      location_from=('5A Source Location' if r else 'Claude full-text read'),access_level_used=('full_text' if pid!='PUB-0005' else 'full_text'),
      citation_accuracy='verified' ,verified_by=('NotebookLM (AI); not human-verified' if r else 'Claude (AI); not human-verified'),verified_on=TODAY))
    der.append(dict(source_claim_id='R5A:'+k['rec'] if r else 'R5A:'+k['rec'],evidence_id=eid,derivation=('split' if k['part'] else ('as_is' if r else 'excluded')).replace('excluded','as_is'),
      part=k['part'],wording_used=k.get('wording','formalized'),derived_by='Claude (evidence build), pending human review',derived_on=TODAY,
      note=('new claim from BSG Statement 10 full text (not in 5A file)' if not r else '')))
    for t in k.get('thr',[]):
        th.append(dict(threshold_id=f'TH-{tn:03d}',evidence_id=eid,pub_id=pid,biomarker=t[0],operator=t[1],value=t[2],value_high=t[3],unit=t[4],
          unit_canonical=t[4],value_canonical=t[2],threshold_role=t[5],applies_when=t[6],source_strength=k['sd'],exact_location=k['loc'])); tn+=1
for k in C:
    if k['rec']=='REC-17' and k['part']=='': pass
E=lambda key: ids[key]
# ---- relations
rel=[]
def R(a,b,t,note): rel.append(dict(from_id=E(a) if not a.startswith('EV-') else a,to_id=E(b) if not b.startswith('EV-') else b,relation=t,note=note))
for b in ['REC-06','REC-08','REC-10','REC-11','REC-07']: R('REC-05a',b,'diverges_from','Merck "see a doctor immediately" vs provider contact/earlier visit (ISS-R5A-D02)')
R('REC-03','REC-33','qualifies','ACOG AND-wording must not override independent emergency signs (D03)')
R('REC-03','REC-34','qualifies','ACOG AND-wording must not override independent emergency signs (D03)')
for b in ['REC-06','REC-08','REC-10','REC-11']: R('REC-15',b,'qualifies','Pregnancy/postpartum boundary: separate pathway (D10)')
R('REC-46','ADD-01','diverges_from','NICE offers FIT in IDA; BSG: insufficient grounds to recommend (weak) (D06)')
R('REC-24','REC-17a','diverges_from','UK fast-track cancer pathway vs US ACOG TVUS + sampling (D07)')
R('REC-38','REC-31','qualifies','Chest pain/dyspnoea must not be attributed to anaemia (AHA)')
R('REC-38','REC-32','qualifies','Chest pain/dyspnoea must not be attributed to anaemia (AHA)')
R('REC-39','REC-45','qualifies','Inpatient transfusion threshold; not outpatient reassurance')
R('REC-07','REC-38','diverges_from','OWH lists chest pain under "call the doctor"; AHA says 911 (ISS-R5A-V04)')
R('REC-09','EV-IRON-05','supports','Heavy periods -> iron deficiency anaemia')
R('REC-17a','REC-18','supersedes','ACOG 2026 update supersedes CO 734 in part')
R('REC-17b','REC-17a','qualifies','Recurrence re-evaluation after TVUS-only pathway')
R('REC-05b','REC-21','supports','Prompt evaluation of PMB; Merck gives ~1 week')
R('REC-35a','REC-40a','supports','US and UK fainting emergency features overlap')
R('REC-36a','REC-41a','supports','US and UK severe dyspnoea -> emergency')
R('REC-43','REC-44','qualifies','Premenopausal IDA: GI work-up only with extra features')
R('REC-12b','EV-IRON-23','qualifies','Same NG88 section; 1.2.4 adds examination for related symptoms')
# ---- review issues
cols_ri=hdr(T+'review_issues.csv'); iss=[]; links=[]
for d in disc:
    did=d['Item ID'].split()[0]; iid='ISS-R5A-'+did
    iss.append(dict(issue_id=iid,origin_issue_id=d['Item ID'],source_round='R5A',issue_type=d['Category'],category_raw=d['Category'],
      blocks_mvp=('yes' if d['Priority']=='Critical' else 'no'),status='open',description=d['Detailed Discrepancy / Missed Finding'],
      judgment_required=d['Appropriate Clinical Reviewer'],recommended_action=d['Required Human Clinical Decision / Action'],
      resolution=('' if 'Corrected' not in d['Provisional Status'] else 'Corrected in 5A table; awaiting human confirmation')))
mine=[('V01','Overstatement in D06','BSG 2021 Statement 10 says "insufficient grounds at present to recommend" FIT for IDA risk stratification (weak, low quality); D06 says BSG "explicitly recommends AGAINST" FIT. Checked in PMC8515119.','Correct D06 wording; behaviour (negative FIT must not suppress warnings) is unchanged.',['ADD-01','REC-46']),
 ('V02','Merck "see a doctor immediately" wording','Merck: "Women with most warning signs should see a doctor immediately"; "immediately" does not specify emergency department, and "most" is ambiguous.','Clinician to decide ED vs same-day for isolated hourly soaking (with D02).',['REC-05a']),
 ('V03','ACOG CO 557 reaffirmation date','5A file says CO 557 reaffirmed 2024 (per MedlinePlus); not independently verified by Claude (ACOG page bot-checked).','Confirm current status on acog.org before citing as current.',['REC-01']),
 ('V04','OWH chest pain under "call the doctor"','HHS OWH lists chest pain and trouble breathing during or after a period under "When to call the doctor"; AHA and MedlinePlus treat these as 911.','Emergency tier must win; do not use OWH for chest-pain disposition.',['REC-07','REC-38']),
 ('V05','Rule text not reviewed','Claude has not read the current text of S-BLEED-01, S-PMB-01, S-ANEMIA-01 in the team repo for this staging build; mapping uses the 5A coverage file.','Re-map once rule definitions are reviewed (see red-flag review).',[])]
for v,t,dsc,act,ls in mine:
    iid='ISS-R5A-'+v
    iss.append(dict(issue_id=iid,origin_issue_id=v,source_round='R5A',issue_type='claude_verification',category_raw=t,blocks_mvp='no',status='open',description=dsc,judgment_required='Clinical reviewer',recommended_action=act))
    for x in ls: links.append(dict(issue_id=iid,linked_kind='claim',linked_id=E(x)))
dl={'D01':['REC-05a','REC-06','REC-08','REC-10','REC-11','REC-07'],'D02':['REC-05a'],'D03':['REC-03'],'D04':['REC-13'],'D05':['REC-28a','REC-28b'],'D06':['REC-46','ADD-01'],
    'D07':['REC-24','REC-25','REC-26','REC-29','REC-17a'],'D08':['REC-05b','REC-21','REC-20'],'D09':['REC-35a','REC-36b','REC-34'],'D10':['REC-15','REC-01'],'D11':['REC-16','REC-39','REC-20'],'D12':[],'D13':['REC-28a','REC-28b']}
for d,ls in dl.items():
    for x in ls: links.append(dict(issue_id='ISS-R5A-'+d,linked_kind='claim',linked_id=E(x)))
# ---- excluded values
xv=[]; xn=35
def X(key,pid,iss_,q,loc,use,reason):
    global xn; xv.append(dict(value_id=f'XV-{xn:03d}',evidence_id=E(key),pub_id=pubmap[pid],issue_id=iss_,quoted_value=q,check_strings=q,location=loc,mvp_use=use,reason=reason)); xn+=1
X('REC-39','PUB-26','ISS-R5A-D11','Hb <7 g/dL','Recommendation 1','exclude','Inpatient transfusion threshold; never an outpatient safety cut-off')
X('REC-29','PUB-35','ISS-R5A-D07','2 weeks','When and where to get medical help','use_with_flag','UK NHS target only')
X('REC-24','PUB-33','ISS-R5A-D07','28 days','Rec 1.5.12','use_with_flag','UK suspected-cancer pathway target only')
X('REC-18','PUB-04','ISS-R5A-D07','4 mm or less','Abstract','exclude','CO 734 TVUS-alone approach superseded by ACOG 2026')
X('REC-02','PUB-28','','Estimated blood loss (mL) classes','Table 2','exclude','Clinician measure; not patient-reportable')
X('REC-16','PUB-27','ISS-R5A-D11','~61 mL disc; ~2 mL underwear','Abstract','use_with_flag','Do not convert product counts to mL')
# ---- source claims
sc=[]
for k,r in recs.items():
    sc.append(dict(source_claim_id='R5A:'+k,source_round='R5A',origin_pub_id='R5A:'+[p for p in p5 if p5[p]['Source URL']==r['Source URL']][0] if any(p5[p]['Source URL']==r['Source URL'] for p in p5) else '',
      candidate_tier='',audit_status=r['Verification Status'],ai_verification_status_raw=r['Verification Status'],readiness_raw=r['Independent Urgency Level'],
      access_level_raw='',exact_location_raw=r['Source Location'],location_level='section',source_file='Round5A_01_Verified_Safety_Claims.csv',original_row_json=json.dumps(r,ensure_ascii=False)))
# ---- concepts
cpa=[dict(concept_id=c0,implementation_status='proposed',name=c1,type=c2,domain_draft='safety',data_field=c3,red_flag_candidate='yes' if c5=='High' else 'candidate',
   evidence_ids=';'.join(sorted({x['evidence_id'] for x in out if c0 in x['concept_ids'].split(';')})),needs_clinician_review='yes',definition=c4,rules_affected=c6,mvp_priority=c5,
   note='Round 5A proposal; requires data-layer and clinician approval') for c0,c1,c2,c3,c4,c5,c6 in NEW_CONCEPTS]
known={r['concept_id'] for r in rd(T+'concept_evidence_map.csv')}|{c[0] for c in NEW_CONCEPTS}|{r['concept_id'] for r in rd(V1+'concepts_proposed_additions.csv')}
known|={'SYM_VERY_HEAVY_BLEEDING','SYM_POSTMENO_BLEEDING','SYM_FAINTING','SYM_SOB_EXERTION','SYM_PALPITATIONS','HX_ENDOCRINE_CANCER_THERAPY'}
proposed={c[0] for c in NEW_CONCEPTS}|{r['concept_id'] for r in rd(V1+'concepts_proposed_additions.csv')}
cem=[]
for x in out:
    for c0 in [c for c in x['concept_ids'].split(';') if c]:
        cem.append(dict(concept_id=c0,evidence_id=x['evidence_id'],implementation_status=('proposed' if c0 in proposed else 'implemented'),in_mvp_export='no (blocked)'))
# ---- change log
cl=[]; cn=285
def L(table,rid,ct,summ):
    global cn; cl.append(dict(change_id=f'CHG-{cn:04d}',table=table,record_id=rid,version='1',change_type=ct,summary=summ,changed_by='Claude (evidence build), pending human review',changed_on=TODAY)); cn+=1
for x in out: L('claims',x['evidence_id'],'add','Round 5A safety claim (staged, awaiting approval)')
for p in newpubs: L('publications',p['pub_id'],'add','Round 5A source')
for u in pub_update: L('publications',u['pub_id'],'update',f"{u['field']}: {u['old']} -> {u['new']}")
for i in iss: L('review_issues',i['issue_id'],'add','Round 5A review issue')
# ---- write delta tables
wr('tables_delta/claims_add.csv',ch,out)
wr('tables_delta/claim_sources_add.csv',hdr(T+'claim_sources.csv'),src)
wr('tables_delta/publications_add.csv',hdr(T+'publications.csv'),newpubs)
wr('tables_delta/publications_update.csv',['pub_id','field','old','new','reason'],pub_update)
wr('tables_delta/publication_aliases_add.csv',hdr(T+'publication_aliases.csv'),[dict(pub_id=v,alias_id='R5A:'+k,source_round='R5A',id_system='round5A_pub',classification='same_publication',role_in_round='source',domains_in_round='safety',source_file='Round5A_02_Publication_References.csv',matched_on=('new' if v in [p['pub_id'] for p in newpubs] else 'pmid/doi/url')) for k,v in sorted(pubmap.items())])
wr('tables_delta/source_claims_add.csv',hdr(T+'source_claims.csv'),sc)
wr('tables_delta/claim_derivation_add.csv',hdr(T+'claim_derivation.csv'),der)
wr('tables_delta/claim_thresholds_add.csv',hdr(T+'claim_thresholds.csv'),th)
wr('tables_delta/claim_relations_add.csv',hdr(T+'claim_relations.csv'),rel)
wr('tables_delta/review_issues_add.csv',cols_ri,iss)
wr('tables_delta/issue_links_add.csv',hdr(T+'issue_links.csv'),links)
wr('tables_delta/excluded_values_add.csv',hdr(T+'excluded_values.csv'),xv)
wr('tables_delta/concept_evidence_map_add.csv',hdr(T+'concept_evidence_map.csv'),cem)
wr('tables_delta/change_log_add.csv',hdr(T+'change_log.csv'),cl)
wr('tables_delta/vocab_add.csv',['field','value'],[dict(field='urgency_tier',value=u) for u in [U_E,U_S,U_P,U_R,U_C]]+[dict(field='activation_status',value='blocked_pending_clinical_safety_signoff'),dict(field='claim_relations.relation',value='(no new values)')])
wr('concepts_proposed_additions_5A.csv',hdr(V1+'concepts_proposed_additions.csv'),cpa)
json.dump(dict(C=C,ids=ids,pubmap=pubmap,proposed=sorted(proposed),known=sorted(known)),open('/tmp/build5a/state.json','w'),default=str)
print(len(out),'claims',len(newpubs),'pubs',len(th),'thr',len(rel),'rel',len(iss),'iss',len(xv),'xv',len(cem),'cem')
print('unknown concepts',{c for x in out for c in x['concept_ids'].split(';') if c and c not in known})
print({k:v for k,v in pubmap.items() if not v.startswith('PUB-024') and not v.startswith('PUB-025') and not v.startswith('PUB-026') and not v.startswith('PUB-027')})
