// Placeholder clinical brief: shows what the record holds until the engine writes the real brief.
import { useLocalSearchParams } from 'expo-router';

import { Body, Card, Disclaimer, Notice, Screen, Title } from '@/components/ui';
import { getPatient } from '@/lib/records';

const DOMAIN_NAMES: Record<string, string> = {
  iron: 'Iron',
  thyroid: 'Thyroid',
  autoimmune_thyroid: 'Autoimmune thyroid',
  reproductive: 'Reproductive history',
};

export default function PatientBrief() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = getPatient(id);
  if (!p) {
    return <Screen><Title>Patient not found</Title></Screen>;
  }
  const r = p.patient_reported;
  const gaps = Object.entries(p.data_completeness ?? {}).flatMap(([domain, items]) =>
    items.filter((i) => i.line).map((i) => ({ domain, line: i.line! })),
  );
  return (
    <Screen>
      <Title>{p.record_id}</Title>
      <Notice testID="brief-placeholder">Placeholder brief. The clinical brief will be written by the analysis engine once it is connected.</Notice>
      <Disclaimer />

      <Card title="Patient">
        <Body>Age: {p.patient.age ?? 'not recorded'} {p.patient.age_band ? `(${p.patient.age_band})` : ''}</Body>
        <Body>Life stage: {p.patient.life_stage ?? 'not recorded'}</Body>
      </Card>

      <Card title="What she reported">
        <Body>Hair concern: {r.hair_concern ?? 'not recorded'}</Body>
        <Body>Duration: {r.duration ?? 'not recorded'}</Body>
        <Body>Symptoms: {r.symptoms?.length ? r.symptoms.join(', ') : 'none recorded'}</Body>
        <Body>History: {r.history?.length ? r.history.join(', ') : 'none recorded'}</Body>
        <Body>Care so far: {r.prior_care ?? 'not recorded'}</Body>
        <Body>Referral: {r.referral_status ?? 'not recorded'}</Body>
      </Card>

      <Card title="Information to confirm">
        {gaps.length === 0 ? (
          <Body muted>No gaps recorded.</Body>
        ) : (
          gaps.map((g, i) => (
            <Body key={i}>
              {DOMAIN_NAMES[g.domain] ?? g.domain}: {g.line}
            </Body>
          ))
        )}
      </Card>
    </Screen>
  );
}
