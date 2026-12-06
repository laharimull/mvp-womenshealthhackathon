// Research evaluation screen: loads the latest run and requires a second tap before a paid live run.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Research from '@/app/research';

const summary = (over: object = {}) => ({
  cases: 1, signals: 1, safety_flags: 0, missing_information: 0, boundary_violations: 0, citations_verified: 0,
  citations_rejected: 0, uncertainty_explicit_pct: 100, reference_safety_flags: 1, missed_safety: 0,
  reviewer_pass: 1, reviewer_concerns: 0, reviewer_issues: 0, ...over,
});
const output = { signals: [], safety_flags: [], missing_information: [], rejected_citations: [], boundary_violations: [], validation_messages: [], narrative: '', trace: [] };
const RUN = {
  run_id: 'r1', created_at: '', mode: 'offline', model: 'claude-opus-5-5', effort: 'medium', note: 'note', cases: ['SAN-001'],
  results: ['A', 'B', 'C', 'D'].map((condition) => ({ case_id: 'SAN-001', condition, output, metrics: {} })),
  summary: { A: summary({ missed_safety: 1 }), B: summary(), C: summary(), D: summary({ boundary_violations: 2 }) },
};

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: async () => RUN });
  global.fetch = fetchMock as unknown as typeof fetch;
});

test('shows a summary card for each condition from the latest run', async () => {
  render(<Research />);
  await waitFor(() => expect(screen.getByTestId('summary-D')).toBeTruthy());
  for (const c of ['A', 'B', 'C', 'D']) expect(screen.getByTestId(`summary-${c}`)).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/evaluation/latest'), undefined);
  expect(screen.getAllByText(/Synthetic demonstration data/).length).toBeGreaterThan(0);
});

test('a live run needs a confirmation tap and sends confirm_cost', async () => {
  render(<Research />);
  await waitFor(() => expect(screen.getByTestId('summary-A')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('run-live'));
  expect(fetchMock).toHaveBeenCalledTimes(1); // nothing sent yet
  await fireEvent.press(screen.getByTestId('run-live-confirm'));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  const [url, init] = fetchMock.mock.calls[1];
  expect(url).toContain('/evaluation/run');
  expect(JSON.parse(init.body)).toEqual({ mode: 'live', confirm_cost: true });
});
