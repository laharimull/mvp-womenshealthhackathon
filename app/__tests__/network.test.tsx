// "Who might help" with a stylist and network bubbles, and Sharing in two parts: the HerSignal network (suggested
// specialists first) and her own provider or stylist. Connecting still needs her consent; nothing is shared by default.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import SignalProfile from '@/app/profile';
import Sharing from '@/app/sharing';
import { SAVED } from '@/lib/engine';
import { DEMO_PROFESSIONALS, getConnections, networkFor } from '@/lib/sharing';
import { addAssessment, saveUser } from '@/lib/storage';

const params = useLocalSearchParams as jest.Mock;
const ME = 'maya@example.com';
const byId = (id: string) => DEMO_PROFESSIONALS.find((p) => p.id === id)!;

async function client(withResult = true) {
  await saveUser({ name: 'Maya', email: ME, role: 'consumer' });
  // SAN-005's output suggests primary care and gynecology.
  if (withResult) {
    await addAssessment({ record_id: 'INTAKE-1', created_at: '2026-12-01T10:00:00.000Z', answers: {}, accepted_suggestions: [],
      engine: { output: SAVED['SAN-005'].output, received_at: '2026-12-01T10:00:05.000Z' } });
  }
}

beforeEach(async () => { await AsyncStorage.clear(); params.mockReturnValue({}); jest.clearAllMocks(); });

test('networkFor: providers for the suggested specialties, in order, then stylists', () => {
  expect(networkFor(['gynecology', 'primary_care']).map((p) => p.id))
    .toEqual(['dr.alvarez@example.com', 'dr.lee@example.com', 'rosa.stylist@example.com']);
  expect(networkFor([]).map((p) => p.kind)).toEqual(['stylist']);
});

test('the profile card adds a stylist (not medical care) and network bubbles that open Sharing', async () => {
  await client();
  await render(<SignalProfile />);
  const card = within(await screen.findByTestId('specialists'));
  expect(card.getByText('Stylist: your hair between visits')).toBeTruthy();
  expect(card.getByText(/Not medical care/)).toBeTruthy();
  for (const id of ['dr.lee@example.com', 'dr.alvarez@example.com', 'rosa.stylist@example.com']) {
    expect(card.getByTestId(`bubble-${id}`)).toBeTruthy();
  }
  expect(card.queryByTestId('bubble-dr.okafor@example.com')).toBeNull(); // dermatology was not suggested
  await fireEvent.press(card.getByTestId('bubble-dr.alvarez@example.com'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/sharing', params: { connect: 'dr.alvarez@example.com' } });
  await fireEvent.press(card.getByTestId('bubble-own'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/sharing', params: { add: 'own' } });
});

test('Sharing has two parts; her suggested specialists are marked; a bubble opens the consent question', async () => {
  await client();
  params.mockReturnValue({ connect: 'dr.alvarez@example.com' });
  await render(<Sharing />);
  await waitFor(() => expect(screen.getByTestId('consent-explain')).toBeTruthy());
  expect(screen.getByText('Connect with Dr Alvarez (demo gynecologist)?')).toBeTruthy();
  expect(await getConnections()).toEqual([]); // nothing until she agrees
  expect(screen.getByTestId('part-network')).toBeTruthy();
  expect(screen.getByTestId('part-own')).toBeTruthy();
  expect(screen.getByTestId('suggested-dr.lee@example.com')).toBeTruthy();
  expect(screen.getByTestId('suggested-dr.alvarez@example.com')).toBeTruthy();
  expect(screen.queryByTestId('suggested-dr.okafor@example.com')).toBeNull();
  await fireEvent.press(screen.getByTestId('consent-agree'));
  await waitFor(() => expect(screen.getByTestId('connection-dr.alvarez@example.com')).toBeTruthy());
  const [c] = await getConnections();
  expect(c).toMatchObject({ pro_id: 'dr.alvarez@example.com', kind: 'provider', shared: [] });
  // The connected network provider sits in part 1, above part 2.
  const json = JSON.stringify(screen.toJSON());
  expect(json.indexOf('connection-dr.alvarez@example.com')).toBeLessThan(json.indexOf('"part-own"'));
  expect(byId('dr.alvarez@example.com').specialty).toBe('gynecology');
});

test('her own provider: name, a real email and a type are needed, then the same consent, nothing shared', async () => {
  await client(false);
  await render(<Sharing />);
  await waitFor(() => expect(screen.getByTestId('own')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('own-continue'));
  expect(screen.getByTestId('own-error')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('own-name'), 'Dr Smith');
  await fireEvent.changeText(screen.getByTestId('own-email'), 'smith@');
  await fireEvent.press(screen.getByTestId('own-kind-provider'));
  await fireEvent.press(screen.getByTestId('own-continue'));
  expect(screen.getByText(/enter their email address/)).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('own-email'), 'Smith@Clinic.example');
  await fireEvent.press(screen.getByTestId('own-continue'));
  await waitFor(() => expect(screen.getByTestId('consent-explain')).toBeTruthy());
  expect(screen.getByText(/sign in to HerSignal with smith@clinic.example/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('consent-agree'));
  await waitFor(() => expect(screen.getByTestId('connection-smith@clinic.example')).toBeTruthy());
  expect(await getConnections()).toEqual([expect.objectContaining({
    pro_id: 'smith@clinic.example', pro_name: 'Dr Smith', kind: 'provider', shared: [] })]);
  const json = JSON.stringify(screen.toJSON());
  expect(json.indexOf('"part-own"')).toBeLessThan(json.indexOf('connection-smith@clinic.example'));
});
