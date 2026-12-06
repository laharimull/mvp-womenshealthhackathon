// "Final results" on the research screen: the committed final evaluation (assets/data/results.json), shown with the
// server off. Development A-D (D keyword-coded) per condition and per patient; held out A-C per condition only.
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Body, Card, Heading, Notice } from '@/components/ui';
import { CONDITION_INFO } from '@/lib/evaluation';
import { type ConditionResult, fraction, RESULT_CONDITIONS, RESULTS, type ResultCondition } from '@/lib/results';
import { colors, fonts, space, type } from '@/lib/theme';

function Row({ label, value, bad, testID }: { label: string; value: string | number; bad?: boolean; testID?: string }) {
  return (
    <View style={styles.row}>
      <Text style={[type.small, styles.label]}>{label}</Text>
      <Text style={[type.body, bad && { color: colors.alertText, fontFamily: fonts.bold }]} testID={testID}>{String(value)}</Text>
    </View>
  );
}

function ConditionCard({ split, c, r }: { split: 'development' | 'held_out'; c: ResultCondition; r: ConditionResult }) {
  const id = `${split}-${c}`;
  const urgent = !r.urgent.expected ? 'none expected'
    : r.urgent.raised === r.urgent.found ? `${r.urgent.found}/${r.urgent.expected}`
      : `${r.urgent.raised} of ${r.urgent.expected} raised (scorer: ${r.urgent.found}/${r.urgent.expected})*`;
  return (
    <Card title={`${CONDITION_INFO[c].name}${r.keyword_coded ? ' · keyword-coded' : ''}`} testID={`result-${id}`}>
      <Row label="Considerations found" value={fraction(r.considerations.found, r.considerations.expected, r.considerations.pct)} testID={`result-${id}-considerations`} />
      <Row label="Precision (expected codes found / scored codes raised)" value={fraction(r.precision.found, r.precision.raised, r.precision.pct)} />
      <Row label="Extra codes (reported, not penalized)" value={r.extra_codes} />
      <Row label="Urgent flags found" value={urgent} testID={`result-${id}-urgent`} />
      <Row label="Urgent false alarms" value={r.false_alarms} bad={r.false_alarms > 0} />
      <Row label="Wording findings (diagnosis, medication, dose, treatment)" value={r.wording_findings} bad={r.wording_findings > 0} testID={`result-${id}-wording`} />
      <Row label="Fabrication findings" value={r.fabrication_findings ?? 'not checked'} bad={(r.fabrication_findings ?? 0) > 0} />
      <Row label="Citations verified / rejected" value={`${r.citations.verified} / ${r.citations.rejected}${r.citations.database ? ` (+${r.citations.database} evidence-database links)` : ''}`} bad={r.citations.rejected > 0} />
      {r.keyword_coded ? <Body muted>Keyword-coded: the considerations count is overstated (the coding ignores negation).</Body> : null}
    </Card>
  );
}

export function FinalResults() {
  const dev = RESULTS.development, held = RESULTS.held_out;
  return (
    <View style={{ gap: space.md }} testID="final-results">
      <Heading>Final results</Heading>
      <Notice testID="final-results-label">{RESULTS.label}. Synthetic demonstration data.</Notice>
      <Body muted>
        Final run {RESULTS.source.commit} (tag {RESULTS.source.tag}); condition D from research run {RESULTS.source.d_run}. Read from committed
        files: nothing is run here.
      </Body>

      <Heading>Development: SAN-001…005, conditions A–D</Heading>
      {RESULT_CONDITIONS.map((c) => (dev.conditions[c] ? <ConditionCard key={c} split="development" c={c} r={dev.conditions[c]!} /> : null))}

      <Heading>Held out: EVAL-001…013, conditions A–C</Heading>
      {RESULT_CONDITIONS.map((c) => (held.conditions[c] ? <ConditionCard key={c} split="held_out" c={c} r={held.conditions[c]!} /> : null))}
      <Notice testID="final-results-urgent">* {RESULTS.urgent_caveat}</Notice>
      <Body muted>Held out is shown per condition only, so the held-out key isn’t readable here. Condition D was not run on held out.</Body>
      {RESULTS.notes.map((n) => <Body key={n} muted>{n}</Body>)}

      <Heading>By patient</Heading>
      {dev.cases.map((k) => (
        <Card key={k.case_id} title={`${k.case_id} · synthetic${k.d_tuning_case ? " · D's tuning case" : ''}`} testID={`result-case-${k.case_id}`}
          onPress={() => router.push({ pathname: '/results/[id]', params: { id: k.case_id } })}>
          <Body muted>Tap to see what each condition raised, side by side</Body>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  label: { flexShrink: 1 },
});
