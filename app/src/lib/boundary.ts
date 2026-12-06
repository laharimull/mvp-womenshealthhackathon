// Boundary filter for stylist messages and visit notes. Stylists observe and record visible changes; they never
// diagnose, interpret labs, or recommend medicines or supplements. The engine's patterns (between BEGIN and END)
// are a verbatim copy of server/src/engine/checks.ts (a test fails if they drift); the stylist-only patterns
// below them add supplements, medicines in general and reading lab results. The filter warns; it never edits.

/** Shown on the stylist's side of every client conversation. */
export const STYLIST_NOTE = "Share what you see; don't give medical advice.";

export interface BoundaryViolation {
  field: string;
  text: string;
  kind: "diagnosis" | "medication" | "dose" | "treatment";
}

// BEGIN shared boundary patterns (copied verbatim to app/src/lib/boundary.ts; a test checks they match)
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
// END shared boundary patterns

export type StylistFlagKind = BoundaryViolation['kind'] | 'supplement' | 'lab';

// Stylist-only: things a stylist must not suggest or interpret, even casually. ("Flat iron" is a styling tool, so
// "iron" alone is not flagged; iron as a supplement is caught by the engine patterns.)
const STYLIST_PATTERNS: [StylistFlagKind, RegExp][] = [
  ['diagnosis', /\b(?:(?:it(?:'s| is)|that(?:'s| is)|sounds like|looks like|probably|must be)\s+(?:probably |likely |definitely )?(?:your |a |an )?(?:thyroid|hormones?|hormonal|iron|anaemi?a|anemi?a|alopecia|menopause|perimenopause|pcos|telogen effluvium|deficien\w+)|you(?:'re| are) (?:deficient|anaemic|anemic|hypothyroid))\b/gi],
  ['supplement', /\b(?:biotin|collagen|supplements?|vitamins?|gummies|zinc|saw palmetto|ashwagandha|melatonin|medicines?|medications?|pills?|tablets?|prescriptions?)\b/gi],
  ['lab', /\b(?:your )?(?:ferritin|tsh|t4|thyroid|iron|vitamin d|hormone|blood|lab)\s*(?:levels?|results?|tests?|numbers?)?\s*(?:is|are|look|looks|seem|seems)\s+(?:low|high|normal|fine|off|bad|good|too \w+)\b/gi],
];

export const FLAG_EXPLAIN: Record<StylistFlagKind, string> = {
  diagnosis: 'names a medical condition or cause',
  medication: 'mentions a medicine',
  dose: 'mentions a dose',
  treatment: 'suggests a treatment',
  supplement: 'mentions supplements or medicines',
  lab: 'reads or judges lab results',
};

export interface StylistFlag { text: string; kind: StylistFlagKind }

/** Phrases in a stylist's message or note that sound like medical advice. Empty when it's fine to send. */
export function checkStylistText(text: string): StylistFlag[] {
  const cleaned = text.replace(/\b(?:is |are )?not (?:a )?diagnos(?:is|tic|e)\b|\bno diagnos(?:is|e)\b/gi, '');
  const out: StylistFlag[] = [];
  const seen = new Set<string>();
  for (const [kind, re] of [...PATTERNS, ...STYLIST_PATTERNS] as [StylistFlagKind, RegExp][]) {
    for (const m of cleaned.matchAll(new RegExp(re.source, re.flags))) {
      const key = m[0].toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ text: m[0], kind });
    }
  }
  return out;
}

export type ProviderFlag = { text: string; kind: BoundaryViolation['kind'] };

/** Diagnosis, medication, dose or treatment wording in a provider's message to a client (the engine's patterns). */
export function checkProviderText(text: string): ProviderFlag[] {
  return checkStylistText(text).filter((f): f is ProviderFlag => f.kind in KIND_IS_ENGINE);
}
const KIND_IS_ENGINE: Record<BoundaryViolation['kind'], true> = { diagnosis: true, medication: true, dose: true, treatment: true };
