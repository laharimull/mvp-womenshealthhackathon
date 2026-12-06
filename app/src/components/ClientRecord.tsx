// Shows what a client shares with the person viewing (a ClientView from src/lib/access.ts). Fields the client
// doesn't share are absent from the view, and are listed as "not shared" here, never fetched.
import { Image } from 'expo-image';
import { View } from 'react-native';

import { Care, Labs, Missing, SafetyFlags, Signals, Timeline } from '@/components/EngineOutput';
import { Body, Card, Notice } from '@/components/ui';
import type { ClientView } from '@/lib/access';
import { CATEGORIES } from '@/lib/sharing';

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function NotShared({ view }: { view: ClientView }) {
  const missing = CATEGORIES.filter((c) => !view.shared.includes(c.id));
  if (!missing.length) return null;
  return (
    <Body muted>
      Not shared with you{view.synthetic ? ' (demo consent)' : ''}: {missing.map((c) => c.label.toLowerCase()).join(', ')}.
    </Body>
  );
}

export function ClientRecord({ view, audience }: { view: ClientView; audience: 'patient' | 'clinician' }) {
  return (
    <>
      {view.survey ? (
        <Card title="Survey answers" testID="shared-survey">
          {view.survey.about ? <Body muted>{view.survey.about}</Body> : null}
          {view.survey.lines.length === 0 ? <Body muted>No answers yet.</Body> : view.survey.lines.map((l, i) => (
            <Body key={i}>{l.question}{/[?:.]$/.test(l.question) ? ' ' : ': '}{l.answer}</Body>
          ))}
        </Card>
      ) : null}
      {view.signals ? (
        <View testID="shared-signals" style={{ gap: 16 }}>
          <SafetyFlags output={view.signals} audience={audience} />
          <Signals output={view.signals} audience={audience} />
          <Missing output={view.signals} audience={audience} />
          <Care output={view.signals} audience={audience} />
        </View>
      ) : view.signals === null ? <Notice testID="shared-signals-none">No signal profile yet.</Notice> : null}
      {view.labs ? (
        <View testID="shared-labs" style={{ gap: 16 }}>
          {view.labs.output ? <Labs output={view.labs.output} audience={audience} /> : <Body muted>No lab values entered.</Body>}
          {view.labs.files.length ? (
            <Card title="Lab files">{view.labs.files.map((f) => <Body key={f.id}>{f.name}</Body>)}</Card>
          ) : null}
        </View>
      ) : null}
      {view.timeline ? <View testID="shared-timeline"><Timeline rows={view.timeline} /></View> : null}
      {view.observations ? (
        <Card title="Stylist observations" testID="shared-observations">
          {view.observations.length === 0 ? <Body muted>None recorded yet.</Body> : view.observations.map((o) => (
            <View key={o.id}>
              <Body>{when(o.at)} · {o.pro_name}: {o.seen.map((s) => `${s.finding.toLowerCase()} at the ${s.area.toLowerCase()}`).join('; ') || 'no changes noted'}</Body>
              {o.note ? <Body muted>{o.note}</Body> : null}
            </View>
          ))}
        </Card>
      ) : null}
      {view.photos ? (
        <Card title="Photos" testID="shared-photos">
          {view.photos.length === 0 ? <Body muted>No photos yet.</Body> : view.photos.map((p) => (
            <Image key={p.id} source={{ uri: p.uri }} style={{ width: 160, height: 160, borderRadius: 12 }}
              accessibilityLabel={`Photo taken ${when(p.at)} by ${p.pro_name}`} />
          ))}
        </Card>
      ) : null}
      <NotShared view={view} />
    </>
  );
}
