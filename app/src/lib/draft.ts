// An unfinished assessment, saved on this device after every change so she can continue later.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { emptyState, type IntakeState, ringSegments } from '@/lib/questionnaire';

export interface Draft {
  state: IntakeState;
  step: number;
  accepted: string[];
  updated_at: string;
}

const DRAFT_KEY = 'hersignal.assessment_draft';

export async function getDraft(): Promise<Draft | null> {
  const raw = await AsyncStorage.getItem(DRAFT_KEY);
  return raw ? (JSON.parse(raw) as Draft) : null;
}

export async function saveDraft(d: Omit<Draft, 'updated_at'>): Promise<void> {
  await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, updated_at: new Date().toISOString() }));
}

export async function clearDraft(): Promise<void> {
  await AsyncStorage.removeItem(DRAFT_KEY);
}

/** True once she has entered anything worth keeping. */
export function hasContent(s: IntakeState): boolean {
  const e = emptyState();
  return Object.keys(s.answers).length > 0 || Object.keys(s.labs).length > 0 || JSON.stringify(s.other) !== JSON.stringify(e.other);
}

/** Share of sections complete, 0–100 (same as the ring). */
export function percentDone(s: IntakeState): number {
  const segs = ringSegments(s);
  return Math.round((segs.filter((x) => x.complete).length / segs.length) * 100);
}
