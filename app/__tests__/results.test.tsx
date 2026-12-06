// Her own results: the app finds the server on the computer running Expo, and a check-in saved while the server
// was unreachable can get its results later, without answering again.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Timeline from '@/app/timeline';
import { serverUrl } from '@/lib/crosscheck';
import { SAVED } from '@/lib/engine';
import { getAssessments } from '@/lib/storage';

const realFetch = global.fetch;
afterEach(async () => { global.fetch = realFetch; await AsyncStorage.clear(); });

test('server address: the setting wins, then the computer running Expo, then localhost', () => {
  expect(serverUrl('http://10.0.0.5:8787/', '192.168.1.20:8081')).toBe('http://10.0.0.5:8787');
  expect(serverUrl(undefined, '192.168.1.20:8081')).toBe('http://192.168.1.20:8787');
  expect(serverUrl(undefined, 'abc-anonymous-8081.exp.direct')).toBe('http://localhost:8787');
  expect(serverUrl(undefined, undefined)).toBe('http://localhost:8787');
});

const pending = {
  record_id: 'INTAKE-9', created_at: '2026-12-05T10:00:00Z', answers: {}, accepted_suggestions: [],
  doc: { record_id: 'INTAKE-9', answers: {} },
};

test('a check-in without results can get them later, and they are saved with it', async () => {
  await AsyncStorage.setItem('hairhealth.assessments', JSON.stringify([pending]));
  const fetchMock = jest.fn(async () => ({ ok: true, json: async () => SAVED['SAN-001'] }));
  global.fetch = fetchMock as unknown as typeof fetch;
  await render(<Timeline />);
  await fireEvent.press(await screen.findByTestId('get-results-INTAKE-9'));
  await waitFor(() => expect(screen.getByTestId('open-INTAKE-9')).toBeTruthy());
  expect(JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).record_id).toBe('INTAKE-9');
  const [saved] = await getAssessments();
  expect(saved.engine?.output.case_id).toBe(SAVED['SAN-001'].output.case_id);
});

test('if the server still cannot be reached, it says how to start it', async () => {
  await AsyncStorage.setItem('hairhealth.assessments', JSON.stringify([pending]));
  global.fetch = jest.fn(async () => { throw new TypeError('Network request failed'); }) as unknown as typeof fetch;
  await render(<Timeline />);
  await fireEvent.press(await screen.findByTestId('get-results-INTAKE-9'));
  await waitFor(() => expect(screen.getByTestId('results-failed-INTAKE-9')).toBeTruthy());
  expect(screen.getByText(/npm start/)).toBeTruthy();
  expect((await getAssessments())[0].engine).toBeUndefined();
});
