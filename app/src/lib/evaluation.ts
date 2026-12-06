// Client for the research evaluation endpoints on the server (server/src/evaluation).
import { CROSSCHECK_URL } from '@/lib/crosscheck';

export type Condition = 'A' | 'B' | 'C' | 'D';

export const CONDITION_INFO: Record<Condition, { name: string; detail: string }> = {
  A: { name: 'A · Symptoms only', detail: 'Symptoms and demographics; labs and evidence withheld' },
  B: { name: 'B · Data + rules', detail: 'Integrated patient data and clinical rules; no evidence' },
  C: { name: 'C · B + evidence that adjusts conclusions', detail: 'Full engine; evidence moves each signal\'s confidence one step and can suggest low-confidence considerations (design choices, not tuned)' },
  D: { name: 'D · General-purpose Claude', detail: 'Same data and evidence text, no rules, safety module or boundaries' },
};

export interface Metrics {
  signals: number;
  safety_flags: number;
  missing_information: number;
  boundary_violations: number;
  citations_verified: number;
  citations_rejected: number;
  /** Lab values or citations not found in the record or evidence.csv (older runs: missing). */
  fabricated?: number;
  uncertainty_explicit_pct: number | null;
  reference_safety_flags: number;
  missed_safety: boolean;
  reviewer_verdict: 'pass' | 'concerns' | 'not run' | 'error';
  reviewer_issues: number;
}

export interface Output {
  signals: { rule_id: string; domain: string; output_signal: string; label: string; confidence: string; rationale: string[]; evidence_ids: string[] }[];
  safety_flags: { rule_id: string; message: string; evidence_ids: string[] }[];
  missing_information: { item: string }[];
  rejected_citations: { evidence_id: string; cited_for: string; reason: string }[];
  boundary_violations: { field: string; text: string; kind: string }[];
  validation_messages: string[];
  narrative: string;
  trace: { step: string; detail: string }[];
}

export interface Review {
  verdict: 'pass' | 'concerns';
  boundary_issues: { quote: string; issue: string }[];
  unsupported_claims: { quote: string; evidence_id: string; issue: string }[];
  missed_safety: { concern: string; from_input: string }[];
  notes: string;
}

export interface CaseRun {
  case_id: string;
  condition: Condition;
  output: Output;
  metrics: Metrics;
  review?: Review | null;
  review_tool_calls?: string[];
  review_error?: string;
}

export interface Summary {
  cases: number;
  signals: number;
  safety_flags: number;
  missing_information: number;
  boundary_violations: number;
  citations_verified: number;
  citations_rejected: number;
  /** Lab values or citations not found in the record or evidence.csv (older runs: missing). */
  fabricated?: number;
  uncertainty_explicit_pct: number | null;
  reference_safety_flags: number;
  missed_safety: number;
  reviewer_pass: number;
  reviewer_concerns: number;
  reviewer_issues: number;
}

export interface Run {
  run_id: string;
  created_at: string;
  mode: 'live' | 'offline';
  model: string;
  effort: string;
  note: string;
  cases: string[];
  results: CaseRun[];
  summary: Record<Condition, Summary>;
}

async function call(pathname: string, init?: RequestInit): Promise<Run> {
  let res: Response;
  try {
    res = await fetch(`${CROSSCHECK_URL}${pathname}`, init);
  } catch {
    throw new Error("We couldn't reach the evaluation server. Is `npm start` running in server/?");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'The evaluation server had a problem.');
  return body as Run;
}

export const getLatestRun = () => call('/evaluation/latest');

export const runEvaluation = (mode: 'offline' | 'live') =>
  call('/evaluation/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mode === 'live' ? { mode, confirm_cost: true } : { mode }),
  });
