// Client for the engine routes on the server (server/src/engine). The engine is rule-based and needs no API key.
// When the server can't be reached, saved condition C output for SAN-001…005 (server/engine_outputs) is used.
import { SAVED_OUTPUTS } from '@/assets/data/engine';
import { CROSSCHECK_URL } from '@/lib/crosscheck';
import { currentAnswers } from '@/lib/questionnaire';
import { setAssessmentEngine } from '@/lib/storage';
import type { AnswersDoc } from '@/lib/questionnaire';

export interface Signal {
  rule_id: string;
  domain: string;
  output_signal: string;
  confidence: string;
  rationale: string[];
  evidence_ids: string[];
  tests_to_ask: string;
  specialty: string;
  advocacy_question: string;
  uncertainty_note: string;
  /** Condition C only: how the evidence behind it moved its confidence. */
  confidence_adjustment?: ConfidenceAdjustment;
}

export interface ConfidenceAdjustment {
  before: string;
  adjustment: 'raised' | 'lowered' | 'kept';
  reason: string;
  evidence: { evidence_id: string; source: string; strength: 'strong' | 'weak' | 'neutral' }[];
}

/** Condition C only: a consideration an evidence-database row suggests where no rule raised a signal (low confidence). */
export interface SuggestedConsideration {
  domain: string;
  consideration: string;
  label: 'suggested by evidence';
  confidence: 'low';
  evidence_id: string;
  threshold_id: string;
  biomarker: string;
  her_value: string;
  threshold: string;
  applies_when: string;
  matched_concepts: string[];
  source: string;
  status: string;
  citation: string;
  link: string;
  claim: string;
  output_scope: string;
  /** Approved for patient and clinician output; otherwise provider brief only. */
  patient_safe: boolean;
}

export interface SafetyFlag {
  rule_id: string;
  message: string;
  evidence_ids: string[];
  specialty: string;
  rationale: string[];
}

export interface LabContext {
  test: string;
  value: number | null;
  unit: string | null;
  status: string;
  age_band: string | null;
  p2_5: number | null;
  p97_5: number | null;
  position: 'below' | 'within' | 'above' | null;
  text: string;
}

export interface CitedEvidence {
  evidence_id: string;
  citation: string;
  identifier: string;
  claim: string;
  read_status: string;
  review_status: string;
  title: string | null;
  journal: string | null;
  year: number | null;
  url: string | null;
  /** 1-minute plain-language summary ("" when not written yet). */
  summary_text: string;
  summary_status: 'draft' | 'verified';
  verified_by: string;
  /** What this patient's output cites it for (rule wording). */
  cited_for: string[];
}

/** A threshold from the evidence database that her record meets, with her value copied from the record. */
export interface ThresholdMatch {
  threshold_id: string;
  kind: 'lab' | 'age';
  biomarker: string;
  threshold: string;
  her_value: string;
  applies_when: string;
}

/** An evidence database v0.1.1 row matched to her record (condition C; provider brief only; DRAFT). */
export interface RetrievedEvidence {
  evidence_id: string;
  source: string;
  status: string;
  citation: string;
  link: string;
  claim: string;
  type: string;
  output_scope: string;
  clinician_only: boolean;
  domain_primary: string;
  domains_linked: string[];
  group: 'cross_domain' | 'iron' | 'thyroid' | 'midlife';
  score: number;
  matched_concepts: string[];
  threshold_matches: ThresholdMatch[];
  /** The signals in this output it is linked to (rule wording). */
  supports: string[];
  related: { evidence_id: string; relation: string; note: string }[];
}

export interface RetrievedCitation { evidence_id: string; cited_for: string; domain: string }

export interface EngineOutput {
  case_id: string;
  condition: string;
  synthetic: boolean;
  signals: Signal[];
  safety_flags: SafetyFlag[];
  missing_information: { rule_id: string; item: string; question: string }[];
  advocacy_questions: string[];
  care_navigation: string[];
  out_of_scope: string[];
  /** Symptoms this tool doesn't assess; shown above the signals. Absent in outputs saved before 2026-12-06. */
  not_assessed?: string[];
  lab_context: LabContext[];
  cited_evidence: CitedEvidence[];
  /** Evidence database rows matched to her record: provider brief only. Absent in outputs saved before this was added. */
  retrieved_evidence?: RetrievedEvidence[];
  retrieved_citations?: RetrievedCitation[];
  /** Condition C only; patient views show only patient-safe ones. */
  suggested_considerations?: SuggestedConsideration[];
  data_gaps: { domain: string; item: string; status: string; line: string }[];
  validation_messages: string[];
  narrative: string;
  disclaimer: string;
}

export interface EngineResponse {
  /** "live": just computed by the server. "saved": the stored output for a development patient. */
  source: 'live' | 'saved';
  output: EngineOutput;
  /** Lab values or citations not found in the record or evidence.csv (should always be empty). */
  fabrication: { kind: string; where: string; detail: string }[];
  record?: { timeline?: TimelineRow[] };
}

export interface TimelineRow {
  month: number;
  date: string;
  category: string;
  measure: string;
  value: number | string | null;
  unit: string | null;
  status?: string;
}

export const SAVED: Record<string, EngineResponse> = Object.fromEntries(
  (SAVED_OUTPUTS as (EngineResponse & { record_id: string })[]).map((s) => [s.record_id, s]),
);

export class EngineUnavailable extends Error {}

async function call(pathname: string, init?: RequestInit): Promise<EngineResponse> {
  let res: Response;
  try {
    res = await fetch(`${CROSSCHECK_URL}${pathname}`, init);
  } catch {
    throw new EngineUnavailable("We couldn't reach the analysis service.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'The analysis service had a problem.');
  return body as EngineResponse;
}

/** Sends her finished answers to the engine (converted to a record on the server). */
export function analyseAnswers(doc: AnswersDoc): Promise<EngineResponse> {
  return call('/engine/intake', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(doc),
  });
}

/** Runs the engine on a saved check-in's answers and stores the result with it, on this device. */
export async function analyseCheckIn(recordId: string, doc: AnswersDoc,
  analyse: (doc: AnswersDoc) => Promise<EngineResponse> = analyseAnswers): Promise<EngineResponse> {
  const res = await analyse({ ...doc, answers: currentAnswers(doc.answers) });
  await setAssessmentEngine(recordId, { output: res.output, received_at: new Date().toISOString() });
  return res;
}

/** Message shown when the analysis server can't be reached, with what to do about it. */
export const SERVER_HELP =
  "The analysis runs on a computer, not on the phone. Start the server on the same computer as Expo " +
  "(cd server, then npm start), keep the phone on the same Wi-Fi, then tap Try again.";

/** Engine output for a development patient: live from the server, or the saved output if it can't be reached. */
export async function caseOutput(id: string): Promise<EngineResponse> {
  try {
    return await call(`/engine/case/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof EngineUnavailable && SAVED[id]) return SAVED[id];
    throw error;
  }
}

/** "iron" -> "Iron"; "midlife" -> "Midlife transition". */
export function domainName(domain: string): string {
  const names: Record<string, string> = {
    iron: 'Iron', thyroid: 'Thyroid', midlife: 'Midlife transition', safety: 'Needs prompt attention',
    timing: 'Timing', autoimmune_thyroid: 'Autoimmune thyroid', reproductive: 'Reproductive history', all: 'General',
  };
  return names[domain] ?? domain.charAt(0).toUpperCase() + domain.slice(1);
}

/** Rule wording like "possible_iron_deficiency_contributing" or "SAFETY: ferritin_very_low" -> plain words. */
export function plain(s: string): string {
  const t = s.replace(/^SAFETY:\s*/, '').replace(/_/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
