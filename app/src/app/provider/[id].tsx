// Clinical brief for one patient, showing only what she shares with this provider (src/lib/access.ts).
// Synthetic development patients (SAN-001…005) carry a labelled demo consent; their engine output is live from the
// server, or the saved output (labelled) when the server can't be reached. A client on this device who connected
// with this provider shows whatever she chose to share.
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { ClientRecord, NotShared } from '@/components/ClientRecord';
import {
  Care, EngineDisclaimer, FollowUp, Labs, Missing, SafetyFlags, Signals, SuggestedByEvidence, Timeline,
} from '@/components/EngineOutput';
import { LiteratureBriefing } from '@/components/LiteratureBriefing';
import { MatchedEvidence } from '@/components/MatchedEvidence';
import { Body, Card, Disclaimer, Notice, Screen, Title } from '@/components/ui';
import { type ClientView, clientView, viewerFrom } from '@/lib/access';
import type { EngineResponse } from '@/lib/engine';
import { onSharingChange } from '@/lib/sharing';
import { getUser } from '@/lib/storage';

type Load = (id: string) => Promise<EngineResponse>;

export default function PatientBrief({ load }: { load?: Load } = {}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [view, setView] = useState<ClientView | null | undefined>(undefined);

  const reload = useCallback(async () => {
    const viewer = viewerFrom(await getUser());
    if (!viewer || viewer.kind !== 'provider' || !id) return setView(null);
    setView(await clientView(viewer, id, load));
  }, [id, load]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  useEffect(() => onSharingChange(() => { reload(); }), [reload]);

  if (view === undefined) return <Screen><Body muted>Loading the brief…</Body></Screen>;
  if (!view || !view.connected) {
    return (
      <Screen>
        <Title>{view?.name ?? 'Patient'}</Title>
        <Notice tone="alert" testID="brief-not-shared">This patient hasn&apos;t shared anything with you, or withdrew consent.</Notice>
      </Screen>
    );
  }

  const output = view.signals ?? null;
  const labsOutput = view.labs?.output ?? null;

  return (
    <Screen>
      <Title>{view.name}</Title>
      {view.synthetic ? (
        <Body muted>Synthetic demonstration patient{view.survey?.about ? ` · ${view.survey.about}` : ''} · demo consent</Body>
      ) : (
        <Body muted>Shared with you by the patient on this device.</Body>
      )}
      {view.source ? (
        <Notice testID="brief-source">
          {view.source === 'live'
            ? 'Engine output computed just now (rules and evidence are DRAFT, not reviewed by a clinician).'
            : 'Saved engine output (the analysis server could not be reached). Rules and evidence are DRAFT.'}
        </Notice>
      ) : null}
      {view.error ? <Notice tone="alert" testID="brief-error">{view.error}</Notice> : null}

      {view.synthetic ? (
        <>
          {view.survey ? (
            <Card title="Presenting concern" testID="shared-survey">
              <Body>{view.survey.lines[0].answer}, {view.survey.lines[1].answer}</Body>
              <Body muted>
                Symptoms: {view.survey.lines[2].answer} · History: {view.survey.lines[3].answer} · Care so far: {view.survey.lines[4].answer}
              </Body>
            </Card>
          ) : null}
          {output ? (
            <>
              <SafetyFlags output={output} audience="clinician" />
              <Signals output={output} audience="clinician" />
              <SuggestedByEvidence output={output} audience="clinician" />
            </>
          ) : null}
          {labsOutput ? <Labs output={labsOutput} audience="clinician" /> : null}
          {output ? (
            <>
              <Missing output={output} audience="clinician" />
              <FollowUp output={output} />
              <Care output={output} audience="clinician" />
              <LiteratureBriefing output={output} />
              <MatchedEvidence output={output} />
              <EngineDisclaimer output={output} />
            </>
          ) : null}
          {view.timeline ? <Timeline rows={view.timeline} /> : null}
          {view.observations || view.photos ? <ClientRecord view={{ ...view, survey: undefined, signals: undefined, labs: undefined, timeline: undefined }} audience="clinician" /> : <NotShared view={view} />}
        </>
      ) : (
        <>
          <ClientRecord view={view} audience="clinician" />
          {output ? (
            <>
              <FollowUp output={output} />
              <LiteratureBriefing output={output} />
              <MatchedEvidence output={output} />
              <EngineDisclaimer output={output} />
            </>
          ) : null}
        </>
      )}
      {view.requests?.length ? (
        <Card title="Lab requests" testID="brief-requests">
          {view.requests.map((r) => (
            <Body key={r.id}>
              {new Date(r.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })} · {r.status === 'sent' ? 'Pending' : r.status === 'accepted' ? 'Accepted' : 'Declined'}
              {r.note ? ` · Her note: ${r.note}` : ''}{r.response ? ` · Your reply: ${r.response}` : ''}
            </Body>
          ))}
        </Card>
      ) : null}
      <Disclaimer />
    </Screen>
  );
}
