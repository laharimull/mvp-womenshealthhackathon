// Lab uploads: picking a PDF or photo saves it on the device and lists it; remove asks twice.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import LabsScreen from '@/app/labs';
import { clearLabs, getLabs } from '@/lib/labs';

const mockFiles = new Set<string>();

jest.mock('expo-router', () => {
  const React = require('react');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
    useFocusEffect: (cb: () => void) => React.useEffect(cb, []),
  };
});

jest.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    create() {}
  }
  class File extends Directory {
    get exists() { return mockFiles.has(this.uri); }
    async copy(dest: File) { mockFiles.add(dest.uri); }
    delete() { mockFiles.delete(this.uri); }
    async preview() {}
  }
  return { Directory, File, Paths: { document: { uri: 'file:///docs' } } };
});

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));

beforeEach(async () => {
  await AsyncStorage.clear();
  mockFiles.clear();
});

test('starts empty', async () => {
  await render(<LabsScreen />);
  expect(await screen.findByText(/Nothing added yet/)).toBeTruthy();
});

test('choosing a PDF saves a copy in the app and lists it', async () => {
  (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cache/ferritin.pdf', name: 'ferritin_march.pdf' }],
  });
  await render(<LabsScreen />);
  await fireEvent.press(await screen.findByTestId('lab-choose-pdf'));

  expect(await screen.findByText('ferritin_march.pdf')).toBeTruthy();
  expect(screen.getByText('Your lab results (1)')).toBeTruthy();
  const [lab] = await getLabs();
  expect(lab.kind).toBe('pdf');
  expect(lab.uri.startsWith('file:///docs/lab-uploads/')).toBe(true);
  expect(mockFiles.has(lab.uri)).toBe(true);
});

test('a photo without a file name gets a readable default name', async () => {
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cache/img.jpg', fileName: null }],
  });
  await render(<LabsScreen />);
  await fireEvent.press(await screen.findByTestId('lab-choose-photo'));
  expect(await screen.findByText(/^Photo, /)).toBeTruthy();
});

test('cancelling the picker adds nothing', async () => {
  (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({ canceled: true, assets: null });
  await render(<LabsScreen />);
  await fireEvent.press(await screen.findByTestId('lab-choose-pdf'));
  expect(await getLabs()).toHaveLength(0);
});

test('camera permission denied shows a message and adds nothing', async () => {
  (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValue({ granted: false });
  await render(<LabsScreen />);
  await fireEvent.press(await screen.findByTestId('lab-take-photo'));
  expect(await screen.findByTestId('labs-error')).toBeTruthy();
  expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
  expect(await getLabs()).toHaveLength(0);
});

test('remove needs a second tap and deletes the file', async () => {
  (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cache/tsh.pdf', name: 'tsh.pdf' }],
  });
  await render(<LabsScreen />);
  await fireEvent.press(await screen.findByTestId('lab-choose-pdf'));
  const [lab] = await getLabs();

  await fireEvent.press(screen.getByTestId(`lab-remove-${lab.id}`));
  expect(screen.getByText('Tap again to remove')).toBeTruthy();
  expect(await getLabs()).toHaveLength(1);

  await fireEvent.press(screen.getByTestId(`lab-remove-${lab.id}`));
  expect(await screen.findByText(/Nothing added yet/)).toBeTruthy();
  expect(mockFiles.has(lab.uri)).toBe(false);
});

test('clearLabs (sign-out) deletes every file', async () => {
  (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cache/a.pdf', name: 'a.pdf' }],
  });
  await render(<LabsScreen />);
  await fireEvent.press(await screen.findByTestId('lab-choose-pdf'));
  expect(mockFiles.size).toBe(1);
  await clearLabs();
  expect(mockFiles.size).toBe(0);
  expect(await getLabs()).toHaveLength(0);
});
