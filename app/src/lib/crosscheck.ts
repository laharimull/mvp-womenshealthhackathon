// Client for the cross-check server (server/). The Claude API key lives only on that server.
import type { AnswerType, Answers } from '@/lib/questionnaire';

export const CROSSCHECK_URL = process.env.EXPO_PUBLIC_CROSSCHECK_URL ?? 'http://localhost:8787';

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
