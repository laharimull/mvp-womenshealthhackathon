import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { SignOut } from '@/components/SignOut';
import { Body, Button, Card, Screen, Title } from '@/components/ui';
import { getLabs } from '@/lib/labs';
import { type Assessment, getAssessments, getUser } from '@/lib/storage';

export default function ConsumerHome() {
  const [name, setName] = useState('');
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [labCount, setLabCount] = useState(0);
  const latest = assessments.find((a) => a.engine)?.engine ?? null;

  useFocusEffect(
    useCallback(() => {
      getUser().then((u) => setName(u?.name ?? ''));
      getAssessments().then(setAssessments);
      getLabs().then((l) => setLabCount(l.length));
    }, []),
  );

  return (
    <Screen footer={<SignOut />}>
      <Title>{name ? `Hello, ${name}` : 'Hello'}</Title>
      <Body>Answer a few questions about your hair, your health and your cycle. It takes about 10 minutes.</Body>
      <Button label="Start assessment" onPress={() => router.push('/assessment')} testID="start-assessment" />

      <Card title="My timeline" testID="timeline-card">
        {assessments.length === 0 ? (
          <Body muted>Your assessments will appear here.</Body>
        ) : (
          assessments.map((a) => (
            <Body key={a.record_id}>
              {new Date(a.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}: assessment completed,{' '}
              {Object.keys(a.answers).length} answers
              {a.accepted_suggestions.length ? `, ${a.accepted_suggestions.length} added from your own words` : ''}
              {a.labs_entered ? `, ${a.labs_entered} lab results` : ''}
              {a.lab_files?.length ? ` (${a.lab_files.length} lab ${a.lab_files.length === 1 ? 'file' : 'files'} saved)` : ''}
            </Body>
          ))
        )}
      </Card>

      <Card title="My lab results" testID="labs-card">
        <Body muted>
          {labCount === 0
            ? 'Add photos or PDFs of your blood tests to keep them in one place.'
            : `${labCount} ${labCount === 1 ? 'file' : 'files'} saved on this phone.`}
        </Body>
        <Button label={labCount === 0 ? 'Upload lab results' : 'View or add lab results'} variant="secondary"
          onPress={() => router.push('/labs')} testID="open-labs" />
        <Button label="Type in my lab values" variant="secondary" testID="enter-lab-values"
          hint="Opens the assessment at the lab results step"
          onPress={() => router.push({ pathname: '/assessment', params: { start: 'labs' } })} />
      </Card>

      <Card title="Sharing" testID="sharing-card">
        <Body muted>Choose which stylists and healthcare providers can see what. Nothing is shared until you say so.</Body>
        <Button label="Sharing and consent" variant="secondary" onPress={() => router.push('/sharing')} testID="open-sharing" />
      </Card>

      <Card title="My signal profile" testID="signal-profile-card">
        <Body muted>
          {latest
            ? `Signals worth discussing with a clinician, from your assessment on ${new Date(latest.received_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}.`
            : 'Finish an assessment to see signals worth discussing, your lab results compared with women your age, and questions to ask.'}
        </Body>
        <Button label={latest ? 'Open my signal profile' : 'See an example profile'} variant="secondary"
          testID="open-profile"
          onPress={() => router.push(latest ? '/profile' : { pathname: '/profile', params: { example: 'SAN-005' } })} />
      </Card>
    </Screen>
  );
}
