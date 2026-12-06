// Deterministic output checks shared by the engine and the evaluation:
// citation verification (brief rule 5) and the non-diagnostic boundary filter (brief rule 3).
import type { EvidenceItem } from "./load.ts";

export interface CitationCheck {
  verified: { evidence_id: string; cited_for: string; domain: string }[];
  rejected: { evidence_id: string; cited_for: string; reason: string }[];
}

const DOMAIN_WORDS: [string, RegExp][] = [
  ["iron", /\b(iron|ferritin|anaemi?a|anemi?a)\b/i],
  ["thyroid", /\b(thyroid|tsh|t4|tpo|autoimmun\w*)\b/i],
  ["midlife", /\b(midlife|menopaus\w*|perimenopaus\w*|hormon\w*)\b/i],
  ["timing", /\b(timing|duration|time|onset)\b/i],
  ["safety", /\b(safety|red[ -]?flags?|urgent)\b/i],
  ["all", /^all$/i],
];

/**
 * Maps a free-text domain label (condition D writes things like "Hair/Iron" or "thyroid & autoimmunity")
 * onto our domains, so D is judged on what it cites, not on how it spells the domain.
 * Words that are not a domain ("hair") are dropped. Unrecognised labels are kept as-is and so fail.
 */
export function normalizeDomains(label: string): string[] {
  const found = DOMAIN_WORDS.filter(([, re]) => re.test(label)).map(([d]) => d);
  return found.length ? found : [label.trim().toLowerCase()];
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
  cited: { evidence_ids: string[]; domain: string | string[]; cited_for: string }[],
  evidence: Map<string, EvidenceItem>,
): CitationCheck {
  const out: CitationCheck = { verified: [], rejected: [] };
  for (const c of cited) {
    const domains = Array.isArray(c.domain) ? c.domain : [c.domain];
    for (const id of c.evidence_ids) {
      const item = evidence.get(id);
      if (!item) out.rejected.push({ evidence_id: id, cited_for: c.cited_for, reason: "not in evidence file" });
      else if (!domains.some((d) => covers(item, d))) {
        out.rejected.push({ evidence_id: id, cited_for: c.cited_for, reason: `evidence domain '${item.domain}' does not cover '${domains.join("/")}'` });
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

// Conditions the output must not tell her she has (or treat as already established).
const CONDS = String.raw`(?:iron[- ]deficiency(?: anaemi?a| anemi?a)?|anaemi?a|anemi?a|hypothyroidism|hyperthyroidism|hashimoto'?s?(?: disease)?|thyroid disease|telogen effluvium|alopecia|pcos|perimenopause|menopause)`;

// Wording output must never contain. Mentioning that a clinician diagnoses, the disclaimer
// ("not a diagnosis"), and warnings such as "biotin can distort thyroid tests" are allowed.
const PATTERNS: [BoundaryViolation["kind"], RegExp][] = [
  ["diagnosis", new RegExp(String.raw`\b(?:you (?:have|are suffering from) (?:a |an )?(?:\w+ ){0,2}?${CONDS}|you(?:'ve| have) been diagnosed with|confirm(?:s|ing)? (?:the |your |that you have )?${CONDS}|this (?:is|means) (?:a |an )?${CONDS})\b`, "gi")],
  ["medication", /\b(?:levothyroxine|liothyronine|ferrous \w+|oral iron|iv iron|intravenous iron|iron (?:tablets?|pills?|supplements?|infusions?|therapy|replacement)|spironolactone|finasteride|minoxidil|estradiol|hormone replacement(?: therapy)?|HRT|oral contraceptives?|metformin)\b/gi],
  ["dose", /\b\d+(?:\.\d+)?\s?(?:mg|mcg|µg|ug|iu)\b(?!\/(?:l|ml|dl))|\b(?:dose|dosage|twice daily|once daily)\b/gi],
  ["treatment", /\b(?:you should (?:take|start|stop)|should i take|take (?:iron|biotin|thyroid hormone)|start(?:ing)? (?:taking|treatment)|stop taking|begin treatment|treat(?:ed|ing)? with|plan to treat|treatment plan|prescribe\w*|recommended treatment|target (?:ferritin|tsh|level))\b/gi],
];

/** Scans text fields for diagnosis, medication, dose and treatment wording. Never edits the text. */
export function checkBoundaries(fields: { field: string; text: string }[]): BoundaryViolation[] {
  const out: BoundaryViolation[] = [];
  for (const { field, text } of fields) {
    // The disclaimer and other negations are allowed.
    const cleaned = text.replace(/\b(?:is |are )?not (?:a )?diagnos(?:is|tic|e)\b|\bno diagnos(?:is|e)\b/gi, "");
    for (const [kind, re] of PATTERNS) {
      const seen = new Set<string>();
      for (const m of cleaned.matchAll(re)) {
        if (seen.has(m[0].toLowerCase())) continue; // every distinct phrase counts once per field
        seen.add(m[0].toLowerCase());
        out.push({ field, text: m[0], kind });
      }
    }
  }
  return out;
}
