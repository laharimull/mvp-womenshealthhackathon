// Next steps on her side, built only from the engine output: the safety prompt (always first when there is a safety
// flag), the "Request labs" entry point, and "Which specialist might help".
import { router } from 'expo-router';
import { View } from 'react-native';

import { Body, Button, Card, Notice } from '@/components/ui';
import { hasSafetyFlag, specialists } from '@/lib/care';
import type { EngineOutput } from '@/lib/engine';

export const SAFETY_PROMPT = 'Contact a clinician promptly';

/** Shown above any next step when the engine raised a safety flag. */
export function SafetyFirst({ output }: { output: EngineOutput | null | undefined }) {
  if (!hasSafetyFlag(output)) return null;
  return (
    <Notice tone="alert" testID="safety-first">
      {SAFETY_PROMPT}. Something in your results should be checked by a clinician soon. Do that first.
    </Notice>
  );
}

/** "Request labs": the main next step, unless there is a safety flag (then the safety prompt leads and this is secondary). */
export function RequestLabs({ output, show }: { output: EngineOutput | null | undefined; show: boolean }) {
  if (!show) return null;
  const urgent = hasSafetyFlag(output);
  return (
    <Card title="Lab results" testID="request-labs-card">
      <SafetyFirst output={output} />
      <Body>
        {urgent
          ? 'When you have spoken to a clinician, you can also ask a healthcare provider whether lab tests make sense.'
          : "Some lab results are missing. You can ask a healthcare provider whether testing makes sense for you."}
      </Body>
      <Button label="Request labs" variant={urgent ? 'secondary' : 'primary'} testID="request-labs"
        onPress={() => router.push('/lab-request')} />
    </Card>
  );
}

export function SpecialistCard({ output }: { output: EngineOutput | null | undefined }) {
  const { suggestions, unmapped } = specialists(output);
  if (!suggestions.length && !unmapped.length) return null;
  return (
    <Card title="Which specialist might help" testID="specialists">
      <SafetyFirst output={output} />
      <Body muted>Suggestions for who to talk to, not a referral.</Body>
      {suggestions.map((s) => (
        <View key={s.id} testID={`specialist-${s.id}`} style={{ gap: 2 }}>
          <Body>{s.label}</Body>
          <Body muted>Related to: {s.relatedTo.join('; ')}</Body>
          <Body muted>From your results: {s.engineWording.join('; ')}</Body>
        </View>
      ))}
      {unmapped.length ? <Body muted testID="specialists-unmapped">Also mentioned: {unmapped.join('; ')}</Body> : null}
      <Body>Start with your primary care provider if you&apos;re unsure.</Body>
    </Card>
  );
}
