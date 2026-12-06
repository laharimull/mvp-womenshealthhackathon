// "Request labs": she asks a connected healthcare provider to discuss whether lab tests make sense. The provider
// decides which tests. The request (her name, the date, her note) is always shared with that provider; anything
// else follows her sharing choices, set here with the same switches and consent log as the Sharing screen.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { SafetyFirst } from '@/components/CareNext';
import { Body, Button, Card, Field, Heading, Notice, Screen, Title, Toggle } from '@/components/ui';
import { testsToAsk } from '@/lib/care';
import type { EngineOutput } from '@/lib/engine';
import { type LabRequest, getRequests, sendLabRequest, STATUS_LABEL } from '@/lib/requests';
import { accountId, CATEGORIES, type Connection, getConnections, setShared } from '@/lib/sharing';
import { getAssessments, getUser } from '@/lib/storage';

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });

export default function LabRequestScreen() {
  const [me, setMe] = useState<{ id: string; name: string } | null>(null);
  const [output, setOutput] = useState<EngineOutput | null>(null);
  const [providers, setProviders] = useState<Connection[]>([]);
  const [proId, setProId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [requests, setRequests] = useState<LabRequest[]>([]);
  const [sent, setSent] = useState(false);

  const reload = useCallback(async () => {
    const user = await getUser();
    if (!user) return;
    const id = accountId(user.email);
    setMe({ id, name: user.name });
    setOutput((await getAssessments()).find((a) => a.engine)?.engine?.output ?? null);
    const conns = (await getConnections()).filter((c) => c.client_id === id && c.active && c.kind === 'provider');
    setProviders(conns);
    setProId((p) => (p && conns.some((c) => c.pro_id === p) ? p : conns[0]?.pro_id ?? null));
    setRequests(await getRequests(id));
  }, []);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  if (!me) return <Screen><Body muted>Loading…</Body></Screen>;
  const chosen = providers.find((c) => c.pro_id === proId) ?? null;
  const tests = testsToAsk(output);

  return (
    <Screen>
      <Title>Request labs</Title>
      <SafetyFirst output={output} />
      <Body>
        This asks a healthcare provider to talk with you about whether lab tests make sense. The provider decides which
        tests, if any.
      </Body>

      {tests.length ? (
        <Card title="Tests you might ask about" testID="tests-to-ask">
          {tests.map((t) => <Body key={t}>• {t}</Body>)}
          <Body muted>From your signal profile. These are for your conversation; your provider decides.</Body>
        </Card>
      ) : null}

      {providers.length === 0 ? (
        <Notice testID="no-providers">
          You aren&apos;t connected with a healthcare provider yet. Connect with one on the Sharing screen first.
        </Notice>
      ) : (
        <>
          <Heading>Send to</Heading>
          {providers.map((c) => (
            <Toggle key={c.pro_id} label={c.pro_name} on={c.pro_id === proId} onChange={() => setProId(c.pro_id)}
              role="radio" onText="Selected" offText="" 
              testID={`request-to-${c.pro_id}`} />
          ))}
          {chosen ? (
            <Card title={`What ${chosen.pro_name} can see`} testID="request-sharing">
              <Body>
                Your request (your name, today&apos;s date and your note) is always shared with {chosen.pro_name}. Anything
                else is up to you. It&apos;s off unless you turn it on.
              </Body>
              {CATEGORIES.map((cat) => (
                <Toggle key={cat.id} label={cat.label} explain={cat.explain} on={chosen.shared.includes(cat.id)}
                  testID={`request-share-${cat.id}`}
                  onChange={async (on) => { await setShared(me.id, chosen.pro_id, cat.id, on); await reload(); }} />
              ))}
            </Card>
          ) : null}
          <Field label="Note for your provider (optional)" value={note} onChangeText={setNote} testID="request-note" />
          <Button label="Send request" disabled={!chosen} testID="send-request"
            onPress={async () => {
              if (!chosen) return;
              await sendLabRequest(me, { id: chosen.pro_id, name: chosen.pro_name }, note);
              setNote(''); setSent(true);
              await reload();
            }} />
          {sent ? <Notice testID="request-sent">Request sent. It&apos;s in your consent log.</Notice> : null}
        </>
      )}
      <Button label="Sharing and consent" variant="secondary" onPress={() => router.push('/sharing')} testID="request-open-sharing" />

      {requests.length ? (
        <Card title="Your requests" testID="my-requests">
          {requests.map((r) => (
            <View key={r.id} style={{ gap: 2 }} testID={`my-request-${r.id}`}>
              <Body>{r.pro_name} · {day(r.created_at)} · <Body testID={`request-status-${r.id}`}>{STATUS_LABEL[r.status]}</Body></Body>
              {r.response ? <Body muted testID={`request-response-${r.id}`}>{r.pro_name}: {r.response}</Body> : null}
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
