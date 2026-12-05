// Consumer assessment (modal). One step per questionnaire section, then "your own words", then results.
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { OwnWords } from '@/components/OwnWords';
import { QuestionField } from '@/components/QuestionField';
import { Body, Button, Card, Disclaimer, Heading, Notice, Screen, Title } from '@/components/ui';
import type { Suggestion } from '@/lib/crosscheck';
import {
  type Answer, type Answers, applyAnswer, buildAnswersDoc, isShown, questionnaire, questionsIn, RED_FLAG_SECTION,
} from '@/lib/questionnaire';
import { addAssessment } from '@/lib/storage';
import { colors, space, type } from '@/lib/theme';

type Props = { check?: Parameters<typeof OwnWords>[0]['check'] };

export default function AssessmentScreen({ check }: Props = {}) {
  const sections = questionnaire.sections;
  const OWN_WORDS = sections.length;
  const RESULTS = sections.length + 1;
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [accepted, setAccepted] = useState<string[]>([]);
  const [doc, setDoc] = useState<ReturnType<typeof buildAnswersDoc> | null>(null);
  const [showFile, setShowFile] = useState(false);

  const setAnswer = (id: string, v: Answer | undefined) =>
    setAnswers((a) => {
      const next = { ...a };
      if (v === undefined) delete next[id];
      else next[id] = v;
      return next;
    });

  const total = RESULTS;
  const progress = Math.min(step, total) / total;

  async function submit() {
    const d = buildAnswersDoc(`INTAKE-${Date.now()}`, answers);
    await addAssessment({ record_id: d.record_id, created_at: new Date().toISOString(), answers: d.answers, accepted_suggestions: accepted });
    setDoc(d);
    setStep(RESULTS);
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
          <Button label="Finish" onPress={submit} testID="finish" style={{ flex: 1 }} />
        )}
      </>
    );

  return (
    <Screen footer={footer}>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: step }}
        style={{ height: 8, backgroundColor: colors.border, borderRadius: 4 }}>
        <View style={{ width: `${progress * 100}%`, height: 8, backgroundColor: colors.primary, borderRadius: 4 }} />
      </View>
      {step < RESULTS ? <Text style={type.small}>Step {step + 1} of {total}</Text> : null}

      {step < OWN_WORDS ? (
        <View testID={`section-${sections[step].section}`} style={{ gap: space.md }}>
          <Title>{sections[step].title}</Title>
          {step === 0 ? <Disclaimer /> : null}
          {sections[step].section === RED_FLAG_SECTION ? (
            <Notice tone="alert" testID="red-flag-notice">
              Please answer each of these. If any of them is happening now and you feel unwell, contact a health care
              provider or emergency services. (Draft wording, to be confirmed by clinicians.)
            </Notice>
          ) : null}
          {questionsIn(sections[step].section)
            .filter((q) => isShown(q, answers))
            .map((q) => (
              <QuestionField key={q.question_id} question={q} value={answers[q.question_id]}
                onChange={(v) => setAnswer(q.question_id, v)} />
            ))}
        </View>
      ) : null}

      {step === OWN_WORDS ? (
        <>
          <OwnWords
            answers={buildAnswersDoc('draft', answers).answers}
            check={check}
            onAccept={(s: Suggestion) => {
              setAnswers((a) => applyAnswer(a, s.apply));
              setAccepted((x) => [...x, s.concept_id]);
            }}
          />
          <Disclaimer />
        </>
      ) : null}

      {step === RESULTS && doc ? (
        <View style={{ gap: space.md }} testID="results">
          <Title>Thank you</Title>
          <Disclaimer />
          <Card title="What happens next">
            <Body>Your answers are saved on this device and appear in “My timeline”.</Body>
            <Body muted>Your signal profile will appear once the analysis engine is connected.</Body>
          </Card>
          <Card title="Your answers">
            <Body>{Object.keys(doc.answers).length} questions answered{accepted.length ? `, ${accepted.length} added from your own words` : ''}.</Body>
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
