// Loads development cases, the draft rules and the evidence file. Deterministic, no LLM.
// Held-out guard (brief rule 6):
//  - answer_key/ is ALWAYS refused here. Only the scoring script reads it (SCORING_ANSWER_KEY=1, in Python).
//  - held_out/ records are refused unless ENGINE_HELD_OUT=1 (for the final evaluation run only).
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DATA_LAYER, parseCsv } from "../data.ts";
import { type EvidenceDb, loadEvidenceDb } from "./evidence_db.ts";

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
  month: number | null;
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
  reproductive?: Record<string, { value: string | number | null; code?: number | null; status: string }>;
  concepts?: string[];
  data_completeness?: Record<string, { item: string; status: string; line: string | null }[]>;
}

export type Split = "development" | "held_out";

export function readGuarded(file: string, env: NodeJS.ProcessEnv = process.env): string {
  const parts = path.resolve(file).split(path.sep);
  if (parts.includes("answer_key")) {
    throw new HeldOutError(`Refusing to read ${file}: the engine never reads the answer key (only the scoring script does)`);
  }
  if (parts.includes("held_out") && env.ENGINE_HELD_OUT !== "1") {
    throw new HeldOutError(`Refusing to read ${file}: held-out records need ENGINE_HELD_OUT=1 (final evaluation only)`);
  }
  return readFileSync(file, "utf8");
}

/** Condition A gets the symptoms-and-demographics bundle; B, C and D get the full bundle (same data). */
export function loadCase(id: string, condition: "A" | "B" | "C" | "D", split: Split = "development", env: NodeJS.ProcessEnv = process.env): CaseRecord {
  if (!/^[A-Z]+-\d+$/.test(id)) throw new Error(`Not a record ID: ${id}`);
  const bundle = condition === "A" ? "condition_A" : "condition_BCD";
  return JSON.parse(readGuarded(path.join(DATA_LAYER, "bundles", bundle, split, `${id}.json`), env));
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

/** A 1-minute plain-language summary of an evidence row's paper (data_layer/evidence/paper_summaries.csv). */
export interface PaperSummary {
  evidence_id: string;
  summary_text: string;
  status: "draft" | "verified";
  verified_by: string;
}

export interface Knowledge {
  rules: Map<string, Rule>;
  evidence: Map<string, EvidenceItem>;
  terms: Map<string, string[]>;
  summaries: Map<string, PaperSummary>;
  /** Evidence database v0.1.1, retrieved alongside evidence.csv in condition C (null: not used). */
  db?: EvidenceDb | null;
}

export const SUMMARIES_FILE = path.join(DATA_LAYER, "evidence", "paper_summaries.csv");

const split = (s: string) => s.split(";").map((x) => x.trim()).filter(Boolean);

export function loadSummaries(file = SUMMARIES_FILE): Map<string, PaperSummary> {
  const out = new Map<string, PaperSummary>();
  if (!existsSync(file)) return out;
  for (const r of parseCsv(readFileSync(file, "utf8"))) {
    out.set(r.evidence_id, {
      evidence_id: r.evidence_id, summary_text: (r.summary_text ?? "").trim(),
      status: r.status === "verified" ? "verified" : "draft", verified_by: (r.verified_by ?? "").trim(),
    });
  }
  return out;
}

/** "Authors. Title. Journal. 2021;8(8):e572." -> title, journal and year (null when the citation doesn't parse). */
export function parseCitation(citation: string): { title: string | null; journal: string | null; year: number | null } {
  // Title ends with "." (dropped) or "?" (kept); the journal is the last segment before the year.
  const m = citation.match(/^(.+?\.)\s+(.+?[.?])\s+([^.?]+?)\.\s+((?:19|20)\d{2})\b/);
  if (!m) return { title: null, journal: null, year: null };
  return { title: m[2].trim().replace(/\.$/, ""), journal: m[3].trim(), year: Number(m[4]) };
}

/** "DOI:10.1016/x; PMID:123" -> https://doi.org/10.1016/x (or PubMed when there is no DOI). */
export function paperUrl(identifier: string): string | null {
  const doi = identifier.match(/DOI:\s*([^;\s]+)/i)?.[1];
  if (doi) return `https://doi.org/${doi}`;
  const pmid = identifier.match(/PMID:\s*(\d+)/i)?.[1];
  return pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : null;
}

export function loadKnowledge(dir = RULES_DIR, summariesFile = SUMMARIES_FILE): Knowledge {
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
  return { rules, evidence, terms, summaries: loadSummaries(summariesFile), db: loadEvidenceDb() };
}
