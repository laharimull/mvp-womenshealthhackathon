def C(eid, src=(), pubs=(), type='', dir='', text='', one=None, concepts=(), bio=(), hair=(), stage=(),
      when='', scope='patient_and_clinician', tx=False, ready='ready_for_human_approval', ai='supported',
      eff='', cert='', sign='', note='', lim=None, unsup=None, dom='', linked=None, status='active',
      version=1, legacy=None, noexport=None, change=None):
    return dict(evidence_id=eid, src=list(src), pubs=list(pubs), claim_type=type, finding_direction=dir,
                claim_text=text, claim_one_line=one or '', concept_ids=list(concepts), biomarkers=list(bio),
                hair_phenotype=list(hair), life_stage=list(stage), applies_when=when, output_scope=scope,
                contains_treatment_content=tx, mvp_readiness=ready, ai_verification_status=ai,
                effect_summary=eff, source_reported_certainty=cert, effect_sign_convention=sign,
                reviewer_notes=note, lim=lim, unsup=unsup, domain_primary=dom,
                domains_linked=list(linked) if linked else [dom], record_status=status,
                claim_version=version, legacy=legacy, noexport=noexport, change=change)
