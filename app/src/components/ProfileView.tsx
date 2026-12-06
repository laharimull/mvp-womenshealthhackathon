// Her signal profile, made quick to read: a short summary first, one line per item, and the longer engine text
// behind "Show more". Every word and value still comes from the engine output; nothing is computed or added here,
// apart from counting and grouping what the engine returned. The clinician brief keeps EngineOutput.tsx.
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Card, Notice } from '@/components/ui';
import { specialists } from '@/lib/care';
import { type EngineOutput, type LabContext, domainName, plain } from '@/lib/engine';
import { colors, fonts, space, TAP, type } from '@/lib/theme';

/** Soft colour per topic, so iron, thyroid and midlife signals are easy to tell apart. */
const DOMAIN_TAG: Record<string, { backgroundColor: string; color: string }> = {
  iron: { backgroundColor: colors.blush, color: colors.roseText },
  thyroid: { backgroundColor: colors.selected, color: colors.primary },
  autoimmune_thyroid: { backgroundColor: colors.selected, color: colors.primary },
  midlife: { backgroundColor: colors.lavender, color: colors.lavenderText },
  reproductive: { backgroundColor: colors.lavender, color: colors.lavenderText },
  safety: { backgroundColor: colors.alert, color: colors.alertText },
};

function Pill({ children, domain, tone, testID }: { children: string; domain?: string; tone?: 'draft' | 'flag'; testID?: string }) {
  return (
    <Text testID={testID} style={[styles.pill, domain ? DOMAIN_TAG[domain] : null, tone === 'draft' && styles.pillDraft,
      tone === 'flag' && styles.pillFlag]}>
      {children}
    </Text>
  );
}

/** A "Show more" link that reveals the longer text underneath. */
export function More({ label = 'Show more', children, testID }: { label?: string; children: ReactNode; testID?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <Pressable onPress={() => setOpen(!open)} testID={testID} accessibilityRole="button" accessibilityState={{ expanded: open }}
        hitSlop={8} style={styles.more}>
        <Text style={styles.moreText}>{open ? 'Show less' : label}  {open ? '▴' : '▾'}</Text>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

const unique = (xs: string[]) => [...new Set(xs.filter(Boolean))];
const POSITION: Record<string, string> = { within: 'Within usual range', above: 'Above usual range', below: 'Below usual range' };

/** The few things to know first: what's worth discussing, labs outside the usual range, and who to start with. */
export function AtAGlance({ output }: { output: EngineOutput }) {
  const domains = unique(output.signals.map((s) => s.domain));
  const outside = output.lab_context.filter((l) => l.position === 'above' || l.position === 'below');
  const first = specialists(output).suggestions[0];
  return (
    <View style={styles.glance} testID="at-a-glance">
      <Text style={styles.glanceTitle}>At a glance</Text>
      <GlanceRow n={output.signals.length} label={output.signals.length === 1 ? 'thing worth discussing' : 'things worth discussing'}>
        {domains.length ? <View style={styles.row}>{domains.map((d) => <Pill key={d} domain={d}>{domainName(d)}</Pill>)}</View> : null}
      </GlanceRow>
      {output.lab_context.some((l) => l.value !== null) ? (
        <GlanceRow n={outside.length} label={outside.length === 1 ? 'lab result outside the usual range' : 'lab results outside the usual range'}>
          {outside.length ? <Text style={type.small}>{outside.map((l) => l.test).join(', ')}</Text> : null}
        </GlanceRow>
      ) : null}
      {output.advocacy_questions.length ? (
        <GlanceRow n={output.advocacy_questions.length} label={output.advocacy_questions.length === 1 ? 'question to ask' : 'questions to ask'} />
      ) : null}
      {first ? <Text style={styles.glanceNext}>Good place to start: <Text style={{ fontFamily: fonts.bold }}>{first.label.split(':')[0]}</Text></Text> : null}
    </View>
  );
}

function GlanceRow({ n, label, children }: { n: number; label: string; children?: ReactNode }) {
  return (
    <View style={styles.glanceRow}>
      <Text style={styles.glanceNum}>{n}</Text>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={type.body}>{label}</Text>
        {children}
      </View>
    </View>
  );
}

export function SafetyFlags({ output }: { output: EngineOutput }) {
  const notAssessed = output.not_assessed ?? [];
  if (!output.safety_flags.length && !notAssessed.length) return null;
  return (
    <View style={{ gap: space.sm }} testID="safety-flags">
      {notAssessed.map((n) => <Notice key={n} tone="alert" testID="not-assessed">{n}</Notice>)}
      {output.safety_flags.map((f) => (
        <Notice key={f.rule_id} tone="alert">
          <Text style={{ fontFamily: fonts.bold }}>Please talk to a clinician soon: {plain(f.message)}.</Text>
          {' '}{f.rationale.join('; ')}.
        </Notice>
      ))}
    </View>
  );
}

export function Signals({ output }: { output: EngineOutput }) {
  return (
    <Card title="Worth discussing" testID="signals">
      {output.signals.length === 0 ? (
        <Body muted>Nothing in the current scope (iron, thyroid, midlife transition) from the information available.</Body>
      ) : (
        output.signals.map((s) => (
          <View key={s.rule_id} style={styles.item} testID={`signal-${s.rule_id}`}>
            <View style={styles.row}>
              <Pill domain={s.domain}>{domainName(s.domain)}</Pill>
              <Pill testID={`confidence-${s.rule_id}`}>{`${s.confidence} confidence`}</Pill>
            </View>
            <Text style={styles.itemTitle}>{plain(s.output_signal)}</Text>
            <Text style={type.body}>{s.rationale.join('; ')}</Text>
            {s.uncertainty_note || s.evidence_ids.length ? (
              <More label="How sure is this?" testID={`more-${s.rule_id}`}>
                {s.uncertainty_note ? <Text style={type.body}>{s.uncertainty_note}</Text> : null}
                {s.evidence_ids.length ? <Text style={type.small}>Evidence (draft): {s.evidence_ids.join(', ')}</Text> : null}
              </More>
            ) : null}
          </View>
        ))
      )}
    </Card>
  );
}

/** One short row per lab; the engine's full sentence is the row's spoken label and sits behind "Show details". */
export function Labs({ output }: { output: EngineOutput }) {
  if (!output.lab_context.length) return null;
  const notOnFile = output.lab_context.filter((l) => l.value === null && l.status !== 'unit_unclear');
  const shown = output.lab_context.filter((l) => !notOnFile.includes(l));
  const bands = unique(shown.map((l) => l.age_band ?? ''));
  return (
    <Card title="Your lab results" testID="labs">
      {shown.map((l) => <LabRow key={l.test} lab={l} />)}
      {notOnFile.length ? (
        <Text style={type.body} testID="labs-not-on-file">
          <Text style={{ fontFamily: fonts.bold }}>Not on file: </Text>{notOnFile.map((l) => l.test).join(', ')}
        </Text>
      ) : null}
      {shown.length ? (
        <>
          <Text style={type.small}>
            “Usual range” means the middle 95% of women{bands.length === 1 ? ` aged ${bands[0]}` : ' your age'} in a US health
            survey. It is not your lab’s own range, and not a diagnosis.
          </Text>
          <More label="Show details" testID="labs-more">
            {shown.map((l) => <Text key={l.test} style={type.small}>{l.text}</Text>)}
          </More>
        </>
      ) : null}
    </Card>
  );
}

function LabRow({ lab }: { lab: LabContext }) {
  const unclear = lab.status === 'unit_unclear';
  const flag = lab.position === 'above' || lab.position === 'below';
  return (
    <View style={styles.lab} testID={`lab-${lab.test}`} accessible accessibilityLabel={lab.text}>
      <View style={{ flex: 1 }}>
        <Text style={[type.body, { fontFamily: fonts.bold }]}>{lab.test}</Text>
        <Text style={type.body}>
          {unclear ? 'Unit unclear: ask your clinician to confirm it' : `${lab.value}${lab.unit ? ` ${lab.unit}` : ''}`}
        </Text>
        {!unclear && lab.p2_5 !== null && lab.p97_5 !== null ? (
          <Text style={type.small}>Usual: {lab.p2_5} to {lab.p97_5}</Text>
        ) : null}
      </View>
      {lab.position ? <Pill tone={flag ? 'flag' : undefined}>{POSITION[lab.position]}</Pill>
        : unclear ? <Pill tone="draft">Not compared</Pill> : null}
    </View>
  );
}

/** The first three questions, the rest behind "Show more". */
export function Questions({ output }: { output: EngineOutput }) {
  const qs = output.advocacy_questions;
  if (!qs.length) return null;
  const item = (q: string, i: number) => (
    <View key={q} style={styles.q}>
      <Text style={styles.qNum}>{i + 1}</Text>
      <Text style={[type.body, { flex: 1 }]}>{q}</Text>
    </View>
  );
  return (
    <Card title="Questions to ask your clinician" testID="questions">
      {qs.slice(0, 3).map(item)}
      {qs.length > 3 ? <More label={`Show ${qs.length - 3} more`} testID="questions-more">{qs.slice(3).map((q, i) => item(q, i + 3))}</More> : null}
    </Card>
  );
}

export function Missing({ output }: { output: EngineOutput }) {
  const lines = unique([
    ...output.data_gaps.map((g) => g.line),
    ...output.missing_information.filter((m) => !output.data_gaps.some((g) => m.item.startsWith(g.item))).map((m) => m.item),
  ]);
  if (!lines.length) return null;
  return (
    <Card title="Missing or unclear" testID="missing">
      {lines.slice(0, 3).map((l) => <Body key={l}>• {l}</Body>)}
      {lines.length > 3 ? <More label={`Show ${lines.length - 3} more`}>{lines.slice(3).map((l) => <Body key={l}>• {l}</Body>)}</More> : null}
    </Card>
  );
}

/** Sources, closed by default: a count, then each source (marked draft) behind "Show sources". */
export function Evidence({ output }: { output: EngineOutput }) {
  const ev = output.cited_evidence;
  if (!ev.length) return null;
  return (
    <Card title="Evidence behind this" testID="evidence">
      <Text style={type.body}>{ev.length} {ev.length === 1 ? 'source' : 'sources'}, still drafts: not yet checked by the team or a clinician.</Text>
      <More label="Show sources" testID="evidence-more">
        <Notice testID="evidence-draft">Draft: these sources and summaries have not yet been verified by the team or a clinician.</Notice>
        {ev.map((e) => (
          <View key={e.evidence_id} style={styles.item} testID={`evidence-${e.evidence_id}`}>
            <View style={styles.row}>
              <Pill tone="draft">DRAFT</Pill>
              <Pill>{e.evidence_id}</Pill>
              {e.read_status === 'abstract_only' ? <Pill>abstract only</Pill> : null}
            </View>
            <Body>{e.claim}</Body>
            <Text style={type.small}>{e.citation} {e.identifier}</Text>
          </View>
        ))}
      </More>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  item: { gap: space.xs, paddingVertical: space.sm, borderTopWidth: 1, borderColor: colors.border },
  itemTitle: { fontFamily: fonts.display, fontSize: 19, lineHeight: 26, color: colors.text },
  pill: {
    fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, paddingHorizontal: space.sm + 2, paddingVertical: 3,
    borderRadius: 999, overflow: 'hidden', backgroundColor: colors.sand, color: colors.text, alignSelf: 'flex-start',
  },
  pillDraft: { backgroundColor: colors.notice, borderWidth: 1, borderColor: colors.noticeBorder },
  pillFlag: { backgroundColor: colors.blush, color: colors.roseText },
  more: { minHeight: TAP - 8, justifyContent: 'center', alignSelf: 'flex-start' },
  moreText: { fontFamily: fonts.bold, fontSize: 16, color: colors.primary },
  glance: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: space.md, gap: space.sm },
  glanceTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, color: colors.text },
  glanceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  glanceNum: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, color: colors.primaryText, textAlign: 'center',
    lineHeight: 36, fontFamily: fonts.display, fontSize: 18, overflow: 'hidden',
  },
  glanceNext: { ...type.body, color: colors.text, paddingTop: space.xs, borderTopWidth: 1, borderColor: colors.border },
  lab: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, borderTopWidth: 1, borderColor: colors.border },
  q: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  qNum: {
    width: 26, height: 26, borderRadius: 13, backgroundColor: colors.blush, color: colors.roseText, textAlign: 'center',
    lineHeight: 26, fontFamily: fonts.bold, fontSize: 14, overflow: 'hidden', marginTop: 2,
  },
});
