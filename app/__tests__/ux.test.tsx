// Sign-up validation, resuming an unfinished assessment, and the timeline's changes and notes.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import AssessmentScreen from '@/app/assessment';
import SignUp, { validate } from '@/app/sign-up';
import Timeline from '@/app/timeline';
import { getDraft, saveDraft } from '@/lib/draft';
import { changesSince, reported } from '@/lib/history';
import { emptyState } from '@/lib/questionnaire';
import { type Assessment, getAssessments } from '@/lib/storage';

afterEach(async () => { await AsyncStorage.clear(); jest.clearAllMocks(); });

describe('sign-up', () => {
  test('name, a well-formed email and one account type are required', () => {
    expect(validate('', '', null)).toEqual({
      name: expect.any(String), email: expect.any(String), role: expect.any(String),
    });
    expect(validate('Ada', 'not-an-email', 'consumer').email).toMatch(/email address/);
    expect(validate('Ada', 'ada@example.com', 'consumer')).toEqual({});
  });

  test('shows each problem under its field and does not continue', async () => {
    await render(<SignUp />);
    await fireEvent.press(screen.getByTestId('sign-up-submit'));
    expect(screen.getByTestId('name-error')).toBeTruthy();
    expect(screen.getByTestId('email-error')).toBeTruthy();
    expect(screen.getByTestId('role-error')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  test('only one account type is selected at a time', async () => {
    await render(<SignUp />);
    await fireEvent.press(screen.getByTestId('role-consumer'));
    await fireEvent.press(screen.getByTestId('role-stylist'));
    expect(screen.getByTestId('role-stylist').props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId('role-consumer').props.accessibilityState.checked).toBe(false);
  });
});

describe('unfinished assessment', () => {
  test('answers are saved as she goes and restored next time, with Start over', async () => {
    await saveDraft({ state: { ...emptyState(), answers: { symptoms: ['Fatigue'] } }, step: 2, accepted: [] });
    await render(<AssessmentScreen check={async () => []} />);
    await waitFor(() => expect(screen.getByTestId('resumed')).toBeTruthy());
    expect(screen.getByTestId('section-symptoms')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('start-over'));
    expect(await getDraft()).not.toBeNull(); // first tap only asks
    await fireEvent.press(screen.getByTestId('start-over'));
    await waitFor(async () => expect(await getDraft()).toBeNull());
    expect(screen.getByTestId('section-about')).toBeTruthy();
  });
});

const make = (id: string, day: string, answers: Assessment['answers']): Assessment =>
  ({ record_id: id, created_at: `2026-${day}T10:00:00Z`, answers, accepted_suggestions: [] });

describe('timeline', () => {
  const older = make('A1', '10-01', { hair_pattern: ['Overall thinning'], symptoms: ['Fatigue', 'None of these'] });
  const newer = make('A2', '11-01', { hair_pattern: ['Overall thinning'], symptoms: ['Feeling cold'] });

  test('reported() lists only what she chose; changesSince() compares with the previous check-in', () => {
    expect(reported(older.answers).symptoms).toEqual(['Fatigue']);
    expect(changesSince(older, newer)).toEqual({ added: ['Feeling cold'], gone: ['Fatigue'] });
  });

  test('shows check-ins newest first with changes, and saves her note', async () => {
    await AsyncStorage.setItem('hairhealth.assessments', JSON.stringify([newer, older]));
    await render(<Timeline />);
    await waitFor(() => expect(screen.getByTestId('changes-A2')).toBeTruthy());
    expect(screen.getByText(/New since last time: Feeling cold/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('note-A2'));
    await fireEvent.changeText(screen.getByTestId('note-input-A2'), 'Stressful month');
    await fireEvent.press(screen.getByTestId('note-save-A2'));
    await waitFor(async () => expect((await getAssessments())[0].note).toBe('Stressful month'));
  });

  test('empty state when there are no check-ins', async () => {
    await render(<Timeline />);
    await waitFor(() => expect(screen.getByTestId('timeline-empty')).toBeTruthy());
  });
});
