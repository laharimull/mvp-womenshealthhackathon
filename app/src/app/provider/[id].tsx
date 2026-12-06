// Clinical brief for a development patient (SAN-001…005): the engine's output in concise form, plus the record's
// timeline. Live from the server's engine; the saved output is used (and labelled) when the server can't be reached.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import {
  Care, EngineDisclaimer, FollowUp, Labs, Missing, SafetyFlags, Signals, Timeline,
} from '@/components/EngineOutput';
import { LiteratureBriefing } from '@/components/LiteratureBriefing';
import { Body, Card, Disclaimer, Notice, Screen, Title } from '@/components/ui';
import { type EngineResponse, caseOutput } from '@/lib/engine';
import { getPatient } from '@/lib/records';

type Load = (id: string) => Promise<EngineResponse>;

export default function PatientBrief({ load = caseOutput }: { load?: Load } = {}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = getPatient(id);
  const [res, setRes] = useState<EngineResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!p) return;
    load(p.record_id).then(setRes, (e: Error) => setError(e.message));
  }, [p, load]);

  if (!p) {
    return <Screen><Title>Patient not found</Title></Screen>;
  }
  const r = p.patient_reported;
  const output = res?.output;

  return (
    <Screen>
      <Title>{p.record_id}</Title>
      <Body muted>
        Synthetic demonstration patient · {p.patient.age ?? '?'} y ({p.patient.age_band ?? 'age band unknown'}) ·{' '}
        {p.patient.life_stage ?? 'life stage not recorded'}
      </Body>
      {res ? (
        <Notice testID="brief-source">
          {res.source === 'live'
            ? 'Engine output computed just now (rules and evidence are DRAFT, pending clinician review).'
            : 'Saved engine output (the analysis server could not be reached). Rules and evidence are DRAFT.'}
        </Notice>
      ) : null}
      {error ? <Notice tone="alert" testID="brief-error">{error}</Notice> : null}

      <Card title="Presenting concern">
        <Body>{r.hair_concern ?? 'not recorded'}, {r.duration ?? 'duration not recorded'}</Body>
        <Body muted>
          Symptoms: {r.symptoms?.length ? r.symptoms.join(', ') : 'none recorded'} · History:{' '}
          {r.history?.length ? r.history.join(', ') : 'none recorded'} · Care so far: {r.prior_care ?? 'not recorded'}
        </Body>
      </Card>

      {output ? (
        <>
          <SafetyFlags output={output} audience="clinician" />
          <Signals output={output} audience="clinician" />
          <Labs output={output} audience="clinician" />
          <Missing output={output} audience="clinician" />
          <FollowUp output={output} />
          <Care output={output} audience="clinician" />
          <LiteratureBriefing output={output} />
          <EngineDisclaimer output={output} />
        </>
      ) : !error ? (
        <Body muted>Loading the brief…</Body>
      ) : null}

      <Timeline rows={res?.record?.timeline ?? p.timeline ?? []} />
      <Disclaimer />
    </Screen>
  );
}
