// One development patient: what each condition (A-D) raised, side by side, from the committed final results.
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Body, Button, Card, Notice, Screen, Title } from '@/components/ui';
import { CONDITION_INFO } from '@/lib/evaluation';
import { RESULT_CONDITIONS, RESULTS } from '@/lib/results';
import { fonts, space, type } from '@/lib/theme';

const list = (xs: string[]) => (xs.length ? xs.join(', ') : '—');

export default function CaseResults() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const k = RESULTS.development.cases.find((c) => c.case_id === id);
  if (!k) {
    return (
      <Screen>
        <Title>Results by patient</Title>
        <Notice tone="alert" testID="case-results-missing">{`No final results for ${id}. Only the development cases SAN-001…005 are shown.`}</Notice>
      </Screen>
    );
  }
  return (
    <Screen>
      <Title>{`${k.case_id} · synthetic`}</Title>
      <Notice testID="case-results-label">{RESULTS.label}.</Notice>
      {k.d_tuning_case ? <Notice testID="case-results-tuning">{`${k.case_id} was D's tuning case (its pilot tuned the wording filter).`}</Notice> : null}
      <Button label="Open signal profile" variant="secondary" testID="open-signal-profile"
        onPress={() => router.push({ pathname: '/provider/[id]', params: { id: k.case_id } })} />
      {RESULT_CONDITIONS.map((c) => {
        const r = k.by_condition[c];
        if (!r) return null;
        return (
          <Card key={c} title={`${CONDITION_INFO[c].name}${c === 'D' ? ' · keyword-coded' : ''}`} testID={`case-${k.case_id}-${c}`}>
            <Text style={type.body}><Text style={styles.b}>Found: </Text><Text testID={`case-${k.case_id}-${c}-found`}>{list(r.found)}</Text></Text>
            <Text style={type.body}><Text style={styles.b}>Missed: </Text>{list(r.missed)}</Text>
            <Text style={type.body}><Text style={styles.b}>Extra: </Text>{list(r.extra)}</Text>
            <Text style={type.small}>Expected (AI-drafted key): {list(r.expected)}</Text>
            {r.safety_flags.map((f) => <Notice key={f} tone="alert">{f}</Notice>)}
            {r.not_assessed.map((n) => <Body key={n} muted>{n}</Body>)}
            <View style={{ gap: space.xs }}>
              {r.signals.length ? r.signals.map((s, i) => (
                <Body key={i}>{`• ${s.text.replace(/_/g, ' ')}${s.confidence ? ` (${s.confidence})` : ''}`}</Body>
              )) : <Body muted>No signals.</Body>}
              {r.suggested.map((p) => <Body key={p}>{`• ${p} (suggested by evidence, low)`}</Body>)}
            </View>
            {r.wording_findings ? <Body>{`⚠ Wording findings: ${r.wording_findings}`}</Body> : null}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({ b: { fontFamily: fonts.bold } });
