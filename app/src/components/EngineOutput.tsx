// Renders engine output for two readers: the woman herself ("patient": her signal profile) and a clinician
// ("clinician": a concise brief). Everything shown is copied from the engine output; nothing is computed here.
import { StyleSheet, Text, View } from 'react-native';

import { Body, Card, Heading, Notice } from '@/components/ui';
import { type EngineOutput, type TimelineRow, domainName, plain } from '@/lib/engine';
import { colors, fonts, space, type } from '@/lib/theme';
import { tldr } from '@/lib/tldr';

type Audience = 'patient' | 'clinician';

/** Soft colour per topic, so iron, thyroid and midlife signals are easy to tell apart. */
const DOMAIN_TAG: Record<string, { backgroundColor: string; color: string }> = {
  iron: { backgroundColor: colors.blush, color: colors.roseText },
  thyroid: { backgroundColor: colors.selected, color: colors.primary },
  autoimmune_thyroid: { backgroundColor: colors.selected, color: colors.primary },
  midlife: { backgroundColor: colors.lavender, color: colors.lavenderText },
  reproductive: { backgroundColor: colors.lavender, color: colors.lavenderText },
  safety: { backgroundColor: colors.alert, color: colors.alertText },
};

function Tag({ children, tone = 'muted', domain, testID }:
  { children: string; tone?: 'muted' | 'draft' | 'alert'; domain?: string; testID?: string }) {
  const style = tone === 'draft' ? styles.tagDraft : tone === 'alert' ? styles.tagAlert : styles.tagMuted;
  return <Text testID={testID} style={[styles.tag, style, domain ? DOMAIN_TAG[domain] : null]}>{children}</Text>;
}

function Line({ label, children }: { label: string; children: string }) {
  return (
    <Text style={type.body}>
      <Text style={{ fontFamily: fonts.bold }}>{label}: </Text>
      {children}
    </Text>
  );
}

const unique = (xs: string[]) => [...new Set(xs.filter(Boolean))];

/** "In short" at the top of her profile: the TL;DR sentences (templates, no LLM; see lib/tldr.ts), one per line. */
export function TlDr({ output }: { output: EngineOutput }) {
  const lines = tldr(output);
  const closing = lines.at(-1);
  return (
    <Card title="In short" testID="tldr">
      <View style={{ gap: space.sm }} testID="tldr-text" accessible accessibilityLabel={lines.join(' ')}>
        {lines.slice(0, -1).map((l) => (
          <View key={l} style={styles.tldrRow}>
            <View style={styles.tldrDot} />
            <Text style={[type.body, { flex: 1 }]}>{l}</Text>
          </View>
        ))}
        {closing ? <Text style={type.small}>{closing}</Text> : null}
      </View>
    </Card>
  );
}

export function SafetyFlags({ output, audience }: { output: EngineOutput; audience: Audience }) {
  const notAssessed = output.not_assessed ?? [];
  if (!output.safety_flags.length && !notAssessed.length) return null;
  return (
    <View style={{ gap: space.sm }} testID="safety-flags">
      {notAssessed.map((n) => (
        <Notice key={n} tone="alert" testID="not-assessed">{n}</Notice>
      ))}
      {output.safety_flags.map((f) => (
        <Notice key={f.rule_id} tone="alert">
          {audience === 'patient' ? 'Please talk to a clinician soon: ' : 'Safety flag: '}
          {plain(f.message)}. {f.rationale.join('; ')}.
        </Notice>
      ))}
    </View>
  );
}

export function Signals({ output, audience }: { output: EngineOutput; audience: Audience }) {
  return (
    <Card title={audience === 'patient' ? 'Signals worth discussing' : 'Findings'} testID="signals">
      {output.signals.length === 0 ? (
        <Body muted>No signals in the current scope (iron, thyroid, midlife transition) from the information available.</Body>
      ) : (
        output.signals.map((s) => (
          <View key={s.rule_id} style={styles.item} testID={`signal-${s.rule_id}`}>
            <View style={styles.row}>
              <Tag domain={s.domain}>{domainName(s.domain)}</Tag>
              <Tag testID={`confidence-${s.rule_id}`}>{`${s.confidence} confidence`}</Tag>
            </View>
            <Text style={[type.body, { fontFamily: fonts.bold }]}>{plain(s.output_signal)}</Text>
            <Line label={audience === 'patient' ? 'Why' : 'Basis'}>{s.rationale.join('; ')}</Line>
            {audience === 'clinician' && s.tests_to_ask ? <Line label="Tests to consider">{s.tests_to_ask}</Line> : null}
            {s.uncertainty_note ? <Line label="How sure">{s.uncertainty_note}</Line> : null}
            {audience === 'clinician' && s.confidence_adjustment ? (
              <Text style={type.small} testID={`confidence-adjustment-${s.rule_id}`}>
                {`Confidence by evidence: ${s.confidence_adjustment.before} → ${s.confidence} (${s.confidence_adjustment.adjustment}): ${s.confidence_adjustment.reason}`}
              </Text>
            ) : null}
            {s.evidence_ids.length ? (
              <Text style={type.small}>Evidence (draft): {s.evidence_ids.join(', ')}</Text>
            ) : null}
          </View>
        ))
      )}
    </Card>
  );
}

/** Considerations an evidence-database row suggests where no rule raised a signal. Patients see patient-safe ones only. */
export function SuggestedByEvidence({ output, audience }: { output: EngineOutput; audience: Audience }) {
  const shown = (output.suggested_considerations ?? []).filter((p) => audience === 'clinician' || p.patient_safe);
  if (!shown.length) return null;
  return (
    <Card title="Suggested by evidence" testID="suggested">
      <Notice>DRAFT: suggested by evidence database v0.1.1 rows (awaiting human and clinical approval), not by a rule. Low confidence.</Notice>
      {shown.map((p) => (
        <View key={`${p.domain}-${p.evidence_id}`} style={styles.item} testID={`suggested-${p.domain}`}>
          <View style={styles.row}>
            <Tag domain={p.domain}>{domainName(p.domain)}</Tag>
            <Tag>low confidence</Tag>
          </View>
          <Text style={[type.body, { fontFamily: fonts.bold }]}>{p.consideration}</Text>
          {audience === 'clinician' ? (
            <>
              <Line label="Her value">{`${p.her_value} (threshold ${p.threshold}; applies when: ${p.applies_when})`}</Line>
              <Text style={type.small}>{`${p.evidence_id}${p.patient_safe ? '' : ' (clinician only)'}: ${p.claim} ${p.citation}`}</Text>
            </>
          ) : null}
        </View>
      ))}
    </Card>
  );
}

export function Labs({ output, audience }: { output: EngineOutput; audience: Audience }) {
  if (!output.lab_context.length) return null;
  return (
    <Card title={audience === 'patient' ? 'Your lab results' : 'Labs vs age-matched reference (NHANES)'} testID="labs">
      {audience === 'patient' ? (
        <Body muted>
          Each result is compared with women your age in a large US health survey. That is not the same as your lab’s own
          range, and it is not a diagnosis.
        </Body>
      ) : null}
      {output.lab_context.map((l) =>
        audience === 'patient' ? (
          <Text key={l.test} style={type.body} testID={`lab-${l.test}`}>{l.text}</Text>
        ) : (
          <Text key={l.test} style={type.body} testID={`lab-${l.test}`}>
            <Text style={{ fontFamily: fonts.bold }}>{l.test}: </Text>
            {l.value === null
              ? l.status === 'unit_unclear' ? 'unit unclear, not compared' : 'not on file'
              : `${l.value}${l.unit ? ` ${l.unit}` : ''}`}
            {l.value !== null && l.p2_5 !== null
              ? ` (p2.5–p97.5 ${l.p2_5}–${l.p97_5}, ages ${l.age_band}: ${l.position})`
              : l.value !== null ? ' (no reference)' : ''}
          </Text>
        ),
      )}
    </Card>
  );
}

export function Questions({ output }: { output: EngineOutput }) {
  if (!output.advocacy_questions.length) return null;
  return (
    <Card title="Questions to ask your clinician" testID="questions">
      {output.advocacy_questions.map((q) => <Body key={q}>• {q}</Body>)}
    </Card>
  );
}

export function Care({ output, audience }: { output: EngineOutput; audience: Audience }) {
  if (!output.care_navigation.length) return null;
  return (
    <Card title={audience === 'patient' ? 'Where to seek care' : 'Suggested routing'} testID="care">
      {output.care_navigation.map((c) => <Body key={c}>• {c}</Body>)}
    </Card>
  );
}

export function Missing({ output, audience }: { output: EngineOutput; audience: Audience }) {
  // Her view: one plain line per gap. The clinician also sees the engine's validation messages.
  const lines = unique([
    ...output.data_gaps.map((g) => g.line),
    ...output.missing_information.filter((m) => !output.data_gaps.some((g) => m.item.startsWith(g.item))).map((m) => m.item),
    ...(audience === 'clinician' ? output.validation_messages : []),
  ]);
  return (
    <Card title={audience === 'patient' ? 'What’s missing or unclear' : 'Missing data / to confirm'} testID="missing">
      {lines.length ? lines.map((l) => <Body key={l}>• {l}</Body>) : <Body muted>Nothing missing in the current scope.</Body>}
    </Card>
  );
}

export function FollowUp({ output }: { output: EngineOutput }) {
  const tests = unique(output.signals.flatMap((s) => s.tests_to_ask.split(';').map((t) => t.trim())));
  const questions = unique(output.missing_information.map((m) => m.question));
  if (!tests.length && !questions.length) return null;
  return (
    <Card title="Considerations for follow-up" testID="follow-up">
      {tests.length ? <Line label="Tests the rules list">{tests.join(', ')}</Line> : null}
      {questions.map((q) => <Body key={q}>• {q}</Body>)}
    </Card>
  );
}

export function Evidence({ output, audience }: { output: EngineOutput; audience: Audience }) {
  if (!output.cited_evidence.length) return null;
  return (
    <Card title={audience === 'patient' ? 'Evidence behind these signals' : 'Supporting literature'} testID="evidence">
      <Notice testID="evidence-draft">
        Draft: these sources and summaries have not yet been verified by the team or a clinician.
      </Notice>
      {output.cited_evidence.map((e) => (
        <View key={e.evidence_id} style={styles.item} testID={`evidence-${e.evidence_id}`}>
          <View style={styles.row}>
            <Tag tone="draft">DRAFT</Tag>
            <Tag>{e.evidence_id}</Tag>
            {e.read_status === 'abstract_only' ? <Tag>abstract only</Tag> : null}
          </View>
          {audience === 'patient' ? <Body>{e.claim}</Body> : null}
          <Text style={type.small}>{e.citation} {e.identifier}</Text>
        </View>
      ))}
    </Card>
  );
}

export function EngineDisclaimer({ output }: { output: EngineOutput }) {
  return <Notice testID="engine-disclaimer">{output.disclaimer}</Notice>;
}

/** The record's timeline, one line per measure (month: value), plus events. */
export function Timeline({ rows }: { rows: TimelineRow[] }) {
  if (!rows.length) return null;
  const measures = unique(rows.filter((r) => r.category !== 'Event').map((r) => r.measure));
  const events = rows.filter((r) => r.category === 'Event');
  return (
    <Card title="Timeline" testID="timeline">
      {measures.map((m) => {
        const series = rows.filter((r) => r.measure === m).sort((a, b) => a.month - b.month);
        const unit = series.find((r) => r.unit)?.unit;
        return (
          <View key={m} style={styles.item} testID={`timeline-${m}`}>
            <Text style={[type.body, { fontFamily: fonts.bold }]}>{m}{unit && unit !== 'score' ? ` (${unit})` : ''}</Text>
            <View style={styles.row}>
              {series.map((r) => (
                <Text key={`${m}-${r.month}`} style={[styles.point, r.status === 'unit_unclear' && styles.pointUnclear]}>
                  {`month ${r.month}: ${r.value ?? '–'}${r.status === 'unit_unclear' ? ' (unit unclear)' : ''}`}
                </Text>
              ))}
            </View>
          </View>
        );
      })}
      {events.length ? (
        <View style={styles.item}>
          <Heading>Events</Heading>
          {events.map((e) => <Body key={`${e.month}-${e.value}`}>Month {e.month} ({e.date}): {String(e.value)}</Body>)}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  item: { gap: space.xs, paddingVertical: space.sm, borderTopWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  tag: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, paddingHorizontal: space.sm + 2, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  tagMuted: { backgroundColor: colors.sand, color: colors.text },
  tagDraft: { backgroundColor: colors.notice, color: colors.text, borderWidth: 1, borderColor: colors.noticeBorder },
  tagAlert: { backgroundColor: colors.alert, color: colors.alertText },
  point: { ...type.small, color: colors.text, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: space.sm },
  pointUnclear: { borderStyle: 'dashed' },
  tldrRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  tldrDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.rose, marginTop: 9 },
});
