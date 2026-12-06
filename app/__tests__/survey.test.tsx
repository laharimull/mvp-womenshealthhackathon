// Survey tests: renders every question from questionnaire.json, the completion ring, labs, and answers that
// answers_to_record.py accepts (SAN-005 example).
import { readFileSync } from 'node:fs';
import path from 'node:path';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import AssessmentScreen from '@/app/assessment';
import { choiceLabels } from '@/components/QuestionField';
import type { Suggestion } from '@/lib/crosscheck';
import {
  type Answers, buildAnswersDoc, canFinish, crossCheckText, currentAnswers, type Duration, emptyState, type IntakeState, isShown,
  questionnaire, type Question, ringProgress, ringSegments,
} from '@/lib/questionnaire';

const DATA_LAYER = path.resolve(__dirname, '../../data_layer');
const SAN005 = JSON.parse(readFileSync(path.join(DATA_LAYER, 'intake/examples/SAN-005_answers.json'), 'utf8'));
const allIds = questionnaire.questions.map((q) => q.question_id);
const sectionIds = questionnaire.sections.map((s) => s.section);
const RING = ['hair', 'symptoms', 'cycle', 'history', 'care', 'labs', 'red_flags'];

async function next() {
  await fireEvent.press(screen.getByTestId('next'));
}

async function goToOwnWords() {
  for (let i = 0; i < questionnaire.sections.length; i++) await next();
}

async function answerRedFlagsNo() {
  for (const q of questionnaire.questions.filter((x) => x.section === 'red_flags')) {
    await fireEvent.press(screen.getByTestId(`option-${q.question_id}-No`));
  }
}

/** Answers one question through the UI, the way a person would. */
async function answer(q: Question, value: unknown) {
  const id = q.question_id;
  switch (q.answer_type) {
    case 'single_choice':
    case 'yes_no':
      await fireEvent.press(screen.getByTestId(`option-${id}-${value}`));
      break;
    case 'multi_choice':
      for (const label of value as string[]) await fireEvent.press(screen.getByTestId(`option-${id}-${label}`));
      break;
    case 'number':
      if (q.units?.length) {
        const d = value as Duration;
        await fireEvent.press(screen.getByTestId(`unit-${id}-${d.unit}`));
        await fireEvent.changeText(screen.getByTestId(`input-${id}`), String(d.value));
      } else await fireEvent.changeText(screen.getByTestId(`input-${id}`), String(value));
      break;
    case 'free_text':
      await fireEvent.changeText(screen.getByTestId(`input-${id}`), String(value));
      break;
  }
}

async function enterLab(test: string, value: number, unit: string, date = '') {
  await fireEvent.changeText(screen.getByTestId(`lab-value-${test}`), String(value));
  await fireEvent.press(screen.getByTestId(`lab-unit-${test}-${unit}`));
  if (date) await fireEvent.changeText(screen.getByTestId(`lab-date-${test}`), date);
}

async function readAnswersFile() {
  await fireEvent.press(screen.getByTestId('toggle-file'));
  return JSON.parse(String(screen.getByTestId('answers-json').props.children));
}

/** A state that answers every required question (first option, "No", a number) and declines every lab. */
function fullState(): IntakeState {
  const answers: Answers = {};
  for (const q of questionnaire.questions) {
    if (!q.required) continue;
    if (q.answer_type === 'single_choice') answers[q.question_id] = q.options[0].label;
    if (q.answer_type === 'multi_choice') answers[q.question_id] = [q.options[0].label];
    if (q.answer_type === 'yes_no') answers[q.question_id] = 'No';
    if (q.answer_type === 'number') answers[q.question_id] = q.units ? { value: 4, unit: 'months' } : 40;
  }
  const labs = Object.fromEntries(questionnaire.labs.map((l) => [l.test, null]));
  return { ...emptyState(), answers, labs };
}

describe('questionnaire data', () => {
  test('app copies match data_layer (run `npm run sync-data` if this fails)', () => {
    const copy = (f: string) => readFileSync(path.join(__dirname, '../assets/data', f), 'utf8');
    expect(copy('questionnaire.json')).toBe(readFileSync(path.join(DATA_LAYER, 'intake/questionnaire.json'), 'utf8'));
    expect(copy('SAN-005_answers.json')).toBe(readFileSync(path.join(DATA_LAYER, 'intake/examples/SAN-005_answers.json'), 'utf8'));
    for (const id of ['SAN-001', 'SAN-002', 'SAN-003', 'SAN-004', 'SAN-005']) {
      expect(copy(`records/${id}.json`)).toBe(readFileSync(path.join(DATA_LAYER, `records/development/${id}.json`), 'utf8'));
    }
  });

  test('questionnaire v0.2: 31 questions (each asked once), 8 sections, labs before red flags', () => {
    expect(allIds).toHaveLength(31);
    expect(allIds).not.toContain('hysterectomy_history');
    expect(allIds).not.toContain('hormone_therapy');
    expect(sectionIds).toEqual(['about', 'hair', 'symptoms', 'cycle', 'history', 'care', 'labs', 'red_flags']);
    expect(questionnaire.labs.map((l) => l.test)).toEqual(['TSH', 'Free T4', 'TPO antibodies', 'Tg antibodies', 'Ferritin']);
  });
});

describe('survey renders from questionnaire.json', () => {
  test('every question, option, "Other" and "None" answer appears; show_if questions appear when triggered', async () => {
    await render(<AssessmentScreen />);
    const seen = new Set<string>();
    for (const section of questionnaire.sections) {
      expect(screen.getByTestId(`section-${section.section}`)).toBeTruthy();
      expect(screen.getAllByText(section.title).length).toBeGreaterThan(0); // page title (and ring label)
      if (section.section === 'cycle') {
        expect(screen.queryByTestId('question-reason_no_regular_period')).toBeNull();
        await fireEvent.press(screen.getByTestId('option-period_past_12mo-No'));
      }
      if (section.section === 'labs') {
        for (const lab of questionnaire.labs) {
          expect(screen.getByTestId(`lab-${lab.test}`)).toBeTruthy();
          for (const u of lab.units) expect(screen.getByTestId(`lab-unit-${lab.test}-${u}`)).toBeTruthy();
        }
        expect(screen.getByText(section.note!)).toBeTruthy();
      }
      for (const q of questionnaire.questions.filter((x) => x.section === section.section)) {
        expect(screen.getByTestId(`question-${q.question_id}`)).toBeTruthy();
        expect(screen.getByText(q.text)).toBeTruthy();
        if (q.answer_type === 'number' && q.units) {
          for (const u of q.units) expect(screen.getByTestId(`unit-${q.question_id}-${u}`)).toBeTruthy();
        } else if (q.answer_type === 'yes_no') {
          for (const l of ['Yes', 'No']) expect(screen.getByTestId(`option-${q.question_id}-${l}`)).toBeTruthy();
        } else if (q.answer_type !== 'number') {
          for (const l of choiceLabels(q)) expect(screen.getByTestId(`option-${q.question_id}-${l}`)).toBeTruthy();
        }
        if (q.answer_type === 'single_choice' || q.answer_type === 'multi_choice') {
          expect(!!q.allow_other).toBe(q.section !== 'cycle'); // cycle keeps the NHANES answer set
        }
        seen.add(q.question_id);
      }
      await next();
    }
    expect([...seen].sort()).toEqual([...allIds].sort());
    expect(screen.getByTestId('own-words')).toBeTruthy();
  });

  test('the red-flag section is always shown, with all 8 questions and no answers given', async () => {
    await render(<AssessmentScreen />);
    await fireEvent.press(screen.getByTestId('ring-segment-red_flags'));
    expect(screen.getByTestId('section-red_flags')).toBeTruthy();
    expect(screen.getByTestId('red-flag-notice')).toBeTruthy();
    const rf = questionnaire.questions.filter((q) => q.section === 'red_flags');
    expect(rf).toHaveLength(8);
    for (const q of rf) expect(screen.getByTestId(`question-${q.question_id}`)).toBeTruthy();
  });

  test('follow-ups appear only when their trigger is chosen', async () => {
    await render(<AssessmentScreen />);
    await fireEvent.press(screen.getByTestId('ring-segment-symptoms'));
    expect(screen.queryByTestId('follow-up-fu_period_days')).toBeNull();
    await fireEvent.press(screen.getByTestId('option-symptoms-Heavy periods'));
    expect(screen.getByTestId('follow-up-fu_period_days')).toBeTruthy();
    expect(screen.getByText(/About how many days does your period last\? \(optional\)/)).toBeTruthy();
    expect(screen.queryByTestId('follow-up-fu_fatigue_daily')).toBeNull();
    await fireEvent.press(screen.getByTestId('option-symptoms-Heavy periods'));
    expect(screen.queryByTestId('follow-up-fu_period_days')).toBeNull();
  });
});

describe('completion ring', () => {
  test('one segment per section except "About you", starting empty', () => {
    expect(ringSegments(emptyState()).map((s) => s.section)).toEqual(RING);
    expect(ringProgress(emptyState())).toBe(0);
  });

  test('reaches 100% only when every section is answered', () => {
    const full = fullState();
    expect(ringSegments(full).every((s) => s.complete)).toBe(true);
    expect(ringProgress(full)).toBe(1);
    for (const section of RING) {
      const skipped: IntakeState = { ...full, answers: { ...full.answers }, labs: { ...full.labs } };
      if (section === 'labs') delete skipped.labs.Ferritin;
      else for (const q of questionnaire.questions.filter((x) => x.section === section)) delete skipped.answers[q.question_id];
      const segs = ringSegments(skipped);
      expect(segs.filter((s) => !s.complete).map((s) => s.section)).toEqual([section]);
      expect(ringProgress(skipped)).toBeLessThan(1);
    }
  });

  test('"Other" needs its text, show_if questions count only when shown, half-filled labs do not count', () => {
    const full = fullState();
    expect(ringSegments({ ...full, answers: { ...full.answers, referral: 'Other' } }).find((s) => s.section === 'care')!.complete).toBe(false);
    expect(ringSegments({ ...full, answers: { ...full.answers, referral: 'Other' }, other: { referral: 'waiting' } })
      .find((s) => s.section === 'care')!.complete).toBe(true);
    const answers: Answers = { ...full.answers, life_stage: 'My periods have become irregular', period_past_12mo: 'No' };
    delete answers.reason_no_regular_period;
    delete answers.age_at_last_period;
    const periodNo = { ...full, answers };
    expect(ringSegments(periodNo).find((s) => s.section === 'cycle')!.complete).toBe(false);
    const half = { ...full, labs: { ...full.labs, TSH: { value: '2', unit: '', date: '' } } };
    expect(ringSegments(half).find((s) => s.section === 'labs')!.complete).toBe(false);
  });

  test('tapping a segment jumps to its section; Finish is disabled until red flags are answered', async () => {
    await render(<AssessmentScreen check={async () => []} />);
    expect(screen.getByText('0%')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ring-segment-care'));
    expect(screen.getByTestId('section-care')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ring-segment-hair'));
    expect(screen.getByTestId('section-hair')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ring-segment-red_flags'));
    await next();
    expect(screen.getByTestId('finish').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId('finish-blocked')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('ring-segment-red_flags'));
    await answerRedFlagsNo();
    expect(screen.getByText(`${Math.round(100 / RING.length)}%`)).toBeTruthy();
    await next();
    expect(screen.getByTestId('finish').props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(screen.getByTestId('finish'));
    expect(screen.getByTestId('results')).toBeTruthy();
    expect(screen.getByText(/Skipped: Your hair/)).toBeTruthy();
    expect(canFinish(emptyState())).toBe(false);
  });
});

describe('answers file', () => {
  test('answering like SAN-005, labs included, produces exactly the SAN-005 example', async () => {
    await render(<AssessmentScreen />);
    for (const section of questionnaire.sections) {
      for (const q of questionnaire.questions.filter((x) => x.section === section.section)) {
        if (q.question_id in SAN005.answers) await answer(q, SAN005.answers[q.question_id]);
      }
      if (section.section === 'labs') {
        for (const [test, e] of Object.entries(SAN005.labs) as [string, { value: number; unit: string }][]) {
          await enterLab(test, e.value, e.unit);
        }
      }
      await next();
    }
    await fireEvent.press(screen.getByTestId('finish'));
    const doc = await readAnswersFile();
    expect(doc.record_id).toMatch(/^INTAKE-\d+$/);
    expect({ ...doc, record_id: SAN005.record_id }).toEqual(SAN005);
  });

  test('severity, ranking, "Other", follow-ups, labs and saved lab file names go into the answers file', async () => {
    // A file saved earlier on "My lab results" (the shared lab-file screen).
    await AsyncStorage.setItem('hairhealth.labs', JSON.stringify([
      { id: 'lab-1', kind: 'pdf', name: 'my-labs.pdf', uri: 'file:///labs/lab-1.pdf', added_at: '2026-12-01T00:00:00Z' },
    ]));
    await render(<AssessmentScreen />);
    await fireEvent.press(screen.getByTestId('ring-segment-symptoms'));
    for (const l of ['Fatigue', 'Heavy periods', 'Dry skin', 'Other']) await fireEvent.press(screen.getByTestId(`option-symptoms-${l}`));
    await fireEvent.changeText(screen.getByTestId('other-symptoms'), 'brittle nails');
    await fireEvent.press(screen.getByTestId('severity-Fatigue-Severe'));
    await fireEvent.press(screen.getByTestId('severity-Other-Mild'));
    for (const l of ['Other', 'Fatigue', 'Dry skin', 'Heavy periods']) await fireEvent.press(screen.getByTestId(`rank-${l}`));
    await fireEvent.press(screen.getByTestId('rank-Fatigue')); // remove: Dry skin moves up
    await fireEvent.press(screen.getByTestId('rank-Heavy periods'));
    await fireEvent.changeText(screen.getByTestId('input-fu_period_days'), '7');

    await fireEvent.press(screen.getByTestId('ring-segment-labs'));
    expect(screen.getByText('Saved lab files: my-labs.pdf')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('open-lab-files'));
    expect(router.push).toHaveBeenCalledWith('/labs');
    await enterLab('Ferritin', 12, 'Not sure', '2026-11-02');
    await fireEvent.press(screen.getByTestId('lab-none-TSH'));
    await fireEvent.changeText(screen.getByTestId('lab-value-Free T4'), '1.1'); // no unit: left out

    await fireEvent.press(screen.getByTestId('ring-segment-red_flags'));
    await answerRedFlagsNo();
    await next();
    await fireEvent.press(screen.getByTestId('finish'));
    const doc = await readAnswersFile();
    expect(doc.answers.symptoms).toEqual(['Fatigue', 'Heavy periods', 'Dry skin', 'Other']);
    expect(doc.other).toEqual({ symptoms: 'brittle nails' });
    expect(doc.severity).toEqual({ Fatigue: 'Severe', Other: 'Mild' });
    expect(doc.rank).toEqual(['Other', 'Dry skin', 'Heavy periods']);
    expect(doc.follow_ups).toEqual({ fu_period_days: 7 });
    expect(doc.labs).toEqual({ TSH: null, Ferritin: { value: 12, unit: 'Not sure', date: '2026-11-02' } });
    expect(doc.lab_files).toEqual(['my-labs.pdf']);
    await AsyncStorage.clear();
  });

  test('"None of these" clears other answers and vice versa', async () => {
    await render(<AssessmentScreen />);
    await fireEvent.press(screen.getByTestId('ring-segment-history'));
    await fireEvent.press(screen.getByTestId('option-diet-Vegan'));
    await fireEvent.press(screen.getByTestId('option-diet-None of these'));
    expect(screen.getByTestId('option-diet-Vegan').props.accessibilityState.checked).toBe(false);
    await fireEvent.press(screen.getByTestId('option-diet-Vegetarian'));
    expect(screen.getByTestId('option-diet-None of these').props.accessibilityState.checked).toBe(false);
  });

  test('hidden answers, "Other" without text and untriggered follow-ups are dropped', () => {
    const doc = buildAnswersDoc('X', {
      ...emptyState(),
      answers: { period_past_12mo: 'Yes', age_at_last_period: 50, hair_own_words: '  ', age: 40, referral: 'Other',
        diet: ['Vegan', 'Other'] },
      followUps: { fu_period_days: 7 },
      severity: { Fatigue: 'Mild' },
    });
    expect(doc).toEqual({ record_id: 'X', answers: { age: 40, period_past_12mo: 'Yes', diet: ['Vegan'] } });
    const visible = questionnaire.questions.filter((q) => isShown(q, { period_past_12mo: 'No' })).map((q) => q.question_id);
    expect(visible).toContain('age_at_last_period');
  });

  test('questions adapt to her periods, never to her age alone', () => {
    const shown = (answers: Answers) => questionnaire.questions.filter((q) => isShown(q, answers)).map((q) => q.question_id);
    const periods = shown({ age: 28, life_stage: 'I have periods' });
    for (const id of ['period_past_12mo', 'reason_no_regular_period', 'age_at_last_period', 'rf_sym_postmeno_bleeding']) {
      expect(periods).not.toContain(id);
    }
    // A hidden answer from before she changed her mind is not sent, and her periods answer settles the past year.
    const doc = buildAnswersDoc('X', { ...emptyState(), answers: { life_stage: 'I have periods', period_past_12mo: 'No', age_at_last_period: 30 } });
    expect(doc.answers).toEqual({ life_stage: 'I have periods' });
    // Periods stopped at 34: every menopause question stays (periods stopping before 40 is a safety flag).
    const stopped = shown({ age: 34, life_stage: 'My periods have stopped (menopause)', period_past_12mo: 'No' });
    for (const id of ['period_past_12mo', 'reason_no_regular_period', 'age_at_last_period', 'rf_sym_postmeno_bleeding']) {
      expect(stopped).toContain(id);
    }
    expect(shown({ life_stage: 'I have had a hysterectomy' })).not.toContain('hysterectomy');
    // The finish button only needs the red flags she can see.
    const reds = questionnaire.questions.filter((q) => q.section === 'red_flags' && q.question_id !== 'rf_sym_postmeno_bleeding');
    const state = { ...emptyState(), answers: { life_stage: 'I have periods', ...Object.fromEntries(reds.map((q) => [q.question_id, 'No'])) } };
    expect(canFinish(state)).toBe(true);
    // A check-in saved by an older app version: removed and now-hidden questions are dropped before analysis.
    expect(currentAnswers({ life_stage: 'I have periods', period_past_12mo: 'Yes', hormone_therapy: 'No', age: 30 }))
      .toEqual({ age: 30, life_stage: 'I have periods' });
  });
});

describe('own words cross-check', () => {
  const suggestions: Suggestion[] = [
    { concept_id: 'SYM_FAINTING', concept_name: 'Fainting', supporting_words: 'passed out', is_red_flag: true,
      confirm_question: 'Have you fainted or nearly fainted recently?', source: 'keyword match',
      apply: { question_id: 'rf_sym_fainting', answer_type: 'yes_no', label: 'Yes' } },
    { concept_id: 'SYM_DRY_SKIN', concept_name: 'Dry skin', supporting_words: 'skin is dry', is_red_flag: false,
      confirm_question: 'You said "skin is dry". Should we add "Dry skin" to your answers?', source: 'keyword match',
      apply: { question_id: 'symptoms', answer_type: 'multi_choice', label: 'Dry skin' } },
    { concept_id: 'SYM_FATIGUE', concept_name: 'Fatigue', supporting_words: 'so tired', is_red_flag: false,
      confirm_question: 'Should we add fatigue?', source: 'claude',
      apply: { question_id: 'symptoms', answer_type: 'multi_choice', label: 'Fatigue' } },
  ];

  test('red flags first, keyword matches labelled, only accepted suggestions added, "Other" text checked too', async () => {
    const check = jest.fn(async () => suggestions);
    await render(<AssessmentScreen check={check} />);
    await fireEvent.press(screen.getByTestId('ring-segment-symptoms'));
    await fireEvent.press(screen.getByTestId('option-symptoms-No other symptoms reported'));
    await fireEvent.press(screen.getByTestId('ring-segment-care'));
    await fireEvent.press(screen.getByTestId('option-referral-Other'));
    await fireEvent.changeText(screen.getByTestId('other-referral'), 'my skin is dry');
    await fireEvent.press(screen.getByTestId('ring-segment-red_flags'));
    await answerRedFlagsNo();
    await next();
    await fireEvent.changeText(screen.getByTestId('transcript-input'), 'I passed out and I am so tired');
    await fireEvent.press(screen.getByTestId('crosscheck-button'));
    expect(check).toHaveBeenCalledWith('I passed out and I am so tired\nmy skin is dry', expect.any(Object));

    const cards = screen.getAllByTestId(/^suggestion-/);
    expect(cards[0].props.testID).toBe('suggestion-SYM_FAINTING');
    expect(screen.getByText('Please answer this one first')).toBeTruthy();
    expect(screen.getByTestId('source-SYM_FAINTING')).toBeTruthy();
    expect(screen.getByTestId('source-SYM_DRY_SKIN')).toBeTruthy();
    expect(screen.queryByTestId('source-SYM_FATIGUE')).toBeNull();

    await fireEvent.press(screen.getByTestId('accept-SYM_FAINTING'));
    await fireEvent.press(screen.getByTestId('accept-SYM_DRY_SKIN'));
    await fireEvent.press(screen.getByTestId('reject-SYM_FATIGUE'));
    await fireEvent.press(screen.getByTestId('finish'));
    const doc = await readAnswersFile();
    expect(doc.answers.rf_sym_fainting).toBe('Yes');
    expect(doc.answers.symptoms).toEqual(['Dry skin']); // accepting cleared "No other symptoms reported"
    expect(doc.other).toEqual({ referral: 'my skin is dry' }); // the text itself stays as written
  });

  test('crossCheckText includes only "Other" answers that are chosen', () => {
    const state = { ...emptyState(), answers: { referral: 'No' }, other: { referral: 'stale text' } };
    expect(crossCheckText('hello', state)).toBe('hello');
  });

  test('without a speech module (Expo Go, tests) the screen offers typing instead', async () => {
    await render(<AssessmentScreen check={async () => []} />);
    await goToOwnWords();
    expect(screen.queryByTestId('mic-button')).toBeNull();
    expect(screen.getByText(/please type instead/)).toBeTruthy();
  });
});
