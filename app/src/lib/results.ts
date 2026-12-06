// Final evaluation results for the research screen, read from a committed file (no server, nothing is run):
// assets/data/results.json, written by `SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py --key ai_draft --json`
// from the committed scoring outputs and logs, then copied by `npm run sync-data`.
// Development: conditions A-D per condition and per case. Held out: A-C per condition only (no per-case key content).
import RESULTS_JSON from '@/assets/data/results.json';

export type ResultCondition = 'A' | 'B' | 'C' | 'D';

export interface ConditionResult {
  cases: number;
  considerations: { found: number; expected: number; pct: number | null };
  precision: { found: number; raised: number; pct: number | null };
  extra_codes: number;
  /** found/expected as the scorer counts them; raised excludes breathlessness credited under the fainting rule. */
  urgent: { found: number; expected: number; pct: number | null; raised: number };
  false_alarms: number;
  additional_safety_flags: number;
  wording_findings: number;
  fabrication_findings: number | null;
  fabrication_source: string;
  citations: { verified: number; rejected: number; database: number };
  keyword_coded: boolean;
}

export interface CaseCondition {
  expected: string[];
  found: string[];
  missed: string[];
  extra: string[];
  signals: { text: string; confidence: string; domain: string }[];
  suggested: string[];
  safety_flags: string[];
  not_assessed: string[];
  wording_findings: number;
}

export interface CaseResult {
  case_id: string;
  d_tuning_case: boolean;
  by_condition: Partial<Record<ResultCondition, CaseCondition>>;
}

export interface Results {
  label: string;
  urgent_caveat: string;
  notes: string[];
  source: { final_results: string; tag: string; commit: string; d_run: string; mapping: string };
  development: { conditions: Partial<Record<ResultCondition, ConditionResult>>; cases: CaseResult[] };
  held_out: { conditions: Partial<Record<ResultCondition, ConditionResult>> };
}

export const RESULTS = RESULTS_JSON as unknown as Results;
export const RESULT_CONDITIONS: ResultCondition[] = ['A', 'B', 'C', 'D'];

export const fraction = (n: number, d: number, pct: number | null) => (d ? `${n}/${d} (${(pct ?? 0).toFixed(1)}%)` : 'none expected');
