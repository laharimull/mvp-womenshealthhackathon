// Counts boundary violations and fabrication-check findings in the exported scoring outputs
// (server/evaluation/scoring_outputs/<split>/<condition>/<case>.json), per condition.
//
//   npm run check-outputs                                    development
//   ENGINE_HELD_OUT=1 npm run check-outputs -- --held-out    held out (final evaluation only)
//
// Boundary violations are the engine's own field (output.boundary_violations). Fabrication findings come from
// checkFabrication against the case record, loaded through loadCase (with the held-out guard). No LLM call, and
// nothing here reads the answer key.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { checkFabrication } from "../src/engine/checks.ts";
import { HeldOutError, type Knowledge, loadCase, loadKnowledge, type Split } from "../src/engine/load.ts";
import { SCORING_DIR, type ScoringFile } from "./export-scoring.ts";

export interface CheckRow { condition: string; cases: number; boundary_violations: number; fabrication_findings: number; details: string[] }

export function checkOutputs(opts: { split?: Split; env?: NodeJS.ProcessEnv; k?: Knowledge; dir?: string } = {}): CheckRow[] {
  const split = opts.split ?? "development";
  const env = opts.env ?? process.env;
  if (split === "held_out" && env.ENGINE_HELD_OUT !== "1") throw new HeldOutError("Held-out outputs need ENGINE_HELD_OUT=1 (final evaluation only)");
  const k = opts.k ?? loadKnowledge();
  const root = path.join(opts.dir ?? SCORING_DIR, split);
  if (!existsSync(root)) return [];
  return readdirSync(root).sort().map((condition) => {
    const row: CheckRow = { condition, cases: 0, boundary_violations: 0, fabrication_findings: 0, details: [] };
    for (const f of readdirSync(path.join(root, condition)).filter((x) => x.endsWith(".json")).sort()) {
      const file = JSON.parse(readFileSync(path.join(root, condition, f), "utf8")) as ScoringFile;
      row.cases++;
      const bv = file.output.boundary_violations ?? [];
      row.boundary_violations += bv.length;
      for (const v of bv) row.details.push(`${file.case_id} boundary: ${JSON.stringify(v)}`);
      const record = loadCase(file.case_id, condition === "A" ? "A" : "C", split, env);
      const fab = checkFabrication(file.output, record, k.evidence, k.summaries, k.db);
      row.fabrication_findings += fab.length;
      for (const x of fab) row.details.push(`${file.case_id} fabrication: ${JSON.stringify(x)}`);
    }
    return row;
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const split: Split = process.argv.includes("--held-out") ? "held_out" : "development";
  try {
    const rows = checkOutputs({ split });
    console.log(`Output checks (${split}):`);
    for (const r of rows) {
      console.log(`  Condition ${r.condition}: ${r.cases} cases, boundary violations ${r.boundary_violations}, fabrication findings ${r.fabrication_findings}`);
      for (const d of r.details) console.log(`    - ${d}`);
    }
  } catch (e) {
    if (e instanceof HeldOutError) { console.error(e.message); process.exit(1); }
    throw e;
  }
}
