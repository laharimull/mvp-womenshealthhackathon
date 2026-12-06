// Her side of a stylist connection: the check-in messages, and what the stylist recorded at visits (observations
// and photos). These are her own records, so she always sees them; what the stylist sees depends on her sharing.
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Body, Button, Card, Field, Notice, Screen, Title } from '@/components/ui';
import {
  addMessage, getMessages, getObservations, getPhotos, type Message, newId, type Observation, type Photo,
} from '@/lib/salon';
import { accountId, type Connection, getConnections } from '@/lib/sharing';
import { getUser } from '@/lib/storage';

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function SalonThread() {
  const { pro } = useLocalSearchParams<{ pro: string }>();
  const [me, setMe] = useState<string | null>(null);
  const [conn, setConn] = useState<Connection | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [visits, setVisits] = useState<Observation[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [draft, setDraft] = useState('');

  const reload = useCallback(async () => {
    const user = await getUser();
    if (!user || !pro) return;
    const id = accountId(user.email);
    setMe(id);
    setConn((await getConnections()).find((c) => c.client_id === id && c.pro_id === pro) ?? null);
    setMessages(await getMessages(id, pro));
    setVisits((await getObservations(id)).filter((o) => o.pro_id === pro));
    setPhotos((await getPhotos(id)).filter((p) => p.pro_id === pro));
  }, [pro]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  if (!me || !pro) return <Screen><Body muted>Loading…</Body></Screen>;
  const name = conn?.pro_name ?? 'Stylist';

  return (
    <Screen>
      <Title>{name}</Title>
      {!conn?.active ? <Notice testID="thread-disconnected">You&apos;re not connected now, so {name} can&apos;t see this.</Notice> : null}
      <Card title="Messages" testID="client-thread">
        {messages.length === 0 ? <Body muted>No messages yet.</Body> : messages.map((m) => (
          <Body key={m.id}>{m.from === 'client' ? 'You' : name} · {when(m.at)}: {m.text}</Body>
        ))}
        {conn?.active ? (
          <>
            <Field label="Message" value={draft} onChangeText={setDraft} testID="client-message" />
            <Button label="Send" testID="client-send" disabled={!draft.trim()}
              onPress={async () => {
                await addMessage({ id: newId('msg'), client_id: me, pro_id: pro, from: 'client', text: draft.trim(), at: new Date().toISOString() });
                setDraft('');
                await reload();
              }} />
          </>
        ) : null}
      </Card>
      <Card title="Visits" testID="client-visits">
        {visits.length === 0 ? <Body muted>No visit observations yet.</Body> : visits.map((v) => (
          <View key={v.id}>
            <Body>{when(v.at)}: {v.seen.map((s) => `${s.finding.toLowerCase()} at the ${s.area.toLowerCase()}`).join('; ') || 'no changes noted'}</Body>
            {v.note ? <Body muted>{v.note}</Body> : null}
          </View>
        ))}
        {photos.map((p) => (
          <Image key={p.id} source={{ uri: p.uri }} style={{ width: 160, height: 160, borderRadius: 12 }}
            accessibilityLabel={`Photo taken ${when(p.at)}`} />
        ))}
      </Card>
    </Screen>
  );
}
