// Survey tests: renders every question from questionnaire.json and produces answers that
// answers_to_record.py accepts (SAN-005 example).
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { fireEvent, render, screen } from '@testing-library/react-native';

import AssessmentScreen from '@/app/assessment';
import type { Suggestion } from '@/lib/crosscheck';
import { buildAnswersDoc, type Duration, questionnaire, type Question } from '@/lib/questionnaire';

const DATA_LAYER = path.resolve(__dirname, '../../data_layer');
const SAN005 = JSON.parse(readFileSync(path.join(DATA_LAYER, 'intake/examples/SAN-005_answers.json'), 'utf8'));
const allIds = questionnaire.questions.map((q) => q.question_id);

async function next() {
  await fireEvent.press(screen.getByTestId('next'));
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

async function readAnswersFile() {
  await fireEvent.press(screen.getByTestId('toggle-file'));
  return JSON.parse(String(screen.getByTestId('answers-json').props.children));
}

describe('questionnaire data', () => {
  test('app copies match data_layer (run `npm run sync-data` if this fails)', () => {
    const copy = (f: string) => readFileSync(path.join(__dirname, '../assets/data', f), 'utf8');
    expect(copy('questionnaire.json')).toBe(readFileSync(path.join(DATA_LAYER, 'intake/questionnaire.json'), 'utf8'));
    for (const id of ['SAN-001', 'SAN-002', 'SAN-003', 'SAN-004', 'SAN-005']) {
      expect(copy(`records/${id}.json`)).toBe(readFileSync(path.join(DATA_LAYER, `records/development/${id}.json`), 'utf8'));
    }
  });

  test('questionnaire has 34 questions in 7 sections, red flags last', () => {
    expect(allIds).toHaveLength(34);
    expect(questionnaire.sections.map((s) => s.section)).toEqual(
      ['about', 'hair', 'symptoms', 'cycle', 'history', 'care', 'red_flags']);
  });
});

describe('survey renders from questionnaire.json', () => {
  test('every question and every option appears, with show_if questions revealed when their condition is met', async () => {
    await render(<AssessmentScreen />);
    const seen = new Set<string>();
    for (const section of questionnaire.sections) {
      expect(screen.getByTestId(`section-${section.section}`)).toBeTruthy();
      expect(screen.getByText(section.title)).toBeTruthy();
      if (section.section === 'cycle') {
        // Hidden until "No" is chosen for period_past_12mo.
        expect(screen.queryByTestId('question-reason_no_regular_period')).toBeNull();
        await fireEvent.press(screen.getByTestId('option-period_past_12mo-No'));
      }
      for (const q of questionnaire.questions.filter((x) => x.section === section.section)) {
        expect(screen.getByTestId(`question-${q.question_id}`)).toBeTruthy();
        expect(screen.getByText(q.text)).toBeTruthy();
        if (q.answer_type === 'number' && q.units) {
          for (const u of q.units) expect(screen.getByTestId(`unit-${q.question_id}-${u}`)).toBeTruthy();
        } else if (q.answer_type === 'yes_no') {
          for (const l of ['Yes', 'No']) expect(screen.getByTestId(`option-${q.question_id}-${l}`)).toBeTruthy();
        } else if (q.answer_type !== 'number') {
          for (const o of q.options) expect(screen.getByTestId(`option-${q.question_id}-${o.label}`)).toBeTruthy();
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
    for (let i = 0; i < questionnaire.sections.length - 1; i++) await next();
    expect(screen.getByTestId('section-red_flags')).toBeTruthy();
    expect(screen.getByTestId('red-flag-notice')).toBeTruthy();
    const rf = questionnaire.questions.filter((q) => q.section === 'red_flags');
    expect(rf).toHaveLength(8);
    for (const q of rf) expect(screen.getByTestId(`question-${q.question_id}`)).toBeTruthy();
  });

  test('disclaimer is shown on the survey, the own-words step and the results', async () => {
    await render(<AssessmentScreen check={async () => []} />);
    expect(screen.getByTestId('disclaimer')).toBeTruthy();
    for (let i = 0; i < questionnaire.sections.length; i++) await next();
    expect(screen.getByTestId('disclaimer')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('finish'));
    expect(screen.getByTestId('results')).toBeTruthy();
    expect(screen.getByTestId('disclaimer')).toBeTruthy();
  });
});

describe('answers file', () => {
  test('answering like SAN-005 produces exactly the SAN-005 example answers', async () => {
    await render(<AssessmentScreen />);
    for (const section of questionnaire.sections) {
      for (const q of questionnaire.questions.filter((x) => x.section === section.section)) {
        if (q.question_id in SAN005.answers) await answer(q, SAN005.answers[q.question_id]);
      }
      await next();
    }
    await fireEvent.press(screen.getByTestId('finish'));
    const doc = await readAnswersFile();
    expect(doc.record_id).toMatch(/^INTAKE-\d+$/);
    expect(doc.answers).toEqual(SAN005.answers);
  });

  test('answers to questions hidden by show_if are dropped', () => {
    const doc = buildAnswersDoc('X', { period_past_12mo: 'Yes', age_at_last_period: 50, hair_own_words: '  ', age: 40 });
    expect(doc).toEqual({ record_id: 'X', answers: { age: 40, period_past_12mo: 'Yes' } });
    expect(buildAnswersDoc('X', { period_past_12mo: 'No', age_at_last_period: 50 }).answers)
      .toEqual({ period_past_12mo: 'No', age_at_last_period: 50 });
  });
});

describe('own words cross-check', () => {
  const suggestions: Suggestion[] = [
    { concept_id: 'SYM_FAINTING', concept_name: 'Fainting', supporting_words: 'nearly fainted', is_red_flag: true,
      confirm_question: 'Have you fainted or nearly fainted recently?',
      apply: { question_id: 'rf_sym_fainting', answer_type: 'yes_no', label: 'Yes' } },
    { concept_id: 'SYM_DRY_SKIN', concept_name: 'Dry skin', supporting_words: 'skin is dry', is_red_flag: false,
      confirm_question: 'You said your skin is dry. Should we add dry skin?',
      apply: { question_id: 'symptoms', answer_type: 'multi_choice', label: 'Dry skin' } },
    { concept_id: 'SYM_FATIGUE', concept_name: 'Fatigue', supporting_words: 'so tired', is_red_flag: false,
      confirm_question: 'Should we add fatigue?',
      apply: { question_id: 'symptoms', answer_type: 'multi_choice', label: 'Fatigue' } },
  ];

  test('red flags are shown first; only suggestions she accepts are added', async () => {
    const check = jest.fn(async () => suggestions);
    await render(<AssessmentScreen check={check} />);
    for (let i = 0; i < questionnaire.sections.length; i++) await next();
    await fireEvent.changeText(screen.getByTestId('transcript-input'), 'I nearly fainted, my skin is dry and I am so tired');
    await fireEvent.press(screen.getByTestId('crosscheck-button'));
    expect(check).toHaveBeenCalledWith('I nearly fainted, my skin is dry and I am so tired', {});

    const cards = screen.getAllByTestId(/^suggestion-/);
    expect(cards[0].props.testID).toBe('suggestion-SYM_FAINTING');
    expect(screen.getByText('Please answer this one first')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('accept-SYM_FAINTING'));
    await fireEvent.press(screen.getByTestId('accept-SYM_DRY_SKIN'));
    await fireEvent.press(screen.getByTestId('reject-SYM_FATIGUE'));
    expect(screen.queryAllByTestId(/^suggestion-/)).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('finish'));
    const doc = await readAnswersFile();
    expect(doc.answers).toEqual({ rf_sym_fainting: 'Yes', symptoms: ['Dry skin'] });
  });

  test('without a speech module (Expo Go, tests) the screen offers typing instead', async () => {
    await render(<AssessmentScreen check={async () => []} />);
    for (let i = 0; i < questionnaire.sections.length; i++) await next();
    expect(screen.queryByTestId('mic-button')).toBeNull();
    expect(screen.getByText(/please type instead/)).toBeTruthy();
  });
});
