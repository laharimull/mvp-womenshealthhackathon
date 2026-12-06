import { router } from 'expo-router';

import { SignOut } from '@/components/SignOut';
import { Body, Card, Notice, Screen, Title } from '@/components/ui';
import { patients } from '@/lib/records';

export default function ProviderHome() {
  return (
    <Screen footer={<SignOut />}>
      <Title>Patients</Title>
      <Notice>Synthetic demo patients only. No real patient data is shown.</Notice>
      <Card title="Research evaluation" testID="open-research" onPress={() => router.push('/research')}>
        <Body muted>Compare conditions A–D on the development cases</Body>
      </Card>
      {patients.map((p) => (
        <Card key={p.record_id} title={p.record_id} testID={`patient-${p.record_id}`}
          onPress={() => router.push({ pathname: '/provider/[id]', params: { id: p.record_id } })}>
          <Body>
            {[p.patient.age != null ? `Age ${p.patient.age}` : null, p.patient.life_stage].filter(Boolean).join(' · ')}
          </Body>
          <Body muted>{p.patient_reported.hair_concern ?? 'No hair concern recorded'}</Body>
        </Card>
      ))}
    </Screen>
  );
}
