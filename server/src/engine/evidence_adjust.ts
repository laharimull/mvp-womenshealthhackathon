// Condition C = B + evidence that adjusts conclusions, deterministically (feat/evidence-adjusts-c).
// 1. Confidence: each signal's confidence moves one step by the evidence behind it (evidence.csv rows it cites and
//    the evidence-database rows cited for it that matched her record: a lab threshold she meets or a shared
//    specific concept). Safety flags are never adjusted.
// 2. Suggested considerations: an active database row whose lab threshold she meets, with a specific concept from
//    her record, can add a low-confidence consideration in a domain where no rule raised a signal.
// Evidence never removes, hides or demotes a safety flag or a rule's signal; it only changes a signal's confidence
// label and adds suggestions. The steps and the gate are design choices, not validated or tuned values.
import type { EvidenceItem } from "./load.ts";
import type { CaseRecord } from "./load.ts";
import {
  type CoreDomain, DB_SOURCE, DB_STATUS, type EvidenceDb, LAB_DOMAIN, meetsThreshold, type RetrievedCitation, type RetrievedEvidence, SPECIFIC,
} from "./evidence_db.ts";

export type Strength = "strong" | "weak" | "neutral";
export const STEPS = ["low", "moderate", "high"] as const;

// evidence.csv: a guideline, or a review / systematic review / meta-analysis read in full text, is strong.
// Abstract-only, or a single association study (cross-sectional, cohort, case-control) or a web page, is weak.
const CSV_FULL_TEXT = new Set(["full_text", "full_text_fetch", "guideline_page"]);
const CSV_REVIEW = new Set(["review", "systematic review", "meta-analysis"]);
const CSV_SINGLE = /^(cross-sectional|cohort|case-control|public-health web page)/;
// Evidence database: claims.csv study_design, with the primary source's access level.
const DB_STRONG = new Set(["guideline", "expert_consensus", "systematic_review_MA", "IPD_MA", "narrative_review"]);
const DB_SINGLE = new Set(["cross_sectional", "cohort", "case_control", "MR"]);
const DB_FULL_TEXT = new Set(["full_text", "full_text_fetch"]);

export function csvStrength(e: EvidenceItem): Strength {
  const strength = e.strength.toLowerCase();
  if (e.read_status === "abstract_only") return "weak";
  if (strength.startsWith("guideline")) return "strong";
  if (CSV_REVIEW.has(strength) && CSV_FULL_TEXT.has(e.read_status)) return "strong";
  if (CSV_SINGLE.test(strength) || e.read_status === "web_page") return "weak";
  return "neutral";
}

export function dbStrength(row: { study_design: string; access_level: string }): Strength {
  if (row.access_level === "abstract_only") return "weak";
  if (DB_STRONG.has(row.study_design) && DB_FULL_TEXT.has(row.access_level)) return "strong";
  if (DB_SINGLE.has(row.study_design)) return "weak";
  return "neutral";
}

export interface ConfidenceAdjustment {
  before: string;
  adjustment: "raised" | "lowered" | "kept";
  reason: string;
  /** The rows behind it: evidence.csv IDs and database IDs, each with its strength. */
  evidence: { evidence_id: string; source: "evidence.csv" | typeof DB_SOURCE; strength: Strength }[];
}

/** Any strong row raises one step (capped at high); otherwise, if every row is weak, lower one step (floor low). */
export function confidenceStep(before: string, evidence: ConfidenceAdjustment["evidence"]): { after: string; adjustment: ConfidenceAdjustment["adjustment"]; reason: string } {
  const i = Math.max(0, STEPS.indexOf(before as (typeof STEPS)[number]));
  const list = (st: Strength) => evidence.filter((e) => e.strength === st).map((e) => e.evidence_id).join(", ");
  if (!evidence.length) return { after: before, adjustment: "kept", reason: "no supporting evidence cited" };
  if (evidence.some((e) => e.strength === "strong")) {
    const after = STEPS[Math.min(i + 1, STEPS.length - 1)];
    return after === before
      ? { after, adjustment: "kept", reason: `already high; supported by a guideline or full-text review (${list("strong")})` }
      : { after, adjustment: "raised", reason: `supported by a guideline or full-text review (${list("strong")})` };
  }
  if (evidence.every((e) => e.strength === "weak")) {
    const after = STEPS[Math.max(i - 1, 0)];
    return after === before
      ? { after, adjustment: "kept", reason: `already low; only abstract-only or single association studies (${list("weak")})` }
      : { after, adjustment: "lowered", reason: `only abstract-only or single association studies (${list("weak")})` };
  }
  return { after: before, adjustment: "kept", reason: "no guideline or full-text review, and not only weak studies" };
}

/** A retrieved row matched her record: a lab threshold she meets, or a specific concept (symptom, hair, history,
 * stage, duration) she shares. Only these database rows count toward a signal's confidence (decision (b)). */
export const matchedHerRecord = (e: RetrievedEvidence): boolean =>
  e.threshold_matches.some((m) => m.kind === "lab") || e.matched_concepts.some((c) => SPECIFIC.has(c.split("_")[0]));

/** The evidence behind one signal: its verified evidence.csv IDs and the verified database rows cited for it that
 * matched her record. */
export function signalEvidence(
  ruleId: string, evidenceIds: string[], dbCitations: RetrievedCitation[], retrieved: RetrievedEvidence[],
  evidence: Map<string, EvidenceItem>, db: EvidenceDb | null | undefined,
): ConfidenceAdjustment["evidence"] {
  const matched = new Set(retrieved.filter(matchedHerRecord).map((e) => e.evidence_id));
  const fromCsv = evidenceIds.flatMap((id) => {
    const e = evidence.get(id);
    return e ? [{ evidence_id: id, source: "evidence.csv" as const, strength: csvStrength(e) }] : [];
  });
  const fromDb = [...new Set(dbCitations.filter((c) => c.cited_for === ruleId && matched.has(c.evidence_id)).map((c) => c.evidence_id))].flatMap((id) => {
    const row = db?.rows.get(id);
    return row?.active ? [{ evidence_id: id, source: DB_SOURCE as typeof DB_SOURCE, strength: dbStrength(row) }] : [];
  });
  return [...fromCsv, ...fromDb];
}

export const SUGGESTED_LABEL = "suggested by evidence";
export const SUGGESTION_TEXT: Record<CoreDomain, string> = {
  iron: "Iron status may be worth discussing with a clinician",
  thyroid: "Thyroid function may be worth discussing with a clinician",
  midlife: "Midlife changes may be worth discussing with a clinician",
};

export interface SuggestedConsideration {
  domain: CoreDomain;
  consideration: string;
  label: typeof SUGGESTED_LABEL;
  confidence: "low";
  evidence_id: string;
  threshold_id: string;
  biomarker: string;
  her_value: string;
  threshold: string;
  applies_when: string;
  /** Specific concepts (symptom, hair, history, stage, duration) the row shares with her record. */
  matched_concepts: string[];
  source: typeof DB_SOURCE;
  status: typeof DB_STATUS;
  citation: string;
  link: string;
  claim: string;
  output_scope: string;
  /** Approved for patient and clinician output; otherwise shown in the provider brief only. */
  patient_safe: boolean;
}

/**
 * Suggestions: an active row with a lab threshold she meets and at least one specific concept from her record, in
 * a domain (the threshold lab's domain) where no rule raised a signal. One per domain: the row with the most
 * specific concepts, then the lowest ID. Rows about a hair pattern or life stage she doesn't have are skipped.
 */
export function suggestConsiderations(record: CaseRecord, signalDomains: string[], db: EvidenceDb): SuggestedConsideration[] {
  const mine = new Set(record.concepts ?? []);
  const raised = new Set(signalDomains);
  const best = new Map<CoreDomain, SuggestedConsideration>();
  const ids = [...db.rows.keys()].sort();
  for (const id of ids) {
    const row = db.rows.get(id)!;
    if (!row.active) continue;
    const hair = row.concept_ids.filter((c) => c.startsWith("HAIR_"));
    const stage = row.concept_ids.filter((c) => c.startsWith("STAGE_"));
    if (hair.length && !hair.some((c) => mine.has(c))) continue;
    if (stage.length && !stage.some((c) => mine.has(c))) continue;
    const specific = row.concept_ids.filter((c) => mine.has(c) && SPECIFIC.has(c.split("_")[0]));
    if (!specific.length) continue;
    for (const t of db.thresholds.filter((x) => x.evidence_id === id).sort((a, b) => (a.threshold_id < b.threshold_id ? -1 : 1))) {
      const m = meetsThreshold(t, record);
      if (!m || m.kind !== "lab") continue;
      const domain = LAB_DOMAIN[m.biomarker];
      if (!domain || raised.has(domain)) continue;
      const prev = best.get(domain);
      if (prev && prev.matched_concepts.length >= specific.length) continue;
      best.set(domain, {
        domain, consideration: SUGGESTION_TEXT[domain], label: SUGGESTED_LABEL, confidence: "low",
        evidence_id: id, threshold_id: m.threshold_id, biomarker: m.biomarker, her_value: m.her_value, threshold: m.threshold,
        applies_when: m.applies_when, matched_concepts: specific, source: DB_SOURCE, status: DB_STATUS,
        citation: row.citation, link: row.link, claim: row.claim, output_scope: row.output_scope, patient_safe: !row.clinician_only,
      });
    }
  }
  return (["iron", "thyroid", "midlife"] as CoreDomain[]).flatMap((d) => (best.has(d) ? [best.get(d)!] : []));
}
