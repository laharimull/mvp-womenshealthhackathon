// "Tell us in your own words": speech (or typing) -> cross-check -> she confirms each suggestion.
// Nothing is added to her answers unless she taps "Yes, add it".
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';

import { Body, Button, Heading, Notice } from '@/components/ui';
import { requestCrossCheck, type Suggestion } from '@/lib/crosscheck';
import type { Answers } from '@/lib/questionnaire';
import { speechAvailable, startListening } from '@/lib/speech';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

type Props = {
  answers: Answers;
  /** "Other" answers she typed; checked along with her own words. */
  extraText?: string;
  onAccept: (s: Suggestion) => void;
  onDecided?: (s: Suggestion, accepted: boolean) => void;
  check?: typeof requestCrossCheck;
};

export function OwnWords({ answers, extraText = '', onAccept, onDecided, check = requestCrossCheck }: Props) {
  const [canSpeak] = useState(speechAvailable);
  const [listening, setListening] = useState(false);
  const [committed, setCommitted] = useState('');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<Suggestion[] | null>(null);
  const [decided, setDecided] = useState<{ s: Suggestion; accepted: boolean }[]>([]);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopRef.current?.(), []);

  const transcript = [committed, interim].filter(Boolean).join(' ').trim();

  async function toggleListening() {
    setError(null);
    if (listening) {
      stopRef.current?.();
      return;
    }
    try {
      stopRef.current = await startListening({
        onText: (text, isFinal) => {
          if (isFinal) {
            setCommitted((c) => [c, text].filter(Boolean).join(' '));
            setInterim('');
          } else setInterim(text);
        },
        onEnd: () => {
          setListening(false);
          stopRef.current = null;
        },
        onError: (m) => setError(m),
      });
      setListening(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function runCheck() {
    if (listening) stopRef.current?.();
    setError(null);
    setLoading(true);
    try {
      setPending(await check([transcript, extraText].filter((t) => t.trim()).join('\n'), answers));
      setDecided([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function decide(s: Suggestion, accepted: boolean) {
    if (accepted) onAccept(s);
    onDecided?.(s, accepted);
    setPending((p) => p?.filter((x) => x.concept_id !== s.concept_id) ?? null);
    setDecided((d) => [...d, { s, accepted }]);
  }

  return (
    <View style={{ gap: space.md }} testID="own-words">
      <Heading>Tell us in your own words</Heading>
      <Body>
        Describe what you have noticed, in any way you like. We will check it against your answers and ask you about
        anything you mentioned that is not there yet. Nothing is added unless you say yes.
      </Body>

      {canSpeak ? (
        <Button label={listening ? 'Stop recording' : 'Start speaking'} onPress={toggleListening} variant={listening ? 'secondary' : 'primary'}
          hint="Records your voice and turns it into text on this screen" testID="mic-button" />
      ) : (
        <Notice>Voice input isn&apos;t available here, so please type instead. (On a phone it needs a development build; it works in Chrome and Safari on the web.)</Notice>
      )}
      {listening ? <Text style={type.small} accessibilityLiveRegion="polite">Listening… tap “Stop recording” when you are done.</Text> : null}

      <TextInput
        accessibilityLabel="Your own words"
        multiline
        editable={!listening}
        placeholder="For example: my hair has been coming out in the shower for a few months and I feel tired all the time"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        testID="transcript-input"
        value={transcript}
        onChangeText={(t) => {
          setCommitted(t);
          setInterim('');
        }}
      />

      {extraText.trim() ? (
        <Text style={type.small}>Your “Other” answers will be checked too.</Text>
      ) : null}
      <Button label="Check my answers" onPress={runCheck} disabled={(!transcript && !extraText.trim()) || loading}
        variant="secondary" testID="crosscheck-button" />
      {loading ? <ActivityIndicator accessibilityLabel="Checking" color={colors.primary} /> : null}
      {error ? <Notice tone="alert">{error}</Notice> : null}

      {pending && pending.length === 0 && decided.length === 0 ? (
        <Body>Thanks. Everything you mentioned is already in your answers.</Body>
      ) : null}

      {pending?.map((s) => (
        <View key={s.concept_id} style={[styles.card, s.is_red_flag && styles.redFlag]} testID={`suggestion-${s.concept_id}`}>
          {s.is_red_flag ? (
            <Text style={[type.small, { color: colors.alertText, fontFamily: fonts.bold }]}>
              Please answer this one first
            </Text>
          ) : null}
          {s.source === 'keyword match' ? (
            <Text style={styles.tag} testID={`source-${s.concept_id}`}>Keyword match</Text>
          ) : null}
          <Text style={type.small}>You said: “{s.supporting_words}”</Text>
          <Text style={[type.body, { fontFamily: fonts.bold }]}>{s.confirm_question}</Text>
          <View style={styles.row}>
            <Button label={s.is_red_flag ? 'Yes' : 'Yes, add it'} onPress={() => decide(s, true)} style={{ flex: 1 }} testID={`accept-${s.concept_id}`} />
            <Button label={s.is_red_flag ? 'No' : 'No, leave it out'} onPress={() => decide(s, false)} variant="secondary" style={{ flex: 1 }} testID={`reject-${s.concept_id}`} />
          </View>
          {s.is_red_flag ? (
            <Text style={type.small}>
              If this is happening now and you feel unwell, please contact a health care provider or emergency services.
            </Text>
          ) : null}
        </View>
      ))}

      {decided.map(({ s, accepted }) => (
        <Text key={s.concept_id} style={type.small}>
          {accepted ? `Added: ${s.concept_name}` : `Left out: ${s.concept_name}`}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    ...type.body, minHeight: 140, textAlignVertical: 'top', borderWidth: 2, borderColor: colors.border,
    borderRadius: 12, padding: space.md, backgroundColor: colors.surface,
  },
  card: {
    gap: space.sm, padding: space.md, borderRadius: 16, borderWidth: 2, borderColor: colors.border,
    backgroundColor: colors.surface, minHeight: TAP,
  },
  redFlag: { borderColor: colors.alertBorder, backgroundColor: colors.alert },
  tag: {
    ...type.small, alignSelf: 'flex-start', paddingHorizontal: space.sm, borderRadius: 8, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.background, color: colors.text,
  },
  row: { flexDirection: 'row', gap: space.sm },
});
