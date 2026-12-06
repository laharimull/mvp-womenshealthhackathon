// Lab requests (her side and the provider inbox), the provider message check, and "Which specialist might help".
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import LabRequestScreen from '@/app/lab-request';
import LabsScreen from '@/app/labs';
import SignalProfile from '@/app/profile';
import PatientBrief from '@/app/provider/[id]';
import Requests from '@/app/provider/requests';
import { clientView, requestsFor, type Viewer } from '@/lib/access';
import { checkProviderText } from '@/lib/boundary';
import { labsMissing, SPECIALTIES, specialists, testsToAsk, unmappedPart } from '@/lib/care';
import { type EngineOutput, SAVED } from '@/lib/engine';
import { ACCEPT_MESSAGE, getRequests, sendLabRequest } from '@/lib/requests';
import { getMessages } from '@/lib/salon';
import { connect, DEMO_PROFESSIONALS, getConsentLog, setShared, withdraw } from '@/lib/sharing';
import { addAssessment, saveUser } from '@/lib/storage';

const params = useLocalSearchParams as jest.Mock;
const ME = 'maya@example.com';
const CLIENT = { id: ME, name: 'Maya' };
const ROSA = DEMO_PROFESSIONALS[0];
const DR_LEE = DEMO_PROFESSIONALS[1];
const lee: Viewer = { id: DR_LEE.id, name: 'Dr Lee', kind: 'provider' };
const other: Viewer = { id: 'dr.ng@example.com', name: 'Dr Ng', kind: 'provider' };
const out = (id: string) => SAVED[id].output;

async function asClient(engine: EngineOutput = out('SAN-005')) {
  await saveUser({ name: 'Maya', email: ME, role: 'consumer' });
  await addAssessment({ record_id: 'INTAKE-1', created_at: '2026-12-01T10:00:00.000Z', answers: { hair_concern: 'Thinning' },
    accepted_suggestions: [], engine: { output: engine, received_at: '2026-12-01T10:00:00.000Z' } });
}
const signInAs = (v: Viewer) => saveUser({ name: v.name, email: v.id, role: v.kind });

/** testIDs in render order. */
function order(): string[] {
  const ids: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    const node = n as { props?: { testID?: string }; children?: unknown };
    if (node.props?.testID) ids.push(node.props.testID);
    walk(node.children);
  };
  walk(screen.toJSON());
  return ids;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  params.mockReturnValue({});
});

describe('sending a request', () => {
  test('the request shares only what she selected; other providers and stylists see nothing', async () => {
    await asClient();
    await connect(ME, DR_LEE);
    await connect(ME, ROSA);
    await render(<LabRequestScreen />);
    await waitFor(() => expect(screen.getByTestId('request-sharing')).toBeTruthy());
    // Defaults to nothing extra
    for (const c of ['survey', 'labs', 'signals', 'timeline', 'observations', 'photos']) {
      expect(screen.getByTestId(`request-share-${c}`).props.accessibilityState.checked).toBe(false);
    }
    await fireEvent.press(screen.getByTestId('request-share-survey'));
    await waitFor(() => expect(screen.getByTestId('request-share-survey').props.accessibilityState.checked).toBe(true));
    await fireEvent.changeText(screen.getByTestId('request-note'), 'Shedding since spring');
    await fireEvent.press(screen.getByTestId('send-request'));
    await waitFor(() => expect(screen.getByTestId('request-sent')).toBeTruthy());

    const inbox = await requestsFor(lee);
    expect(inbox).toHaveLength(1);
    expect(inbox[0].request).toMatchObject({ client_name: 'Maya', note: 'Shedding since spring', status: 'sent' });
    expect(inbox[0].client.shared).toEqual(['survey']);
    expect(inbox[0].client.survey).toBeDefined();
    for (const f of ['labs', 'signals', 'timeline', 'observations', 'photos'] as const) expect(inbox[0].client[f]).toBeUndefined();

    expect(await requestsFor(other)).toEqual([]);
    expect(await requestsFor({ id: ROSA.id, name: 'Rosa', kind: 'stylist' })).toEqual([]);
    expect((await clientView({ id: ROSA.id, name: 'Rosa', kind: 'stylist' }, ME)).requests).toBeUndefined();

    const log = (await getConsentLog(ME)).map((e) => [e.pro_id, e.what, e.action]);
    expect(log).toContainEqual([DR_LEE.id, 'lab_request', 'granted']);
    expect(log).toContainEqual([DR_LEE.id, 'survey', 'granted']);
  });

  test('withdrawing consent removes her request from the inbox', async () => {
    await asClient();
    await connect(ME, DR_LEE);
    await sendLabRequest(CLIENT, DR_LEE, '');
    expect(await requestsFor(lee)).toHaveLength(1);
    await withdraw(ME, DR_LEE.id);
    expect(await requestsFor(lee)).toEqual([]);
  });

  test('without a connected provider she is sent to Sharing first', async () => {
    await asClient();
    await render(<LabRequestScreen />);
    await waitFor(() => expect(screen.getByTestId('no-providers')).toBeTruthy());
    expect(screen.queryByTestId('send-request')).toBeNull();
  });

  test('"Tests you might ask about" are the engine\'s tests_to_ask, each once', async () => {
    const o = out('SAN-001');
    const expected = [...new Set(o.signals.flatMap((s) => s.tests_to_ask.split(';').map((t) => t.trim()).filter(Boolean)))];
    expect(testsToAsk(o).map((t) => t.toLowerCase())).toEqual([...new Set(expected.map((t) => t.toLowerCase()))]);
    await asClient(o);
    await connect(ME, DR_LEE);
    await render(<LabRequestScreen />);
    await waitFor(() => expect(screen.getByTestId('tests-to-ask')).toBeTruthy());
    for (const t of testsToAsk(o)) expect(screen.getByText(`• ${t}`)).toBeTruthy();
  });
});

describe('provider inbox', () => {
  test('accepting sends the pre-filled message and updates her status; it shows in the brief', async () => {
    await asClient();
    await connect(ME, DR_LEE);
    const r = await sendLabRequest(CLIENT, DR_LEE, 'Please');
    await signInAs(lee);
    await render(<Requests />);
    await waitFor(() => expect(screen.getByTestId(`request-${r.id}`)).toBeTruthy());
    expect(screen.getByText('Maya · ' + new Date(r.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' }))).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`accept-${r.id}`));
    expect(screen.getByTestId('response-text').props.value).toBe(ACCEPT_MESSAGE);
    await fireEvent.press(screen.getByTestId('response-send'));
    await waitFor(() => expect(screen.getByTestId('no-requests')).toBeTruthy());

    const [mine] = await getRequests(ME);
    expect(mine).toMatchObject({ status: 'accepted', response: ACCEPT_MESSAGE });
    expect((await getMessages(ME, DR_LEE.id)).map((m) => [m.from, m.text])).toEqual([['pro', ACCEPT_MESSAGE]]);

    await fireEvent.press(screen.getByTestId(`book-${r.id}`));
    expect(screen.getByTestId('booking-soon')).toBeTruthy();

    params.mockReturnValue({ id: ME });
    await render(<PatientBrief />);
    await waitFor(() => expect(screen.getByTestId('brief-requests')).toBeTruthy());
    expect(screen.getByText(/Accepted/)).toBeTruthy();

    await saveUser({ name: 'Maya', email: ME, role: 'consumer' });
    await render(<LabRequestScreen />);
    await waitFor(() => expect(screen.getByTestId(`request-status-${r.id}`)).toBeTruthy());
    expect(screen.getByTestId(`request-status-${r.id}`).props.children).toBe('Accepted');
    expect(screen.getByTestId(`request-response-${r.id}`).props.children).toEqual(['Dr Lee (demo clinician)', ': ', ACCEPT_MESSAGE]);
  });

  test('a diagnosis or treatment message gets a warning before sending; declining works', async () => {
    expect(checkProviderText('you have hypothyroidism, start levothyroxine').map((f) => f.kind))
      .toEqual(expect.arrayContaining(['diagnosis', 'medication']));
    expect(checkProviderText(ACCEPT_MESSAGE)).toEqual([]);
    // Clinicians may talk about labs and supplements; only diagnosis/medicine/dose/treatment wording is flagged.
    expect(checkProviderText('Your ferritin looks low; we can talk about it.')).toEqual([]);

    await asClient();
    await connect(ME, DR_LEE);
    const r = await sendLabRequest(CLIENT, DR_LEE, '');
    await signInAs(lee);
    await render(<Requests />);
    await waitFor(() => expect(screen.getByTestId(`accept-${r.id}`)).toBeTruthy());
    await fireEvent.press(screen.getByTestId(`accept-${r.id}`));
    await fireEvent.changeText(screen.getByTestId('response-text'), 'You have hypothyroidism, start levothyroxine');
    await fireEvent.press(screen.getByTestId('response-send'));
    await waitFor(() => expect(screen.getByTestId('response-warning')).toBeTruthy());
    expect((await getRequests(ME))[0].status).toBe('sent');
    await fireEvent.press(screen.getByTestId('response-cancel'));
    await fireEvent.press(screen.getByTestId(`decline-${r.id}`));
    await fireEvent.changeText(screen.getByTestId('response-text'), 'Your primary care provider is the best first step.');
    await fireEvent.press(screen.getByTestId('response-send'));
    await waitFor(async () => expect((await getRequests(ME))[0].status).toBe('declined'));
  });
});

describe('which specialist might help', () => {
  /** Every specialty value in rules.csv (a minimal CSV reader for quoted fields). */
  function ruleSpecialties(): string[] {
    const text = readFileSync(path.join(__dirname, '../../drafts/rules_evidence/rules.csv'), 'utf8');
    const rows: string[][] = [];
    let row: string[] = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch !== '\r') cell += ch;
    }
    const col = rows[0].indexOf('specialty');
    return [...new Set(rows.slice(1).map((r) => (r[col] ?? '').trim()).filter(Boolean))];
  }

  test('every specialty the rules can output maps to plain words', () => {
    const values = ruleSpecialties();
    expect(values.length).toBeGreaterThan(5);
    expect(values.filter((v) => unmappedPart(v) !== '')).toEqual([]);
  });

  test('the card shows only specialties named in the engine output', () => {
    for (const id of Object.keys(SAVED)) {
      const o = out(id);
      const named = [...o.signals.map((s) => s.specialty), ...o.safety_flags.map((f) => f.specialty)].join(' ');
      const { suggestions } = specialists(o);
      expect(suggestions.map((s) => s.id)).toEqual(SPECIALTIES.filter((s) => s.pattern.test(named)).map((s) => s.id));
    }
    const none = { ...out('SAN-005'), signals: [], safety_flags: [] };
    expect(specialists(none)).toEqual({ suggestions: [], unmapped: [] });
    const odd = { ...out('SAN-005'), signals: [{ ...out('SAN-005').signals[0], specialty: 'Cardiology' }], safety_flags: [] };
    expect(specialists(odd)).toEqual({ suggestions: [], unmapped: ['Cardiology'] });
  });

  test('profile card: plain words, the not-a-referral label and the primary care line', async () => {
    await asClient(out('SAN-004'));
    await render(<SignalProfile />);
    await waitFor(() => expect(screen.getByTestId('specialists')).toBeTruthy());
    expect(screen.getByText('Suggestions for who to talk to, not a referral.')).toBeTruthy();
    expect(screen.getByText("Start with your primary care provider if you're unsure.")).toBeTruthy();
    expect(screen.getByText('Dermatologist: hair and scalp')).toBeTruthy();
    expect(screen.getByText('Primary care: a good first stop')).toBeTruthy();
    expect(screen.queryByText('Endocrinologist: hormone and thyroid specialist')).toBeNull();
  });
});

describe('safety flags come first', () => {
  test('with a safety flag, "Contact a clinician promptly" is above the request and the specialist card', async () => {
    const o = { ...out('SAN-001'), lab_context: out('SAN-001').lab_context.map((l, i) => (i ? l : { ...l, status: 'missing', value: null })) };
    expect(o.safety_flags.length).toBeGreaterThan(0);
    await asClient(o);
    await render(<SignalProfile />);
    await waitFor(() => expect(screen.getByTestId('request-labs')).toBeTruthy());
    const ids = order();
    const first = ids.indexOf('safety-first');
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(ids.indexOf('request-labs'));
    expect(ids.lastIndexOf('safety-first')).toBeLessThan(ids.indexOf('specialist-primary_care'));
    expect(screen.getAllByText(/Contact a clinician promptly/).length).toBeGreaterThan(0);
  });

  test('without one, the request is the main next step and no prompt shows', async () => {
    await asClient(out('SAN-005')); // Free T4 unit unclear -> a lab is missing
    expect(labsMissing(out('SAN-005'))).toBe(true);
    await render(<SignalProfile />);
    await waitFor(() => expect(screen.getByTestId('request-labs')).toBeTruthy());
    expect(screen.queryByTestId('safety-first')).toBeNull();
  });

  test('no request button when every lab is present; the labs screen offers it when she has no results', async () => {
    expect(labsMissing(out('SAN-004'))).toBe(false);
    await asClient(out('SAN-004'));
    await render(<SignalProfile />);
    await waitFor(() => expect(screen.getByTestId('specialists')).toBeTruthy());
    expect(screen.queryByTestId('request-labs')).toBeNull();

    await AsyncStorage.clear();
    await saveUser({ name: 'Maya', email: ME, role: 'consumer' });
    await render(<LabsScreen />);
    await waitFor(() => expect(screen.getByTestId('request-labs')).toBeTruthy());
  });

  test('sharing switches on the request screen are the same consent as on Sharing', async () => {
    await asClient();
    await connect(ME, DR_LEE);
    await setShared(ME, DR_LEE.id, 'labs', true);
    await render(<LabRequestScreen />);
    await waitFor(() => expect(screen.getByTestId('request-share-labs').props.accessibilityState.checked).toBe(true));
  });
});
