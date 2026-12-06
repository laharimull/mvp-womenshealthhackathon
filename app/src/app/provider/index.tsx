// Provider home: patients who share their information with this provider (src/lib/access.ts). Synthetic demo
// patients carry a labelled demo consent; a client on this device appears once she connects with this provider.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { SignOut } from '@/components/SignOut';
import { Body, Card, Notice, Screen, Title } from '@/components/ui';
import { type ClientSummary, clientsFor, requestsFor, viewerFrom } from '@/lib/access';
import { categoryLabel, onSharingChange } from '@/lib/sharing';
import { getUser } from '@/lib/storage';

export default function ProviderHome() {
  const [clients, setClients] = useState<ClientSummary[] | null>(null);
  const [pending, setPending] = useState(0);

  const reload = useCallback(async () => {
    const v = viewerFrom(await getUser());
    setClients(v && v.kind === 'provider' ? await clientsFor(v) : []);
    setPending(v && v.kind === 'provider' ? (await requestsFor(v)).length : 0);
  }, []);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  useEffect(() => onSharingChange(() => { reload(); }), [reload]);

  return (
    <Screen footer={<SignOut />}>
      <Title>Patients</Title>
      <Notice>Only patients who share their information with you appear here. SAN-001…005 are synthetic demo patients with a demo consent.</Notice>
      <Card title={`Lab requests (${pending} pending)`} testID="open-requests" onPress={() => router.push('/provider/requests')}>
        <Body muted>Patients asking to discuss whether lab tests make sense</Body>
      </Card>
      <Card title="Research evaluation" testID="open-research" onPress={() => router.push('/research')}>
        <Body muted>Compare conditions A–D on the development cases</Body>
      </Card>
      {clients === null ? <Body muted>Loading…</Body> : null}
      {clients?.map((c) => (
        <Card key={c.id} title={c.name} testID={`patient-${c.id}`}
          onPress={() => router.push({ pathname: '/provider/[id]', params: { id: c.id } })}>
          <Body muted>{c.shared.length ? `Shares: ${c.shared.map(categoryLabel).join(', ')}` : 'Connected, nothing shared yet'}</Body>
        </Card>
      ))}
    </Screen>
  );
}
