// Loads development cases, the draft rules and the evidence file. Deterministic, no LLM.
// Held-out guard (brief rule 6): anything under held_out/ or answer_key/ is refused unless EVAL_MODE=1.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DATA_LAYER, parseCsv } from "../data.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(here, "../../..");
export const RULES_DIR = path.join(REPO, "drafts", "rules_evidence");
export const DEV_CASES = ["SAN-001", "SAN-002", "SAN-003", "SAN-004", "SAN-005"] as const;

export class HeldOutError extends Error {}

export interface Lab {
  test: string;
  value: number | string | null;
  unit: string | null;
  unit_reported?: string | null;
  status: string;
  reference: { age_band: string; "p2.5": number; median: number; "p97.5": number } | null;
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

export interface CaseRecord {
  record_id: string;
  record_type?: string;
  patient: { age: number | null; age_band: string | null; life_stage: string | null; pregnancy_status?: string | null };
  patient_reported: {
    hair_concern?: string | null;
    duration?: string | null;
    symptoms?: string[];
    history?: string[];
    prior_care?: string | null;
    referral_status?: string | null;
  };
  biological?: Lab[];
  timeline?: TimelineRow[];
  reproductive?: Record<string, { value: unknown; status: string }>;
  concepts?: string[];
}

export function readGuarded(file: string): string {
  const parts = path.resolve(file).split(path.sep);
  if ((parts.includes("held_out") || parts.includes("answer_key")) && process.env.EVAL_MODE !== "1") {
    throw new HeldOutError(`Refusing to read ${file}: held-out data needs EVAL_MODE=1 (brief rule 6)`);
  }
  return readFileSync(file, "utf8");
}

/** Condition A gets the symptoms-and-demographics bundle; B, C and D get the full bundle (same data). */
export function loadCase(id: string, condition: "A" | "B" | "C" | "D"): CaseRecord {
  const bundle = condition === "A" ? "condition_A" : "condition_BCD";
  return JSON.parse(readGuarded(path.join(DATA_LAYER, "bundles", bundle, "development", `${id}.json`)));
}

export interface Rule {
  rule_id: string;
  domain: string;
  rule_type: string;
  inputs_required: string;
  logic: string;
  output_signal: string;
  confidence: string;
  evidence_ids: string[];
  tests_to_ask: string;
  specialty: string;
  advocacy_question: string;
  if_missing: string;
  applies_to_conditions: string[];
  uncertainty_note: string;
  review_status: string;
}

export interface EvidenceItem {
  evidence_id: string;
  domain: string;
  citation: string;
  identifier: string;
  claim_supported: string;
  population: string;
  strength: string;
  notes: string;
  read_status: string;
}

export interface Knowledge {
  rules: Map<string, Rule>;
  evidence: Map<string, EvidenceItem>;
  terms: Map<string, string[]>;
}

const split = (s: string) => s.split(";").map((x) => x.trim()).filter(Boolean);

export function loadKnowledge(dir = RULES_DIR): Knowledge {
  const read = (f: string) => parseCsv(readFileSync(path.join(dir, f), "utf8"));
  const rules = new Map<string, Rule>();
  for (const r of read("rules.csv")) {
    rules.set(r.rule_id, {
      ...(r as unknown as Rule),
      evidence_ids: split(r.evidence_ids),
      applies_to_conditions: split(r.applies_to_conditions),
    });
  }
  const evidence = new Map<string, EvidenceItem>();
  for (const e of read("evidence.csv")) evidence.set(e.evidence_id, e as unknown as EvidenceItem);
  const terms = new Map<string, string[]>();
  for (const t of read("symptom_terms.csv")) terms.set(t.term_group, [...(terms.get(t.term_group) ?? []), t.term.toLowerCase()]);
  return { rules, evidence, terms };
}
