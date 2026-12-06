// "Try with a sample record (demo)": reading lab results from a FHIR Bundle (a synthetic sample health record),
// and what goes into the answers file. The server's engine-routes test sends the same answers through the
// real converter and engine.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { fireEvent, render, screen } from '@testing-library/react-native';

import AssessmentScreen from '@/app/assessment';
import { historyEntries, latestEntries, parseLabBundle, readSampleRecord, summaryLines } from '@/lib/fhir';
import { buildAnswersDoc, emptyState, questionnaire } from '@/lib/questionnaire';

const DATA_LAYER = path.resolve(__dirname, '../../data_layer');
const read = (f: string) => JSON.parse(readFileSync(path.join(DATA_LAYER, 'intake/examples', f), 'utf8'));
const SAMPLE = read('demo_health_record_fhir.json');
const EXPECTED = read('demo_health_record_answers.json');
const labs = questionnaire.labs;

/** One Observation, LOINC-coded, with overrides. */
function obs(over: Record<string, unknown> = {}) {
  return {
    resource: {
      resourceType: 'Observation', status: 'final',
      code: { coding: [{ system: 'http://loinc.org', code: '2276-4' }], text: 'Ferritin' },
      effectiveDateTime: '2026-05-01T08:00:00Z',
      valueQuantity: { value: 20, unit: 'ng/mL', code: 'ng/mL' },
      ...over,
    },
  };
}
const parse = (...entry: unknown[]) => parseLabBundle({ resourceType: 'Bundle', entry }, labs);

describe('reading a FHIR lab bundle', () => {
  test('the app copy of the sample record matches data_layer (run `npm run sync-data` if this fails)', () => {
    const copy = readFileSync(path.join(__dirname, '../assets/data/demo_health_record_fhir.json'), 'utf8');
    expect(JSON.parse(copy)).toEqual(SAMPLE);
  });

  test('the sample record gives exactly the labs and history the server test expects', () => {
    const imp = readSampleRecord(labs);
    const doc = buildAnswersDoc('X', { ...emptyState(), labs: latestEntries(imp), labHistory: historyEntries(imp) });
    expect({ labs: doc.labs, lab_history: doc.lab_history }).toEqual(EXPECTED);
    expect(imp.skipped).toEqual([{ name: 'Hemoglobin', date: '2026-02-12', reason: 'not a test this tool reads' }]);
    expect(summaryLines(imp)).toEqual([
      'Ferritin: 3 results, latest 18 ng/mL on 2026-11-03',
      'TSH: 2 results, latest 2.2 mIU/L on 2026-11-03',
      'Free T4: 1 result, latest 1.2 ng/dL on 2026-11-03',
    ]);
  });

  test('only final, dated, plain-number results with a known LOINC code are used', () => {
    const imp = parse(
      obs({ status: 'preliminary' }),
      obs({ status: 'entered-in-error' }),
      obs({ effectiveDateTime: undefined }),
      obs({ valueQuantity: { value: 5, comparator: '<', unit: 'ng/mL' } }),
      obs({ valueQuantity: undefined, valueString: 'low' }),
      obs({ code: { coding: [{ system: 'urn:local', code: 'FERR' }], text: 'Ferritin (local code)' } }),
      obs(),
      obs(), // the same result twice is kept once
    );
    expect(imp.results).toEqual([{ test: 'Ferritin', value: 20, unit: 'ng/mL', unit_reported: 'ng/mL', date: '2026-05-01' }]);
    expect(imp.skipped.map((s) => s.reason)).toEqual([
      'result is preliminary, not final', 'result is entered-in-error, not final', 'no test date',
      'reported as < 5, not a plain number', 'no number in the result', 'not a test this tool reads',
    ]);
  });

  test('UCUM units map to the questionnaire; anything else is "Not sure", so it is never interpreted', () => {
    const tsh = (unit: string, code: string) =>
      obs({ code: { coding: [{ system: 'http://loinc.org', code: '3016-3' }] }, valueQuantity: { value: 2, unit, code } });
    const units = parse(tsh('m[IU]/L', 'm[IU]/L'), obs({ effectiveDateTime: '2026-06-01', valueQuantity: { value: 3, unit: 'µIU/mL' }, code: { coding: [{ system: 'http://loinc.org', code: '11580-8' }] } }),
      obs({ valueQuantity: { value: 45, unit: 'pmol/L' } })).results.map((r) => [r.test, r.unit]);
    expect(units).toEqual([['Ferritin', 'Not sure'], ['TSH', 'mIU/L'], ['TSH', 'uIU/mL']]);
  });

  test('a bundle without entries, or something that is not a bundle, gives nothing', () => {
    expect(parseLabBundle({}, labs)).toEqual({ results: [], skipped: [] });
    expect(parseLabBundle(null, labs)).toEqual({ results: [], skipped: [] });
  });
});

describe('Try with a sample record (demo) in the assessment', () => {
  test('fills in her latest results, lists what was skipped, and sends the history', async () => {
    await render(<AssessmentScreen />);
    await fireEvent.press(screen.getByTestId('ring-segment-labs'));
    // MyChart sign-in isn't built yet: the button says so and does nothing.
    expect(screen.getByTestId('connect-mychart').props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('Connect with MyChart (coming soon)')).toBeTruthy();
    expect(screen.getByText(/sample health record\. Its results are made up, not yours/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('import-labs'));

    expect(screen.getByTestId('lab-import-summary')).toBeTruthy();
    expect(screen.getByText(/Found 6 results in the sample record \(synthetic\)/)).toBeTruthy();
    expect(screen.getByText(/Ferritin: 3 results, latest 18 ng\/mL on 2026-11-03/)).toBeTruthy();
    expect(screen.getByText(/Not used: Hemoglobin \(2026-02-12\), not a test this tool reads/)).toBeTruthy();
    expect(screen.getByTestId('lab-value-Ferritin').props.value).toBe('18');
    expect(screen.getByTestId('lab-imported-Ferritin')).toBeTruthy();
    expect(screen.queryByTestId('lab-imported-TPO antibodies')).toBeNull();

    // Editing a value makes it her own; declining a test drops its history.
    await fireEvent.changeText(screen.getByTestId('lab-value-TSH'), '2.3');
    expect(screen.queryByTestId('lab-imported-TSH')).toBeNull();
    await fireEvent.press(screen.getByTestId('lab-none-Free T4'));

    await fireEvent.press(screen.getByTestId('ring-segment-red_flags'));
    for (const q of questionnaire.questions.filter((x) => x.section === 'red_flags')) {
      await fireEvent.press(screen.getByTestId(`option-${q.question_id}-No`));
    }
    await fireEvent.press(screen.getByTestId('next'));
    await fireEvent.press(screen.getByTestId('finish'));
    await fireEvent.press(screen.getByTestId('toggle-file'));
    const doc = JSON.parse(String(screen.getByTestId('answers-json').props.children));
    expect(doc.labs).toEqual({
      Ferritin: EXPECTED.labs.Ferritin,
      TSH: { value: 2.3, unit: 'mIU/L', date: '2026-11-03' },
      'Free T4': null,
    });
    expect(doc.lab_history).toEqual(EXPECTED.lab_history.filter((h: { test: string }) => h.test !== 'Free T4'));
  });
});
