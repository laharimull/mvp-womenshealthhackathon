// Final results on the research screen and the per-patient view: everything loads from committed files with the
// server off (fetch fails), and the numbers match the committed score logs.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { router, useLocalSearchParams } from 'expo-router';

import SignalProfile from '@/app/profile';
import PatientBrief from '@/app/provider/[id]';
import Research from '@/app/research';
import CaseResults from '@/app/results/[id]';
import { SAVED } from '@/lib/engine';
import { RESULTS } from '@/lib/results';

const params = useLocalSearchParams as jest.Mock;
const IDS = ['SAN-001', 'SAN-002', 'SAN-003', 'SAN-004', 'SAN-005'];
const LABEL = 'AI-drafted key, not blind, not clinician-reviewed';
const FINAL = path.join(__dirname, '../../server/evaluation/results/final_c_adjusts_2026-12-06');
const text = (id: string) => [screen.getByTestId(id).props.children].flat(3).join('');

beforeEach(() => {
  // The server is off: every request fails.
  global.fetch = jest.fn(async () => { throw new TypeError('Network request failed'); }) as unknown as typeof fetch;
});
afterEach(async () => {
  params.mockReturnValue({});
  (router.push as jest.Mock).mockClear();
  await AsyncStorage.clear();
});

test('the results file matches the committed score logs (considerations found per condition)', () => {
  for (const split of ['development', 'held_out'] as const) {
    const log = readFileSync(path.join(FINAL, split, '2_considerations.txt'), 'utf8');
    const logged = Object.fromEntries([...log.matchAll(/^Condition ([A-C]): \d+ cases\n\s+considerations found:\s+[\d.]+% \((\d+)\/(\d+)\)/gm)]
      .map((m) => [m[1], [Number(m[2]), Number(m[3])]]));
    expect(Object.keys(logged)).toEqual(['A', 'B', 'C']);
    for (const [c, [found, expected]] of Object.entries(logged)) {
      expect(RESULTS[split].conditions[c as 'A']?.considerations).toMatchObject({ found, expected });
    }
  }
  expect(RESULTS.label).toBe(LABEL);
  expect(Object.keys(RESULTS.held_out.conditions)).toEqual(['A', 'B', 'C']);
  expect(RESULTS.development.conditions.D?.keyword_coded).toBe(true);
  // Held out: no per-case content (the held-out key isn't readable in the app).
  expect(JSON.stringify(RESULTS)).not.toMatch(/EVAL-0/);
});

test('research screen, server off: final results for development A-D and held out A-C, labelled', async () => {
  await render(<Research />);
  await waitFor(() => expect(screen.getByTestId('eval-error')).toBeTruthy()); // the live section can't reach the server
  expect(screen.getByTestId('final-results')).toBeTruthy();
  expect(screen.getByText(new RegExp(LABEL))).toBeTruthy();
  for (const c of ['A', 'B', 'C', 'D']) expect(screen.getByTestId(`result-development-${c}`)).toBeTruthy();
  for (const c of ['A', 'B', 'C']) expect(screen.getByTestId(`result-held_out-${c}`)).toBeTruthy();
  expect(screen.queryByTestId('result-held_out-D')).toBeNull();
  expect(within(screen.getByTestId('result-development-D')).getByText(/· keyword-coded$/)).toBeTruthy();
  expect(text('result-development-C-considerations')).toContain('9/13 (69.2%)');
  expect(text('result-held_out-C-considerations')).toContain('15/22 (68.2%)');
  expect(text('result-held_out-C-urgent')).toContain('7 of 8 raised (scorer: 8/8)*');
  expect(text('result-development-D-wording')).toContain('13');
  expect(screen.getByText(/7 of 8 raised; scorer shows 8\/8 because the frozen mapping credits breathlessness under the fainting rule/)).toBeTruthy();
  expect(screen.getByText(/SAN-001 · synthetic · D's tuning case/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('result-case-SAN-003'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/results/[id]', params: { id: 'SAN-003' } });
});

test('per-patient view: each condition side by side, and a button to her signal profile', async () => {
  params.mockReturnValue({ id: 'SAN-001' });
  await render(<CaseResults />);
  expect(screen.getByTestId('case-results-label')).toBeTruthy();
  expect(screen.getByTestId('case-results-tuning')).toBeTruthy();
  for (const c of ['A', 'B', 'C', 'D']) expect(screen.getByTestId(`case-SAN-001-${c}`)).toBeTruthy();
  const c = RESULTS.development.cases.find((k) => k.case_id === 'SAN-001')!.by_condition.C!;
  expect(c.found.length).toBeGreaterThan(0);
  expect(text('case-SAN-001-C-found')).toBe(c.found.join(', '));
  await fireEvent.press(screen.getByTestId('open-signal-profile'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/provider/[id]', params: { id: 'SAN-001' } });
});

describe('server off: the 5 signal profiles and clinician briefs load from the saved outputs', () => {
  test.each(IDS)('%s', async (id) => {
    const out = SAVED[id].output;
    params.mockReturnValue({ example: id });
    const profile = await render(<SignalProfile />);
    for (const s of out.signals) expect(screen.getByTestId(`signal-${s.rule_id}`)).toBeTruthy();
    await profile.unmount();

    params.mockReturnValue({ id });
    await AsyncStorage.setItem('hairhealth.user', JSON.stringify({ name: 'Dr Test', email: 'dr.test@example.com', role: 'provider' }));
    await render(<PatientBrief />);
    await waitFor(() => expect(screen.getByText(/^Saved engine output/)).toBeTruthy());
    for (const s of out.signals) {
      expect(screen.getByTestId(`signal-${s.rule_id}`)).toBeTruthy();
      // C's confidence changes are in the saved output.
      expect(screen.getByTestId(`confidence-adjustment-${s.rule_id}`)).toBeTruthy();
    }
  });
});
