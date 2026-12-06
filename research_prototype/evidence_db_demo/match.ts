// RESEARCH PROTOTYPE, SYNTHETIC DATA, NOT CLINICALLY APPROVED.
// Offline demo: retrieves allowlisted rows from the structured evidence DB (evidence_db/v0.1.1 plus the
// v0.1.2-staging delta) for one patient record, using her whole record: lab values with units, longitudinal
// changes, age and life stage, reproductive answers, symptoms, history, diet, medication and supplements.
// It does not change the shared engine, rules.csv, evidence.csv or any safety rule. It only reads them.
// Missing or unclear data never match and are never treated as normal.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { parseCsv } from "../../server/src/data.ts";
import type { CaseRecord } from "../../server/src/engine/load.ts";

export const REPO = path.resolve(import.meta.dirname, "../..");
const DB = path.join(REPO, "evidence_db");
export const LABEL = "RESEARCH PROTOTYPE, SYNTHETIC DATA, NOT CLINICALLY APPROVED";
export const REVIEW_BADGE = "Reviewed by the evidence team; not reviewed or approved by a clinician.";

const read = (p: string) => (existsSync(p) ? parseCsv(readFileSync(p, "utf8")) : []);
const list = (s: string | undefined) => (s ?? "").split(";").map((x) => x.trim()).filter(Boolean);

// ---------------------------------------------------------------- evidence DB (read only)

export interface DbRow {
  evidence_id: string;
  source: string;
  claim: string;
  citation: string;
  link: string;
  type: string;
  concept_ids: string[];
  domains_linked: string[];
  study_design: string;
  limitations: string;
  finding_direction: string;
  contains_treatment_content: string;
  output_scope: string;
  thresholds: Threshold[];
  relations: { relation: string; other: string; note: string }[];
}

export interface Threshold { biomarker: string; operator: string; value: number; unit: string; role: string; applies_when: string }

export function loadDb(): Map<string, DbRow> {
  const claims = new Map<string, Record<string, string>>();
  for (const c of read(path.join(DB, "v0.1.1/tables/claims.csv"))) claims.set(c.evidence_id, c);
  for (const c of read(path.join(DB, "v0.1.2-staging/tables_delta/claims_add.csv"))) claims.set(c.evidence_id, c);
  for (const c of read(path.join(DB, "v0.1.2-staging/tables_delta/claims_revise.csv"))) claims.set(c.evidence_id, { ...claims.get(c.evidence_id), ...c });
  const ths = [...read(path.join(DB, "v0.1.1/tables/claim_thresholds.csv")), ...read(path.join(DB, "v0.1.2-staging/tables_delta/claim_thresholds_add.csv"))];
  const rels = [...read(path.join(DB, "v0.1.1/tables/claim_relations.csv")), ...read(path.join(DB, "v0.1.2-staging/tables_delta/claim_relations_add.csv"))];
  const out = new Map<string, DbRow>();
  const files: [string, string][] = [
    ["v0.1.1", "v0.1.1/mvp/evidence_mvp_patient.csv"],
    ["v0.1.2-staging", "v0.1.2-staging/mvp_delta/evidence_mvp_5A5B_patient.csv"],
  ];
  for (const [source, f] of files) {
    for (const r of read(path.join(DB, f))) {
      const c = claims.get(r.evidence_id) ?? {};
      out.set(r.evidence_id, {
        evidence_id: r.evidence_id, source, claim: r["one-line claim"], citation: r.citation, link: r.link, type: r.type,
        concept_ids: list(r.concept_ids), domains_linked: list(c.domains_linked), study_design: c.study_design ?? "",
        limitations: c.limitations ?? "", finding_direction: c.finding_direction ?? "",
        contains_treatment_content: c.contains_treatment_content ?? "", output_scope: c.output_scope ?? "",
        thresholds: ths.filter((t) => t.evidence_id === r.evidence_id).map((t) => ({
          biomarker: t.biomarker, operator: t.operator, value: Number(t.value_canonical || t.value), unit: t.unit_canonical || t.unit,
          role: t.threshold_role, applies_when: t.applies_when,
        })),
        relations: rels.filter((x) => x.from_id === r.evidence_id || x.to_id === r.evidence_id)
          .map((x) => ({ relation: x.relation, other: x.from_id === r.evidence_id ? x.to_id : x.from_id, note: x.note })),
      });
    }
  }
  return out;
}

/** Rows ticked in the allowlist ("x" in the first column). Safety rows are refused even if ticked. */
export function loadAllowlist(file: string, db: Map<string, DbRow>): { ids: Set<string>; refused: string[] } {
  const ids = new Set<string>();
  const refused: string[] = [];
  for (const r of read(file)) {
    const tick = (r["approve (x)"] ?? r.approve ?? "").trim().toLowerCase();
    if (tick !== "x") continue;
    const row = db.get(r.evidence_id);
    if (!row) { refused.push(`${r.evidence_id}: not in the evidence DB patient files`); continue; }
    if (row.type === "red_flag" || row.evidence_id.startsWith("EV-SAFE") || row.domains_linked.includes("safety")) { refused.push(`${r.evidence_id}: safety evidence is never used here`); continue; }
    if (row.contains_treatment_content && row.contains_treatment_content !== "no") { refused.push(`${r.evidence_id}: treatment content`); continue; }
    ids.add(r.evidence_id);
  }
  return { ids, refused };
}

// ---------------------------------------------------------------- her record -> facts

export interface Lab { test: string; value: number; unit: string; text: string }
export interface Facts {
  concepts: Set<string>;
  labs: Map<string, Lab>;               // usable labs only, canonical units
  unusable: Map<string, string>;        // test -> why it can't be used (missing, unit unclear, implausible)
  trends: Map<string, string>;          // test -> "34 -> 21 ng/mL over 9 months"
  age: number | null;
  stage: string;
  said: Map<string, string>;            // concept -> her words that matched
  domains: Map<string, string[]>;       // iron / thyroid / midlife -> her data in that domain
}

// Lab names in records -> canonical unit and converters. Unknown units are not converted (unusable).
const LABS: Record<string, { canon: string; conv: Record<string, number> }> = {
  Ferritin: { canon: "ug/L", conv: { "ng/mL": 1, "ug/L": 1, "µg/L": 1 } },
  Hemoglobin: { canon: "g/L", conv: { "g/dL": 10, "g/L": 1 } },
  "Transferrin saturation": { canon: "%", conv: { "%": 1 } },
  CRP: { canon: "mg/L", conv: { "mg/L": 1, "mg/dL": 10 } },
  TSH: { canon: "mIU/L", conv: { "mIU/L": 1, "uIU/mL": 1, "µIU/mL": 1 } },
  "Free T4": { canon: "ng/dL", conv: { "ng/dL": 1 } },
  "TPO antibodies": { canon: "IU/mL", conv: { "IU/mL": 1 } },
  "Tg antibodies": { canon: "IU/mL", conv: { "IU/mL": 1 } },
};
const LAB_CONCEPT: Record<string, string> = {
  LAB_FERRITIN: "Ferritin", LAB_HB: "Hemoglobin", LAB_TSAT: "Transferrin saturation", LAB_CRP: "CRP",
  LAB_TSH: "TSH", LAB_FREE_T4: "Free T4", LAB_TPO_AB: "TPO antibodies", LAB_TG_AB: "Tg antibodies",
};
const BIOMARKER: Record<string, string> = { Ferritin: "Ferritin", Hb: "Hemoglobin", TSAT: "Transferrin saturation", CRP: "CRP", TSH: "TSH" };

interface ConceptDef { id: string; field: string; terms: string[] }
let catalog: ConceptDef[] | null = null;
function concepts(): ConceptDef[] {
  if (catalog) return catalog;
  const rows = [...read(path.join(REPO, "data_layer/concepts/concepts.csv")), ...read(path.join(DB, "v0.1.1/concepts_proposed_additions.csv"))];
  catalog = rows.map((r) => ({ id: r.concept_id, field: r.data_field ?? "", terms: (r.match_terms ?? "").split("|").map((t) => t.trim().toLowerCase()).filter(Boolean) }));
  return catalog;
}

export function factsFor(rec: CaseRecord): Facts {
  const pr = rec.patient_reported ?? {};
  const fields: Record<string, string> = {
    hair_concern: String(pr.hair_concern ?? ""), symptoms: (pr.symptoms ?? []).join(" | "), history: (pr.history ?? []).join(" | "),
    prior_care: String(pr.prior_care ?? ""), referral_status: String(pr.referral_status ?? ""), life_stage: String(rec.patient.life_stage ?? ""),
  };
  const c = new Set<string>();
  const said = new Map<string, string>();
  for (const d of concepts()) {
    if (!d.terms.length) continue;
    const keys = Object.keys(fields).filter((k) => d.field.includes(k) || (d.field.includes("self_report") && k === "history"));
    for (const k of keys) {
      // A term preceded by "no " ("No known anemia") is a negation, not a match.
      const t = d.terms.find((term) => { const txt = fields[k].toLowerCase(); let i = txt.indexOf(term);
        while (i >= 0) { if (!/\bno\s+$/.test(txt.slice(Math.max(0, i - 4), i))) return true; i = txt.indexOf(term, i + 1); } return false; });
      if (t) { c.add(d.id); said.set(d.id, t); }
    }
  }
  // Same terms the data layer uses; "Shedding" also matches sudden shedding, so keep only the more specific one.
  if (c.has("HAIR_SUDDEN_SHED")) c.delete("HAIR_DIFFUSE_SHED");
  // Duration bands.
  const m = String(pr.duration ?? "").match(/(\d+(?:\.\d+)?)\s*(week|month|year)/i);
  if (m) {
    const months = Number(m[1]) * (m[2].toLowerCase().startsWith("year") ? 12 : m[2].toLowerCase().startsWith("week") ? 1 / 4.345 : 1);
    c.add(months < 3 ? "DUR_UNDER_3MO" : months <= 6 ? "DUR_3_TO_6MO" : months <= 12 ? "DUR_6_TO_12MO" : "DUR_OVER_12MO");
  }
  // Reproductive answers: a concept only when the answer is present (not missing / not collected).
  const REPRO: Record<string, string> = { period_past_12mo: "REPRO_PERIOD_12MO", reason_no_regular_period: "REPRO_REASON_NO_PERIOD", age_at_last_period: "REPRO_AGE_LAST_PERIOD", ever_used_female_hormones: "REPRO_FEMALE_HORMONES", hysterectomy: "REPRO_HYSTERECTOMY" };
  for (const [f, id] of Object.entries(REPRO)) {
    const a = rec.reproductive?.[f];
    if (a?.status === "present") { c.add(id); said.set(id, `${f.replace(/_/g, " ")}: ${a.value}`); }
  }
  // Labs: usable only with a present, finite, non-negative value in a known unit.
  const labs = new Map<string, Lab>();
  const unusable = new Map<string, string>();
  for (const b of rec.biological ?? []) {
    const spec = LABS[b.test];
    const v = typeof b.value === "number" ? b.value : Number.NaN;
    if (b.status === "missing" || b.status === "not_collected") { unusable.set(b.test, `no ${b.test} result`); continue; }
    if (b.status === "unit_unclear") { unusable.set(b.test, `${b.test} unit unclear, not interpreted`); continue; }
    if (!Number.isFinite(v) || v < 0) { unusable.set(b.test, `${b.test} value implausible, not interpreted`); continue; }
    const f = spec?.conv[b.unit ?? ""];
    if (!spec || f === undefined) { unusable.set(b.test, `${b.test} unit ${b.unit ?? "?"} not convertible, not interpreted`); continue; }
    labs.set(b.test, { test: b.test, value: v * f, unit: spec.canon, text: `${b.test} ${v} ${b.unit}` });
    const id = Object.entries(LAB_CONCEPT).find(([, t]) => t === b.test)?.[0];
    if (id) c.add(id);
  }
  // Longitudinal change for labs with two or more dated results.
  const trends = new Map<string, string>();
  for (const test of Object.keys(LABS)) {
    const s = (rec.timeline ?? []).filter((r) => r.measure === test && typeof r.value === "number" && typeof r.month === "number" && r.status !== "unit_unclear")
      .sort((a, b) => (a.month as number) - (b.month as number));
    if (s.length >= 2) {
      const [a, z] = [s[0], s.at(-1)!];
      const dir = (z.value as number) > (a.value as number) ? "rose" : (z.value as number) < (a.value as number) ? "fell" : "was unchanged";
      trends.set(test, `${test} ${dir} from ${a.value} to ${z.value} ${z.unit ?? ""} over ${(z.month as number) - (a.month as number)} months`.replace(/\s+/g, " "));
    }
  }
  const stage = String(rec.patient.life_stage ?? "");
  const age = typeof rec.patient.age === "number" ? rec.patient.age : null;
  // Her data per domain (used by the explanatory cross-domain check).
  const has = (...ids: string[]) => ids.filter((i) => c.has(i));
  const domains = new Map<string, string[]>([
    ["iron", [...["Ferritin", "Hemoglobin", "Transferrin saturation"].filter((t) => labs.has(t)).map((t) => labs.get(t)!.text), ...has("SYM_HEAVY_PERIODS", "DIET_PLANT_BASED", "DIET_RESTRICTED", "HX_KNOWN_ANEMIA")]],
    ["thyroid", [...["TSH", "Free T4", "TPO antibodies"].filter((t) => labs.has(t)).map((t) => labs.get(t)!.text), ...has("HX_KNOWN_THYROID", "HX_FAMILY_THYROID", "SYM_COLD_INTOL", "SYM_HEAT_INTOL")]],
    ["midlife", [...(["Irregular cycles", "Postmenopausal"].includes(stage) ? [`life stage: ${stage}`] : []), ...has("SYM_HOT_FLASHES", "REPRO_AGE_LAST_PERIOD")]],
  ]);
  return { concepts: c, labs, unusable, trends, age, stage, said, domains };
}

// ---------------------------------------------------------------- matching

export type Status = "matched" | "not_relevant" | "insufficient_data";
export interface Match {
  evidence_id: string;
  status: Status;
  reasons: string[];          // why it matched, or why not
  used_inputs: string[];      // her inputs that made it relevant
  cross_domain: { domains: string[]; allowed: boolean; detail: string } | null;
  /** "her values": a stored study threshold was checked against her own lab value; "her context": data types, symptoms, stage, diet or history only. */
  basis: "her values" | "her context";
}

const GROUPS = ["HAIR_", "STAGE_", "SYM_", "DIET_", "HX_", "REPRO_", "DUR_", "CARE_", "REF_", "CYCLE_"];
const CORE = ["iron", "thyroid", "midlife"];

function cmp(v: number, op: string, t: number): boolean {
  return op === "<" ? v < t : op === "<=" ? v <= t : op === ">" ? v > t : op === ">=" ? v >= t : op === "=" ? v === t : false;
}

export function match(row: DbRow, f: Facts): Match {
  const reasons: string[] = [];
  const used: string[] = [];
  let insufficient = false;
  let notRelevant = false;
  // 1. Labs the claim is about: every one must be usable (AND). Missing or unclear -> insufficient data.
  for (const id of row.concept_ids.filter((x) => x.startsWith("LAB_"))) {
    const test = LAB_CONCEPT[id];
    const lab = test ? f.labs.get(test) : undefined;
    if (!lab) { insufficient = true; reasons.push(test ? (f.unusable.get(test) ?? `no ${test} result`) : `${id}: not a lab this prototype reads`); continue; }
    used.push(lab.text + (f.trends.has(test) ? ` (${f.trends.get(test)})` : ""));
  }
  // 2. Numeric thresholds stored with the claim (never invented): value must meet each one.
  for (const t of row.thresholds) {
    if (t.biomarker === "Age") {
      if (f.age === null) { insufficient = true; reasons.push("age not recorded"); continue; }
      if (cmp(f.age, t.operator, t.value)) used.push(`age ${f.age} (claim applies at ${t.operator} ${t.value})`);
      else { notRelevant = true; reasons.push(`age ${f.age} is outside the claim's ${t.operator} ${t.value}`); }
      continue;
    }
    const test = BIOMARKER[t.biomarker];
    if (!test) { insufficient = true; reasons.push(`${t.biomarker} ${t.operator} ${t.value} ${t.unit}: not in her record`); continue; }
    const lab = f.labs.get(test);
    if (!lab) { insufficient = true; reasons.push(f.unusable.get(test) ?? `no ${test} result for the claim's ${t.operator} ${t.value} ${t.unit}`); continue; }
    if (lab.unit !== t.unit && !(lab.unit === "ug/L" && t.unit === "ng/mL")) { insufficient = true; reasons.push(`${test}: claim unit ${t.unit} differs from ${lab.unit}`); continue; }
    if (cmp(lab.value, t.operator, t.value)) used.push(`${lab.text} meets the claim's ${t.biomarker} ${t.operator} ${t.value} ${t.unit}${t.applies_when ? ` (${t.applies_when})` : ""}`);
    else { notRelevant = true; reasons.push(`${lab.text} does not meet the claim's ${t.biomarker} ${t.operator} ${t.value} ${t.unit}`); }
  }
  // 2b. Population limits stated with a threshold (text in applies_when), checked against her data, never assumed.
  const when = row.thresholds.map((t) => t.applies_when.toLowerCase()).join(" | ");
  const crp = f.labs.get("CRP");
  if (/no inflammation/.test(when)) {
    if (crp && crp.value > 5) { notRelevant = true; reasons.push(`${crp.text}: the claim applies without inflammation`); }
    else if (!crp) used.push("note: no CRP result, so inflammation (which raises ferritin) is not ruled out");
  } else if (/inflammation/.test(when) && !row.thresholds.some((t) => t.biomarker === "CRP")) {
    if (!crp) { insufficient = true; reasons.push("claim applies only with inflammation; no CRP result"); }
    else if (crp.value <= 5) { notRelevant = true; reasons.push(`claim applies only with inflammation; ${crp.text} does not show it`); }
  }
  if (/without thyroid disease/.test(when) && f.concepts.has("HX_KNOWN_THYROID")) { notRelevant = true; reasons.push("claim studied people without thyroid disease; she reports known thyroid disease"); }
  // 3. Non-lab context (symptoms, hair pattern, life stage, diet, history, reproductive answers):
  //    concepts of the same kind are alternatives (OR); every kind the claim names must be present (AND).
  for (const g of GROUPS) {
    const want = row.concept_ids.filter((x) => x.startsWith(g));
    if (!want.length) continue;
    const got = want.filter((x) => f.concepts.has(x));
    if (got.length) used.push(...got.map((x) => (f.said.has(x) ? `${x} ("${f.said.get(x)}")` : x)));
    else { notRelevant = true; reasons.push(`none of ${want.join(", ")} in her record`); }
  }
  // 4. Explanatory cross-domain check (this demo only; the engine's rule/safety citation check is unchanged):
  //    the claim itself must link the domains, and she must have data in each one.
  const core = row.domains_linked.filter((d) => CORE.includes(d));
  let cross: Match["cross_domain"] = null;
  if (core.length > 1) {
    const lacking = core.filter((d) => !(f.domains.get(d) ?? []).length);
    cross = {
      domains: core, allowed: lacking.length === 0,
      detail: lacking.length ? `she has no data in: ${lacking.join(", ")}` : core.map((d) => `${d}: ${(f.domains.get(d) ?? []).join(", ")}`).join("; "),
    };
    if (lacking.length) { notRelevant = true; reasons.push(`cross-domain claim, but ${cross.detail}`); }
  }
  const status: Status = notRelevant ? "not_relevant" : insufficient ? "insufficient_data" : "matched";
  const basis = row.thresholds.some((t) => t.biomarker !== "Age") ? "her values" : "her context";
  return { evidence_id: row.evidence_id, status, reasons: status === "matched" ? used : reasons, used_inputs: used, cross_domain: cross, basis };
}

/** Display order: her own values first, then cross-domain, then stronger study designs. */
export function rank(rows: { row: DbRow; m: Match }[]): { row: DbRow; m: Match }[] {
  const design: Record<string, number> = { guideline: 0, systematic_review_MA: 1, IPD_MA: 1, cohort: 2, MR: 2, RCT: 2, expert_consensus: 3, cross_sectional: 4, case_control: 5 };
  return [...rows].sort((a, b) => Number(b.m.basis === "her values") - Number(a.m.basis === "her values")
    || Number(Boolean(b.m.cross_domain?.allowed)) - Number(Boolean(a.m.cross_domain?.allowed))
    || (design[a.row.study_design] ?? 9) - (design[b.row.study_design] ?? 9) || a.row.evidence_id.localeCompare(b.row.evidence_id));
}

// ---------------------------------------------------------------- explanation (copied or templated; nothing generated)

export function tier(row: DbRow): string {
  const est = ["guideline_recommendation", "diagnostic_threshold", "definition"].includes(row.type) && ["guideline", "expert_consensus"].includes(row.study_design);
  if (est) return "Established clinical guidance";
  if (["systematic_review_MA", "IPD_MA", "cohort", "RCT"].includes(row.study_design) && !["mixed", "inconclusive"].includes(row.finding_direction)) return "Research association";
  return "Emerging or limited research";
}

export interface Explanation {
  evidence_id: string;
  label: string;
  tier: string;
  basis: string;
  finding: string;
  why_it_may_apply: string[];
  limitation: string;
  related_evidence: string[];
  cross_domain: string | null;
  citation: string;
  link: string;
  source: string;
  review: string;
}

export function explain(row: DbRow, m: Match): Explanation {
  const lim = row.limitations.split(/(?<=[.;])\s/)[0]?.trim() || "No limitation recorded for this claim.";
  return {
    evidence_id: row.evidence_id, label: LABEL, tier: tier(row),
    basis: m.basis === "her values" ? "Matched on her own lab value against the study's stated threshold" : "Matched on her symptoms, history, life stage or which tests she has",
    finding: row.claim,
    why_it_may_apply: m.used_inputs, limitation: lim,
    related_evidence: row.relations.map((r) => `${r.relation} ${r.other}${r.note ? `: ${r.note}` : ""}`),
    cross_domain: m.cross_domain?.allowed ? `Links ${m.cross_domain.domains.join(" + ")} (stated by the study itself). Her data: ${m.cross_domain.detail}` : null,
    citation: row.citation, link: row.link, source: `evidence_db ${row.source}`, review: REVIEW_BADGE,
  };
}
