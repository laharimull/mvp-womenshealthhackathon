// Exports the engine's representation of the CDC (NHANES) records for the gold-standard test (>= 95% accurate).
//
//   npm run export-cdc                              development CDC records, condition C -> ../engine_output.csv
//   npm run export-cdc -- --condition B             condition B instead (A is refused: it has no labs)
//   ENGINE_HELD_OUT=1 npm run export-cdc -- --held-out   held-out records (final evaluation only)
//
// Then score it:  SCORING_ANSWER_KEY=1 python data_layer/score_cdc.py engine_output.csv --split Development
//
// Every value, unit and status comes from the engine's output (lab_context and reproductive_context), never from
// the record directly. Records are loaded through loadCase (bundles, with the held-out guard). No LLM call.
// Field names follow data_layer/build.py's gold rows: the lab's test name, or the reproductive field name.
// Reproductive fields that weren't collected for a record (another CDC domain) have no gold row, so none is written.
import { readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DATA_LAYER } from "../src/data.ts";
import { type EngineResult, runEngine } from "../src/engine/engine.ts";
import { HeldOutError, type Knowledge, loadCase, loadKnowledge, REPO, type Split } from "../src/engine/load.ts";

export const COLUMNS = ["record_id", "field", "expected_value", "expected_unit", "expected_status"] as const;
export type Row = Record<(typeof COLUMNS)[number], string>;

export class ExportRefused extends Error {}

/** CDC record IDs in a split, from the condition B-D bundle folder (never from records/). */
export function cdcIds(split: Split, env: NodeJS.ProcessEnv = process.env): string[] {
  if (split === "held_out" && env.ENGINE_HELD_OUT !== "1") {
    throw new HeldOutError("Held-out CDC records need ENGINE_HELD_OUT=1 (final evaluation only)");
  }
  return readdirSync(path.join(DATA_LAYER, "bundles", "condition_BCD", split))
    .filter((f) => /^CDC-\d+\.json$/.test(f)).map((f) => f.replace(/\.json$/, "")).sort();
}

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/** Rows for one engine output: one per lab, and one per reproductive field that was collected. */
export function rowsFor(out: EngineResult): Row[] {
  const labs = out.lab_context.map((l) => ({
    record_id: out.case_id, field: l.test, expected_value: text(l.value), expected_unit: text(l.unit), expected_status: l.status,
  }));
  const repro = out.reproductive_context.filter((r) => r.status !== "not_collected").map((r) => ({
    record_id: out.case_id, field: r.field, expected_value: text(r.value), expected_unit: "", expected_status: r.status,
  }));
  return [...labs, ...repro];
}

export function exportCdc(opts: { condition?: string; split?: Split; env?: NodeJS.ProcessEnv; k?: Knowledge } = {}): Row[] {
  const condition = (opts.condition ?? "C").toUpperCase();
  if (condition === "A") throw new ExportRefused("Condition A has no labs or reproductive data; the CDC test uses B or C");
  if (condition !== "B" && condition !== "C") throw new ExportRefused(`Condition ${condition} can't be exported (B or C; D is a Claude call)`);
  const split = opts.split ?? "development";
  const env = opts.env ?? process.env;
  const k = opts.k ?? loadKnowledge();
  return cdcIds(split, env).flatMap((id) => rowsFor(runEngine(loadCase(id, condition, split, env), condition, k)));
}

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export function toCsv(rows: Row[]): string {
  return [COLUMNS.join(","), ...rows.map((r) => COLUMNS.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n";
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const out = path.resolve(opt("--out") ?? path.join(REPO, "engine_output.csv"));
  try {
    const rows = exportCdc({ condition: opt("--condition"), split: args.includes("--held-out") ? "held_out" : "development" });
    writeFileSync(out, toCsv(rows));
    console.log(`Wrote ${rows.length} rows for ${new Set(rows.map((r) => r.record_id)).size} CDC records to ${path.relative(process.cwd(), out)}`);
  } catch (e) {
    if (e instanceof ExportRefused || e instanceof HeldOutError) { console.error(e.message); process.exit(1); }
    throw e;
  }
}
