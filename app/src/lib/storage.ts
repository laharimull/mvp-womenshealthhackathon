// Mock auth and on-device history. Demo only: nothing leaves the device except the cross-check call.
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Answers } from '@/lib/questionnaire';

export type Role = 'consumer' | 'provider' | 'stylist';

export const ROLES: { role: Role; label: string; description: string }[] = [
  { role: 'consumer', label: 'Woman tracking my hair health', description: 'Notice changes early and bring clear notes to your provider' },
  { role: 'provider', label: 'Healthcare provider', description: 'Review patients who share their information' },
  { role: 'stylist', label: 'Stylist / aesthetic counselor', description: 'Salon observations and care connections' },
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
  /** Engine output for these answers, when the server could be reached (rule-based; stays on the device). */
  engine?: { output: import('@/lib/engine').EngineOutput; received_at: string } | null;
}

const USER_KEY = 'hairhealth.user';
const ASSESSMENTS_KEY = 'hairhealth.assessments';

export async function getUser(): Promise<User | null> {
  const raw = await AsyncStorage.getItem(USER_KEY);
  return raw ? (JSON.parse(raw) as User) : null;
}

export async function saveUser(user: User): Promise<void> {
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
}

export async function signOut(): Promise<void> {
  await AsyncStorage.multiRemove([USER_KEY, ASSESSMENTS_KEY]);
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

export function homeFor(role: Role): '/consumer' | '/provider' | '/stylist' {
  return role === 'consumer' ? '/consumer' : role === 'provider' ? '/provider' : '/stylist';
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
