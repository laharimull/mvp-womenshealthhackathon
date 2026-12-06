// Client for the cross-check server (server/). The Claude API key lives only on that server.
import Constants from 'expo-constants';

import type { AnswerType, Answers } from '@/lib/questionnaire';

/**
 * Where the server is. EXPO_PUBLIC_CROSSCHECK_URL wins. Otherwise, on a phone in Expo Go (LAN mode), the server is
 * assumed to run on the same computer as Expo, so its address is taken from Expo's own (hostUri "192.168.1.20:8081").
 * "localhost" on a phone means the phone itself, which is why it can't be the default there.
 */
export function serverUrl(env: string | undefined = process.env.EXPO_PUBLIC_CROSSCHECK_URL,
  hostUri: string | undefined = Constants.expoConfig?.hostUri): string {
  if (env?.trim()) return env.trim().replace(/\/$/, '');
  const host = hostUri?.split(':')[0];
  if (host && /^\d{1,3}(\.\d{1,3}){3}$/.test(host) && host !== '127.0.0.1') return `http://${host}:8787`;
  return 'http://localhost:8787';
}

export const CROSSCHECK_URL = serverUrl();

export interface Suggestion {
  concept_id: string;
  concept_name: string;
  supporting_words: string;
  confirm_question: string;
  is_red_flag: boolean;
  apply: { question_id: string; answer_type: AnswerType; label: string };
  /** "claude", or "keyword match" when the server has no API key. */
  source: 'claude' | 'keyword match';
}

export async function requestCrossCheck(transcript: string, answers: Answers): Promise<Suggestion[]> {
  let res: Response;
  try {
    res = await fetch(`${CROSSCHECK_URL}/cross-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript, answers }),
    });
  } catch {
    throw new Error("We couldn't reach the cross-check service. Your answers are still saved here.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'The cross-check service had a problem. Please try again.');
  return (body.suggestions ?? []) as Suggestion[];
}
