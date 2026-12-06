// Salon records about a client: check-in messages with a stylist, observations recorded at visits, and photos.
// Stored on this device only. Stylist and provider screens never import this file: they go through
// src/lib/access.ts, which checks the client's consent first. The client's own screens may read it directly.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { deleteKeptFile } from '@/lib/labs';

/** Areas and what can be seen there. Visible changes only: no causes, no diagnoses. Extend here. */
export const AREAS = ['Crown', 'Part line', 'Temples / front hairline', 'Nape', 'Edges'] as const;
export const FINDINGS = ['Shedding', 'Breakage', 'Thinning / less density', 'More scalp visible'] as const;
export type Area = (typeof AREAS)[number];
export type Finding = (typeof FINDINGS)[number];

export interface Message { id: string; client_id: string; pro_id: string; from: 'client' | 'pro'; text: string; at: string }
export interface Observation {
  id: string; client_id: string; pro_id: string; pro_name: string; at: string;
  seen: { area: Area; finding: Finding }[];
  note: string;
}
export interface Photo { id: string; client_id: string; pro_id: string; pro_name: string; uri: string; at: string }

const KEYS = { messages: 'hairhealth.messages', observations: 'hairhealth.observations', photos: 'hairhealth.photos' } as const;

async function read<T>(key: string): Promise<T[]> {
  const raw = await AsyncStorage.getItem(key);
  return raw ? (JSON.parse(raw) as T[]) : [];
}
async function append<T>(key: string, item: T): Promise<T> {
  await AsyncStorage.setItem(key, JSON.stringify([...(await read<T>(key)), item]));
  return item;
}
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export async function getMessages(clientId: string, proId: string): Promise<Message[]> {
  return (await read<Message>(KEYS.messages)).filter((m) => m.client_id === clientId && m.pro_id === proId);
}
export const addMessage = (m: Message) => append(KEYS.messages, m);

export async function getObservations(clientId: string): Promise<Observation[]> {
  return (await read<Observation>(KEYS.observations)).filter((o) => o.client_id === clientId).sort((a, b) => b.at.localeCompare(a.at));
}
export const addObservationRecord = (o: Observation) => append(KEYS.observations, o);

export async function getPhotos(clientId: string): Promise<Photo[]> {
  return (await read<Photo>(KEYS.photos)).filter((p) => p.client_id === clientId).sort((a, b) => b.at.localeCompare(a.at));
}
export const addPhotoRecord = (p: Photo) => append(KEYS.photos, p);

/** Removes everything about a client (used by "Delete my data"). */
export async function forgetSalonRecords(clientId: string): Promise<void> {
  for (const key of Object.values(KEYS)) {
    const all = await read<{ client_id: string; uri?: string }>(key);
    all.filter((x) => x.client_id === clientId && x.uri).forEach((x) => deleteKeptFile(x.uri!));
    await AsyncStorage.setItem(key, JSON.stringify(all.filter((x) => x.client_id !== clientId)));
  }
}
