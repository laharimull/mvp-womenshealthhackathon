// Reads the engine's output for the lab-request button and the "Which specialist might help" card. No medical
// logic of its own: every test and specialty comes from the engine output (rules.csv), only reworded.
import { type EngineOutput, plain } from '@/lib/engine';

const LAB_DOMAINS = new Set(['thyroid', 'iron', 'labs', 'biological']);

/** True when she has no lab results, or the engine shows a lab as missing or unclear (data_completeness gaps). */
export function labsMissing(output: EngineOutput | null | undefined, hasLabFiles = false): boolean {
  if (!output) return !hasLabFiles;
  if (!output.lab_context.length) return !hasLabFiles;
  if (output.lab_context.some((l) => l.status !== 'present')) return true;
  return output.data_gaps.some((g) => LAB_DOMAINS.has(g.domain.toLowerCase()) && g.status !== 'present');
}

/** The engine's tests_to_ask from her signals, each test once, in the engine's order and wording. */
export function testsToAsk(output: EngineOutput | null | undefined): string[] {
  const seen = new Map<string, string>();
  for (const s of output?.signals ?? []) {
    for (const t of s.tests_to_ask.split(';').map((x) => x.trim()).filter(Boolean)) {
      if (!seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
    }
  }
  return [...seen.values()];
}

export const hasSafetyFlag = (output: EngineOutput | null | undefined) => !!output?.safety_flags.length;

export type SpecialtyId = 'primary_care' | 'endocrinology' | 'gynecology' | 'dermatology';

/** Plain words for each specialty the engine names. Order = how they are listed (primary care first). */
export const SPECIALTIES: { id: SpecialtyId; pattern: RegExp; label: string }[] = [
  { id: 'primary_care', pattern: /\bprimary care\b/i, label: 'Primary care: a good first stop' },
  { id: 'endocrinology', pattern: /\bendocrinolog\w*/i, label: 'Endocrinologist: hormone and thyroid specialist' },
  { id: 'gynecology', pattern: /\bgyn(?:a)?ecolog\w*/i, label: 'Gynecologist: periods and menopause' },
  { id: 'dermatology', pattern: /\bdermatolog\w*/i, label: 'Dermatologist: hair and scalp' },
];

/** Words in a specialty value that join or qualify specialties, not specialties themselves. */
const CONNECTIVES = /\b(?:or|then|and|if|persistent|heavy|periods|menopause|care)\b|[(),;]/gi;

export interface SpecialistSuggestion {
  id: SpecialtyId;
  label: string;
  /** The signals and safety flags (her wording) whose specialty names it. */
  relatedTo: string[];
  /** The engine's own specialty phrases that name it, e.g. "Primary care (gynecology if heavy periods)". */
  engineWording: string[];
}

/** What's left of a specialty value after the known specialties and connecting words are removed ("" = fully mapped). */
export function unmappedPart(value: string): string {
  let rest = value;
  for (const s of SPECIALTIES) rest = rest.replace(new RegExp(s.pattern.source, 'gi'), ' ');
  return rest.replace(CONNECTIVES, ' ').replace(/\s+/g, ' ').trim();
}

/** Specialists named by the engine for her signals and safety flags, in plain words, plus any value not mapped. */
export function specialists(output: EngineOutput | null | undefined): { suggestions: SpecialistSuggestion[]; unmapped: string[] } {
  const items = [
    ...(output?.safety_flags ?? []).map((f) => ({ specialty: f.specialty, what: plain(f.message) })),
    ...(output?.signals ?? []).map((s) => ({ specialty: s.specialty, what: plain(s.output_signal) })),
  ].filter((x) => x.specialty?.trim());
  const suggestions: SpecialistSuggestion[] = [];
  for (const sp of SPECIALTIES) {
    const hits = items.filter((x) => sp.pattern.test(x.specialty));
    if (!hits.length) continue;
    suggestions.push({
      id: sp.id, label: sp.label,
      relatedTo: [...new Set(hits.map((h) => h.what))],
      engineWording: [...new Set(hits.map((h) => h.specialty))],
    });
  }
  const unmapped = [...new Set(items.map((x) => x.specialty).filter((v) => unmappedPart(v) !== ''))];
  return { suggestions, unmapped };
}
