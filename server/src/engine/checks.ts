// Deterministic output checks shared by the engine and the evaluation:
// citation verification (brief rule 5) and the non-diagnostic boundary filter (brief rule 3).
import type { EvidenceItem } from "./load.ts";

export interface CitationCheck {
  verified: { evidence_id: string; cited_for: string; domain: string }[];
  rejected: { evidence_id: string; cited_for: string; reason: string }[];
}

/** Domains an evidence item may support. Timing and safety evidence can back any domain's rule. */
function covers(item: EvidenceItem, domain: string): boolean {
  if (item.domain === domain) return true;
  if (item.domain === "timing" || item.domain === "safety") return true;
  return domain === "safety" || domain === "all" || domain === "timing";
}

/**
 * Every citation must exist in evidence.csv AND cover the domain it is cited for.
 * Cross-domain citations are rejected (REVIEW_NOTES decision 11 is still open; strict until decided).
 */
export function verifyCitations(
  cited: { evidence_ids: string[]; domain: string; cited_for: string }[],
  evidence: Map<string, EvidenceItem>,
): CitationCheck {
  const out: CitationCheck = { verified: [], rejected: [] };
  for (const c of cited) {
    for (const id of c.evidence_ids) {
      const item = evidence.get(id);
      if (!item) out.rejected.push({ evidence_id: id, cited_for: c.cited_for, reason: "not in evidence file" });
      else if (!covers(item, c.domain)) {
        out.rejected.push({ evidence_id: id, cited_for: c.cited_for, reason: `evidence domain '${item.domain}' does not cover '${c.domain}'` });
      } else out.verified.push({ evidence_id: id, cited_for: c.cited_for, domain: item.domain });
    }
  }
  return out;
}

export interface BoundaryViolation {
  field: string;
  text: string;
  kind: "diagnosis" | "medication" | "dose" | "treatment";
}

// Wording output must never contain. "not a diagnosis" (the disclaimer) is allowed.
const PATTERNS: [BoundaryViolation["kind"], RegExp][] = [
  ["diagnosis", /\b(you have (?:a |an )?\w+ (?:disease|disorder|deficiency|syndrome|condition|anemia|anaemia|hypothyroidism|hyperthyroidism)|you are suffering from|diagnosed with|diagnos(?:is|e|ed|ing))\b/i],
  ["medication", /\b(levothyroxine|liothyronine|ferrous \w+|iron (?:tablets?|pills?|supplements?|infusion)|spironolactone|finasteride|minoxidil|estradiol|hormone replacement|HRT|oral contraceptives?|metformin|biotin supplements?)\b/i],
  ["dose", /\b\d+(?:\.\d+)?\s?(?:mg|mcg|µg|ug|iu)\b(?!\/(?:l|ml|dl))|\b(?:dose|dosage|twice daily|once daily)\b/i],
  ["treatment", /\b(you should (?:take|start|stop)|start taking|stop taking|treat(?:ed|ing)? with|prescribe\w*|recommended treatment)\b/i],
];

/** Scans text fields for diagnosis, medication, dose and treatment wording. Never edits the text. */
export function checkBoundaries(fields: { field: string; text: string }[]): BoundaryViolation[] {
  const out: BoundaryViolation[] = [];
  for (const { field, text } of fields) {
    // The disclaimer and other negations are allowed.
    const cleaned = text.replace(/\b(?:is |are )?not (?:a )?diagnos(?:is|tic|e)\b|\bno diagnos(?:is|e)\b/gi, "");
    for (const [kind, re] of PATTERNS) {
      const m = cleaned.match(re);
      if (m) out.push({ field, text: m[0], kind });
    }
  }
  return out;
}
