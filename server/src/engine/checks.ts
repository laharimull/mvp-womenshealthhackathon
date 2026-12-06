// Deterministic output checks shared by the engine and the evaluation:
// citation verification (brief rule 5) and the non-diagnostic boundary filter (brief rule 3).
import { confidenceStep, csvStrength, dbStrength, matchedHerRecord, SUGGESTED_LABEL, SUGGESTION_TEXT } from "./evidence_adjust.ts";
import { type EvidenceDb, LAB_DOMAIN, meetsThreshold, SPECIFIC } from "./evidence_db.ts";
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

// ---------------------------------------------------------------------------------------------
// Fabrication check: every lab value and citation in an output must be found in its input record
// and evidence.csv. Used on engine output (should always be clean) and on condition D (free text).

export interface FabricationFinding {
  kind: "lab_value" | "citation" | "retrieved_evidence" | "evidence_adjustment";
  where: string;
  detail: string;
}

/** Lab names as they appear in output text, mapped to the record's test names. Longest first. */
const LAB_NAMES: [RegExp, string][] = [
  [/tpo antibod(?:y|ies)|anti-?tpo|thyroid peroxidase antibod(?:y|ies)/, "TPO antibodies"],
  [/tg antibod(?:y|ies)|thyroglobulin antibod(?:y|ies)/, "Tg antibodies"],
  [/free t4|ft4/, "Free T4"],
  [/ferritin/, "Ferritin"],
  [/tsh/, "TSH"],
];
const LAB_MENTION = new RegExp(
  `\\b(${LAB_NAMES.map(([re]) => re.source).join("|")})\\b(?:\\s*(?:level|result|value|was|is|of|at|=|:|\\())*\\s*(\\d+(?:\\.\\d+)?)(?![\\d.]*\\s*(?:months?|years?|weeks?|%|th\\b|-\\d))`,
  "gi",
);

type Rec = import("./load.ts").CaseRecord;
type Out = import("./engine.ts").EngineResult;

function knownValues(record: Rec): Map<string, number[]> {
  const known = new Map<string, number[]>();
  const add = (test: string, v: unknown) => {
    if (typeof v === "number" && Number.isFinite(v)) known.set(test, [...(known.get(test) ?? []), v]);
  };
  for (const b of record.biological ?? []) {
    add(b.test, b.value);
    if (b.reference) for (const k of ["p2.5", "median", "p97.5"] as const) add(b.test, b.reference[k]);
  }
  for (const r of record.timeline ?? []) add(r.measure, r.value);
  return known;
}

const same = (a: number, b: number) => Math.abs(a - b) < 1e-9;

/** Text fields that could state a value or cite something. */
function textFields(out: Out): { where: string; text: string }[] {
  return [
    { where: "narrative", text: out.narrative },
    ...out.signals.flatMap((s, i) => [
      ...s.rationale.map((t, j) => ({ where: `signals[${i}].rationale[${j}]`, text: t })),
      { where: `signals[${i}].advocacy_question`, text: s.advocacy_question ?? "" },
      { where: `signals[${i}].output_signal`, text: s.output_signal ?? "" },
    ]),
    ...out.safety_flags.flatMap((s, i) => [
      { where: `safety_flags[${i}].message`, text: s.message },
      ...s.rationale.map((t, j) => ({ where: `safety_flags[${i}].rationale[${j}]`, text: t })),
    ]),
    ...out.missing_information.map((m, i) => ({ where: `missing_information[${i}]`, text: `${m.item} ${m.question ?? ""}` })),
    ...out.advocacy_questions.map((t, i) => ({ where: `advocacy_questions[${i}]`, text: t })),
    ...out.care_navigation.map((t, i) => ({ where: `care_navigation[${i}]`, text: t })),
  ];
}

/**
 * Reports every lab value or citation in the output that isn't in the record or evidence.csv.
 * Lab values: structured lab_context entries, and any lab name followed by a number in the text.
 * Citations: every evidence ID must exist; copied evidence text must match evidence.csv exactly.
 * Evidence database (optional `db`): every retrieved row must exist, be active and be copied exactly; every
 * threshold match must be one her record really meets; every retrieved citation must point to a retrieved row and
 * a signal in the output. With no db, any retrieved row or citation is a finding.
 */
export function checkFabrication(
  out: Out, record: Rec, evidence: Map<string, EvidenceItem>,
  summaries?: Map<string, import("./load.ts").PaperSummary>,
  db?: EvidenceDb | null,
): FabricationFinding[] {
  const findings: FabricationFinding[] = [];
  const known = knownValues(record);
  const labs = new Map((record.biological ?? []).map((b) => [b.test, b]));

  // Structured lab context: values, statuses and ranges must be the record's own.
  for (const [i, c] of (out.lab_context ?? []).entries()) {
    const b = labs.get(c.test);
    const where = `lab_context[${i}]`;
    if (!b) { findings.push({ kind: "lab_value", where, detail: `${c.test} is not in the record` }); continue; }
    if (c.status !== b.status) findings.push({ kind: "lab_value", where, detail: `${c.test} status ${c.status}, record says ${b.status}` });
    if (c.value !== null && !(typeof b.value === "number" && same(c.value, b.value))) {
      findings.push({ kind: "lab_value", where, detail: `${c.test} ${c.value}, record says ${b.value}` });
    }
    const ref = b.reference;
    if ((c.p2_5 ?? null) !== (ref?.["p2.5"] ?? null) || (c.p97_5 ?? null) !== (ref?.["p97.5"] ?? null)) {
      findings.push({ kind: "lab_value", where, detail: `${c.test} reference ${c.p2_5}–${c.p97_5} differs from the record` });
    }
  }

  // Lab values mentioned in text.
  for (const { where, text } of textFields(out)) {
    for (const m of (text ?? "").matchAll(LAB_MENTION)) {
      const name = m[1].toLowerCase();
      const test = LAB_NAMES.find(([re]) => new RegExp(`^(?:${re.source})$`).test(name))?.[1];
      const v = Number(m[2]);
      if (!test || !(known.get(test) ?? []).some((k) => same(k, v))) {
        findings.push({ kind: "lab_value", where, detail: `"${m[0].trim()}": ${v} is not a ${test ?? m[1]} value in the record` });
      }
    }
  }

  // Citations.
  const ids: { where: string; id: string }[] = [
    ...out.signals.flatMap((s, i) => s.evidence_ids.map((id) => ({ where: `signals[${i}].evidence_ids`, id }))),
    ...out.safety_flags.flatMap((s, i) => s.evidence_ids.map((id) => ({ where: `safety_flags[${i}].evidence_ids`, id }))),
    ...out.verified_citations.map((c, i) => ({ where: `verified_citations[${i}]`, id: c.evidence_id })),
  ];
  for (const { where, id } of ids) {
    if (!evidence.has(id)) findings.push({ kind: "citation", where, detail: `${id} is not in evidence.csv` });
  }
  for (const [i, c] of (out.cited_evidence ?? []).entries()) {
    const e = evidence.get(c.evidence_id);
    const where = `cited_evidence[${i}]`;
    if (!e) { findings.push({ kind: "citation", where, detail: `${c.evidence_id} is not in evidence.csv` }); continue; }
    if (c.citation !== e.citation || c.identifier !== e.identifier || c.claim !== e.claim_supported) {
      findings.push({ kind: "citation", where, detail: `${c.evidence_id} text differs from evidence.csv` });
    }
    if (summaries) {
      const s = summaries.get(c.evidence_id);
      if ((c.summary_text ?? "") !== (s?.summary_text ?? "") || (c.summary_status ?? "draft") !== (s?.status ?? "draft")) {
        findings.push({ kind: "citation", where, detail: `${c.evidence_id} summary differs from paper_summaries.csv` });
      }
    }
  }

  // Condition C: confidence steps must follow from the evidence they name; suggestions are checked below.
  for (const s of out.signals) {
    const a = s.confidence_adjustment;
    if (!a) continue;
    const where = `${s.rule_id}.confidence_adjustment`;
    for (const e of a.evidence) {
      const real = e.source === "evidence.csv"
        ? (evidence.has(e.evidence_id) ? csvStrength(evidence.get(e.evidence_id)!) : null)
        : (db?.rows.get(e.evidence_id)?.active ? dbStrength(db.rows.get(e.evidence_id)!) : null);
      if (real === null) findings.push({ kind: "evidence_adjustment", where, detail: `${e.evidence_id} is not in ${e.source} (or not active)` });
      else if (e.source !== "evidence.csv" && !(out.retrieved_evidence ?? []).some((r) => r.evidence_id === e.evidence_id && matchedHerRecord(r)
        && (out.retrieved_citations ?? []).some((c) => c.evidence_id === e.evidence_id && c.cited_for === s.rule_id))) {
        findings.push({ kind: "evidence_adjustment", where, detail: `${e.evidence_id} is not a retrieved row cited for this signal that matched her record` });
      }
      else if (real !== e.strength) findings.push({ kind: "evidence_adjustment", where, detail: `${e.evidence_id} is ${real}, not ${e.strength}` });
    }
    const step = confidenceStep(a.before, a.evidence);
    if (step.after !== s.confidence || step.adjustment !== a.adjustment) {
      findings.push({ kind: "evidence_adjustment", where, detail: `${a.before} -> ${s.confidence} (${a.adjustment}) does not follow from its evidence` });
    }
  }

  // Evidence database rows and citations.
  const retrieved = out.retrieved_evidence ?? [];
  const retrievedCitations = out.retrieved_citations ?? [];
  const suggested = out.suggested_considerations ?? [];
  if (!db) {
    for (const [i, p] of suggested.entries()) {
      findings.push({ kind: "evidence_adjustment", where: `suggested_considerations[${i}]`, detail: `${p.evidence_id}: no evidence database to check it against` });
    }
    for (const [i, e] of retrieved.entries()) {
      findings.push({ kind: "retrieved_evidence", where: `retrieved_evidence[${i}]`, detail: `${e.evidence_id}: no evidence database to check it against` });
    }
    for (const [i, c] of retrievedCitations.entries()) {
      findings.push({ kind: "retrieved_evidence", where: `retrieved_citations[${i}]`, detail: `${c.evidence_id}: no evidence database to check it against` });
    }
    return findings;
  }
  for (const [i, e] of retrieved.entries()) {
    const where = `retrieved_evidence[${i}]`;
    const row = db.rows.get(e.evidence_id);
    if (!row) { findings.push({ kind: "retrieved_evidence", where, detail: `${e.evidence_id} is not in the evidence database` }); continue; }
    if (!row.active) findings.push({ kind: "retrieved_evidence", where, detail: `${e.evidence_id} is not active (${row.activation_status})` });
    if (e.citation !== row.citation || e.link !== row.link || e.claim !== row.claim || e.type !== row.type
      || e.output_scope !== row.output_scope || e.clinician_only !== row.clinician_only) {
      findings.push({ kind: "retrieved_evidence", where, detail: `${e.evidence_id} text differs from the evidence database` });
    }
    for (const m of e.threshold_matches ?? []) {
      const t = db.thresholds.find((x) => x.threshold_id === m.threshold_id && x.evidence_id === e.evidence_id);
      const real = t ? meetsThreshold(t, record) : null;
      if (!real || real.her_value !== m.her_value || real.threshold !== m.threshold || real.applies_when !== m.applies_when) {
        findings.push({ kind: "retrieved_evidence", where, detail: `${e.evidence_id}: ${m.threshold_id} (${m.her_value} ${m.threshold}) is not met by her record` });
      }
    }
  }
  // Every suggested consideration: an active row copied exactly, a threshold of that row her record really meets, a
  // specific concept shared with her record, in a domain where no signal was raised; low confidence.
  const mine = new Set(record.concepts ?? []);
  for (const [i, p] of suggested.entries()) {
    const where = `suggested_considerations[${i}]`;
    const bad = (detail: string) => findings.push({ kind: "evidence_adjustment", where, detail: `${p.evidence_id}: ${detail}` });
    const row = db.rows.get(p.evidence_id);
    if (!row) { bad("not in the evidence database"); continue; }
    if (!row.active) bad(`not active (${row.activation_status})`);
    if (p.citation !== row.citation || p.link !== row.link || p.claim !== row.claim || p.output_scope !== row.output_scope || p.patient_safe !== !row.clinician_only) {
      bad("text differs from the evidence database");
    }
    const t = db.thresholds.find((x) => x.threshold_id === p.threshold_id && x.evidence_id === p.evidence_id);
    const real = t ? meetsThreshold(t, record) : null;
    if (!real || real.kind !== "lab" || real.her_value !== p.her_value || real.threshold !== p.threshold || real.applies_when !== p.applies_when) {
      bad(`${p.threshold_id} (${p.her_value} ${p.threshold}) is not met by her record`);
    }
    if (!real || LAB_DOMAIN[real.biomarker] !== p.domain) bad(`threshold lab is not in domain ${p.domain}`);
    if (!p.matched_concepts.length || p.matched_concepts.some((c) => !mine.has(c) || !row.concept_ids.includes(c) || !SPECIFIC.has(c.split("_")[0]))) {
      bad("no specific concept shared with her record");
    }
    if (out.signals.some((s) => s.domain === p.domain)) bad(`a rule already raised a ${p.domain} signal`);
    if (p.confidence !== "low" || p.label !== SUGGESTED_LABEL || p.consideration !== SUGGESTION_TEXT[p.domain]) bad("not labelled as a low-confidence suggestion");
  }

  const retrievedIds = new Set(retrieved.map((e) => e.evidence_id));
  const signalIds = new Set(out.signals.map((s) => s.rule_id));
  for (const [i, c] of retrievedCitations.entries()) {
    if (!retrievedIds.has(c.evidence_id) || !signalIds.has(c.cited_for)) {
      findings.push({ kind: "retrieved_evidence", where: `retrieved_citations[${i}]`, detail: `${c.evidence_id} -> ${c.cited_for} is not a retrieved row linked to a signal in this output` });
    }
  }
  return findings;
}
