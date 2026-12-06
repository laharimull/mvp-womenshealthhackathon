// Lab result uploads: photos and PDFs of a woman's own lab reports, kept on this device only.
// The app stores the files; it does not read the values in them (yet).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

export type LabKind = 'image' | 'pdf';

export interface LabUpload {
  id: string;
  kind: LabKind;
  /** File name shown to her, e.g. "ferritin_march.pdf" or "Photo, 6 Dec 2026". */
  name: string;
  /** Where the copy lives: a file:// URI in the app's documents on a phone, a data: URI on the web. */
  uri: string;
  added_at: string;
}

/** A file just picked from the camera, photo library or Files, before it is saved. */
export interface PickedFile {
  uri: string;
  kind: LabKind;
  name?: string | null;
}

const LABS_KEY = 'hairhealth.labs';
const FOLDER = 'lab-uploads';

export async function getLabs(): Promise<LabUpload[]> {
  const raw = await AsyncStorage.getItem(LABS_KEY);
  return raw ? (JSON.parse(raw) as LabUpload[]) : [];
}

async function setLabs(labs: LabUpload[]): Promise<void> {
  await AsyncStorage.setItem(LABS_KEY, JSON.stringify(labs));
}

function newId(): string {
  return `lab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function defaultName(kind: LabKind, date: Date): string {
  const day = date.toLocaleDateString(undefined, { dateStyle: 'medium' });
  return kind === 'pdf' ? `Lab report, ${day}` : `Photo, ${day}`;
}

/** Web: picked files are blob: URIs that die on reload, so keep the bytes as a data: URI. */
async function toDataUri(uri: string): Promise<string> {
  if (uri.startsWith('data:')) return uri;
  const blob = await (await fetch(uri)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Phone: picker results sit in a cache the system may clear, so copy them into the app's documents. */
async function copyIntoApp(uri: string, id: string, kind: LabKind, folderName = FOLDER): Promise<string> {
  const folder = new Directory(Paths.document, folderName);
  folder.create({ idempotent: true });
  const dest = new File(folder, `${id}.${kind === 'pdf' ? 'pdf' : 'jpg'}`);
  await new File(uri).copy(dest);
  return dest.uri;
}

/** Keeps a picked image on this device (data: URI on the web, a copy in the app's documents on a phone). */
export async function keepImage(uri: string, id: string, folderName: string): Promise<string> {
  return Platform.OS === 'web' ? toDataUri(uri) : copyIntoApp(uri, id, 'image', folderName);
}

/** Deletes a kept file (phone only; on the web the data lives in storage). */
export function deleteKeptFile(uri: string): void {
  if (Platform.OS === 'web') return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
}

/** Saves a picked photo or PDF and returns the updated list, newest first. */
export async function addLab(picked: PickedFile, now = new Date()): Promise<LabUpload[]> {
  const id = newId();
  const uri = Platform.OS === 'web' ? await toDataUri(picked.uri) : await copyIntoApp(picked.uri, id, picked.kind);
  const lab: LabUpload = {
    id,
    kind: picked.kind,
    name: picked.name?.trim() || defaultName(picked.kind, now),
    uri,
    added_at: now.toISOString(),
  };
  const labs = [lab, ...(await getLabs())];
  await setLabs(labs);
  return labs;
}

function deleteFile(lab: LabUpload): void {
  if (Platform.OS === 'web') return;
  try {
    const f = new File(lab.uri);
    if (f.exists) f.delete();
  } catch {
    // Already gone: nothing to clean up.
  }
}

/** Removes one upload (and its file) and returns the updated list. */
export async function removeLab(id: string): Promise<LabUpload[]> {
  const labs = await getLabs();
  labs.filter((l) => l.id === id).forEach(deleteFile);
  const rest = labs.filter((l) => l.id !== id);
  await setLabs(rest);
  return rest;
}

/** Removes every upload and its file (used on sign-out). */
export async function clearLabs(): Promise<void> {
  (await getLabs()).forEach(deleteFile);
  await AsyncStorage.removeItem(LABS_KEY);
}
