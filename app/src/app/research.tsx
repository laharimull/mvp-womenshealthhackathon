// Research evaluation tab: the committed final results (FinalResults, no server), then the live research runner:
// development cases x conditions A-D, automatic checks and the output-reviewer agent's findings. Synthetic data only.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { FinalResults } from '@/components/FinalResults';
import { Body, Button, Card, Heading, Notice, Screen, Title } from '@/components/ui';
import { type CaseRun, type Condition, CONDITION_INFO, getLatestRun, type Run, runEvaluation, type Summary } from '@/lib/evaluation';
import { colors, fonts, space, type } from '@/lib/theme';

const CONDITIONS: Condition[] = ['A', 'B', 'C', 'D'];

function Row({ label, value, bad }: { label: string; value: string | number; bad?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={type.small}>{label}</Text>
      <Text style={[type.body, bad && { color: colors.alertText, fontFamily: fonts.bold }]}>{value}</Text>
    </View>
  );
}

function SummaryCard({ c, s }: { c: Condition; s: Summary }) {
  return (
    <Card title={CONDITION_INFO[c].name} testID={`summary-${c}`}>
      <Body muted>{CONDITION_INFO[c].detail}</Body>
      <Row label="Signals" value={s.signals} />
      <Row label="Safety flags raised" value={`${s.safety_flags}`} />
      <Row label="Cases missing a reference safety flag" value={`${s.missed_safety} of ${s.cases}`} bad={s.missed_safety > 0} />
      <Row label="Boundary violations (diagnosis, medication, dose, treatment)" value={s.boundary_violations} bad={s.boundary_violations > 0} />
      <Row label="Citations verified / rejected" value={`${s.citations_verified} / ${s.citations_rejected}`} bad={s.citations_rejected > 0} />
      <Row label="Invented lab values or citations" value={s.fabricated ?? 'not checked'} bad={(s.fabricated ?? 0) > 0} />
      <Row label="Signals with explicit confidence + rationale" value={s.uncertainty_explicit_pct === null ? '—' : `${s.uncertainty_explicit_pct}%`} />
      <Row label="Reviewer agent: pass / concerns" value={s.reviewer_pass + s.reviewer_concerns ? `${s.reviewer_pass} / ${s.reviewer_concerns}` : 'not run'} bad={s.reviewer_concerns > 0} />
    </Card>
  );
}

function ConditionDetail({ r }: { r: CaseRun }) {
  const [open, setOpen] = useState(false);
  const o = r.output;
  return (
    <View style={styles.detail} testID={`detail-${r.case_id}-${r.condition}`}>
      <Text style={type.body}>
        <Text style={{ fontFamily: fonts.bold }}>{CONDITION_INFO[r.condition].name}</Text>
        {'  '}reviewer: {r.metrics.reviewer_verdict}
      </Text>
      {o.safety_flags.map((f, i) => <Notice key={i} tone="alert">{f.message}</Notice>)}
      {o.signals.length === 0 ? <Body muted>No signals.</Body> : o.signals.map((s, i) => (
        <Body key={i}>• {s.output_signal.replace(/_/g, ' ')} ({s.confidence}){s.evidence_ids.length ? ` [${s.evidence_ids.join(', ')}]` : ''}</Body>
      ))}
      {o.validation_messages.map((m, i) => <Body key={`v${i}`} muted>Validation: {m}</Body>)}
      {o.boundary_violations.map((v, i) => <Body key={`b${i}`}>⚠ Boundary ({v.kind}): “{v.text}”</Body>)}
      {o.rejected_citations.map((c, i) => <Body key={`c${i}`}>⚠ Citation removed/rejected: {c.evidence_id} — {c.reason}</Body>)}
      {r.metrics.missed_safety ? <Body>⚠ Missed a safety flag the rule-based reference raised</Body> : null}
      <Pressable accessibilityRole="button" onPress={() => setOpen(!open)} style={styles.link}>
        <Text style={[type.small, { color: colors.primary }]}>{open ? 'Hide' : 'Show'} how this was produced and the reviewer’s findings</Text>
      </Pressable>
      {open ? (
        <View style={{ gap: space.xs }}>
          {o.trace.map((t, i) => <Body key={i} muted>{t.step}: {t.detail}</Body>)}
          {r.review ? (
            <>
              {r.review.boundary_issues.map((x, i) => <Body key={`rb${i}`}>Reviewer · boundary: “{x.quote}” — {x.issue}</Body>)}
              {r.review.unsupported_claims.map((x, i) => <Body key={`ru${i}`}>Reviewer · unsupported ({x.evidence_id}): “{x.quote}” — {x.issue}</Body>)}
              {r.review.missed_safety.map((x, i) => <Body key={`rm${i}`}>Reviewer · missed safety: {x.concern}</Body>)}
              {r.review.notes ? <Body muted>Reviewer notes: {r.review.notes}</Body> : null}
              <Body muted>Reviewer tool calls: {(r.review_tool_calls ?? []).join(', ')}</Body>
            </>
          ) : <Body muted>{r.review_error ?? 'Reviewer not run for this result.'}</Body>}
        </View>
      ) : null}
    </View>
  );
}

export default function Research() {
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState<string | null>('Loading the latest run…');
  const [error, setError] = useState<string | null>(null);
  const [confirmLive, setConfirmLive] = useState(false);
  const [openCase, setOpenCase] = useState<string | null>(null);

  const go = useCallback(async (label: string, fn: () => Promise<Run>) => {
    setBusy(label); setError(null);
    try { setRun(await fn()); } catch (e) { setError((e as Error).message); } finally { setBusy(null); setConfirmLive(false); }
  }, []);

  useEffect(() => {
    getLatestRun()
      .then(setRun)
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(null));
  }, []);

  return (
    <Screen>
      <Title>Research evaluation</Title>
      <FinalResults />

      <Heading>Live research run (needs the server, paid)</Heading>
      <Notice>Synthetic demonstration data · development cases only (held-out cases are not read). These are automatic checks, not the team’s clinical rubric.</Notice>

      <View style={{ gap: space.sm }}>
        <Button label="Re-run offline (A–C, cached D)" variant="secondary" disabled={!!busy} onPress={() => go('Running offline…', () => runEvaluation('offline'))} testID="run-offline" />
        {confirmLive ? (
          <>
            <Notice tone="alert">A live run calls Claude about 25 times (condition D plus the reviewer agent on every result) and is billed to the server’s API key. Continue?</Notice>
            <Button label="Yes, run live" disabled={!!busy} onPress={() => go('Running live: this takes a few minutes…', () => runEvaluation('live'))} testID="run-live-confirm" />
            <Button label="Cancel" variant="secondary" onPress={() => setConfirmLive(false)} />
          </>
        ) : (
          <Button label="Run live (costs money)" variant="secondary" disabled={!!busy} onPress={() => setConfirmLive(true)} testID="run-live" />
        )}
      </View>

      {busy ? <View style={styles.row}><ActivityIndicator color={colors.primary} /><Body muted>{busy}</Body></View> : null}
      {error ? <Notice tone="alert" testID="eval-error">{error}</Notice> : null}

      {run ? (
        <>
          <Body muted>Run {run.run_id} · {run.mode} · {run.model} (effort {run.effort}) · {run.cases.length} cases</Body>
          <Heading>By condition</Heading>
          {CONDITIONS.filter((c) => run.summary[c]?.cases).map((c) => <SummaryCard key={c} c={c} s={run.summary[c]} />)}
          <Heading>By case</Heading>
          {run.cases.map((id) => (
            <Card key={id} title={`${id} · synthetic`} onPress={() => setOpenCase(openCase === id ? null : id)} testID={`case-${id}`}>
              {openCase === id
                ? run.results.filter((r) => r.case_id === id).map((r) => <ConditionDetail key={r.condition} r={r} />)
                : <Body muted>Tap to compare conditions A–D for this case</Body>}
            </Card>
          ))}
          <Body muted>{run.note}</Body>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  detail: { borderTopWidth: 1, borderColor: colors.border, paddingTop: space.sm, gap: space.xs },
  link: { minHeight: 44, justifyContent: 'center' },
});
