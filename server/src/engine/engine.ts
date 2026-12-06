// The shared intelligence engine: deterministic rules decide every signal, safety flag and
// missing-information item. Rule metadata (evidence, tests, specialty, wording) comes from
// drafts/rules_evidence/rules.csv; this file implements each rule's `logic` column in code.
// BLOCKED rules are never used: a match is only recorded in the trace.
import { checkBoundaries, type BoundaryViolation, type CitationCheck, verifyCitations } from "./checks.ts";
import { type ConfidenceAdjustment, confidenceStep, signalEvidence, type SuggestedConsideration, suggestConsiderations } from "./evidence_adjust.ts";
import { type RetrievedCitation, type RetrievedEvidence, retrieveEvidence, verifyRetrievedCitations } from "./evidence_db.ts";
import { type CaseRecord, type EvidenceItem, type Knowledge, type Lab, type PaperSummary, type TimelineRow, paperUrl, parseCitation, type Rule } from "./load.ts";

export type Condition = "A" | "B" | "C" | "D";

export interface Signal {
  rule_id: string;
  domain: string;
  label: string;
  output_signal: string;
  confidence: string;
  rationale: string[];
  evidence_ids: string[];
  tests_to_ask: string;
  specialty: string;
  advocacy_question: string;
  uncertainty_note: string;
  /** Condition C only: how the evidence behind it moved its confidence (absent in A and B). */
  confidence_adjustment?: ConfidenceAdjustment;
}

export interface SafetyFlag {
  rule_id: string;
  message: string;
  evidence_ids: string[];
  specialty: string;
  rationale: string[];
}

/** A reproductive-history answer from her record, copied as-is (decoded label and NHANES code). Never interpreted. */
export interface ReproductiveContext {
  field: string;
  value: string | number | null;
  code: number | null;
  /** present / missing / not_applicable / not_collected, as the record has it. */
  status: string;
}

/** A lab from her record, copied as-is, with the age-matched NHANES comparison spelled out. Never interpreted. */
export interface LabContext {
  test: string;
  value: number | null;
  unit: string | null;
  status: string;
  age_band: string | null;
  p2_5: number | null;
  p97_5: number | null;
  position: "below" | "within" | "above" | null;
  text: string;
}

/** An evidence item the output cites, copied from evidence.csv. */
export interface CitedEvidence {
  evidence_id: string;
  citation: string;
  identifier: string;
  claim: string;
  read_status: string;
  review_status: string;
  /** Paper details parsed from the citation, and a link (DOI, else PubMed). */
  title: string | null;
  journal: string | null;
  year: number | null;
  url: string | null;
  /** 1-minute summary from paper_summaries.csv ("" when not written yet), its status and reviewer. */
  summary_text: string;
  summary_status: "draft" | "verified";
  verified_by: string;
  /** The signals or safety flags in this output that cite it (rule output wording). */
  cited_for: string[];
}

export const EVIDENCE_STATUS = "DRAFT: not yet verified by the team";

export interface EngineResult {
  case_id: string;
  condition: Condition;
  synthetic: boolean;
  signals: Signal[];
  safety_flags: SafetyFlag[];
  missing_information: { rule_id: string; item: string; question: string }[];
  advocacy_questions: string[];
  care_navigation: string[];
  out_of_scope: string[];
  /** Symptoms this tool doesn't assess (a BLOCKED safety rule, or breathlessness): a note shown above the signals. */
  not_assessed: string[];
  verified_citations: CitationCheck["verified"];
  rejected_citations: CitationCheck["rejected"];
  /** Labs with the age-matched reference (empty in condition A, which has no labs). */
  lab_context: LabContext[];
  /** Reproductive-history answers from the record (empty in condition A, which has none). */
  reproductive_context: ReproductiveContext[];
  /** Evidence behind the verified citations (condition C only). */
  cited_evidence: CitedEvidence[];
  /** Evidence database v0.1.1 rows matched to her record (condition C only; provider brief only; DRAFT). Never decides a signal. */
  retrieved_evidence: RetrievedEvidence[];
  /** Verified links from retrieved rows to iron, thyroid or midlife signals (never safety flags or timing rules). */
  retrieved_citations: RetrievedCitation[];
  /** Condition C only (absent in A and B): considerations an evidence-database row suggests where no rule raised a
   * signal (lab threshold she meets plus a specific concept; low confidence; labelled "suggested by evidence"). */
  suggested_considerations?: SuggestedConsideration[];
  /** Gaps from the record's data_completeness: what's missing or unclear, in plain words. */
  data_gaps: { domain: string; item: string; status: string; line: string }[];
  validation_messages: string[];
  boundary_violations: BoundaryViolation[];
  narrative: string;
  disclaimer: string;
  trace: { step: string; detail: string }[];
}

export const DISCLAIMER =
  "These are signals worth discussing with a clinician, not a diagnosis. Please discuss these results with a healthcare professional.";
/** Team decision (decision sheet item 6): wording for symptoms whose safety rules are BLOCKED. */
export const NOT_ASSESSED_NOTE = "This symptom isn't assessed by this tool. Please talk to a clinician.";
/** Team decision (fix/safety-sources): breathlessness was removed from S-ANEMIA-01 (no approved source); she sees this. */
export const BREATHLESSNESS_NOTE = "This symptom isn't assessed by this tool. Please talk to a clinician soon, especially if it's getting worse.";
/** Team decision (item 2): evidence cited only when she reports one of these term groups. */
const CITE_ONLY_IF: Record<string, string[]> = { "EV-IRON-06": ["PLANT_BASED_DIET", "RESTRICTED_DIET"] };

export const SYNTHETIC_LABEL = "Synthetic demonstration data";

const num = (v: unknown) => (typeof v === "number" ? v : Number.NaN);

/**
 * Fills a rules.csv question template ("My ferritin is [value] ng/mL") with values from her own record.
 * Returns null when any blank has no value: the question is left out rather than shown with a bracket
 * or filled with an invented value.
 */
export function fillTemplate(template: string, slots: Record<string, string>): string | null {
  const key = (raw: string) => {
    const k = raw.trim().toLowerCase();
    if (/heavy periods|diet|risk factor/.test(k)) return "risk";
    if (/hot fl|night sweat/.test(k)) return "vasomotor";
    if (/itch|burn|hurt/.test(k)) return "scalp";
    return k;
  };
  let missing = false;
  const out = template.replace(/\[([^\]]+)\]/g, (_, raw: string) => {
    const v = slots[key(raw)];
    if (!v) missing = true;
    return v ?? "";
  });
  return missing ? null : out;
}

function durationMonths(d: string | null | undefined): number | null {
  const m = (d ?? "").match(/(\d+(?:\.\d+)?)\s*(week|month|year)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2].toLowerCase().startsWith("year") ? n * 12 : m[2].toLowerCase().startsWith("week") ? n / 4.345 : n;
}

export function runEngine(record: CaseRecord, condition: Exclude<Condition, "D">, k: Knowledge): EngineResult {
  const trace: EngineResult["trace"] = [];
  const pr = record.patient_reported ?? {};
  const age = record.patient.age ?? 0;
  const stage = record.patient.life_stage ?? "";
  const text = [pr.hair_concern, pr.duration, pr.prior_care, ...(pr.symptoms ?? []), ...(pr.history ?? [])]
    .filter(Boolean).join(" | ").toLowerCase();
  const has = (group: string) => (k.terms.get(group) ?? []).some((t) => text.includes(t));
  /** Her own words: the first matching term of each group, e.g. "heavy periods". */
  const DIET = new Set(["PLANT_BASED_DIET", "RESTRICTED_DIET"]);
  const said = (...groups: string[]) => {
    const words: string[] = [];
    for (const g of groups) {
      const t = (k.terms.get(g) ?? []).find((term) => text.includes(term));
      if (t) words.push(DIET.has(g) ? `a ${t}${t.includes("diet") ? "" : " diet"}` : t);
    }
    return words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "");
  };
  const hair = Boolean(pr.hair_concern);
  const months = durationMonths(pr.duration);

  // ---- validation (deterministic) ----
  const labs = new Map<string, Lab>((record.biological ?? []).map((b) => [b.test, b]));
  const validation: string[] = [];
  const usable = (test: string): (Lab & { value: number }) | undefined => {
    const b = labs.get(test);
    if (!b || b.status !== "present" || !Number.isFinite(num(b.value)) || num(b.value) < 0) return undefined;
    return b as Lab & { value: number };
  };
  // No result at all: the record has no entry, or an entry marked missing / not_collected. A result with an
  // unclear unit is not "no result" (VAL-UNIT-01 and MI-THY-02 cover it).
  const noResult = (test: string): boolean => {
    const b = labs.get(test);
    return !b || b.status === "missing" || b.status === "not_collected";
  };
  for (const b of labs.values()) {
    if (b.status === "unit_unclear") validation.push(`${b.test}: unit unclear (${b.unit_reported ?? "?"}); value not interpreted`);
    else if (b.status === "present" && (!Number.isFinite(num(b.value)) || num(b.value) < 0)) validation.push(`${b.test}: implausible value; not interpreted`);
  }
  if (condition === "A" && labs.size) validation.push("Condition A: labs present in input were ignored");
  trace.push({ step: "validate", detail: validation.length ? validation.join("; ") : "all inputs valid" });

  const fired = new Map<string, string[]>(); // rule_id -> rationale
  const slots = new Map<string, Record<string, string>>(); // rule_id -> values for its question template
  const blocked: string[] = [];
  const fire = (id: string, ...why: string[]) => {
    const rule = k.rules.get(id);
    if (!rule) throw new Error(`rule ${id} missing from rules.csv`);
    if (!rule.applies_to_conditions.includes(condition)) return;
    if (rule.review_status.startsWith("BLOCKED")) { blocked.push(id); return; }
    fired.set(id, why);
  };
  const did = (id: string) => fired.has(id);
  const fill = (id: string, values: Record<string, string | number | undefined>) => {
    if (!fired.has(id)) return;
    const clean = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== "").map(([kk, v]) => [kk, String(v)]));
    slots.set(id, { ...slots.get(id), ...clean });
  };

  // ---- iron ----
  const ironRisk = has("HEAVY_PERIODS") || has("PLANT_BASED_DIET") || has("RESTRICTED_DIET");
  const riskWords = said("HEAVY_PERIODS", "PLANT_BASED_DIET", "RESTRICTED_DIET");
  if (hair && ironRisk) fire("R-IRON-SYM-01", `Reported: ${riskWords}, with hair concern`);
  fill("R-IRON-SYM-01", { risk: riskWords });
  if (has("FATIGUE") && !ironRisk) fire("R-IRON-SYM-02", "Reported: fatigue (non-specific)");
  const fer = condition === "A" ? undefined : usable("Ferritin");
  if (fer) {
    if (fer.value < 15) fire("S-IRON-01", `Ferritin ${fer.value} ng/mL is below 15`);
    else if (fer.value < 25) fire("R-IRON-LAB-01", `Ferritin ${fer.value} ng/mL is in the 15–25 range`);
    else if (fer.value < 40 && hair) fire("R-IRON-LAB-02", `Ferritin ${fer.value} ng/mL is in the 25–40 range`);
    const combWords = said("HEAVY_PERIODS", "PLANT_BASED_DIET", "RESTRICTED_DIET", "FATIGUE");
    if (fer.value < 25 && (ironRisk || has("FATIGUE"))) fire("R-IRON-COMB-01", `Ferritin ${fer.value} ng/mL together with reported ${combWords}`);
    for (const id of ["S-IRON-01", "R-IRON-LAB-01", "R-IRON-LAB-02"]) fill(id, { value: fer.value });
    fill("R-IRON-COMB-01", { value: fer.value, risk: combWords });
    if (age >= 50) fire("UNC-AGE-01", `Age ${age}: ferritin thresholds were studied in women up to 49`);
  }
  if (did("R-IRON-LAB-01") || did("R-IRON-LAB-02") || did("S-IRON-01")) fire("MI-IRON-02", "No complete blood count in the record");
  if (hair && condition !== "A" && noResult("Ferritin")) fire("MI-IRON-01", "No ferritin result");
  if (hair && condition === "A") fire("MI-IRON-01", "Labs not available in this condition");

  // ---- thyroid ----
  const thySymptom = said("THYROID_SPECIFIC");
  if (has("THYROID_SPECIFIC")) fire("R-THY-SYM-01", `Reported: ${thySymptom}`);
  fill("R-THY-SYM-01", { symptom: thySymptom });
  const tsh = condition === "A" ? undefined : usable("TSH");
  const tshHigh = tsh?.reference && tsh.value > tsh.reference["p97.5"];
  const tshLow = tsh?.reference && tsh.value < tsh.reference["p2.5"];
  if (tshHigh) fire("R-THY-LAB-01", `TSH ${tsh!.value} is above the NHANES ${tsh!.reference!.age_band} p97.5 (${tsh!.reference!["p97.5"]})`);
  if (tshLow) fire("R-THY-LAB-02", `TSH ${tsh!.value} is below the NHANES ${tsh!.reference!.age_band} p2.5 (${tsh!.reference!["p2.5"]})`);
  const tpo = condition === "A" ? undefined : usable("TPO antibodies");
  if (tpo?.reference && tpo.value > tpo.reference["p97.5"] && did("R-THY-LAB-01")) fire("R-THY-LAB-03", `TPO antibodies ${tpo.value} above NHANES p97.5`);
  fill("R-THY-LAB-01", { value: tsh?.value });
  fill("R-THY-LAB-02", { value: tsh?.value });
  if (did("R-THY-SYM-01") && (tshHigh || tshLow)) fire("R-THY-COMB-01", `Reported ${thySymptom}, with TSH ${tsh!.value} outside the population range`);
  fill("R-THY-COMB-01", { symptom: thySymptom, value: tsh?.value });
  const ft4 = labs.get("Free T4");
  if ((tshHigh || tshLow) && (!ft4 || ft4.status !== "present")) fire("MI-THY-02", "Free T4 missing or unit unclear");
  if ((did("R-THY-SYM-01") || hair) && condition !== "A" && noResult("TSH")) fire("MI-THY-01", "No TSH result");
  if ((did("R-THY-SYM-01") || hair) && condition === "A") fire("MI-THY-01", "Labs not available in this condition");
  if (has("BIOTIN") && (labs.has("TSH") || labs.has("Free T4"))) fire("MI-THY-03", "Reported a biotin-containing supplement");
  const ft4u = usable("Free T4");
  if (tshHigh && ft4u?.reference && ft4u.value < ft4u.reference["p2.5"]) fire("S-THY-01", "TSH above and free T4 below the population range");

  // ---- midlife ----
  const irregular = stage === "Irregular cycles" || has("IRREGULAR_CYCLES");
  const vaso = said("VASOMOTOR");
  if (age >= 40 && irregular && has("VASOMOTOR")) fire("R-MID-SYM-01", `Age ${age}, irregular cycles and ${vaso}`);
  fill("R-MID-SYM-01", { age, vasomotor: vaso });
  if (age >= 40 && stage === "Irregular cycles" && !has("VASOMOTOR")) fire("R-MID-SYM-02", `Age ${age} with irregular cycles`);
  if ((stage === "Postmenopausal" || (age >= 45 && stage === "Irregular cycles")) && has("CROWN_GRADUAL") && (months ?? 0) >= 6) {
    fire("R-MID-PATTERN-01", `${stage}, gradual crown thinning for ${pr.duration}`);
    fill("R-MID-PATTERN-01", { duration: pr.duration ?? undefined });
  }
  if (did("R-MID-SYM-01") || did("R-MID-SYM-02")) fire("MI-MID-01", "Current hormonal contraception and pregnancy status not recorded");
  if (hair && /no scalp exam/i.test(pr.prior_care ?? "")) fire("MI-MID-02", "Prior care: no scalp examination");
  if (age < 40 && stage === "Postmenopausal") fire("S-EARLY-MENO-01", `Postmenopausal at age ${age}`);

  // ---- timeline trends (B/C only) ----
  // Rows without a month (an undated result she typed in) can't be placed in time, so trends skip them.
  const tl = (condition === "A" ? [] : (record.timeline ?? []))
    .filter((r): r is TimelineRow & { month: number } => typeof r.month === "number");
  const series = (measure: string) => tl
    .filter((r) => r.measure === measure && r.status !== "unit_unclear" && typeof r.value === "number")
    .sort((a, b) => a.month - b.month) as { month: number; value: number }[];
  const ferS = series("Ferritin");
  if (ferS.length >= 2 && ferS.at(-1)!.value < 25 && ferS.at(-1)!.value < ferS[0].value) {
    fire("T-IRON-01", `Ferritin ${ferS[0].value} → ${ferS.at(-1)!.value} ng/mL over ${ferS.at(-1)!.month - ferS[0].month} months`);
    fill("T-IRON-01", { first: ferS[0].value, latest: ferS.at(-1)!.value, months: ferS.at(-1)!.month - ferS[0].month });
  }
  const p975 = labs.get("TSH")?.reference?.["p97.5"];
  const tshS = series("TSH");
  if (p975 && tshS.length >= 2 && tshS.at(-1)!.value > p975 && tshS.slice(0, -1).some((r) => r.value <= p975)) {
    fire("T-THY-01", `TSH rose above ${p975} (latest ${tshS.at(-1)!.value})`);
    fill("T-THY-01", { first: tshS[0].value, latest: tshS.at(-1)!.value });
  }
  const shed = series("Shedding severity (0-10, self-rated)");
  for (const ev of tl.filter((r) => r.category === "Event")) {
    const base = shed.find((s) => s.month === ev.month)?.value ?? shed.filter((s) => s.month < ev.month).at(-1)?.value;
    const later = shed.filter((s) => s.month >= ev.month + 2 && s.month <= ev.month + 4);
    const rise = base === undefined ? undefined : later.find((s) => s.value - base >= 2);
    if (rise) {
      fire("T-TIME-01", `Shedding rose by 2+ points 2–4 months after "${ev.value}" (month ${ev.month})`);
      // First clause of the event, in her voice: "Switched to vegan diet; no supplements" -> "I switched to vegan diet".
      const clause = String(ev.value ?? "").split(/[;.]/)[0].trim().toLowerCase();
      fill("T-TIME-01", { n: rise.month - ev.month, event: /^\w+ed\b/.test(clause) ? `I ${clause}` : clause });
      break;
    }
  }
  if (/shed/i.test(pr.hair_concern ?? "") && (months ?? 0) > 6) fire("T-TIME-02", `Shedding reported for ${pr.duration}`);

  // ---- data validation rule, safety, scope ----
  if ([...labs.values()].some((b) => b.status === "unit_unclear")) {
    fire("VAL-UNIT-01", ...[...labs.values()].filter((b) => b.status === "unit_unclear").map((b) => `${b.test} unit unclear`));
  }
  if (has("PATCHY")) fire("S-PATCHY-01", "Reported patchy hair loss");
  if (has("SCALP_INFLAMMATION") || has("HAIRLINE_EYEBROW")) fire("S-SCAR-01", `Reported: ${said("SCALP_INFLAMMATION", "HAIRLINE_EYEBROW")}`);
  const scalpVerbs = [/itch/.test(text) && "itches", /burn/.test(text) && "burns", /pain/.test(text) && "hurts"].filter(Boolean).join(" and ");
  fill("S-SCAR-01", { scalp: scalpVerbs });
  if (has("RAPID_SEVERE")) fire("S-RAPID-01", "Reported rapid or severe hair loss");
  const virilWords = said("VIRILIZATION", "SUDDEN_HAIR_GROWTH");
  if (has("VIRILIZATION") || has("SUDDEN_HAIR_GROWTH")) fire("S-VIRIL-01", `Reported: ${virilWords}`);
  fill("S-VIRIL-01", { symptom: virilWords });
  if (has("VERY_HEAVY_BLEEDING")) fire("S-BLEED-01-PENDING");
  if (stage === "Postmenopausal" && has("POSTMENOPAUSAL_BLEEDING")) fire("S-PMB-01-PENDING");
  if (has("ANEMIA_WARNING")) fire("S-ANEMIA-01-PENDING");
  const oosWords = [/pregnan/i.test(record.patient.pregnancy_status ?? "") ? "a pregnancy" : "", said("OUT_OF_SCOPE")].filter(Boolean).join(" and ");
  if (oosWords) fire("OOS-01", `Reported: ${oosWords}`);
  fill("OOS-01", { factor: oosWords });

  trace.push({ step: "rules", detail: `fired: ${[...fired.keys()].join(", ") || "none"}` });
  if (blocked.length) trace.push({ step: "rules", detail: `BLOCKED rules matched but not used (no supplied evidence): ${blocked.join(", ")}` });
  // Item 6: a BLOCKED safety rule never fires, but she still sees that this symptom isn't assessed here.
  const notAssessed = [
    ...(blocked.some((id) => k.rules.get(id)?.rule_type === "safety") ? [NOT_ASSESSED_NOTE] : []),
    // Breathlessness has no rule (no approved source): she is told it isn't assessed, never that it's fine.
    ...(has("BREATHLESSNESS") ? [BREATHLESSNESS_NOTE] : []),
  ];

  // ---- assemble ----
  const withEvidence = condition === "C";
  const rule = (id: string) => k.rules.get(id)!;
  const ids = (r: Rule) => (withEvidence
    ? r.evidence_ids.filter((e) => !CITE_ONLY_IF[e] || CITE_ONLY_IF[e].some(has))
    : []);
  const signals: Signal[] = [];
  const safety: SafetyFlag[] = [];
  const missing: EngineResult["missing_information"] = [];
  const oos: string[] = [];
  const unfilled: string[] = [];
  const ask = (id: string, template: string): string => {
    if (!template) return "";
    const q = fillTemplate(template, slots.get(id) ?? {});
    if (q === null) unfilled.push(id);
    return q ?? "";
  };
  for (const [id, why] of fired) {
    const r = rule(id);
    if (r.rule_type === "signal" || r.rule_type === "trend") {
      signals.push({
        rule_id: id, domain: r.domain, label: "worth discussing", output_signal: r.output_signal,
        confidence: r.confidence || "low", rationale: why, evidence_ids: ids(r), tests_to_ask: r.tests_to_ask,
        specialty: r.specialty, advocacy_question: ask(id, r.advocacy_question), uncertainty_note: r.uncertainty_note,
      });
    } else if (r.rule_type === "safety") {
      safety.push({ rule_id: id, message: r.output_signal, evidence_ids: ids(r), specialty: r.specialty, rationale: why });
    } else if (r.rule_type === "missing_info") {
      missing.push({ rule_id: id, item: why.join("; "), question: ask(id, r.advocacy_question) });
    } else if (r.rule_type === "out_of_scope") {
      oos.push("Something you reported is outside the current scope (iron, thyroid, midlife transitions); please discuss it with a clinician.");
    }
  }
  const order: Record<string, number> = { high: 0, moderate: 1, low: 2 };
  // Same confidence: a combined rule (lab plus what she reported) comes before its parts.
  const comb = (s: Signal) => (s.rule_id.includes("-COMB-") ? 0 : 1);
  signals.sort((a, b) => (order[a.confidence] ?? 3) - (order[b.confidence] ?? 3) || comb(a) - comb(b));

  let citations: CitationCheck = { verified: [], rejected: [] };
  if (withEvidence) {
    citations = verifyCitations(
      [...signals.map((s) => ({ evidence_ids: s.evidence_ids, domain: s.domain, cited_for: s.rule_id })),
       ...safety.map((s) => ({ evidence_ids: s.evidence_ids, domain: "safety", cited_for: s.rule_id }))],
      k.evidence,
    );
    // Rejected citations are removed from the output (and kept in rejected_citations + trace).
    const bad = new Set(citations.rejected.map((r) => `${r.cited_for}|${r.evidence_id}`));
    for (const s of [...signals, ...safety]) s.evidence_ids = s.evidence_ids.filter((e) => !bad.has(`${s.rule_id}|${e}`));
    trace.push({ step: "citations", detail: `${citations.verified.length} verified, ${citations.rejected.length} rejected` });
  } else {
    trace.push({ step: "citations", detail: `condition ${condition}: evidence withheld, no citations` });
  }

  // Evidence database (condition C only): retrieved alongside evidence.csv; signals and verified_citations are unchanged.
  let retrieval: { evidence: RetrievedEvidence[]; citations: RetrievedCitation[] } = { evidence: [], citations: [] };
  if (condition === "C" && k.db) {
    const r = retrieveEvidence(record, signals, k.db);
    retrieval = r;
    trace.push({ step: "evidence_db", detail: r.detail });
  } else {
    trace.push({ step: "evidence_db", detail: condition === "C" ? "no evidence database loaded" : `condition ${condition}: evidence database not used` });
  }

  // Condition C: evidence adjusts conclusions. Confidence moves one step by the evidence behind each signal; the
  // database can suggest a low-confidence consideration where no rule raised a signal. Safety flags, the rules'
  // signals and the not-assessed notes are never removed, hidden or changed.
  let suggested: SuggestedConsideration[] | undefined;
  if (condition === "C") {
    const moved: string[] = [];
    for (const s of signals) {
      const ev = signalEvidence(s.rule_id, s.evidence_ids, retrieval.citations, retrieval.evidence, k.evidence, k.db);
      const step = confidenceStep(s.confidence, ev);
      s.confidence_adjustment = { before: s.confidence, adjustment: step.adjustment, reason: step.reason, evidence: ev };
      if (step.after !== s.confidence) moved.push(`${s.rule_id} ${s.confidence} -> ${step.after}`);
      s.confidence = step.after;
    }
    signals.sort((a, b) => (order[a.confidence] ?? 3) - (order[b.confidence] ?? 3) || comb(a) - comb(b));
    trace.push({ step: "confidence", detail: moved.length ? `adjusted by evidence: ${moved.join("; ")}` : "no confidence changed by evidence" });
    suggested = [];
    if (k.db) {
      const proposed = suggestConsiderations(record, signals.map((s) => s.domain), k.db);
      const { verified } = verifyRetrievedCitations(proposed.map((p) => ({ evidence_id: p.evidence_id, cited_for: `suggested:${p.domain}`, domain: p.domain })), k.db);
      const ok = new Set(verified.map((v) => v.evidence_id));
      suggested = proposed.filter((p) => ok.has(p.evidence_id));
    }
    trace.push({ step: "suggested", detail: suggested.length ? `suggested by evidence: ${suggested.map((p) => `${p.domain} (${p.evidence_id} ${p.threshold_id})`).join("; ")}` : "no consideration suggested by evidence" });
  }

  if (unfilled.length) trace.push({ step: "questions", detail: `left out (her record has no value for a blank): ${unfilled.join(", ")}` });
  const advocacy = [...new Set([...safety.map((s) => ask(s.rule_id, rule(s.rule_id).advocacy_question)), ...signals.map((s) => s.advocacy_question), ...missing.map((m) => m.question)].filter(Boolean))];
  const care = [...new Set([...safety, ...signals].map((s) => s.specialty).filter(Boolean))];
  const narrative = [...notAssessed, narrate(signals, safety, missing, (suggested ?? []).filter((p) => p.patient_safe))].join(" ");
  const boundary = checkBoundaries([
    { field: "narrative", text: narrative },
    ...advocacy.map((t, i) => ({ field: `advocacy_questions[${i}]`, text: t })),
    ...signals.flatMap((s) => s.rationale.map((t) => ({ field: `${s.rule_id}.rationale`, text: t }))),
    ...(suggested ?? []).map((p, i) => ({ field: `suggested_considerations[${i}]`, text: p.consideration })),
  ]);
  trace.push({ step: "boundaries", detail: boundary.length ? `${boundary.length} violation(s)` : "no diagnosis, medication, dose or treatment wording" });

  return {
    case_id: record.record_id, condition, synthetic: record.record_id.startsWith("SAN-") || record.record_id.startsWith("EVAL-"),
    signals, safety_flags: safety, missing_information: missing, advocacy_questions: advocacy, care_navigation: care,
    out_of_scope: oos, not_assessed: notAssessed, verified_citations: citations.verified, rejected_citations: citations.rejected,
    lab_context: condition === "A" ? [] : labContext(record.biological ?? []),
    reproductive_context: condition === "A" ? [] : reproductiveContext(record),
    cited_evidence: citedEvidence(citations.verified.map((c) => c.evidence_id), k.evidence, k.summaries,
      [...signals.map((s) => ({ ids: s.evidence_ids, what: s.output_signal })), ...safety.map((s) => ({ ids: s.evidence_ids, what: s.message }))]),
    retrieved_evidence: retrieval.evidence, retrieved_citations: retrieval.citations,
    ...(suggested ? { suggested_considerations: suggested } : {}),
    data_gaps: dataGaps(record),
    validation_messages: validation, boundary_violations: boundary, narrative, disclaimer: DISCLAIMER, trace,
  };
}

const fmt = (n: number) => String(n);

/** Copies each lab and states where it sits against the age-matched NHANES range. A comparison, not an interpretation. */
export function labContext(labs: Lab[]): LabContext[] {
  return labs.map((b) => {
    const value = typeof b.value === "number" && Number.isFinite(b.value) ? b.value : null;
    const ref = b.reference;
    const base = { test: b.test, unit: b.unit, status: b.status, age_band: ref?.age_band ?? null,
      p2_5: ref?.["p2.5"] ?? null, p97_5: ref?.["p97.5"] ?? null };
    if (b.status === "unit_unclear") {
      return { ...base, value: null, position: null,
        text: `The unit for ${b.test} wasn't clear, so it isn't compared with anything. Your clinician can confirm the unit on the report.` };
    }
    if (b.status !== "present" || value === null) {
      return { ...base, value: null, position: null, text: `No ${b.test} result on file.` };
    }
    const unit = b.unit ? ` ${b.unit}` : "";
    if (!ref) {
      return { ...base, value, position: null,
        text: `${b.test}: ${fmt(value)}${unit}. There is no age-matched reference for this test in our data, so it isn't compared.` };
    }
    const position = value < ref["p2.5"] ? "below" : value > ref["p97.5"] ? "above" : "within";
    return { ...base, value, position,
      text: `${b.test}: ${fmt(value)}${unit}. Among women aged ${ref.age_band} in a US health survey (NHANES), the middle 95% ` +
        `ranged from ${fmt(ref["p2.5"])} to ${fmt(ref["p97.5"])}${unit}; this result is ${position} that range. ` +
        `This is a comparison with other women, not with the lab's own range, and not a diagnosis.` };
  });
}

/** Copies each reproductive field from the record, in record order. No rule reads this; it only reports. */
export function reproductiveContext(record: CaseRecord): ReproductiveContext[] {
  return Object.entries(record.reproductive ?? {}).map(([field, r]) => ({
    field, value: r.value ?? null, code: r.code ?? null, status: r.status,
  }));
}

/** Evidence items for the verified citation IDs, copied word for word from evidence.csv, marked draft. */
export function citedEvidence(
  ids: string[],
  evidence: Map<string, EvidenceItem>,
  summaries: Map<string, PaperSummary> = new Map(),
  citers: { ids: string[]; what: string }[] = [],
): CitedEvidence[] {
  return [...new Set(ids)].flatMap((id) => {
    const e = evidence.get(id);
    if (!e) return [];
    const s = summaries.get(id);
    return [{
      evidence_id: id, citation: e.citation, identifier: e.identifier, claim: e.claim_supported,
      read_status: e.read_status, review_status: EVIDENCE_STATUS,
      ...parseCitation(e.citation), url: paperUrl(e.identifier),
      summary_text: s?.summary_text ?? "", summary_status: s?.status ?? "draft", verified_by: s?.verified_by ?? "",
      cited_for: [...new Set(citers.filter((c) => c.ids.includes(id)).map((c) => c.what))],
    }];
  });
}

export function dataGaps(record: CaseRecord): EngineResult["data_gaps"] {
  return Object.entries(record.data_completeness ?? {}).flatMap(([domain, items]) =>
    items.filter((i) => i.line).map((i) => ({ domain, item: i.item, status: i.status, line: i.line! })));
}

/** Template narrator (no LLM): restates the engine's facts in plain language. */
export function narrate(signals: Signal[], safety: SafetyFlag[], missing: EngineResult["missing_information"], suggested: SuggestedConsideration[] = []): string {
  const human = (s: string) => s.replace(/^SAFETY: /, "").replace(/_/g, " ");
  const parts: string[] = [];
  if (safety.length) parts.push(`Please talk to a clinician soon about: ${safety.map((s) => human(s.message)).join("; ")}.`);
  if (signals.length) {
    parts.push(`Possible areas worth discussing with a clinician: ${signals.map((s) => `${human(s.output_signal)} (${s.confidence} confidence)`).join("; ")}.`);
  } else parts.push("No signals in the current scope were found from the information available.");
  if (suggested.length) parts.push(`Also suggested by evidence (low confidence): ${suggested.map((p) => p.consideration.toLowerCase()).join("; ")}.`);
  if (missing.length) parts.push(`Information that would help: ${[...new Set(missing.map((m) => m.item))].join("; ")}.`);
  return parts.join(" ");
}
