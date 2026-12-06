// TL;DR at the top of "My signal profile": built from the engine output with templates, no LLM.
import { render, screen, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';

import SignalProfile from '@/app/profile';
import { checkProviderText } from '@/lib/boundary';
import { type EngineOutput, SAVED } from '@/lib/engine';
import { TLDR_CLOSING, tldr } from '@/lib/tldr';

const IDS = ['SAN-001', 'SAN-002', 'SAN-003', 'SAN-004', 'SAN-005'];
const params = useLocalSearchParams as jest.Mock;
const out = (id: string): EngineOutput => SAVED[id].output;

afterEach(() => params.mockReturnValue({}));

describe('tldr', () => {
  test('SAN-001: safety first, then iron with the engine\'s reason, what would help and where to start', () => {
    expect(tldr(out('SAN-001'))).toEqual([
      'Most important: Ferritin is below common iron-deficiency cut-offs - worth discussing with a clinician soon.',
      'The main area worth discussing with a clinician is your iron (high confidence), based on: ferritin 14.5 ng/mL together with reported heavy periods and fatigue.',
      'Information that would help: no complete blood count in the record.',
      `A good place to start is primary care, and there are ${out('SAN-001').advocacy_questions.length} questions below you can bring.`,
      TLDR_CLOSING,
    ]);
  });

  // Condition C's confidence moves one step with the evidence behind each signal (feat/evidence-adjusts-c).
  test('SAN-005: three areas at the same confidence are named together', () => {
    expect(tldr(out('SAN-005'))[0]).toBe(
      'Three areas may be worth discussing with a clinician, each with moderate confidence: your iron (reported: fatigue (non-specific)), your thyroid (reported: cold intolerance) and midlife changes (age 46 with irregular cycles).');
  });

  test('SAN-003: areas at different confidence are ordered strongest first', () => {
    const areas = tldr(out('SAN-003'))[0];
    expect(areas.startsWith('Two areas may be worth discussing with a clinician: your iron (high confidence;')).toBe(true);
    expect(areas).toContain('a possible trigger for your shedding (moderate confidence;');
  });

  test('every sentence comes from the output: safety messages, missing items and care are copied', () => {
    for (const id of IDS) {
      const text = tldr(out(id)).join(' ');
      for (const f of out(id).safety_flags) expect(text).toContain(f.message.replace(/^SAFETY:\s*/, ''));
      expect(text.endsWith(TLDR_CLOSING)).toBe(true);
    }
  });

  test('never says labs are in range, and passes the wording filter (no diagnosis or treatment wording)', () => {
    for (const id of IDS) {
      const text = tldr(out(id)).join(' ');
      expect(text).not.toMatch(/\b(?:in|within|normal) range\b|\bnormal\b/i);
      expect(checkProviderText(text)).toEqual([]);
    }
  });

  test('a "not assessed" note comes first; no signals and no care are handled', () => {
    const note = "This symptom isn't assessed by this tool. Please talk to a clinician.";
    const empty: EngineOutput = { ...out('SAN-002'), signals: [], safety_flags: [], missing_information: [],
      care_navigation: [], advocacy_questions: [], not_assessed: [note] };
    expect(tldr(empty)).toEqual([
      note,
      'No signals in the current scope (iron, thyroid, midlife transition) were found from the information available.',
      TLDR_CLOSING,
    ]);
  });
});

test('the profile shows the TL;DR above the safety flags', async () => {
  params.mockReturnValue({ example: 'SAN-001' });
  await render(<SignalProfile />);
  await waitFor(() => expect(screen.getByTestId('tldr')).toBeTruthy());
  expect(screen.getByText('In short')).toBeTruthy();
  // One line per sentence, in order; screen readers hear the whole summary at once.
  expect(screen.getByTestId('tldr-text').props.accessibilityLabel).toBe(tldr(out('SAN-001')).join(' '));
  for (const line of tldr(out('SAN-001'))) expect(screen.getByText(line)).toBeTruthy();
  const json = JSON.stringify(screen.toJSON());
  expect(json.indexOf('"tldr"')).toBeLessThan(json.indexOf('"safety-flags"'));
});
