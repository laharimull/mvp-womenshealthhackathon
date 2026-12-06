// Evidence database (the version named in evidence_db/CURRENT): deterministic retrieval for condition C, ALONGSIDE evidence.csv.
// A new literature round is a new evidence_db/<version>/ folder plus a one-line change to CURRENT; no engine change.
// Rules still decide every signal and keep their evidence.csv citations; this module only adds
// `retrieved_evidence` and `retrieved_citations` for the provider brief. No LLM.
//
// Team decisions (feat/evidence-db-retrieval):
//  - Only rows with activation_status = available_for_internal_evaluation are used. The 32 blocked rows never are;
//    a row missing from the manifest is treated as clinician-only and blocked.
//  - Provider brief only; every row is DRAFT (awaiting human and clinical approval) and labelled "Evidence DB <version>".
//  - Database claims are quoted source text: they are not run through the wording filter, but every retrieved row is
//    checked to be an exact copy (checkFabrication).
//  - The weights and the gate below are DESIGN CHOICES, not validated or tuned values.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { DATA_LAYER, parseCsv } from "../data.ts";
import type { CaseRecord, Lab } from "./load.ts";

const DB_ROOT = path.resolve(DATA_LAYER, "..", "evidence_db");
/** The database version in use: evidence_db/CURRENT, one line such as "v0.1.2". Shared with summaries/sources.ts. */
export const DB_VERSION = readFileSync(path.join(DB_ROOT, "CURRENT"), "utf8").trim();
if (!/^v\d+\.\d+\.\d+$/.test(DB_VERSION)) throw new Error(`evidence_db/CURRENT must name a version like v0.1.2, got "${DB_VERSION}"`);
export const DB_DIR = path.join(DB_ROOT, DB_VERSION);
export const CONCEPTS_FILE = path.join(DATA_LAYER, "concepts", "concepts.csv");
export const DB_SOURCE = `Evidence DB ${DB_VERSION}`;
export const ACTIVE = "available_for_internal_evaluation";
/** Provisional demo pool (manifest column provisional_demo_status): source-verified, non-safety rows that Xiaoyang
 *  provisionally approved for INTERNAL DEMO USE ON SYNTHETIC CASES ONLY; not individually human-reviewed, not clinically
 *  validated. Used only when the server runs with EVIDENCE_POOL=provisional_internal_demo; then C uses exactly these rows
 *  instead of the activation_status filter. Unset (the default), nothing changes. Safety rules are never affected. */
export const PROVISIONAL = "provisional_internal_demo";
export const EVIDENCE_POOL = process.env.EVIDENCE_POOL === PROVISIONAL ? PROVISIONAL : ACTIVE;
export const DB_STATUS = EVIDENCE_POOL === PROVISIONAL
  ? "PROVISIONAL: internal demo use only; not individually human-reviewed or clinically validated"
  : "DRAFT: awaiting human and clinical approval";

/** The domains a row or signal can be retrieved for. Safety, hair/scalp and timing rows are never retrieved alone. */
export const CORE = ["iron", "thyroid", "midlife"] as const;
export type CoreDomain = (typeof CORE)[number];
export type Group = CoreDomain | "cross_domain";

/** Design choices (not validated or tuned). */
export const WEIGHTS = {
  lab_measured: 1, lab_outside_range: 2, specific: 1, context: 0.5, lab_threshold: 3, age_threshold: 1,
} as const;
export const MIN_SCORE = 2;
export const TOP_N = 5;
export const SPECIFIC = new Set(["SYM", "HAIR", "HX", "STAGE", "DUR"]);
const CONTEXT = new Set(["REPRO", "CARE", "REF"]);
/** Biomarkers whose thresholds are compared with her lab values. */
const LAB_THRESHOLD_TESTS = new Set(["Ferritin", "TSH"]);
/** Same quantity, written two ways (ng/mL = ug/L for ferritin): never a conversion. */
const SAME_UNIT: Record<string, string[]> = { "ug/L": ["ug/L", "ng/mL"], "mIU/L": ["mIU/L"] };
export const LAB_DOMAIN: Record<string, CoreDomain> = {
  Ferritin: "iron", TSH: "thyroid", "Free T4": "thyroid", "TPO antibodies": "thyroid", "Tg antibodies": "thyroid",
};

export interface DbRow {
  evidence_id: string;
  citation: string;
  link: string;
  concept_ids: string[];
  claim: string;
  type: string;
  output_scope: string;
  domain_primary: string;
  domains_linked: string[];
  activation_status: string;
  /** In the manifest and available_for_internal_evaluation (or, with EVIDENCE_POOL=provisional_internal_demo, in that pool). */
  active: boolean;
  clinician_only: boolean;
  /** claims.csv study_design and the primary source's access level (claim_sources.csv), for the confidence step in C. */
  study_design: string;
  access_level: string;
}

export interface DbThreshold {
  threshold_id: string;
  evidence_id: string;
  biomarker: string;
  operator: string;
  value: string;
  value_high: string;
  unit_canonical: string;
  value_canonical: string;
  applies_when: string;
}

export interface DbRelation { from_id: string; to_id: string; relation: string; note: string }

export interface EvidenceDb {
  rows: Map<string, DbRow>;
  thresholds: DbThreshold[];
  relations: DbRelation[];
  /** LAB_* concept -> lab test name (from concepts.csv data_field "biological[test=...]"). */
  labConcepts: Map<string, string>;
}

const list = (s: string | undefined) => (s ?? "").split(";").map((x) => x.trim()).filter(Boolean);

export function loadEvidenceDb(dir = DB_DIR, conceptsFile = CONCEPTS_FILE, pool = EVIDENCE_POOL): EvidenceDb | null {
  const file = (f: string) => path.join(dir, f);
  if (!existsSync(file("mvp/evidence_mvp.csv"))) return null;
  const read = (f: string) => parseCsv(readFileSync(file(f), "utf8"));
  const manifest = new Map(read("mvp/evidence_mvp_manifest.csv").map((m) => [m.evidence_id, m]));
  const readIf = (f: string) => (existsSync(file(f)) ? read(f) : []);
  const design = new Map(readIf("tables/claims.csv").map((c) => [c.evidence_id, c.study_design ?? ""]));
  const access = new Map(readIf("tables/claim_sources.csv").filter((c) => c.source_role === "primary")
    .map((c) => [c.evidence_id, (c.access_level_used ?? "").toLowerCase().replace(/ /g, "_")]));
  const rows = new Map<string, DbRow>();
  for (const r of read("mvp/evidence_mvp.csv")) {
    const m = manifest.get(r.evidence_id);
    rows.set(r.evidence_id, {
      evidence_id: r.evidence_id, citation: r.citation, link: r.link, concept_ids: list(r.concept_ids),
      claim: r["one-line claim"], type: r.type,
      // Missing from the manifest: clinician-only and blocked (INTEGRATION_HANDOFF.md section 2).
      output_scope: m?.output_scope ?? "clinician_only",
      domain_primary: m?.domain_primary ?? "",
      domains_linked: list(m?.domains_linked),
      activation_status: m?.activation_status ?? "missing_from_manifest",
      active: pool === PROVISIONAL ? m?.provisional_demo_status === PROVISIONAL : m?.activation_status === ACTIVE,
      clinician_only: (m?.output_scope ?? "clinician_only") !== "patient_and_clinician",
      study_design: design.get(r.evidence_id) ?? "", access_level: access.get(r.evidence_id) ?? "",
    });
  }
  const thresholds = read("tables/claim_thresholds.csv") as unknown as DbThreshold[];
  const relations = read("tables/claim_relations.csv") as unknown as DbRelation[];
  const labConcepts = new Map<string, string>();
  for (const c of parseCsv(readFileSync(conceptsFile, "utf8"))) {
    const test = c.data_field?.match(/^biological\[test=(.+)\]$/)?.[1];
    if (c.concept_id.startsWith("LAB_") && test) labConcepts.set(c.concept_id, test);
  }
  return { rows, thresholds, relations, labConcepts };
}

export interface ThresholdMatch {
  threshold_id: string;
  kind: "lab" | "age";
  biomarker: string;
  /** e.g. "< 30 ug/L", "range 40-45 years". */
  threshold: string;
  /** Her value, copied from the record: e.g. "Ferritin 14.5 ng/mL", "age 46". */
  her_value: string;
  applies_when: string;
}

export interface RetrievedEvidence {
  evidence_id: string;
  source: typeof DB_SOURCE;
  status: typeof DB_STATUS;
  citation: string;
  link: string;
  claim: string;
  type: string;
  output_scope: string;
  clinician_only: boolean;
  domain_primary: string;
  domains_linked: string[];
  group: Group;
  score: number;
  matched_concepts: string[];
  threshold_matches: ThresholdMatch[];
  /** The signals (rule output wording) in this output that this row is linked to. */
  supports: string[];
  /** cross_domain_link relations to other active rows (listed, not retrieved). */
  related: { evidence_id: string; relation: string; note: string }[];
}

export interface RetrievedCitation { evidence_id: string; cited_for: string; domain: string }

/** The signals retrieval can link to: rule ID, domain and wording. */
export interface SignalRef { rule_id: string; domain: string; output_signal: string }

const OPS: Record<string, (a: number, b: number) => boolean> = {
  "<": (a, b) => a < b, "<=": (a, b) => a <= b, ">": (a, b) => a > b, ">=": (a, b) => a >= b,
};

const presentValue = (b: Lab | undefined): (Lab & { value: number }) | undefined =>
  b && b.status === "present" && typeof b.value === "number" && Number.isFinite(b.value) ? (b as Lab & { value: number }) : undefined;

/** A present lab outside the age-band NHANES range in her record (below p2.5 or above p97.5). */
const outsideRange = (b: Lab): boolean => {
  const lab = presentValue(b);
  const ref = lab?.reference;
  return Boolean(lab && ref && (lab.value < ref["p2.5"] || lab.value > ref["p97.5"]));
};

/** Does her record meet this threshold? Labs: present, numeric, same unit (never converted). Age: her age. */
export function meetsThreshold(t: DbThreshold, record: CaseRecord): ThresholdMatch | null {
  const v = Number(t.value_canonical);
  if (t.biomarker === "Age") {
    const age = record.patient.age;
    if (typeof age !== "number") return null;
    const lo = Number(t.value), hi = Number(t.value_high);
    const ok = t.operator === "range" ? Number.isFinite(hi) && age >= lo && age <= hi : OPS[t.operator]?.(age, lo);
    if (!ok) return null;
    const threshold = t.operator === "range" ? `range ${t.value}-${t.value_high} ${t.unit_canonical}` : `${t.operator} ${t.value} ${t.unit_canonical}`;
    return { threshold_id: t.threshold_id, kind: "age", biomarker: "Age", threshold, her_value: `age ${age}`, applies_when: t.applies_when };
  }
  if (!LAB_THRESHOLD_TESTS.has(t.biomarker) || !Number.isFinite(v) || !OPS[t.operator]) return null;
  const lab = presentValue((record.biological ?? []).find((b) => b.test === t.biomarker));
  if (!lab || !lab.unit || !(SAME_UNIT[t.unit_canonical] ?? []).includes(lab.unit)) return null;
  if (!OPS[t.operator](lab.value, v)) return null;
  return {
    threshold_id: t.threshold_id, kind: "lab", biomarker: t.biomarker, threshold: `${t.operator} ${t.value_canonical} ${t.unit_canonical}`,
    her_value: `${lab.test} ${lab.value} ${lab.unit}`, applies_when: t.applies_when,
  };
}

/** The core domains a row covers: cross-domain rows cover every core domain they link, others their primary domain. */
export function rowDomains(row: DbRow): { cross: boolean; domains: CoreDomain[] } {
  const linked = CORE.filter((d) => row.domains_linked.includes(d));
  const cross = row.domain_primary === "cross_domain" || linked.length >= 2;
  if (cross) return { cross, domains: linked };
  return { cross, domains: CORE.filter((d) => d === row.domain_primary) };
}

/** Verifies proposed citations: the row exists, is active, and its domains cover the signal's domain. */
export function verifyRetrievedCitations(links: RetrievedCitation[], db: EvidenceDb) {
  const verified: RetrievedCitation[] = [];
  const rejected: (RetrievedCitation & { reason: string })[] = [];
  for (const c of links) {
    const row = db.rows.get(c.evidence_id);
    const reason = !row ? "not in the evidence database"
      : !row.active ? `not active (${row.activation_status})`
        : !(rowDomains(row).domains as string[]).includes(c.domain) ? `row does not cover domain ${c.domain}` : "";
    if (reason) rejected.push({ ...c, reason }); else verified.push(c);
  }
  return { verified, rejected };
}

export interface Retrieval {
  evidence: RetrievedEvidence[];
  citations: RetrievedCitation[];
  rejected: (RetrievedCitation & { reason: string })[];
  detail: string;
}

/** Deterministic retrieval: the same record and signals always give the same rows, in the same order. */
export function retrieveEvidence(record: CaseRecord, signals: SignalRef[], db: EvidenceDb): Retrieval {
  const mine = new Set(record.concepts ?? []);
  const labs = new Map((record.biological ?? []).map((b) => [b.test, b]));
  // A domain is touched by a signal that fired in it, or by one of her labs outside her NHANES age-band range.
  // A lab that was only measured does not touch a domain.
  const touched = new Set<string>([
    ...signals.map((s) => s.domain).filter((d) => (CORE as readonly string[]).includes(d)),
    ...[...labs.values()].filter(outsideRange).map((b) => LAB_DOMAIN[b.test]).filter(Boolean),
  ]);

  const candidates: RetrievedEvidence[] = [];
  for (const row of db.rows.values()) {
    if (!row.active) continue;
    // Exclusions: a row about a hair pattern or life stage she doesn't have is never retrieved.
    const hair = row.concept_ids.filter((c) => c.startsWith("HAIR_"));
    const stage = row.concept_ids.filter((c) => c.startsWith("STAGE_"));
    if (hair.length && !hair.some((c) => mine.has(c))) continue;
    if (stage.length && !stage.some((c) => mine.has(c))) continue;

    const { cross, domains } = rowDomains(row);
    const hits = domains.filter((d) => touched.has(d)).length;
    if (cross ? hits < 2 : hits < 1) continue;

    let score = 0;
    let specific = false;
    const matched: string[] = [];
    for (const c of row.concept_ids) {
      if (!mine.has(c)) continue;
      const prefix = c.split("_")[0];
      if (prefix === "LAB") {
        const lab = presentValue(labs.get(db.labConcepts.get(c) ?? ""));
        if (!lab) continue; // a LAB_* concept counts only when that lab is present
        const outside = outsideRange(lab);
        score += outside ? WEIGHTS.lab_outside_range : WEIGHTS.lab_measured;
        if (outside) specific = true;
        matched.push(outside ? `${c} (outside her NHANES range)` : c);
      } else if (SPECIFIC.has(prefix)) {
        score += WEIGHTS.specific; specific = true; matched.push(c);
      } else if (CONTEXT.has(prefix)) {
        score += WEIGHTS.context; matched.push(c);
      }
    }
    const thresholdMatches: ThresholdMatch[] = [];
    for (const t of db.thresholds) {
      if (t.evidence_id !== row.evidence_id) continue;
      const m = meetsThreshold(t, record);
      if (!m) continue;
      thresholdMatches.push(m);
      score += m.kind === "lab" ? WEIGHTS.lab_threshold : WEIGHTS.age_threshold;
    }
    const labHit = thresholdMatches.some((m) => m.kind === "lab");
    if (!(labHit || (score >= MIN_SCORE && specific))) continue;

    const related = db.relations
      .filter((r) => r.relation === "cross_domain_link" && (r.from_id === row.evidence_id || r.to_id === row.evidence_id))
      .map((r) => ({ evidence_id: r.from_id === row.evidence_id ? r.to_id : r.from_id, relation: r.relation, note: r.note }))
      .filter((r) => db.rows.get(r.evidence_id)?.active);

    candidates.push({
      evidence_id: row.evidence_id, source: DB_SOURCE, status: DB_STATUS, citation: row.citation, link: row.link,
      claim: row.claim, type: row.type, output_scope: row.output_scope, clinician_only: row.clinician_only,
      domain_primary: row.domain_primary, domains_linked: row.domains_linked,
      group: cross ? "cross_domain" : (domains[0] as CoreDomain), score, matched_concepts: matched,
      threshold_matches: thresholdMatches, supports: [], related,
    });
  }

  const byScore = (a: RetrievedEvidence, b: RetrievedEvidence) => b.score - a.score || (a.evidence_id < b.evidence_id ? -1 : a.evidence_id > b.evidence_id ? 1 : 0);
  const groups: Group[] = ["cross_domain", ...CORE];
  const evidence = groups.flatMap((g) => candidates.filter((c) => c.group === g).sort(byScore).slice(0, TOP_N));

  // Citations: iron/thyroid/midlife signals only (never safety flags or timing rules), then verified.
  const links: RetrievedCitation[] = [];
  for (const e of evidence) {
    const domains = rowDomains(db.rows.get(e.evidence_id)!).domains as string[];
    for (const s of signals) {
      if (domains.includes(s.domain)) links.push({ evidence_id: e.evidence_id, cited_for: s.rule_id, domain: s.domain });
    }
  }
  const { verified, rejected } = verifyRetrievedCitations(links, db);
  for (const e of evidence) {
    const ruleIds = new Set(verified.filter((c) => c.evidence_id === e.evidence_id).map((c) => c.cited_for));
    e.supports = signals.filter((s) => ruleIds.has(s.rule_id)).map((s) => s.output_signal);
  }
  const count = (g: Group) => evidence.filter((e) => e.group === g).length;
  const detail = `${evidence.length} rows (cross-domain ${count("cross_domain")}, iron ${count("iron")}, thyroid ${count("thyroid")}, `
    + `midlife ${count("midlife")}) from ${candidates.length} candidates; ${verified.length} citations verified, ${rejected.length} rejected`;
  return { evidence, citations: verified, rejected, detail };
}
