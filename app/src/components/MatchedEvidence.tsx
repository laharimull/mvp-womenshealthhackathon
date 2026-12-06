// "Evidence matched to her record" for the clinician brief ONLY (never her own profile): evidence database v0.1.1
// rows the engine retrieved for this patient in condition C, alongside the evidence.csv citations. Cross-domain
// rows first; each shows her value against every threshold it met, the signals it supports, related rows, and a
// DRAFT label. Clinician-only rows are labelled. Rows that support no signal in this output are listed under a
// collapsed "Context (no matching signal)". The rules decide every signal; these rows never do.
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Notice } from '@/components/ui';
import { type EngineOutput, plain, type RetrievedEvidence } from '@/lib/engine';
import { colors, fonts, space, type } from '@/lib/theme';

const GROUPS: { group: RetrievedEvidence['group']; title: string }[] = [
  { group: 'cross_domain', title: 'Across domains' },
  { group: 'iron', title: 'Iron' },
  { group: 'thyroid', title: 'Thyroid' },
  { group: 'midlife', title: 'Midlife' },
];

function Row({ e }: { e: RetrievedEvidence }) {
  return (
    <View style={styles.row} testID={`matched-${e.evidence_id}`}>
      <View style={styles.badges}>
        <Text style={styles.draft} testID={`matched-draft-${e.evidence_id}`}>DRAFT</Text>
        {e.clinician_only ? <Text style={styles.clinician} testID={`matched-clinician-${e.evidence_id}`}>Clinician only</Text> : null}
        <Text style={styles.meta}>{e.evidence_id} · {e.source}</Text>
      </View>
      <Text style={styles.claim}>{e.claim}</Text>
      {e.threshold_matches.map((t) => (
        <Text key={t.threshold_id} style={styles.detail} testID={`matched-threshold-${e.evidence_id}-${t.threshold_id}`}>
          Her value: {t.her_value} (threshold {t.threshold}; applies when: {t.applies_when})
        </Text>
      ))}
      <Text style={styles.detail}>
        Supports: {e.supports.length ? e.supports.map(plain).join('; ') : 'no signal in this output (context only)'}
      </Text>
      {e.related.length ? (
        <Text style={styles.detail}>Related: {e.related.map((r) => `${r.evidence_id} (${r.note})`).join('; ')}</Text>
      ) : null}
      <Text style={styles.meta}>{e.citation}</Text>
      {e.link ? (
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(e.link)} testID={`matched-link-${e.evidence_id}`}>
          <Text style={styles.link}>Open source ↗</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function MatchedEvidence({ output }: { output: EngineOutput }) {
  const [showContext, setShowContext] = useState(false);
  const all = output.retrieved_evidence ?? [];
  if (!all.length) return null;
  // Rows linked to a signal in this output go in the main section; the rest are context, collapsed by default.
  const rows = all.filter((r) => r.supports.length);
  const context = all.filter((r) => !r.supports.length);
  return (
    <View style={styles.section} testID="matched-evidence">
      <Text style={type.heading}>Evidence matched to her record</Text>
      <Notice testID="matched-evidence-draft">
        DRAFT: from evidence database v0.1.1, awaiting human and clinical approval; not validated for clinical use.
        Matched to her record by fixed rules (design choices, not validated or tuned). It never decides a signal.
      </Notice>
      {GROUPS.map(({ group, title }) => {
        const inGroup = rows.filter((r) => r.group === group);
        return inGroup.length ? (
          <View key={group} style={styles.group} testID={`matched-group-${group}`}>
            <Text style={styles.groupTitle}>{title}</Text>
            {inGroup.map((e) => <Row key={e.evidence_id} e={e} />)}
          </View>
        ) : null;
      })}
      {context.length ? (
        <View style={styles.group} testID="matched-context">
          <Button label={`${showContext ? 'Hide' : 'Show'} context (no matching signal): ${context.length}`} variant="secondary"
            onPress={() => setShowContext((v) => !v)} testID="matched-context-toggle" />
          {showContext ? context.map((e) => <Row key={e.evidence_id} e={e} />) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  group: { gap: space.sm },
  groupTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  row: { gap: 4, padding: space.md, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  draft: {
    fontFamily: fonts.bold, fontSize: 13, color: colors.text, backgroundColor: colors.notice, borderColor: colors.noticeBorder,
    borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, overflow: 'hidden',
  },
  clinician: {
    fontFamily: fonts.bold, fontSize: 13, color: colors.text, backgroundColor: colors.selected, borderRadius: 6,
    paddingHorizontal: 6, overflow: 'hidden',
  },
  claim: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.text },
  detail: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.textMuted },
  link: { fontFamily: fonts.bold, fontSize: 15, color: colors.primary, textDecorationLine: 'underline' },
});
