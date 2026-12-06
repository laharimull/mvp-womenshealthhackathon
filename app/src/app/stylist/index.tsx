// Stylist home: the clients who connected with this stylist. Client data comes only through src/lib/access.ts.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { SignOut } from '@/components/SignOut';
import { Body, Card, Notice, Screen, Title } from '@/components/ui';
import { type ClientSummary, clientsFor, type Viewer, viewerFrom } from '@/lib/access';
import { STYLIST_NOTE } from '@/lib/boundary';
import { categoryLabel, onSharingChange } from '@/lib/sharing';
import { getUser } from '@/lib/storage';

export default function StylistHome() {
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [clients, setClients] = useState<ClientSummary[] | null>(null);

  const reload = useCallback(async () => {
    const v = viewerFrom(await getUser());
    setViewer(v);
    setClients(v ? await clientsFor(v) : []);
  }, []);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  useEffect(() => onSharingChange(() => { reload(); }), [reload]);

  return (
    <Screen footer={<SignOut />}>
      <Title>{viewer ? `Clients of ${viewer.name}` : 'Clients'}</Title>
      <Notice testID="stylist-note">{STYLIST_NOTE} You observe and record visible hair and scalp changes; you don&apos;t diagnose, read lab results or suggest medicines or supplements.</Notice>
      <Body muted>Only clients who connected with you appear here, and you see only what each one shares. Demo clients are synthetic.</Body>
      {clients === null ? <Body muted>Loading…</Body> : null}
      {clients?.length === 0 ? <Notice testID="no-clients">No clients have connected with you yet.</Notice> : null}
      {clients?.map((c) => (
        <Card key={c.id} title={c.name} testID={`client-${c.id}`}
          onPress={() => router.push({ pathname: '/stylist/[client]', params: { client: c.id } })}>
          <Body muted>{c.shared.length ? `Shares: ${c.shared.map(categoryLabel).join(', ')}` : 'Connected, nothing shared yet'}</Body>
        </Card>
      ))}
    </Screen>
  );
}
