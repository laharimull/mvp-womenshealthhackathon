// Next steps on her side, built only from the engine output: the safety prompt (always first when there is a safety
// flag), the "Request labs" entry point, and "Which specialist might help".
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Button, Card, Notice } from '@/components/ui';
import { hasSafetyFlag, SPECIALTIES, specialists } from '@/lib/care';
import type { EngineOutput } from '@/lib/engine';
import { networkFor } from '@/lib/sharing';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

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
  const network = networkFor(suggestions.map((s) => s.id));
  return (
    <Card title="Who might help" testID="specialists">
      <SafetyFirst output={output} />
      {suggestions.map((s) => (
        <View key={s.id} testID={`specialist-${s.id}`} style={{ gap: 2 }}>
          <Body>{s.label}</Body>
          <Body muted>For: {s.relatedTo.join('; ')}</Body>
        </View>
      ))}
      <View testID="specialist-stylist" style={{ gap: 2 }}>
        <Body>Stylist: your hair between visits</Body>
        <Body muted>Not medical care. A stylist sees your hair regularly and can notice changes over time.</Body>
      </View>
      {unmapped.length ? <Body muted testID="specialists-unmapped">Also mentioned: {unmapped.join('; ')}</Body> : null}
      <Body muted>
        Suggestions, not a referral. If you&apos;re unsure, start with primary care. From your results:{' '}
        {[...new Set(suggestions.flatMap((s) => s.engineWording))].join('; ')}.
      </Body>

      <View style={styles.network} testID="network">
        <Text style={styles.networkTitle}>In the HerSignal network</Text>
        <Text style={type.small}>Demo accounts. Tap to connect; you choose what they can see.</Text>
        <View style={styles.bubbles}>
          {network.map((p) => (
            <Pressable key={p.id} testID={`bubble-${p.id}`} accessibilityRole="button"
              accessibilityLabel={`Connect with ${p.name}`}
              onPress={() => router.push({ pathname: '/sharing', params: { connect: p.id } })}
              style={({ pressed }) => [styles.bubble, p.kind === 'stylist' && styles.bubbleStylist, pressed && { opacity: 0.7 }]}>
              <Text style={styles.bubbleName}>{p.name.replace(/ \(demo .*\)$/, '')}</Text>
              <Text style={styles.bubbleRole}>{p.kind === 'stylist' ? 'Stylist' : bubbleRole(p.specialty)}</Text>
            </Pressable>
          ))}
          <Pressable testID="bubble-own" accessibilityRole="button"
            onPress={() => router.push({ pathname: '/sharing', params: { add: 'own' } })}
            style={({ pressed }) => [styles.bubble, styles.bubbleOwn, pressed && { opacity: 0.7 }]}>
            <Text style={styles.bubbleName}>+ Your own</Text>
            <Text style={styles.bubbleRole}>provider or stylist</Text>
          </Pressable>
        </View>
      </View>
    </Card>
  );
}

function bubbleRole(id: string | undefined): string {
  return SPECIALTIES.find((s) => s.id === id)?.label.split(':')[0] ?? 'Healthcare provider';
}

const styles = StyleSheet.create({
  network: { gap: space.sm, paddingTop: space.md, borderTopWidth: 1, borderColor: colors.border },
  networkTitle: { fontFamily: fonts.display, fontSize: 19, lineHeight: 26, color: colors.text },
  bubbles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  bubble: {
    borderRadius: 999, paddingHorizontal: space.md, paddingVertical: space.sm, minHeight: TAP, justifyContent: 'center',
    backgroundColor: colors.selected, borderWidth: 1, borderColor: colors.border,
  },
  bubbleStylist: { backgroundColor: colors.blush },
  bubbleOwn: { backgroundColor: colors.surface, borderStyle: 'dashed', borderColor: colors.primary },
  bubbleName: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.text },
  bubbleRole: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
});
