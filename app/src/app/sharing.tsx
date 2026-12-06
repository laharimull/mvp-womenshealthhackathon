// "Sharing": the client decides, separately for each stylist and healthcare provider she connects with, what they
// can see. Nothing is shared by default. Connecting needs her explicit consent; withdrawing hides everything at
// once. Every decision is kept in a consent log she can read. "Delete my data" erases everything on this device.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { Body, Button, Card, Heading, Notice, Screen, Title, Toggle } from '@/components/ui';
import {
  accountId, CATEGORIES, type Category, categoryLabel, type Connection, type ConsentEvent, connect, directory,
  getConnections, getConsentLog, KIND_LABEL, type Professional, setShared, withdraw,
} from '@/lib/sharing';
import { deleteMyData, getUser } from '@/lib/storage';

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function describeEvent(e: ConsentEvent): string {
  if (e.what === 'lab_request') return `${when(e.at)} · ${e.pro_name}: Lab request sent`;
  const what = e.what === 'connection' ? 'Connection' : e.what === 'photo' ? 'A photo' : categoryLabel(e.what as Category);
  const action = e.what === 'connection'
    ? (e.action === 'granted' ? 'connected' : 'consent withdrawn')
    : e.what === 'photo'
      ? (e.action === 'granted' ? 'agreed to' : 'declined')
      : (e.action === 'granted' ? 'shared' : 'no longer shared');
  return `${when(e.at)} · ${e.pro_name}: ${what} ${action}`;
}

export default function Sharing() {
  const [me, setMe] = useState<string | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [people, setPeople] = useState<Professional[]>([]);
  const [log, setLog] = useState<ConsentEvent[]>([]);
  const [asking, setAsking] = useState<Professional | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const reload = useCallback(async () => {
    const user = await getUser();
    const id = user ? accountId(user.email) : null;
    setMe(id);
    if (!id) return;
    setConnections((await getConnections()).filter((c) => c.client_id === id && c.active));
    setPeople(await directory());
    setLog((await getConsentLog(id)).slice().reverse());
  }, []);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  if (!me) return <Screen><Body muted>Loading…</Body></Screen>;
  const connectedIds = new Set(connections.map((c) => c.pro_id));
  const available = people.filter((p) => !connectedIds.has(p.id));

  return (
    <Screen>
      <Title>Sharing</Title>
      <Body>
        You decide who sees what. Nothing is shared until you turn it on, and you can change your mind at any time.
      </Body>

      {connections.length === 0 ? (
        <Notice testID="no-connections">You aren&apos;t connected with any stylist or healthcare provider.</Notice>
      ) : null}

      {connections.map((c) => (
        <Card key={c.pro_id} title={`${c.pro_name} · ${KIND_LABEL[c.kind]}`} testID={`connection-${c.pro_id}`}>
          <Body muted>Connected {when(c.since)}. {c.shared.length ? `Sharing ${c.shared.length} of ${CATEGORIES.length}.` : 'Nothing shared yet.'}</Body>
          {CATEGORIES.map((cat) => (
            <Toggle key={cat.id} label={cat.label} explain={cat.explain} on={c.shared.includes(cat.id)}
              testID={`share-${c.pro_id}-${cat.id}`}
              onChange={async (on) => { await setShared(me, c.pro_id, cat.id, on); await reload(); }} />
          ))}
          {c.kind === 'stylist' ? (
            <Button label={`Messages and visits with ${c.pro_name}`} variant="secondary" testID={`salon-${c.pro_id}`}
              onPress={() => router.push({ pathname: '/salon/[pro]', params: { pro: c.pro_id } })} />
          ) : null}
          <Button label="Withdraw consent and disconnect" variant="secondary" testID={`withdraw-${c.pro_id}`}
            hint="Stops sharing everything with them immediately"
            onPress={async () => { await withdraw(me, c.pro_id); await reload(); }} />
        </Card>
      ))}

      {asking ? (
        <Card title={`Connect with ${asking.name}?`} testID="consent-explain">
          <Body>
            {asking.name} is a {KIND_LABEL[asking.kind]}. If you connect, they can see only what you turn on afterwards,
            one item at a time: {CATEGORIES.map((c) => c.label.toLowerCase()).join(', ')}. At first they see nothing.
          </Body>
          {asking.kind === 'stylist' ? (
            <Body>
              A stylist can message you and record what they see at a visit. They don&apos;t give medical advice. Each
              time they want to take a photo, you&apos;ll be asked first.
            </Body>
          ) : null}
          <Body>You can withdraw at any time; they stop seeing everything immediately.</Body>
          {asking.demo ? <Body muted>Demo account: sign up as {asking.id} to see their side.</Body> : null}
          <Button label="I agree, connect" testID="consent-agree"
            onPress={async () => { await connect(me, asking); setAsking(null); await reload(); }} />
          <Button label="Cancel" variant="secondary" testID="consent-cancel" onPress={() => setAsking(null)} />
        </Card>
      ) : (
        <Card title="Connect with someone" testID="directory">
          {available.length === 0 ? <Body muted>Nobody else to connect with on this device.</Body> : null}
          {available.map((p) => (
            <Button key={p.id} label={`${p.name} · ${KIND_LABEL[p.kind]}`} variant="secondary" testID={`connect-${p.id}`}
              onPress={() => setAsking(p)} />
          ))}
        </Card>
      )}

      <Card title="Consent log" testID="consent-log">
        {log.length === 0 ? <Body muted>No decisions yet.</Body> : log.map((e, i) => <Body key={i}>{describeEvent(e)}</Body>)}
      </Card>

      <Heading>Delete my data</Heading>
      {confirmDelete ? (
        <Notice tone="alert" testID="delete-confirm">
          This erases your assessments, lab files, sharing choices, consent log, messages, observations and photos
          from this device, and signs you out. It can&apos;t be undone.
        </Notice>
      ) : (
        <Body muted>Erases everything about you on this device.</Body>
      )}
      <Button label={confirmDelete ? 'Yes, delete everything' : 'Delete my data'} variant="secondary" testID="delete-my-data"
        onPress={async () => {
          if (!confirmDelete) return setConfirmDelete(true);
          await deleteMyData(me);
          router.replace('/sign-up');
        }} />
      {confirmDelete ? <Button label="Keep my data" testID="delete-cancel" onPress={() => setConfirmDelete(false)} /> : null}
    </Screen>
  );
}
