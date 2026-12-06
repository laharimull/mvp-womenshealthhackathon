// Provider: lab request inbox. Pending requests from connected clients, each with only what she shares
// (src/lib/access.ts). Accept or decline with a message, checked for diagnosis and treatment wording first.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { ClientRecord } from '@/components/ClientRecord';
import { Body, Button, Card, Field, Notice, Screen, Title } from '@/components/ui';
import { type InboxItem, NotAllowed, requestsFor, respondToRequest, type Viewer, viewerFrom } from '@/lib/access';
import { checkProviderText, FLAG_EXPLAIN, type ProviderFlag } from '@/lib/boundary';
import { ACCEPT_MESSAGE } from '@/lib/requests';
import { onSharingChange } from '@/lib/sharing';
import { getUser } from '@/lib/storage';

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });

type Draft = { id: string; accept: boolean; text: string; flags: ProviderFlag[] };

export default function Requests() {
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [pending, setPending] = useState<InboxItem[] | null>(null);
  const [answered, setAnswered] = useState<InboxItem[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [booking, setBooking] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const v = viewerFrom(await getUser());
    setViewer(v);
    if (!v || v.kind !== 'provider') return setPending([]);
    setPending(await requestsFor(v, 'sent'));
    setAnswered((await requestsFor(v, 'all')).filter((x) => x.request.status !== 'sent'));
  }, []);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  useEffect(() => onSharingChange(() => { reload(); }), [reload]);

  const send = async (force: boolean) => {
    if (!viewer || !draft) return;
    const flags = checkProviderText(draft.text);
    if (flags.length && !force) return setDraft({ ...draft, flags });
    try {
      await respondToRequest(viewer, draft.id, draft.accept, draft.text);
      setStatus(draft.accept ? 'Accepted; your message was sent.' : 'Declined; your message was sent.');
      setDraft(null);
    } catch (e) {
      if (e instanceof NotAllowed) setStatus(e.message); else throw e;
    }
    await reload();
  };

  return (
    <Screen>
      <Title>Lab requests</Title>
      <Body muted>Requests from patients who are connected with you. You see the request and only what each patient shares.</Body>
      {status ? <Notice testID="requests-status">{status}</Notice> : null}
      {pending === null ? <Body muted>Loading…</Body> : null}
      {pending?.length === 0 ? <Notice testID="no-requests">No pending requests.</Notice> : null}

      {pending?.map(({ request: r, client }) => (
        <Card key={r.id} title={`${r.client_name} · ${day(r.created_at)}`} testID={`request-${r.id}`}>
          {r.note ? <Body>Her note: {r.note}</Body> : <Body muted>No note.</Body>}
          <ClientRecord view={client} audience="clinician" />
          {draft?.id === r.id ? (
            <View style={{ gap: 8 }} testID="response-draft">
              <Field label={draft.accept ? 'Message (accepting)' : 'Message (declining)'} value={draft.text}
                onChangeText={(text) => setDraft({ ...draft, text, flags: [] })} testID="response-text" />
              {draft.flags.length ? (
                <View style={{ gap: 8 }} testID="response-warning">
                  <Notice tone="alert">
                    This reads like a diagnosis or treatment: {draft.flags.map((f) => `“${f.text}” (${FLAG_EXPLAIN[f.kind]})`).join('; ')}.
                    Consider discussing it with her in person instead.
                  </Notice>
                  <Button label="Edit message" onPress={() => setDraft({ ...draft, flags: [] })} testID="response-edit" />
                  <Button label="Send anyway" variant="secondary" onPress={() => send(true)} testID="response-send-anyway" />
                </View>
              ) : (
                <Button label={draft.accept ? 'Send and accept' : 'Send and decline'} onPress={() => send(false)}
                  disabled={draft.accept && !draft.text.trim()} testID="response-send" />
              )}
              <Button label="Cancel" variant="secondary" onPress={() => setDraft(null)} testID="response-cancel" />
            </View>
          ) : (
            <>
              <Button label="Accept" testID={`accept-${r.id}`}
                onPress={() => setDraft({ id: r.id, accept: true, text: ACCEPT_MESSAGE, flags: [] })} />
              <Button label="Decline" variant="secondary" testID={`decline-${r.id}`}
                onPress={() => setDraft({ id: r.id, accept: false, text: '', flags: [] })} />
            </>
          )}
        </Card>
      ))}

      {answered.length ? (
        <Card title="Answered" testID="answered-requests">
          {answered.map(({ request: r }) => (
            <View key={r.id} style={{ gap: 4 }}>
              <Body>{r.client_name} · {day(r.created_at)} · {r.status === 'accepted' ? 'Accepted' : 'Declined'}</Body>
              {r.status === 'accepted' ? (
                <>
                  <Button label="Book a time" variant="secondary" onPress={() => setBooking(r.id)} testID={`book-${r.id}`} />
                  {booking === r.id ? <Notice testID="booking-soon">Booking coming soon.</Notice> : null}
                </>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
