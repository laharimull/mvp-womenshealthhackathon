// "My signal profile": the engine's output for her latest assessment. Non-diagnostic, every value copied from
// the engine. ?example=SAN-005 shows the saved output for a synthetic patient instead (labelled as such).
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import {
  EngineDisclaimer, Evidence, Labs, Missing, Questions, SafetyFlags, Signals, TlDr,
} from '@/components/EngineOutput';
import { RequestLabs, SpecialistCard } from '@/components/CareNext';
import { Body, Button, Card, Disclaimer, Notice, Screen, Title } from '@/components/ui';
import { labsMissing } from '@/lib/care';
import { type EngineOutput, SAVED } from '@/lib/engine';
import { getAssessments } from '@/lib/storage';

export default function SignalProfile() {
  const { example, record } = useLocalSearchParams<{ example?: string; record?: string }>();
  const [mine, setMine] = useState<{ output: EngineOutput; received_at: string } | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      getAssessments().then((all) =>
        setMine((record ? all.find((a) => a.record_id === record && a.engine) : all.find((a) => a.engine))?.engine ?? null));
    }, [record]),
  );

  const saved = example ? SAVED[example] : undefined;
  const output = saved?.output ?? (example ? undefined : mine?.output);

  if (!output) {
    if (mine === undefined && !example) return <Screen><Body muted>Loading…</Body></Screen>;
    return (
      <Screen>
        <Title>My signal profile</Title>
        <Card title="No profile yet">
          <Body>
            Your profile appears after you finish an assessment while the analysis service is running. Your answers are
            kept on this device either way.
          </Body>
          <Button label="Start assessment" onPress={() => router.push('/assessment')} testID="profile-start" />
          <Button label="See an example profile (synthetic SAN-005)" variant="secondary" testID="profile-example"
            onPress={() => router.setParams({ example: 'SAN-005' })} />
        </Card>
        <Disclaimer />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>My signal profile</Title>
      {saved ? (
        <Notice testID="profile-example-note">
          Example only: saved output for {example}, a synthetic demonstration patient. It is not about you.
        </Notice>
      ) : (
        <Body muted>
          From your assessment on {new Date(mine!.received_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}.
        </Body>
      )}
      <TlDr output={output} />
      <EngineDisclaimer output={output} />
      <SafetyFlags output={output} audience="patient" />
      <Signals output={output} audience="patient" />
      <Labs output={output} audience="patient" />
      <RequestLabs output={output} show={!saved && labsMissing(output)} />
      <Questions output={output} />
      <SpecialistCard output={output} />
      <Missing output={output} audience="patient" />
      <Evidence output={output} audience="patient" />
      {output.out_of_scope.length ? <Notice>{output.out_of_scope[0]}</Notice> : null}
      <Disclaimer />
    </Screen>
  );
}
