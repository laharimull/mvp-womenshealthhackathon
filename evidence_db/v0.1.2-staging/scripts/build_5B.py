import csv, json
OUT='evidence_db/v0.1.2-staging/'; V1='evidence_db/v0.1.1/'; T=V1+'tables/'; UP='/mnt/user-data/uploads/'; TODAY='2026-12-06'
def rd(p): return list(csv.DictReader(open(p,encoding='utf-8-sig')))
def hdr(p): return next(csv.reader(open(p,encoding='utf-8-sig')))
def app(name,rows):
    p=OUT+'tables_delta/'+name; cols=hdr(p); ex=rd(p)
    with open(p,'w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f,cols); w.writeheader()
        for r in ex+rows: w.writerow({k:r.get(k,'') for k in cols})
cl5=rd(UP+'2c31e77c-Round5B_01_Reconciled_Verified_Claims.csv'); pb5=rd(UP+'7cb01d56-Round5B_02_Publication_References.csv'); d5=rd(UP+'c324720d-Round5B_04_Discrepancies_Human_Review.csv')
CL={r['Claim ID']:r for r in cl5}
# ---- pubs
v1p=rd(T+'publications.csv'); staged=rd(OUT+'tables_delta/publications_add.csv')
nxt=max(int(p['pub_id'][4:]) for p in v1p+staged)+1
pm={}; newp=[]
for q in pb5:
    hit=next((p['pub_id'] for p in v1p if q['PMID'] and q['PMID']==p['pmid']),None)
    if hit: pm[q['Pub ID']]=hit; continue
    pid=f'PUB-{nxt:04d}'; nxt+=1; pm[q['Pub ID']]=pid
    vs=q['Verification Status']
    tier={'Full Text Verified':'verified_full_text','Abstract Verified':'abstract_only','Secondary / Metadata Verified':'reference_only','Unable to Verify Full Text':'unavailable'}[vs]
    doi=q['DOI'] if q['DOI'] not in('N/A','None') else ''
    newp.append(dict(pub_id=pid,title=q['Full Title'],authors=q['Citation (Author, Year)'].split(',')[0],year=''.join(c for c in q['Citation (Author, Year)'].split(',')[-1] if c.isdigit()),
      journal=q['Journal & Bibliographic Details'],pmid=q['PMID'] if q['PMID'].isdigit() else '',pmcid=q['PMCID'] if q['PMCID'].startswith('PMC') else '',doi=doi,
      publication_type=q['Population & Study Design'][:120],source_url=q['Original Source Links'].split(' | ')[0],display_citation=q['Citation (Author, Year)']+'. '+q['Full Title']+'. '+q['Journal & Bibliographic Details'],
      display_link=q['Original Source Links'].split(' | ')[0],verification_tier=tier,full_text_access=vs,notebook_import_status='imported (NotebookLM Round 5B)',
      erratum=('Erratum 10.1016/j.jand.2025.156227 (Crossref, 2025-12-31); correction PMID 41474402' if q['Pub ID']=='PUB-08' else ''),
      retraction_checked_on=(TODAY if doi else ''),retracted=('no (Crossref updated-by: none)' if doi and q['Pub ID']!='PUB-08' else ('no (erratum only)' if doi else 'not checked (no DOI)')),
      coi_flag=('Authors affiliated with Unilever Foods Innovation Centre' if q['Pub ID']=='PUB-03' else ''),origin_pub_ids='R5B:'+q['Pub ID'],source_rounds='R5B',
      bibliographic_raw=q['Journal & Bibliographic Details'],notes='Limitations: '+q['Key Limitations']))
pm_upd=[dict(pub_id='PUB-0124',field='verification_tier',old='draft_only',new='abstract_only',reason='Haider 2018 abstract verified (Round 5 PMID 27880062; Round 5B); full text paywalled (DISC-02)'),
        dict(pub_id='PUB-0124',field='retraction_checked_on',old='',new=TODAY,reason='Crossref updated-by: none')]
P=lambda k: pm[k]
# ---- claims
ch=hdr(T+'claims.csv'); base=dict(claim_version='1',record_status='active',domain_primary='iron',domains_linked='iron',sex='female',life_stage='reproductive',
   human_review_status='not_reviewed',clinician_review_status='not_reviewed',created_on=TODAY,last_changed_on=TODAY,ai_verified_on=TODAY,
   ai_verification_method='NotebookLM independent claim-level verification (Round 5B)',contains_treatment_content='no')
spec=[ # clm, ct, fd, design, pubs(display first), concepts, scope, one-line, ready
 ('CLM-01','association','negative','systematic_review_MA',['PUB-02','PUB-03'],'DIET_PLANT_BASED;LAB_FERRITIN','clinician_only','In a meta-analysis of 24 cross-sectional studies, adult vegetarians had lower serum ferritin than non-vegetarians, including premenopausal women.','requires_qualification'),
 ('CLM-02','association','positive','cross_sectional',['PUB-01'],'DIET_PLANT_BASED;LAB_FERRITIN;STAGE_MENSTRUATING;LAB_CRP','patient_and_clinician','Among women who menstruate, vegetarians more often had low iron stores (ferritin below 30) than omnivores in a large Brazilian clinic study.','ready_for_human_approval'),
 ('CLM-03','null_association','null','cross_sectional',['PUB-01'],'DIET_PLANT_BASED;LAB_FERRITIN;STAGE_POSTMENO','clinician_only','In women who do not menstruate, low iron stores were not clearly more common in vegetarians than in omnivores after accounting for BMI and inflammation.','ready_for_human_approval'),
 ('CLM-04','association','null','systematic_review_MA',['PUB-03','PUB-05','PUB-06','PUB-13'],'DIET_PLANT_BASED;LAB_FERRITIN;LAB_HB','patient_and_clinician','Lower iron stores in vegetarian and vegan women usually do not come with lower haemoglobin or more iron-deficiency anaemia.','ready_for_human_approval'),
 ('CLM-05','association','positive','cross_sectional',['PUB-12','PUB-05','PUB-14'],'SYM_HEAVY_PERIODS;LAB_FERRITIN;STAGE_MENSTRUATING;DIET_PLANT_BASED','patient_and_clinician','Menstrual blood loss affects iron stores in premenopausal women more than diet type does.','requires_qualification'),
 ('CLM-06','association','positive','cross_sectional',['PUB-14'],'HX_BLOOD_DONOR;LAB_FERRITIN;STAGE_MENSTRUATING','clinician_only','In premenopausal women, blood donation, Asian ethnicity and past iron deficiency predicted low iron stores more strongly than dietary pattern.','ready_for_human_approval'),
 ('CLM-07','association','not_applicable','systematic_review_MA',['PUB-03','PUB-04','PUB-11'],'DIET_PLANT_BASED;LAB_FERRITIN','clinician_only','Vegetarians and vegans often eat as much or more iron than meat-eaters; lower stores reflect lower absorption of plant (non-haem) iron.','ready_for_human_approval'),
 ('CLM-08','association','positive','cross_sectional',['PUB-01'],'LAB_FERRITIN;LAB_CRP;HX_METABOLIC;DIET_PLANT_BASED','clinician_only','Higher BMI, insulin resistance and inflammation raise ferritin regardless of diet and can mask iron deficiency in diet comparisons.','ready_for_human_approval'),
 ('CLM-09','null_association','null','cross_sectional',['PUB-05','PUB-15','PUB-03'],'DIET_PLANT_BASED;LAB_FERRITIN','clinician_only','Vegan women have not consistently shown worse iron stores than lacto-ovo vegetarian women.','ready_for_human_approval'),
 ('CLM-10','association','not_applicable','cross_sectional',['PUB-05','PUB-15'],'HX_IRON_SUPPLEMENT;LAB_FERRITIN;DIET_PLANT_BASED','clinician_only','Iron supplement use is more common in people with low iron, so supplement history must be recorded separately from diet.','ready_for_human_approval'),
 ('CLM-11','guideline_recommendation','not_applicable','guideline',['PUB-07'],'DIET_PLANT_BASED;LAB_FERRITIN;STAGE_MENSTRUATING','patient_and_clinician','The 2026 ASH guideline lists a restricted diet, including vegan or vegetarian, as a risk factor for iron deficiency.','ready_for_human_approval'),
 ('CLM-12','guideline_recommendation','not_applicable','expert_consensus',['PUB-08'],'DIET_PLANT_BASED','patient_and_clinician','Dietitians state that well-planned vegetarian and vegan diets can be nutritionally adequate for adults.','requires_qualification'),
 ('CLM-15','prevalence','not_applicable','cross_sectional',['PUB-15'],'DIET_PLANT_BASED;LAB_FERRITIN','clinician_only','In a Norwegian study of vegans, vegetarians and pescatarians, most women had adequate iron stores (8% had ferritin below 15).','ready_for_human_approval'),
 ('CLM-16','prevalence','not_applicable','narrative_review',['PUB-04'],'DIET_PLANT_BASED;LAB_FERRITIN;LAB_HB','clinician_only','Across 13 studies, the share of vegetarian women with very low ferritin ranged widely, from 12% to 79%.','requires_qualification'),
]
ev=[]; src=[]; der=[]; ids={}; n=47
for clm,ct,fd,sd,pl,con,scope,one,ready in spec:
    r=CL[clm]; eid=f'EV-IRON-{n}'; n+=1; ids[clm]=eid
    ai='partially_supported' if r['Verification Status'].startswith('Partially') else 'supported'
    ev.append({**base,'evidence_id':eid,'claim_type':ct,'claim_text':r['Reconciled Atomic Claim']+' Key figures: '+r['Key Quantitative Findings'],'claim_one_line':one,'finding_direction':fd,
      'effect_summary':r['Key Quantitative Findings'][:500],'population':r['Applicability to Adult / Menstruating Women'][:300],'biomarkers':'Ferritin'+(';Hb' if 'LAB_HB' in con else ''),
      'concept_ids':con,'study_design':sd,'directness':'direct' if 'Directly' in r['Applicability to Adult / Menstruating Women'] else 'indirect','consistency':'not_assessed',
      'limitations':r['Confounders & Limitations'],'unsupported_conclusions':'Diet causes iron deficiency anaemia or hair loss (CLM-17, CLM-18 contradicted).',
      'clinician_summary':r['Reconciled Atomic Claim'],'patient_summary':one if scope=='patient_and_clinician' else '','output_scope':scope,'mvp_readiness':ready,'mvp_export':'yes',
      'ai_verification_status':ai,'ai_discrepancy_notes':r['Verification Notes'][:400] if ai!='supported' else '','display_pub_id':P(pl[0]),
      'provenance':'Round 5B reconciled '+clm+'; '+r['Search Provenance'],'origin_claim_ids':'R5B:'+clm,'origin_pub_ids':';'.join('R5B:'+x for x in pl),
      'reviewer_notes':'Round 5B diet-iron; endpoint: '+r['Endpoint Distinction']})
    for i,x in enumerate(pl):
        src.append(dict(evidence_id=eid,pub_id=P(x),source_role='primary' if i==0 else 'supporting',display_source='yes' if i==0 else 'no',
          exact_location=next(q['Exact Source Location'] for q in pb5 if q['Pub ID']==x),location_level='section',location_from='5B publication file',
          access_level_used=next(q['Verification Status'] for q in pb5 if q['Pub ID']==x),citation_accuracy='verified' if 'Verified' in next(q['Verification Status'] for q in pb5 if q['Pub ID']==x) else 'unverified',
          verified_by='NotebookLM (AI); not human-verified',verified_on=TODAY))
    der.append(dict(source_claim_id='R5B:'+clm,evidence_id=eid,derivation='as_is',wording_used='formalized',derived_by='Claude (evidence build), pending human review',derived_on=TODAY))
for clm,why in [('CLM-13','Unable to verify (Nature full text HTTP 406; numbers unverified); kept as source claim only'),('CLM-14','Unable to verify (Springer HTTP 406); not relied on'),
                ('CLM-17','Contradicted: recorded as unsupported conclusion on EV-IRON-06'),('CLM-18','Contradicted: recorded as unsupported conclusion on EV-IRON-06; 0 of 15 studies measured hair')]:
    der.append(dict(source_claim_id='R5B:'+clm,evidence_id='',derivation='excluded',wording_used='original',derived_by='Claude (evidence build), pending human review',derived_on=TODAY,note=why))
# ---- EV-IRON-06 v2
old=next(c for c in rd(T+'claims.csv') if c['evidence_id']=='EV-IRON-06')
new=dict(old); new.update({'claim_version':'2','record_status':'active','claim_type':'association','finding_direction':'negative',
 'claim_text':'Vegetarian and vegan dietary patterns may be associated with lower serum ferritin (reduced iron stores) in adult women, particularly those who menstruate. Supporting figures: Slywitch 2021 (menstruating women, normal BMI and low hs-CRP) ferritin <30 ug/L in 51.46% (159/309) of vegetarians vs 31.85% (50/157) of omnivores, p<0.0001; Haider 2018 meta-analysis premenopausal women mean difference -17.70 ug/L (95% CI -29.80 to -5.60); ASH 2026 Table 1 lists restricted diet (including vegan or vegetarian) as a low-iron-intake risk factor.',
 'claim_one_line':'Vegetarian and vegan diets may be linked to lower iron stores in women, especially women who menstruate.',
 'effect_summary':'Slywitch 2021 PR 1.62 (+19.6 percentage points) in menstruating women; Haider 2018 premenopausal MD -17.70 ug/L; no significant difference in non-menstruating women (Slywitch, p=0.1062)',
 'population':'Adult women, particularly menstruating women; observational studies','sex':'female','life_stage':'reproductive','applies_when':'Diet recorded as vegetarian or vegan (not flexitarian/plant-forward; DISC-08)',
 'biomarkers':'Ferritin','concept_ids':'DIET_PLANT_BASED;LAB_FERRITIN;STAGE_MENSTRUATING','study_design':'cross_sectional','directness':'direct','consistency':'consistent',
 'limitations':'Observational, mostly cross-sectional; confounded by menstrual loss, blood donation, BMI/inflammation and supplement use (DISC-11). Ferritin cut-offs vary across studies (DISC-05): no diagnostic threshold is embedded here. Haider full text paywalled (I2 and risk of bias unread, DISC-02). Lower ferritin is not iron-deficiency anaemia (DISC-06).',
 'unsupported_conclusions':'Vegetarian or vegan diet causes iron deficiency or IDA (CLM-17 contradicted); diet causes hair loss (CLM-18 contradicted; 0 of 15 studies measured hair); diet alone diagnoses iron deficiency; numerical risk weights.',
 'clinician_summary':'Restricted (vegetarian/vegan) diet is a contextual risk factor for lower iron stores per ASH 2026 Table 1, with observational support strongest in menstruating women. Interpret with menstrual history, blood donation, inflammation, supplements and laboratory ferritin/Hb.',
 'patient_summary':'Your dietary pattern may be relevant to your iron stores, especially if you menstruate. Iron status also depends on dietary composition, iron absorption, supplementation, and blood loss. A vegetarian or vegan diet alone does not mean you have iron deficiency or anemia.',
 'output_scope':'patient_and_clinician','mvp_readiness':'ready_for_human_approval','mvp_export':'yes','mvp_exclusion_reason':'',
 'ai_verification_status':'supported','ai_verification_method':'NotebookLM independent claim-level verification (Round 5B); Claude checked Slywitch Table 4 and ASH Table 1 in PMC full text','ai_verified_on':TODAY,
 'ai_discrepancy_notes':'v1 draft text (pooled -29.7 ug/L all adults) narrowed to women and to ferritin/iron stores only.',
 'display_pub_id':P('PUB-01'),'provenance':'Round 5B EV-IRON-06 replacement (file 05); v1 team draft AM-UW 2026-12-05','origin_claim_ids':old['origin_claim_ids']+';R5B:CLM-01;R5B:CLM-02;R5B:CLM-11',
 'origin_pub_ids':old['origin_pub_ids']+';R5B:PUB-01;R5B:PUB-02;R5B:PUB-07','reviewer_notes':'Replacement, not removal (5B file 05). Keep ID. Engine: qualitative contextual flag + education only; no score, no supplement advice, no escalation (DISC-09).',
 'human_review_status':'not_reviewed','clinician_review_status':'not_reviewed','last_changed_on':TODAY})
with open(OUT+'tables_delta/claims_revise.csv','w',newline='') as f:
    w=csv.DictWriter(f,ch); w.writeheader(); w.writerow({k:old[k] for k in ch}|{'record_status':'superseded','superseded_by':'EV-IRON-06 v2'}); w.writerow({k:new.get(k,'') for k in ch})
src_r=[dict(evidence_id='EV-IRON-06',pub_id=P(x),source_role=role,display_source=ds,exact_location=loc,location_level='table',location_from='5B file 05; Claude full-text check',access_level_used=acc,citation_accuracy='verified',verified_by=vb,verified_on=TODAY)
  for x,role,ds,loc,acc,vb in [('PUB-01','primary','yes','Section 3.5, Table 4; Section 5 Conclusions','full_text','NotebookLM (AI) + Claude (AI) PMC check; not human-verified'),
   ('PUB-02','supporting','no','Abstract (Results and Conclusions)','abstract_only','NotebookLM (AI); not human-verified'),
   ('PUB-07','supporting','no','Table 1 (Risk factors: Low iron intake); Recommendation 3','full_text','NotebookLM (AI) + Claude (AI) PMC check; not human-verified')]]
# ---- relations, issues, thresholds
rel=[dict(from_id=ids[c],to_id='EV-IRON-06',relation=r,note=nt) for c,r,nt in [('CLM-01','supports','Pooled MA'),('CLM-02','supports','Menstruating women'),('CLM-11','supports','ASH Table 1 risk factor'),
  ('CLM-03','qualifies','No clear diet gap without menstruation'),('CLM-04','qualifies','Lower stores != IDA'),('CLM-05','qualifies','Menstrual loss dominant'),('CLM-06','qualifies','Non-diet predictors stronger'),
  ('CLM-08','qualifies','BMI/inflammation confounding'),('CLM-10','qualifies','Supplement reverse causation'),('CLM-12','qualifies','Planned diets can be adequate'),('CLM-15','qualifies','Most women adequate')]]
rel+= [dict(from_id=ids['CLM-11'],to_id='EV-IRON-04',relation='qualifies',note='Same ASH 2026 guideline; Table 1 risk factors feed <=50 ng/mL threshold in Rec 3'),
       dict(from_id=ids['CLM-05'],to_id='EV-IRON-23',relation='cross_domain_link',note='Heavy menstrual bleeding -> iron stores')]
iss=[dict(issue_id='ISS-R5B-'+d['Issue ID'],origin_issue_id=d['Issue ID'],source_round='R5B',issue_type=d['Category'],category_raw=d['Category'],blocks_mvp='yes' if d['Priority']=='High' and d['Issue ID'] in('DISC-08','DISC-09','DISC-10','DISC-06') else 'no',
   status='resolved' if d['Issue ID']=='DISC-04' else 'open',description=d['Description of Discrepancy or Limitation'],judgment_required=d['Source / Scope'],recommended_action=d['Required Human Review Action'],
   resolution='Resolved in 5B verification' if d['Issue ID']=='DISC-04' else '') for d in d5]
links=[dict(issue_id='ISS-R5B-'+d,linked_kind='claim',linked_id='EV-IRON-06') for d in ['DISC-02','DISC-05','DISC-06','DISC-08','DISC-09','DISC-10','DISC-11','DISC-12']]
links+=[dict(issue_id='ISS-R5B-DISC-01',linked_kind='claim',linked_id=ids['CLM-02']),dict(issue_id='ISS-R5B-DISC-07',linked_kind='claim',linked_id=ids['CLM-12'])]
thn=max(int(t['threshold_id'][3:]) for t in rd(OUT+'tables_delta/claim_thresholds_add.csv'))+1
th=[dict(threshold_id=f'TH-{thn:03d}',evidence_id=ids['CLM-02'],pub_id=P('PUB-01'),biomarker='Ferritin',operator='<',value='30',unit='ug/L',unit_canonical='ng/mL',value_canonical='30',threshold_role='research_only',applies_when='Study definition of iron deficiency (Slywitch 2021); not a diagnostic cut-off for EV-IRON-06 (DISC-05)',source_strength='cross_sectional',exact_location='Table 4')]
xvn=max(int(x['value_id'][3:]) for x in rd(OUT+'tables_delta/excluded_values_add.csv'))+1
xv=[dict(value_id=f'XV-{xvn:03d}',evidence_id='EV-IRON-06',pub_id=P('PUB-02'),issue_id='ISS-R5B-DISC-06',quoted_value='-29.71 ug/L (all adults)',check_strings='-29.7',location='Abstract',mvp_use='exclude',reason='v1 headline figure pooled men and women (men -61.88); use women-specific figures'),
    dict(value_id=f'XV-{xvn+1:03d}',evidence_id=ids['CLM-07'],pub_id=P('PUB-11'),issue_id='',quoted_value='1.8 times',check_strings='1.8',location='NIH ODS (via Pawlak/Neufingerl)',mvp_use='use_with_flag',reason='Dietary reference adjustment, not a 1.8x clinical risk')]
cem=[dict(concept_id=c,evidence_id=e['evidence_id'],implementation_status='proposed' if c in('LAB_CRP','HX_METABOLIC','HX_IRON_SUPPLEMENT','HX_BLOOD_DONOR','LAB_HB') else 'implemented',in_mvp_export='no (awaiting approval)') for e in ev+[new] for c in e['concept_ids'].split(';') if c]
cem=[c for c in cem if not (c['evidence_id']=='EV-IRON-06' and c['concept_id'] in('DIET_PLANT_BASED','LAB_FERRITIN'))]
cn=max(int(c['change_id'][4:]) for c in rd(OUT+'tables_delta/change_log_add.csv'))+1; chg=[]
def L(t,r,ct,s,v='1'):
    global cn; chg.append(dict(change_id=f'CHG-{cn:04d}',table=t,record_id=r,version=v,change_type=ct,summary=s,changed_by='Claude (evidence build), pending human review',changed_on=TODAY)); cn+=1
L('claims','EV-IRON-06','revise','v1 draft -> v2 qualified claim (Round 5B replacement; ID kept); awaiting approval','2')
for e in ev: L('claims',e['evidence_id'],'add','Round 5B diet-iron claim (staged)')
for p in newp: L('publications',p['pub_id'],'add','Round 5B source')
for u in pm_upd: L('publications',u['pub_id'],'update',f"{u['field']}: {u['old']} -> {u['new']}")
sc=[dict(source_claim_id='R5B:'+r['Claim ID'],source_round='R5B',audit_status=r['Verification Status'],ai_verification_status_raw=r['Verification Status'],exact_location_raw=r['Primary & Supporting Sources'],source_file='Round5B_01_Reconciled_Verified_Claims.csv',original_row_json=json.dumps(r,ensure_ascii=False)) for r in cl5]
app('claims_add.csv',ev); app('claim_sources_add.csv',src+src_r); app('publications_add.csv',newp); app('claim_derivation_add.csv',der); app('claim_relations_add.csv',rel)
app('review_issues_add.csv',iss); app('issue_links_add.csv',links); app('claim_thresholds_add.csv',th); app('excluded_values_add.csv',xv); app('concept_evidence_map_add.csv',cem)
app('change_log_add.csv',chg); app('source_claims_add.csv',sc)
app('publication_aliases_add.csv',[dict(pub_id=v,alias_id='R5B:'+k,source_round='R5B',id_system='round5B_pub',classification='same_publication',role_in_round='source',domains_in_round='iron',source_file='Round5B_02_Publication_References.csv',matched_on='pmid' if v in('PUB-0124','PUB-0001') else 'new') for k,v in pm.items()])
pu=rd(OUT+'tables_delta/publications_update.csv')+pm_upd
with open(OUT+'tables_delta/publications_update.csv','w',newline='') as f:
    w=csv.DictWriter(f,['pub_id','field','old','new','reason']); w.writeheader(); w.writerows(pu)
json.dump(dict(ids=ids,pm=pm),open('/tmp/build5a/state5b.json','w'))
print(len(ev),'claims',len(newp),'pubs',pm,ids)
