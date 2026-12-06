// Consumer assessment (modal). One step per questionnaire section (labs included), then "your own words",
// then results. The completion ring jumps between sections; Finish needs the red-flag questions answered.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { LabsStep } from '@/components/LabsStep';
import { OwnWords } from '@/components/OwnWords';
import { ProgressRing } from '@/components/ProgressRing';
import { QuestionField } from '@/components/QuestionField';
import { SymptomDetails } from '@/components/SymptomDetails';
import { Body, Button, Card, Disclaimer, Heading, Notice, Screen, Title } from '@/components/ui';
import type { Suggestion } from '@/lib/crosscheck';
import { historyEntries, type LabImport, latestEntries, readSampleRecord } from '@/lib/fhir';
import { getLabs } from '@/lib/labs';
import {
  type Answer, type AnswersDoc, applyAnswer, buildAnswersDoc, canFinish, crossCheckText, emptyState, type FollowUp,
  type IntakeState, isShown, LABS_SECTION, questionnaire, questionsIn, RED_FLAG_SECTION, rankableSymptoms,
  ringSegments, triggeredFollowUps,
} from '@/lib/questionnaire';
import { clearDraft, type Draft, getDraft, hasContent, saveDraft } from '@/lib/draft';
import { analyseAnswers, analyseCheckIn, EngineUnavailable, type EngineResponse, SERVER_HELP } from '@/lib/engine';
import { day, reported } from '@/lib/history';
import { addAssessment } from '@/lib/storage';
import { space, type } from '@/lib/theme';

type Props = {
  check?: Parameters<typeof OwnWords>[0]['check'];
  /** Sends the answers to the engine; injectable for tests. */
  analyse?: (doc: AnswersDoc) => Promise<EngineResponse>;
};

function followUpQuestion(f: FollowUp) {
  return { question_id: f.follow_up_id, section: f.section, text: `${f.text} (optional)`, answer_type: f.answer_type,
    options: [], required: false };
}

export default function AssessmentScreen({ check, analyse = analyseAnswers }: Props = {}) {
  const sections = questionnaire.sections;
  const OWN_WORDS = sections.length;
  const RESULTS = sections.length + 1;
  const params = useLocalSearchParams<{ start?: string }>();
  const startAt = Math.max(0, sections.findIndex((s) => s.section === params?.start));
  const [step, setStep] = useState(startAt);
  const [state, setState] = useState<IntakeState>(emptyState);
  const [accepted, setAccepted] = useState<string[]>([]);
  const [doc, setDoc] = useState<AnswersDoc | null>(null);
  const [analysis, setAnalysis] = useState<{ state: 'running' | 'ready' | 'failed'; message?: string }>({ state: 'running' });
  const [showFile, setShowFile] = useState(false);
  const [imported, setImported] = useState<LabImport | null>(null);
  const [resumed, setResumed] = useState<Draft | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const loaded = useRef(false);

  // Continue an unfinished assessment saved on this device.
  useEffect(() => {
    getDraft().then((d) => {
      if (d) {
        setState((s) => ({ ...d.state, labFiles: s.labFiles }));
        setAccepted(d.accepted);
        if (!params?.start) setStep(Math.min(d.step, sections.length));
        setResumed(d);
      }
      loaded.current = true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save after every change, until she finishes.
  useEffect(() => {
    if (loaded.current && step < RESULTS && hasContent(state)) saveDraft({ state, step, accepted });
  }, [state, step, accepted, RESULTS]);

  async function startOver() {
    if (!confirmRestart) return setConfirmRestart(true);
    await clearDraft();
    setState((s) => ({ ...emptyState(), labFiles: s.labFiles }));
    setAccepted([]);
    setStep(0);
    setResumed(null);
    setConfirmRestart(false);
  }

  const update = (patch: (s: IntakeState) => Partial<IntakeState>) => setState((s) => ({ ...s, ...patch(s) }));
  const setAnswer = (id: string, v: Answer | undefined) =>
    update((s) => {
      const answers = { ...s.answers };
      if (v === undefined) delete answers[id];
      else answers[id] = v;
      return { answers };
    });
  const setIn = <K extends 'other' | 'severity' | 'followUps'>(key: K, id: string, v: IntakeState[K][string] | undefined) =>
    update((s) => {
      const next = { ...s[key] } as Record<string, unknown>;
      if (v === undefined || v === '') delete next[id];
      else next[id] = v;
      return { [key]: next } as Partial<IntakeState>;
    });

  // Lab report files live on "My lab results"; reload them whenever she comes back to this screen.
  useFocusEffect(
    useCallback(() => {
      getLabs().then((files) => setState((s) => ({ ...s, labFiles: files.map((f) => f.name) })));
    }, []),
  );

  const segments = ringSegments(state);
  const finishable = canFinish(state);
  const section = sections[step];

  async function submit() {
    if (submitting) return;
    setSubmitting(true);
    const d = buildAnswersDoc(`INTAKE-${Date.now()}`, state);
    await clearDraft();
    await addAssessment({
      record_id: d.record_id, created_at: new Date().toISOString(), answers: d.answers, accepted_suggestions: accepted,
      lab_files: state.labFiles, labs_entered: Object.values(d.labs ?? {}).filter(Boolean).length, doc: d,
    });
    setDoc(d);
    setStep(RESULTS);
    await runAnalysis(d);
  }

  // The answers are already saved; the engine result is added when the server answers (and can be retried).
  async function runAnalysis(d: AnswersDoc) {
    setAnalysis({ state: 'running' });
    try {
      await analyseCheckIn(d.record_id, d, analyse);
      setAnalysis({ state: 'ready' });
    } catch (e) {
      const unreachable = e instanceof EngineUnavailable;
      setAnalysis({ state: 'failed', message: unreachable ? `${(e as Error).message} ${SERVER_HELP}` : (e as Error).message });
    }
  }

  const footer =
    step === RESULTS ? (
      <Button label="Done" onPress={() => router.back()} testID="done" />
    ) : (
      <>
        {step > 0 ? <Button label="Back" variant="secondary" onPress={() => setStep(step - 1)} testID="back" style={{ flex: 1 }} /> : null}
        {step < OWN_WORDS ? (
          <Button label="Next" onPress={() => setStep(step + 1)} testID="next" style={{ flex: 1 }} />
        ) : (
          <Button label={submitting ? 'Saving…' : 'Finish'} onPress={submit} disabled={!finishable || submitting} testID="finish" style={{ flex: 1 }}
            hint={finishable ? undefined : 'Answer the important symptoms questions first'} />
        )}
      </>
    );

  function renderQuestions(sectionId: string) {
    return questionsIn(sectionId)
      .filter((q) => isShown(q, state.answers))
      .map((q) => {
        const follow = triggeredFollowUps(q, state.answers);
        const symptoms = q.severity ? rankableSymptoms(state) : [];
        return (
          <QuestionField key={q.question_id} question={q} value={state.answers[q.question_id]}
            onChange={(v) => setAnswer(q.question_id, v)}
            otherText={state.other[q.question_id]} onOtherChange={(t) => setIn('other', q.question_id, t)}>
            {q.severity ? (
              <SymptomDetails symptoms={symptoms} levels={q.severity} rankTop={q.rank_top ?? 3}
                severity={state.severity} rank={state.rank} otherText={state.other[q.question_id]}
                onSeverity={(s, level) => setIn('severity', s, level)}
                onRank={(rank) => update(() => ({ rank }))} />
            ) : null}
            {follow.map((f) => (
              <View key={f.follow_up_id} style={{ paddingLeft: space.md }} testID={`follow-up-${f.follow_up_id}`}>
                <QuestionField question={followUpQuestion(f)} value={state.followUps[f.follow_up_id]}
                  hint={f.units?.[0] ? `(${f.units[0]})` : undefined}
                  onChange={(v) => setIn('followUps', f.follow_up_id, v)} />
              </View>
            ))}
          </QuestionField>
        );
      });
  }

  return (
    <Screen footer={footer} scrollKey={step}>
      {step < RESULTS ? (
        <ProgressRing segments={segments} current={step < OWN_WORDS ? section.section : undefined}
          onSelect={(id) => setStep(sections.findIndex((s) => s.section === id))} />
      ) : null}

      {resumed && step < RESULTS ? (
        <Notice testID="resumed">
          Welcome back. You&apos;re continuing the assessment you started on {day(resumed.updated_at)}. Your answers are
          saved on this device as you go.
        </Notice>
      ) : null}
      {resumed && step < RESULTS ? (
        <Button label={confirmRestart ? 'Tap again to clear your answers and start over' : 'Start over'}
          variant="secondary" onPress={startOver} testID="start-over" />
      ) : null}

      {step < OWN_WORDS ? (
        <View testID={`section-${section.section}`} style={{ gap: space.md }}>
          <Text style={type.small}>Step {step + 1} of {RESULTS}</Text>
          <Title>{section.title}</Title>
          {step === 0 ? <Disclaimer /> : null}
          {section.section === RED_FLAG_SECTION ? (
            <Notice tone="alert" testID="red-flag-notice">
              Please answer each of these before you finish. If any of them is happening now and you feel unwell,
              contact a health care provider or emergency services. (Draft wording, not reviewed by a clinician.)
            </Notice>
          ) : null}
          {section.section === LABS_SECTION ? (
            <LabsStep labs={questionnaire.labs} note={section.note} entries={state.labs} files={state.labFiles}
              onOpenFiles={() => router.push('/labs')}
              imported={imported}
              onImport={() => {
                const imp = readSampleRecord(questionnaire.labs);
                setImported(imp);
                update((s) => ({ labs: { ...s.labs, ...latestEntries(imp) }, labHistory: historyEntries(imp) }));
              }}
              onChange={(test, entry) =>
                update((s) => {
                  const labs = { ...s.labs };
                  if (entry === undefined) delete labs[test];
                  else labs[test] = entry;
                  return { labs };
                })} />
          ) : (
            renderQuestions(section.section)
          )}
        </View>
      ) : null}

      {step === OWN_WORDS ? (
        <>
          <OwnWords
            answers={buildAnswersDoc('draft', state).answers}
            extraText={crossCheckText('', state)}
            check={check}
            onAccept={(s: Suggestion) => {
              update((st) => ({ answers: applyAnswer(st.answers, s.apply) }));
              setAccepted((x) => [...x, s.concept_id]);
            }}
          />
          {!finishable ? (
            <Notice tone="alert" testID="finish-blocked">
              Please answer the “{sections.find((s) => s.section === RED_FLAG_SECTION)?.title}” questions before you finish.
            </Notice>
          ) : null}
          <Disclaimer />
        </>
      ) : null}

      {step === RESULTS && doc ? (
        <View style={{ gap: space.md }} testID="results">
          <Title>Thank you</Title>
          <Disclaimer />
          <Card title="Your signal profile" testID="analysis">
            <Body>Your answers are saved on this device and appear in “My timeline”.</Body>
            {analysis.state === 'running' ? <Body muted>Preparing your signal profile…</Body> : null}
            {analysis.state === 'ready' ? (
              <Button label="See my signal profile" testID="see-profile"
                onPress={() => { router.back(); router.push('/profile'); }} />
            ) : null}
            {analysis.state === 'failed' ? (
              <>
                <Notice testID="analysis-failed">
                  {analysis.message} Your answers are saved, so you won’t need to answer again.
                </Notice>
                <Button label="Try again" testID="retry-analysis" onPress={() => doc && runAnalysis(doc)} />
                <Button label="See an example profile (not yours)" variant="secondary" testID="see-example"
                  onPress={() => { router.back(); router.push({ pathname: '/profile', params: { example: 'SAN-005' } }); }} />
              </>
            ) : null}
          </Card>
          <Card title="What you reported" testID="reported">
            {(() => {
              const r = reported(doc.answers);
              return (
                <>
                  <Body>Hair changes: {r.hair.length ? r.hair.join(', ') : 'none selected'}{r.duration ? ` (for ${r.duration})` : ''}.</Body>
                  <Body>Other symptoms: {r.symptoms.length ? r.symptoms.join(', ') : 'none selected'}.</Body>
                  {r.lifeStage ? <Body>Periods: {r.lifeStage}.</Body> : null}
                </>
              );
            })()}
            <Button label="See it in my timeline" variant="secondary" testID="to-timeline"
              onPress={() => { router.back(); router.replace('/timeline'); }} />
            <Button label="Choose what to share" variant="secondary" testID="to-sharing"
              onPress={() => { router.back(); router.push('/sharing'); }} />
          </Card>
          <Card title="Your answers">
            <Body>
              {Object.keys(doc.answers).length} questions answered
              {accepted.length ? `, ${accepted.length} added from your own words` : ''}
              {doc.labs ? `, ${Object.values(doc.labs).filter(Boolean).length} lab results` : ''}
              {doc.lab_history ? ` (${doc.lab_history.length} from your health record, earlier ones included)` : ''}.
            </Body>
            {segments.some((s) => !s.complete) ? (
              <Body muted>Skipped: {segments.filter((s) => !s.complete).map((s) => s.title).join(', ')}.</Body>
            ) : null}
            <Button label={showFile ? 'Hide answers file' : 'Show answers file'} variant="secondary"
              onPress={() => setShowFile(!showFile)} testID="toggle-file" />
            {showFile ? (
              <>
                <Heading>Answers file</Heading>
                <Text selectable testID="answers-json" style={[type.small, { fontFamily: 'monospace' }]}>
                  {JSON.stringify(doc, null, 2)}
                </Text>
              </>
            ) : null}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}
