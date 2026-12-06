// Literature briefing on the clinician brief: one card per cited paper, draft badge, read-aloud with progress.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Speech from 'expo-speech';
import { useLocalSearchParams } from 'expo-router';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import PatientBrief from '@/app/provider/[id]';
import { papersFor, wordCount } from '@/components/LiteratureBriefing';
import { type EngineOutput, type EngineResponse, SAVED } from '@/lib/engine';

const params = useLocalSearchParams as jest.Mock;
const EVIDENCE_IDS = new Set(
  readFileSync(path.join(__dirname, '../../drafts/rules_evidence/evidence.csv'), 'utf8')
    .split('\n').slice(1).map((l) => l.split(',')[0]).filter(Boolean),
);
const IDS = ['SAN-001', 'SAN-002', 'SAN-003', 'SAN-004', 'SAN-005'];

async function openBrief(id: string, output: EngineOutput = SAVED[id].output) {
  params.mockReturnValue({ id });
  // A signed-in provider: SAN patients share their brief with any provider (demo consent).
  await AsyncStorage.setItem('hairhealth.user', JSON.stringify({ name: 'Dr Test', email: 'dr.test@example.com', role: 'provider' }));
  const load = jest.fn(async (): Promise<EngineResponse> => ({ ...SAVED[id], output, source: 'live' }));
  await render(<PatientBrief load={load} />);
  await waitFor(() => expect(screen.getByTestId('literature-briefing')).toBeTruthy());
  // Cards render once the section knows its width.
  await fireEvent(screen.getByTestId('literature-briefing'), 'layout', { nativeEvent: { layout: { width: 700, height: 600, x: 0, y: 0 } } });
}

afterEach(() => {
  params.mockReturnValue({});
  jest.useRealTimers();
  (Speech.speak as jest.Mock).mockClear();
});

test('every development patient: cards are exactly the cited papers, ids exist in evidence.csv, summaries ≤ 180 words', () => {
  for (const id of IDS) {
    const out = SAVED[id].output;
    const papers = papersFor(out);
    const cited = out.cited_evidence.map((e) => e.evidence_id).sort();
    expect(papers.flatMap((p) => p.evidence_ids).sort()).toEqual(cited);
    expect(new Set(papers.map((p) => p.key)).size).toBe(papers.length);
    for (const p of papers) {
      for (const e of p.evidence_ids) expect(EVIDENCE_IDS.has(e)).toBe(true);
      expect(wordCount(p.summary_text)).toBeLessThanOrEqual(180);
    }
  }
});

test('SAN-005: one card per cited paper, each with title, journal, link and a draft badge', async () => {
  await openBrief('SAN-005');
  const papers = papersFor(SAVED['SAN-005'].output);
  expect(papers.length).toBeGreaterThan(0);
  for (const p of papers) {
    const id = p.evidence_ids[0];
    expect(screen.getByTestId(`paper-${id}`)).toBeTruthy();
    expect(EVIDENCE_IDS.has(id)).toBe(true);
    expect(screen.getByText(p.title)).toBeTruthy();
    if (p.url) expect(screen.getByTestId(`paper-link-${id}`)).toBeTruthy();
    if (p.summary_status !== 'verified') expect(screen.getByTestId(`draft-badge-${id}`).props.children).toBe('Draft – not yet verified');
    if (p.summary_text) {
      expect(screen.getByTestId(`summary-${id}`).props.children).toBe(p.summary_text);
      expect(screen.getByTestId(`play-${id}`)).toBeTruthy();
    } else {
      expect(screen.getByTestId(`no-summary-${id}`)).toBeTruthy();
      expect(screen.queryByTestId(`play-${id}`)).toBeNull();
    }
  }
  // Papers not cited for this patient never appear.
  const cited = new Set(SAVED['SAN-005'].output.cited_evidence.map((e) => e.evidence_id));
  for (const e of EVIDENCE_IDS) if (!cited.has(e)) expect(screen.queryByTestId(`paper-${e}`)).toBeNull();
});

test('the draft badge shows whenever status is not verified, and only then', async () => {
  const out: EngineOutput = structuredClone(SAVED['SAN-005'].output);
  const first = papersFor(out)[0];
  for (const e of out.cited_evidence) {
    if (first.evidence_ids.includes(e.evidence_id)) Object.assign(e, { summary_status: 'verified', verified_by: 'Dr Test', summary_text: e.summary_text || 'A test summary.' });
  }
  await openBrief('SAN-005', out);
  const id = first.evidence_ids[0];
  expect(screen.getByTestId(`verified-${id}`).props.children).toEqual(['Verified', ' by Dr Test']);
  expect(screen.queryByTestId(`draft-badge-${id}`)).toBeNull();
  for (const p of papersFor(out).slice(1)) {
    expect(screen.getByTestId(`draft-badge-${p.evidence_ids[0]}`)).toBeTruthy();
  }
});

test('a paper with several cited rows counts as verified only if every row is', () => {
  const out: EngineOutput = structuredClone(SAVED['SAN-005'].output);
  const multi = papersFor(out).find((p) => p.evidence_ids.length > 1);
  if (!multi) return; // SAN-005 cites two rows of Chaker 2017; guard in case the rules change
  const [a] = multi.evidence_ids;
  for (const e of out.cited_evidence) if (e.evidence_id === a) Object.assign(e, { summary_status: 'verified', verified_by: 'X' });
  expect(papersFor(out).find((p) => p.key === multi.key)!.summary_status).toBe('draft');
});

test('play reads the summary aloud on the device and the progress bar moves; play again stops it', async () => {
  const out: EngineOutput = structuredClone(SAVED['SAN-005'].output);
  const first = papersFor(out)[0];
  for (const e of out.cited_evidence) if (first.evidence_ids.includes(e.evidence_id)) e.summary_text = 'word '.repeat(150).trim();
  jest.useFakeTimers();
  await openBrief('SAN-005', out);
  const id = first.evidence_ids[0];
  await fireEvent.press(screen.getByTestId(`play-${id}`));
  expect(Speech.speak).toHaveBeenCalledWith('word '.repeat(150).trim(), expect.objectContaining({ language: 'en-US' }));
  await act(async () => { jest.advanceTimersByTime(30_000); });
  const now = screen.getByTestId(`progress-${id}`).props.accessibilityValue.now;
  expect(now).toBeGreaterThanOrEqual(45);
  expect(now).toBeLessThanOrEqual(55); // 150 words ≈ 1 minute, so 30 s ≈ half way
  await fireEvent.press(screen.getByTestId(`play-${id}`));
  expect(Speech.stop).toHaveBeenCalled();
});

test('Next and Previous move between cards', async () => {
  await openBrief('SAN-005');
  expect(screen.getByTestId('briefing-prev').props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(screen.getByTestId('briefing-next'));
  expect(screen.getByTestId('briefing-prev').props.accessibilityState.disabled).toBe(false);
});
