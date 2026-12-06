// RESEARCH PROTOTYPE, SYNTHETIC DATA, NOT CLINICALLY APPROVED.
// Runs the shared engine (unchanged) in conditions B and C on synthetic cases, then adds an offline
// "evidence explanation" step that reads the structured evidence DB. Writes results/ (JSON + Markdown).
//
//   node research_prototype/evidence_db_demo/run.ts [--allowlist <csv>]
//
// Default allowlist: research_prototype/evidence_db_demo/allowlist.csv (rows ticked "x" by the evidence team).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { runEngine } from "../../server/src/engine/engine.ts";
import { type CaseRecord, DEV_CASES, loadCase, loadKnowledge } from "../../server/src/engine/load.ts";
import { type DbRow, type Explanation, explain, factsFor, LABEL, loadAllowlist, loadDb, type Match, match, rank } from "./match.ts";

/** Findings shown per case in the report (all matches stay in the JSON). */
export const SHOW = 6;

const HERE = import.meta.dirname;

export function demoCases(): CaseRecord[] {
  return readdirSync(path.join(HERE, "cases")).filter((f) => f.endsWith(".json")).sort()
    .map((f) => JSON.parse(readFileSync(path.join(HERE, "cases", f), "utf8")));
}

/** Signals, safety flags and missing info without citations: what must be identical in B and C. */
export function clinical(out: ReturnType<typeof runEngine>) {
  return JSON.stringify({
    signals: out.signals.map(({ evidence_ids: _e, ...s }) => s),
    safety_flags: out.safety_flags.map(({ evidence_ids: _e, ...s }) => s),
    missing_information: out.missing_information,
    not_assessed: out.not_assessed,
  });
}

export interface CaseResult {
  case_id: string;
  purpose: string;
  b_c_clinical_identical: boolean;
  b: { signals: string[]; safety_flags: string[]; research_findings: number };
  c: { signals: string[]; safety_flags: string[]; rule_citations: string[] };
  c_evidence_db: Explanation[];
  not_used: { evidence_id: string; status: Match["status"]; reasons: string[] }[];
}

export function runCase(rec: CaseRecord, db: Map<string, DbRow>, allow: Set<string>, k = loadKnowledge()): CaseResult {
  const b = runEngine(rec, "B", k);
  const c = runEngine(rec, "C", k);
  const f = factsFor(rec);
  const matches = [...allow].map((id) => match(db.get(id)!, f));
  return {
    case_id: rec.record_id, purpose: (rec as { demo_purpose?: string }).demo_purpose ?? "existing development case",
    b_c_clinical_identical: clinical(b) === clinical(c),
    b: { signals: b.signals.map((s) => s.rule_id), safety_flags: b.safety_flags.map((s) => s.rule_id), research_findings: 0 },
    c: { signals: c.signals.map((s) => s.rule_id), safety_flags: c.safety_flags.map((s) => s.rule_id), rule_citations: c.verified_citations.map((x) => x.evidence_id) },
    c_evidence_db: rank(matches.filter((m) => m.status === "matched").map((m) => ({ row: db.get(m.evidence_id)!, m }))).map(({ row, m }) => explain(row, m)),
    not_used: matches.filter((m) => m.status !== "matched").map(({ evidence_id, status, reasons }) => ({ evidence_id, status, reasons })),
  };
}

function md(results: CaseResult[], allow: Set<string>, refused: string[], sens: { before: string[]; after: string[] }): string {
  const L: string[] = [`# ${LABEL}`, "", "Offline demonstration of condition C reading the structured evidence DB. Synthetic cases only.",
    "Evidence shown was ticked by the evidence team; that is not clinical approval. The shared engine, rules, evidence.csv and every safety rule are unchanged.", "",
    `Allowlisted rows used: ${allow.size}${refused.length ? `; refused: ${refused.join("; ")}` : ""}`, "",
    "| Case | Purpose | B = C signals and safety | C rule citations | C evidence-DB findings | Cross-domain | Not used: missing data |", "|---|---|---|---|---|---|---|"];
  for (const r of results) {
    L.push(`| ${r.case_id} | ${r.purpose} | ${r.b_c_clinical_identical ? "yes" : "**NO**"} | ${r.c.rule_citations.length} | ${r.c_evidence_db.length} | ${r.c_evidence_db.filter((e) => e.cross_domain).length} | ${r.not_used.filter((n) => n.status === "insufficient_data").length} |`);
  }
  L.push("", `**Lab values change selection.** DEMO-01 with ferritin 18 ng/mL: ${sens.before.join(", ") || "none"}. Same case with ferritin 88 ng/mL: ${sens.after.join(", ") || "none"}.`, "");
  for (const r of results) {
    L.push(`## ${r.case_id}: ${r.purpose}`, "", `B and C signals: ${r.c.signals.join(", ") || "none"}; safety flags: ${r.c.safety_flags.join(", ") || "none"} (identical in B and C: ${r.b_c_clinical_identical ? "yes" : "NO"})`, "");
    if (r.c_evidence_db.length > SHOW) L.push(`Showing ${SHOW} of ${r.c_evidence_db.length} matched findings (all are in demo_output.json): her own values first, then cross-domain, then study design.`, "");
    for (const e of r.c_evidence_db.slice(0, SHOW)) {
      L.push(`### ${e.evidence_id} · ${e.tier}`, "", `**Finding:** ${e.finding}`, "", `**Why it may apply to her** (${e.basis.toLowerCase()}): ${e.why_it_may_apply.join("; ")}`, "",
        ...(e.cross_domain ? [`**Cross-domain:** ${e.cross_domain}`, ""] : []),
        `**Limitation:** ${e.limitation}`, "", ...(e.related_evidence.length ? [`**Related evidence:** ${e.related_evidence.join("; ")}`, ""] : []),
        `**Source:** ${e.citation} ${e.link} (${e.source})`, "", `_${e.review}_`, "");
    }
    const ins = r.not_used.filter((n) => n.status === "insufficient_data");
    if (ins.length) L.push(`**Not used because of missing or unclear data** (never assumed normal): ${ins.map((n) => `${n.evidence_id} (${n.reasons.join("; ")})`).join("; ")}`, "");
  }
  return L.join("\n");
}

export function main(allowFile = path.join(HERE, "allowlist.csv")) {
  const db = loadDb();
  const { ids, refused } = loadAllowlist(allowFile, db);
  const k = loadKnowledge();
  const records = [...DEV_CASES.map((id) => loadCase(id, "C")), ...demoCases()];
  const results = records.map((r) => runCase(r, db, ids, k));
  const d1 = demoCases().find((r) => r.record_id === "DEMO-01")!;
  const hi = structuredClone(d1);
  hi.biological = hi.biological!.map((b) => (b.test === "Ferritin" ? { ...b, value: 88 } : b));
  const sens = { before: runCase(d1, db, ids, k).c_evidence_db.map((e) => e.evidence_id), after: runCase(hi, db, ids, k).c_evidence_db.map((e) => e.evidence_id) };
  const out = path.join(HERE, "results");
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, "demo_output.json"), JSON.stringify({ label: LABEL, allowlist: [...ids], refused, sensitivity_DEMO01_ferritin_18_vs_88: sens, results }, null, 1));
  writeFileSync(path.join(out, "DEMO_REPORT.md"), md(results, ids, refused, sens));
  return { results, sens, ids, refused };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const i = process.argv.indexOf("--allowlist");
  const { results, ids } = main(i > 0 ? path.resolve(process.argv[i + 1]) : undefined);
  console.log(`${LABEL}\nallowlisted rows: ${ids.size}`);
  for (const r of results) console.log(`${r.case_id.padEnd(8)} B=C ${r.b_c_clinical_identical ? "yes" : "NO "}  rule cites ${String(r.c.rule_citations.length).padStart(2)}  DB findings ${String(r.c_evidence_db.length).padStart(2)}  ${r.c_evidence_db.map((e) => e.evidence_id).join(" ")}`);
}
