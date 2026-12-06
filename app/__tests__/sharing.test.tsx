// Consent and sharing: the single access check, withdrawal, the consent log, photo consent, the stylist screens and
// the provider screens. A stylist or provider never sees anything the client hasn't shared.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import ProviderHome from '@/app/provider/index';
import Sharing from '@/app/sharing';
import StylistClient from '@/app/stylist/[client]';
import StylistHome from '@/app/stylist/index';
import {
  clientsFor, clientView, messagesWith, NotAllowed, recordObservation, recordPhoto, sendAsPro, type Viewer,
} from '@/lib/access';
import { checkStylistText } from '@/lib/boundary';
import { addMessage, getPhotos } from '@/lib/salon';
import {
  accessRule, CATEGORIES, type Category, connect, DEMO_PROFESSIONALS, getConsentLog, setShared, SYNTHETIC_CONNECTIONS, withdraw,
} from '@/lib/sharing';
import { addAssessment, deleteMyData, getAssessments, getOwner, saveUser, signOut, signUpProblem } from '@/lib/storage';

const params = useLocalSearchParams as jest.Mock;
const CLIENT = { name: 'Maya', email: 'Maya@Example.com', role: 'consumer' as const };
const ME = 'maya@example.com';
const ROSA = DEMO_PROFESSIONALS[0];
const DR_LEE = DEMO_PROFESSIONALS[1];
const rosa: Viewer = { id: ROSA.id, name: 'Rosa', kind: 'stylist' };
const otherStylist: Viewer = { id: 'sam@example.com', name: 'Sam', kind: 'stylist' };
const lee: Viewer = { id: DR_LEE.id, name: 'Dr Lee', kind: 'provider' };
const FIELDS: Record<Category, keyof Awaited<ReturnType<typeof clientView>>> = {
  survey: 'survey', labs: 'labs', signals: 'signals', timeline: 'timeline', observations: 'observations', photos: 'photos',
};
const noServer = async () => { throw new Error('no server in tests'); };

async function clientWithData() {
  await saveUser(CLIENT);
  await addAssessment({ record_id: 'INTAKE-1', created_at: '2026-12-01T10:00:00.000Z', answers: { hair_concern: 'Thinning' }, accepted_suggestions: [] });
}
const signInAs = (v: Viewer) => saveUser({ name: v.name, email: v.id, role: v.kind });

beforeEach(async () => {
  await AsyncStorage.clear();
  params.mockReturnValue({});
});

describe('the access check', () => {
  test('a connected stylist sees nothing until the client shares, then exactly what she shares', async () => {
    await clientWithData();
    await connect(ME, ROSA);
    const none = await clientView(rosa, ME, noServer);
    expect(none.connected).toBe(true);
    for (const f of Object.values(FIELDS)) expect(none[f]).toBeUndefined();

    for (const cat of CATEGORIES.map((c) => c.id)) {
      await setShared(ME, ROSA.id, cat, true);
      const v = await clientView(rosa, ME, noServer);
      for (const [c, f] of Object.entries(FIELDS)) {
        if (c === cat) expect(v[f]).toBeDefined(); else expect(v[f]).toBeUndefined();
      }
      await setShared(ME, ROSA.id, cat, false);
    }
  });

  test('another stylist, or a provider, sees nothing of what she shares with Rosa', async () => {
    await clientWithData();
    await connect(ME, ROSA);
    for (const c of CATEGORIES) await setShared(ME, ROSA.id, c.id, true);
    for (const v of [otherStylist, lee]) {
      const view = await clientView(v, ME, noServer);
      expect(view.connected).toBe(false);
      for (const f of Object.values(FIELDS)) expect(view[f]).toBeUndefined();
      expect(await clientsFor(v)).not.toContainEqual(expect.objectContaining({ id: ME }));
    }
    expect(await clientsFor(rosa)).toContainEqual(expect.objectContaining({ id: ME, name: 'Maya', synthetic: false }));
  });

  test('withdrawing consent removes all access at once, including chat and recording', async () => {
    await clientWithData();
    await connect(ME, ROSA);
    for (const c of CATEGORIES) await setShared(ME, ROSA.id, c.id, true);
    await sendAsPro(rosa, ME, 'See you Tuesday!');
    await withdraw(ME, ROSA.id);
    const v = await clientView(rosa, ME, noServer);
    expect(v.connected).toBe(false);
    expect(v.shared).toEqual([]);
    for (const f of Object.values(FIELDS)) expect(v[f]).toBeUndefined();
    await expect(messagesWith(rosa, ME)).rejects.toThrow(NotAllowed);
    await expect(sendAsPro(rosa, ME, 'hello?')).rejects.toThrow(NotAllowed);
    await expect(recordObservation(rosa, ME, [{ area: 'Crown', finding: 'Shedding' }], '')).rejects.toThrow(NotAllowed);
    expect(await clientsFor(rosa)).not.toContainEqual(expect.objectContaining({ id: ME }));
  });

  test('recording observations and photos needs that category shared', async () => {
    await clientWithData();
    await connect(ME, ROSA);
    await expect(recordObservation(rosa, ME, [], 'x')).rejects.toThrow(/doesn't share observations/);
    await expect(recordPhoto(rosa, ME, true, async () => 'file://x.jpg')).rejects.toThrow(/doesn't share photos/);
    await setShared(ME, ROSA.id, 'observations', true);
    await recordObservation(rosa, ME, [{ area: 'Part line', finding: 'More scalp visible' }], 'Wider part than in March');
    expect((await clientView(rosa, ME, noServer)).observations).toHaveLength(1);
  });

  test('photo consent is asked each time: declining logs it and takes no photo; agreeing logs it and saves one', async () => {
    await clientWithData();
    await connect(ME, ROSA);
    await setShared(ME, ROSA.id, 'photos', true);
    const keep = jest.fn(async () => 'file://photo.jpg');
    expect(await recordPhoto(rosa, ME, false, keep)).toBeNull();
    expect(keep).not.toHaveBeenCalled();
    expect(await recordPhoto(rosa, ME, true, keep)).toMatchObject({ uri: 'file://photo.jpg', pro_id: ROSA.id });
    expect(await getPhotos(ME)).toHaveLength(1);
    const photoLog = (await getConsentLog(ME)).filter((e) => e.what === 'photo').map((e) => e.action);
    expect(photoLog).toEqual(['declined', 'granted']);
  });

  test('the consent log records who, what, when, granted or withdrawn, and only grows', async () => {
    await clientWithData();
    const t = (m: number) => new Date(Date.UTC(2026, 11, 6, 10, m));
    await connect(ME, ROSA, t(0));
    await setShared(ME, ROSA.id, 'survey', true, t(1));
    await setShared(ME, ROSA.id, 'photos', true, t(2));
    await setShared(ME, ROSA.id, 'photos', false, t(3));
    await withdraw(ME, ROSA.id, t(4));
    const log = await getConsentLog(ME);
    expect(log.map((e) => [e.pro_id, e.what, e.action, e.at])).toEqual([
      [ROSA.id, 'connection', 'granted', t(0).toISOString()],
      [ROSA.id, 'survey', 'granted', t(1).toISOString()],
      [ROSA.id, 'photos', 'granted', t(2).toISOString()],
      [ROSA.id, 'photos', 'withdrawn', t(3).toISOString()],
      [ROSA.id, 'survey', 'withdrawn', t(4).toISOString()],
      [ROSA.id, 'connection', 'withdrawn', t(4).toISOString()],
    ]);
    expect(log.every((e) => e.pro_name === ROSA.name && e.client_id === ME)).toBe(true);
  });

  test('synthetic demo clients: only their labelled demo consents, never real data', () => {
    expect(SYNTHETIC_CONNECTIONS.every((c) => c.synthetic && c.client_id.startsWith('SAN-'))).toBe(true);
    expect(accessRule(SYNTHETIC_CONNECTIONS, rosa, 'SAN-003')).toMatchObject({ connected: true, shared: [] });
    expect(accessRule(SYNTHETIC_CONNECTIONS, rosa, 'SAN-001').connected).toBe(false);
    // A real client's connection is never "any": it names one person.
    expect(accessRule([{ ...SYNTHETIC_CONNECTIONS[0], client_id: ME, synthetic: false }], lee, ME).connected).toBe(false);
  });
});

describe('on this device', () => {
  test('signing out keeps her data; "Delete my data" erases it, her connections and her log', async () => {
    await clientWithData();
    await connect(ME, ROSA);
    await setShared(ME, ROSA.id, 'survey', true);
    await addMessage({ id: 'm1', client_id: ME, pro_id: ROSA.id, from: 'client', text: 'hi', at: '2026-12-06T00:00:00Z' });
    await signOut();
    expect(await getAssessments()).toHaveLength(1);
    await signInAs(rosa);
    expect((await clientView(rosa, ME, noServer)).survey?.lines).toEqual([{ question: expect.any(String), answer: 'Thinning' }]);

    await deleteMyData(ME);
    expect(await getAssessments()).toEqual([]);
    expect(await getOwner()).toBeNull();
    expect(await getConsentLog(ME)).toEqual([]);
    expect((await clientView(rosa, ME, noServer)).connected).toBe(false);
  });

  test("a second client can't take over the first client's data", async () => {
    await clientWithData();
    expect(await signUpProblem({ name: 'Other', email: 'other@example.com', role: 'consumer' })).toMatch(/another person/);
    expect(await signUpProblem({ ...CLIENT, email: 'maya@example.com' })).toBeNull();
    expect(await signUpProblem({ name: 'Rosa', email: ROSA.id, role: 'stylist' })).toBeNull();
  });
});

describe('one door to client data', () => {
  const dir = path.join(__dirname, '../src/app');
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => {
    const p = path.join(d, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
  // What each screen may import from modules that hold client data. Anything else (e.g. getAssessments, getLabs,
  // getPatient, caseOutput, getPhotos, AsyncStorage) would be a second door around the access check.
  const ALLOWED: Record<string, string[]> = {
    '@/lib/storage': ['getUser'],
    '@/lib/labs': ['keepImage'],
    '@/lib/salon': ['AREAS', 'FINDINGS', 'Area', 'Finding', 'Message', 'newId'],
    '@/lib/sharing': ['categoryLabel', 'onSharingChange', 'CATEGORIES'],
    '@/lib/engine': ['EngineResponse', 'EngineOutput'],
    '@/lib/records': [],
    '@/lib/requests': ['ACCEPT_MESSAGE', 'STATUS_LABEL', 'LabRequest', 'RequestStatus'],
    '@react-native-async-storage/async-storage': [],
  };
  const imports = (src: string) => [...src.matchAll(/import\s+(?:type\s+)?(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s+'([^']+)'/g)]
    .map((m) => ({ from: m[3], names: [m[1], ...(m[2] ?? '').split(',')].filter(Boolean).map((n) => n.replace(/\btype\s+/, '').trim()).filter(Boolean) }));

  test('stylist and provider screens read client data only through src/lib/access.ts', () => {
    const screens = [...files(path.join(dir, 'stylist')), ...files(path.join(dir, 'provider'))];
    expect(screens.length).toBeGreaterThanOrEqual(4);
    for (const f of screens) {
      const src = readFileSync(f, 'utf8');
      const name = path.relative(dir, f);
      for (const imp of imports(src)) {
        if (!(imp.from in ALLOWED)) continue;
        const extra = imp.names.filter((n) => !ALLOWED[imp.from].includes(n));
        expect([name, imp.from, extra]).toEqual([name, imp.from, []]);
      }
      expect(src).toMatch(/from '@\/lib\/access'/);
    }
  });

  test('the import check catches a second door', () => {
    const bad = imports("import { getAssessments, getUser } from '@/lib/storage';\nimport AsyncStorage from '@react-native-async-storage/async-storage';");
    expect(bad).toEqual([
      { from: '@/lib/storage', names: ['getAssessments', 'getUser'] },
      { from: '@react-native-async-storage/async-storage', names: ['AsyncStorage'] },
    ]);
  });
});

describe('stylist wording filter', () => {
  test("the engine's patterns are an exact copy of the server's", () => {
    const block = (file: string) => {
      const s = readFileSync(file, 'utf8');
      return s.slice(s.indexOf('// BEGIN shared boundary patterns'), s.indexOf('// END shared boundary patterns'));
    };
    const server = block(path.join(__dirname, '../../server/src/engine/checks.ts'));
    const app = block(path.join(__dirname, '../src/lib/boundary.ts'));
    expect(server.length).toBeGreaterThan(500);
    expect(app).toBe(server);
  });

  test('flags diagnosis, treatment, supplements and lab reading; leaves salon talk alone', () => {
    const kinds = (t: string) => checkStylistText(t).map((f) => f.kind);
    expect(kinds('It’s probably your thyroid'.replace('’', "'"))).toContain('diagnosis');
    expect(kinds('You have hypothyroidism.')).toContain('diagnosis');
    expect(kinds('You should take biotin, 5000 mcg a day')).toEqual(expect.arrayContaining(['treatment', 'supplement', 'dose']));
    expect(kinds('Your ferritin looks low')).toContain('lab');
    expect(kinds('Try collagen gummies')).toContain('supplement');
    for (const ok of [
      'Your crown looks a little thinner than in March, and there was more shedding at the part line.',
      'Less heat from the flat iron, and a wide-tooth comb on wet hair.',
      'Worth mentioning the shedding to your doctor.',
    ]) expect(checkStylistText(ok)).toEqual([]);
  });
});

describe('screens', () => {
  test('Sharing: connecting needs her explicit consent, nothing is shared by default, withdraw disconnects', async () => {
    await clientWithData();
    await render(<Sharing />);
    await waitFor(() => expect(screen.getByTestId(`connect-${ROSA.id}`)).toBeTruthy());
    await fireEvent.press(screen.getByTestId(`connect-${ROSA.id}`));
    expect(screen.getByTestId('consent-explain')).toBeTruthy();
    expect(await getConsentLog(ME)).toEqual([]); // not connected until she agrees
    await fireEvent.press(screen.getByTestId('consent-agree'));
    await waitFor(() => expect(screen.getByTestId(`connection-${ROSA.id}`)).toBeTruthy());
    for (const c of CATEGORIES) {
      expect(screen.getByTestId(`share-${ROSA.id}-${c.id}`).props.accessibilityState.checked).toBe(false);
    }
    await fireEvent.press(screen.getByTestId(`share-${ROSA.id}-survey`));
    await waitFor(() => expect(screen.getByTestId(`share-${ROSA.id}-survey`).props.accessibilityState.checked).toBe(true));
    expect(screen.getByText(/Survey answers shared/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`withdraw-${ROSA.id}`));
    await waitFor(() => expect(screen.queryByTestId(`connection-${ROSA.id}`)).toBeNull());
    expect(screen.getByText(/Connection consent withdrawn/)).toBeTruthy();
  });

  test('stylist client list: only clients connected with this stylist (plus synthetic demo clients)', async () => {
    await clientWithData();
    await signInAs(otherStylist);
    await render(<StylistHome />);
    await waitFor(() => expect(screen.getByTestId('client-SAN-002')).toBeTruthy());
    expect(screen.queryByTestId(`client-${ME}`)).toBeNull();
    expect(screen.getByTestId('stylist-note')).toBeTruthy();
  });

  test('stylist client screen: nothing unshared, the advice note, a warning before sending medical wording', async () => {
    await clientWithData();
    await connect(ME, ROSA);
    await signInAs(rosa);
    params.mockReturnValue({ client: ME });
    await render(<StylistClient />);
    await waitFor(() => expect(screen.getByTestId('stylist-client-note')).toBeTruthy());
    for (const id of ['shared-survey', 'shared-labs', 'shared-signals', 'shared-timeline', 'shared-observations', 'shared-photos']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.getByTestId('visit-not-shared')).toBeTruthy();
    expect(screen.getByTestId('photo-not-shared')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('stylist-message'), "It's probably your thyroid, try biotin");
    await fireEvent.press(screen.getByTestId('stylist-send'));
    await waitFor(() => expect(screen.getByTestId('message-warning')).toBeTruthy());
    expect(await messagesWith(rosa, ME)).toEqual([]); // not sent yet
    await fireEvent.press(screen.getByTestId('message-warning-edit'));
    await fireEvent.changeText(screen.getByTestId('stylist-message'), 'Your crown looks fuller than last month!');
    await fireEvent.press(screen.getByTestId('stylist-send'));
    await waitFor(async () => expect(await messagesWith(rosa, ME)).toHaveLength(1));
  });

  test('withdrawing consent hides everything on a stylist screen that is already open', async () => {
    await clientWithData();
    await connect(ME, ROSA);
    await setShared(ME, ROSA.id, 'survey', true);
    await signInAs(rosa);
    params.mockReturnValue({ client: ME });
    await render(<StylistClient />);
    await waitFor(() => expect(screen.getByTestId('shared-survey')).toBeTruthy());
    await withdraw(ME, ROSA.id);
    await waitFor(() => expect(screen.getByTestId('not-connected')).toBeTruthy());
    expect(screen.queryByTestId('shared-survey')).toBeNull();
    expect(screen.queryByText('Thinning', { exact: false })).toBeNull();
  });

  test('photo: she is asked each time; declining takes no photo', async () => {
    await clientWithData();
    await connect(ME, ROSA);
    await setShared(ME, ROSA.id, 'photos', true);
    await signInAs(rosa);
    params.mockReturnValue({ client: ME });
    const takePicture = jest.fn(async () => 'file://p.jpg');
    await render(<StylistClient takePicture={takePicture} />);
    await waitFor(() => expect(screen.getByTestId('take-photo')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('take-photo'));
    expect(screen.getByTestId('photo-consent')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('photo-decline'));
    await waitFor(() => expect(screen.getByText('She declined; no photo taken.')).toBeTruthy());
    expect(takePicture).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('take-photo'));
    await fireEvent.press(screen.getByTestId('photo-agree'));
    await waitFor(() => expect(screen.getByTestId('shared-photos')).toBeTruthy());
    expect(takePicture).toHaveBeenCalledTimes(1);
  });

  test('provider list: the client on this device appears only for the provider she connected with', async () => {
    await clientWithData();
    await connect(ME, DR_LEE);
    await signInAs(lee);
    await render(<ProviderHome />);
    await waitFor(() => expect(screen.getByTestId(`patient-${ME}`)).toBeTruthy());
    expect(screen.getByText('Connected, nothing shared yet')).toBeTruthy();
    expect(screen.getByTestId('patient-SAN-005')).toBeTruthy();
  });
});
