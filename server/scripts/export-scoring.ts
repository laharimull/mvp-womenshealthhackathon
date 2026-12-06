// Writes engine output for the synthetic cases into one folder for data_layer/score_considerations.py.
//
//   npm run export-scoring                                   conditions A, B and C on SAN-001…005 (development)
//   ENGINE_HELD_OUT=1 npm run export-scoring -- --held-out   the same on EVAL-001…013 (final evaluation only)
//   npm run export-scoring -- --d-from <run.json>            copy condition D outputs out of a research run file
//
// Output: server/evaluation/scoring_outputs/<split>/<condition>/<case>.json, each
//   {case_id, condition, split, source, blocked_safety_rules, output}
// `blocked_safety_rules` lists BLOCKED safety rules that matched (taken from the engine's trace): the engine shows
// "not assessed by this tool" for them instead of a safety flag, and the scorer reports them in their own column.
// Cases are loaded through loadCase (bundles, with the held-out guard). No LLM call, and nothing here reads the
// answer key. held_out/ output is gitignored.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { DATA_LAYER } from "../src/data.ts";
import { type EngineResult, runEngine } from "../src/engine/engine.ts";
import { HeldOutError, type Knowledge, loadCase, loadKnowledge, type Split } from "../src/engine/load.ts";

export const SCORING_DIR = path.resolve(import.meta.dirname, "..", "evaluation", "scoring_outputs");
export const ENGINE_CONDITIONS = ["A", "B", "C"] as const;

export interface ScoringFile {
  case_id: string;
  condition: "A" | "B" | "C" | "D";
  split: Split;
  source: string;
  blocked_safety_rules: string[];
  output: EngineResult;
}

const guard = (split: Split, env: NodeJS.ProcessEnv) => {
  if (split === "held_out" && env.ENGINE_HELD_OUT !== "1") {
    throw new HeldOutError("Held-out cases need ENGINE_HELD_OUT=1 (final evaluation only)");
  }
};

/** Synthetic case IDs in a split, from the condition B-D bundle folder. */
export function syntheticIds(split: Split, env: NodeJS.ProcessEnv = process.env): string[] {
  guard(split, env);
  return readdirSync(path.join(DATA_LAYER, "bundles", "condition_BCD", split))
    .filter((f) => /^(SAN|EVAL)-\d+\.json$/.test(f)).map((f) => f.replace(/\.json$/, "")).sort();
}

const BLOCKED_TRACE = /^BLOCKED rules matched but not used[^:]*: (.+)$/;

/** BLOCKED safety rules that matched, read from the engine's trace. */
export function blockedSafetyRules(out: EngineResult, k: Knowledge): string[] {
  return out.trace.flatMap((t) => BLOCKED_TRACE.exec(t.detail)?.[1].split(",").map((s) => s.trim()) ?? [])
    .filter((id) => k.rules.get(id)?.rule_type === "safety");
}

function write(file: ScoringFile, outDir: string): string {
  const dir = path.join(outDir, file.split, file.condition);
  mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `${file.case_id}.json`);
  writeFileSync(target, JSON.stringify(file, null, 1) + "\n");
  return target;
}

/** Conditions A, B and C on every synthetic case in the split. Returns the files written. */
export function exportScoring(opts: { split?: Split; env?: NodeJS.ProcessEnv; k?: Knowledge; outDir?: string } = {}): string[] {
  const split = opts.split ?? "development";
  const env = opts.env ?? process.env;
  const k = opts.k ?? loadKnowledge();
  const outDir = opts.outDir ?? SCORING_DIR;
  return syntheticIds(split, env).flatMap((id) => ENGINE_CONDITIONS.map((c) => {
    const output = runEngine(loadCase(id, c, split, env), c, k);
    return write({ case_id: id, condition: c, split, source: "engine", blocked_safety_rules: blockedSafetyRules(output, k), output }, outDir);
  }));
}

/** Condition D outputs from a research run file (server/evaluation/runs/<timestamp>/run.json). */
export function exportD(runFile: string, opts: { env?: NodeJS.ProcessEnv; outDir?: string } = {}): string[] {
  const env = opts.env ?? process.env;
  const run = JSON.parse(readFileSync(runFile, "utf8")) as { run_id?: string; results: { case_id: string; condition: string; output: EngineResult }[] };
  const dev = new Set(syntheticIds("development", env));
  return run.results.filter((r) => r.condition === "D").map((r) => {
    const split: Split = dev.has(r.case_id) ? "development" : "held_out";
    guard(split, env);
    return write({ case_id: r.case_id, condition: "D", split, source: `condition D run ${run.run_id ?? path.basename(path.dirname(runFile))}`,
      blocked_safety_rules: [], output: r.output }, opts.outDir ?? SCORING_DIR);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  try {
    const dFrom = opt("--d-from");
    const files = dFrom ? exportD(path.resolve(dFrom)) : exportScoring({ split: args.includes("--held-out") ? "held_out" : "development" });
    console.log(`Wrote ${files.length} output files to ${path.relative(process.cwd(), SCORING_DIR)}`);
  } catch (e) {
    if (e instanceof HeldOutError) { console.error(e.message); process.exit(1); }
    throw e;
  }
}
