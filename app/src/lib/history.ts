// Plain summaries of what she reported in each assessment, and what changed since the one before.
// Only what she entered is shown; nothing is inferred.
import type { Answer, Answers } from '@/lib/questionnaire';
import type { Assessment } from '@/lib/storage';

const NONE = /^none of these$/i;

function list(a: Answer | undefined): string[] {
  if (Array.isArray(a)) return a.filter((x) => !NONE.test(x));
  return typeof a === 'string' && !NONE.test(a) ? [a] : [];
}

export interface Reported {
  hair: string[];
  symptoms: string[];
  duration: string | null;
  lifeStage: string | null;
}

export function reported(answers: Answers): Reported {
  const d = answers.hair_duration as { value?: number; unit?: string } | undefined;
  return {
    hair: list(answers.hair_pattern),
    symptoms: list(answers.symptoms),
    duration: d && typeof d === 'object' && d.value != null ? `${d.value} ${d.unit ?? ''}`.trim() : null,
    lifeStage: typeof answers.life_stage === 'string' ? answers.life_stage : null,
  };
}

export interface Changes { added: string[]; gone: string[] }

/** Hair changes and symptoms she reported now but not last time, and the reverse. */
export function changesSince(prev: Assessment, cur: Assessment): Changes {
  const a = reported(prev.answers), b = reported(cur.answers);
  const before = new Set([...a.hair, ...a.symptoms]);
  const now = new Set([...b.hair, ...b.symptoms]);
  return { added: [...now].filter((x) => !before.has(x)), gone: [...before].filter((x) => !now.has(x)) };
}

/** Suggested next check-in: four weeks after the last one. */
export function nextCheckIn(lastIso: string): Date {
  const d = new Date(lastIso);
  d.setDate(d.getDate() + 28);
  return d;
}

export const day = (iso: string | Date) =>
  new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });

/** Short date for tight spaces, e.g. "Nov 29". */
export const shortDay = (iso: string | Date) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
