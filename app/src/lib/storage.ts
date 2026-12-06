// Mock auth and on-device history. Demo only: nothing leaves the device except the cross-check call.
// One client's data per device ("the owner"). Signing out keeps it, so a stylist or provider she connected with
// can sign in on this device and see what she chose to share; "Delete my data" (Sharing screen) erases it.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { clearDraft } from '@/lib/draft';
import { clearLabs } from '@/lib/labs';
import { forgetProfilePhoto } from '@/lib/profilePhoto';
import { forgetRequests } from '@/lib/requests';
import { forgetSalonRecords } from '@/lib/salon';
import { accountId, forgetClient, registerAccount } from '@/lib/sharing';

import type { Answers } from '@/lib/questionnaire';

export type Role = 'consumer' | 'provider' | 'stylist';

export const ROLES: { role: Role; label: string; description: string }[] = [
  { role: 'consumer', label: 'Woman Tracking My Health', description: 'Notice changes early and bring clear notes to your provider' },
  { role: 'provider', label: 'Healthcare Provider', description: 'Review patients who share their information' },
  { role: 'stylist', label: 'Stylist', description: 'Salon observations and care connections' },
];

export interface User {
  name: string;
  email: string;
  role: Role;
}

export interface Assessment {
  record_id: string;
  created_at: string;
  answers: Answers;
  accepted_suggestions: string[];
  /** Names of lab report files saved on "My lab results" when she finished (the files stay on the device). */
  lab_files?: string[];
  labs_entered?: number;
  /** The full answers sent to the engine, kept so the analysis can be run again if the server wasn't reachable. */
  doc?: import('@/lib/questionnaire').AnswersDoc;
  /** Her own note about this check-in (optional). */
  note?: string;
  /** Engine output for these answers, when the server could be reached (rule-based; stays on the device). */
  engine?: { output: import('@/lib/engine').EngineOutput; received_at: string } | null;
}

const USER_KEY = 'hairhealth.user';
const ASSESSMENTS_KEY = 'hairhealth.assessments';
const OWNER_KEY = 'hairhealth.owner';

export async function getUser(): Promise<User | null> {
  const raw = await AsyncStorage.getItem(USER_KEY);
  return raw ? (JSON.parse(raw) as User) : null;
}

/** The client whose data is on this device (her email, lower-case), if any. */
export async function getOwner(): Promise<string | null> {
  return AsyncStorage.getItem(OWNER_KEY);
}

/** Why this sign-up can't go ahead, or null. A second client can't take over another client's data. */
export async function signUpProblem(user: User): Promise<string | null> {
  const owner = await getOwner();
  if (user.role === 'consumer' && owner && owner !== accountId(user.email)) {
    return 'This demo device already holds another person\'s hair-health data. Sign in with her email, or ask her to use "Delete my data" on her Sharing screen first.';
  }
  return null;
}

export async function saveUser(user: User): Promise<void> {
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  await registerAccount(user);
  if (user.role === 'consumer' && !(await getOwner())) await AsyncStorage.setItem(OWNER_KEY, accountId(user.email));
}

/** Signs out only. Her data, sharing choices and consent log stay on this device. */
export async function signOut(): Promise<void> {
  await AsyncStorage.removeItem(USER_KEY);
}

/** Erases the client's data on this device: assessments, profile photo, lab files, connections, consent log, salon records, lab requests. */
export async function deleteMyData(clientId: string): Promise<void> {
  await clearLabs();
  await clearDraft();
  await forgetProfilePhoto(clientId);
  await forgetSalonRecords(clientId);
  await forgetRequests(clientId);
  await forgetClient(clientId);
  await AsyncStorage.multiRemove([ASSESSMENTS_KEY, OWNER_KEY, USER_KEY]);
}

export async function getAssessments(): Promise<Assessment[]> {
  const raw = await AsyncStorage.getItem(ASSESSMENTS_KEY);
  return raw ? (JSON.parse(raw) as Assessment[]) : [];
}

export async function addAssessment(a: Assessment): Promise<void> {
  const all = await getAssessments();
  await AsyncStorage.setItem(ASSESSMENTS_KEY, JSON.stringify([a, ...all]));
}

export async function setAssessmentEngine(recordId: string, engine: NonNullable<Assessment['engine']>): Promise<void> {
  const all = await getAssessments();
  await AsyncStorage.setItem(ASSESSMENTS_KEY, JSON.stringify(all.map((a) => (a.record_id === recordId ? { ...a, engine } : a))));
}

/** Saves (or clears) her personal note on one assessment. */
export async function setAssessmentNote(recordId: string, note: string): Promise<void> {
  const all = await getAssessments();
  await AsyncStorage.setItem(ASSESSMENTS_KEY, JSON.stringify(all.map((a) =>
    a.record_id === recordId ? { ...a, note: note.trim() || undefined } : a)));
}

/** Changes her display name (email stays: it identifies her sharing and consent records). */
export async function renameUser(name: string): Promise<void> {
  const u = await getUser();
  if (!u || !name.trim()) return;
  await saveUser({ ...u, name: name.trim() });
}

export function homeFor(role: Role): '/consumer' | '/provider' | '/stylist' {
  return role === 'consumer' ? '/consumer' : role === 'provider' ? '/provider' : '/stylist';
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
