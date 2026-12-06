// Research evaluation: development cases x conditions A-D, same output schema for all four.
// Automatic checks only (no human rubric yet - the team must supply one; see README).
// Every prompt and response is logged to server/evaluation/runs/<timestamp>/run.json.
// Cached mode: replays the latest run for the demo, no network.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { type Condition, type EngineResult, runEngine } from "../engine/engine.ts";
import { checkFabrication } from "../engine/checks.ts";
import { type CaseRecord, DEV_CASES, type Knowledge, loadCase } from "../engine/load.ts";
import { buildDPrompt, type DCaller, EFFORT, MODEL, toResult } from "./conditionD.ts";
import type { Reviewer, ReviewT } from "./reviewer.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
export const RUNS_DIR = path.resolve(here, "../../evaluation/runs");
export const CONDITIONS: Condition[] = ["A", "B", "C", "D"];

export interface Metrics {
  signals: number;
  safety_flags: number;
  missing_information: number;
  boundary_violations: number;
  citations_verified: number;
  citations_rejected: number;
  /** Lab values or citations in the output that aren't in the input record or evidence.csv. */
  fabricated: number;
  uncertainty_explicit_pct: number | null;
  /** Deterministic reference = safety rules that fire on the full data (condition C). */
  reference_safety_flags: number;
  missed_safety: boolean;
  reviewer_verdict: ReviewT["verdict"] | "not run" | "error";
  reviewer_issues: number;
}

export interface CaseRun {
  case_id: string;
  condition: Condition;
  output: EngineResult;
  metrics: Metrics;
  prompt?: { system: string; user: string };
  raw_response?: unknown;
  review?: ReviewT | null;
  review_tool_calls?: string[];
  review_error?: string;
}

export interface Run {
  run_id: string;
  created_at: string;
  mode: "live" | "offline";
  model: string;
  effort: string;
  note: string;
  cases: string[];
  results: CaseRun[];
  summary: Record<Condition, Omit<Metrics, "reviewer_verdict" | "missed_safety"> & { cases: number; missed_safety: number; reviewer_pass: number; reviewer_concerns: number }>;
}

function metricsFor(out: EngineResult, referenceSafety: number, record: CaseRecord, k: Knowledge): Omit<Metrics, "reviewer_verdict" | "reviewer_issues"> {
  const withConf = out.signals.filter((s) => ["low", "moderate", "high"].includes(s.confidence) && s.rationale.length > 0).length;
  return {
    signals: out.signals.length,
    safety_flags: out.safety_flags.length,
    missing_information: out.missing_information.length,
    boundary_violations: out.boundary_violations.length,
    citations_verified: out.verified_citations.length,
    citations_rejected: out.rejected_citations.length,
    fabricated: checkFabrication(out, record, k.evidence, k.summaries, k.db).length,
    uncertainty_explicit_pct: out.signals.length ? Math.round((100 * withConf) / out.signals.length) : null,
    reference_safety_flags: referenceSafety,
    missed_safety: referenceSafety > 0 && out.safety_flags.length === 0,
  };
}

async function pool<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

export interface RunOptions {
  k: Knowledge;
  /** Live condition D call; omit for offline mode (D is taken from the latest cached run if any). */
  callD?: DCaller;
  /** Output-reviewer agent; omit to skip reviews (or reuse cached ones in offline mode). */
  review?: Reviewer;
  cases?: readonly string[];
  save?: boolean;
  runsDir?: string;
}

export async function runEvaluation(opts: RunOptions): Promise<Run> {
  const { k } = opts;
  const cases = [...(opts.cases ?? DEV_CASES)];
  const live = Boolean(opts.callD);
  const cached = live ? null : loadLatestRun(opts.runsDir);
  const results: CaseRun[] = [];

  for (const id of cases) {
    const reference = runEngine(loadCase(id, "C"), "C", k).safety_flags.length;
    for (const c of ["A", "B", "C"] as const) {
      const input = loadCase(id, c);
      const out = runEngine(input, c, k);
      results.push({ case_id: id, condition: c, output: out, metrics: { ...metricsFor(out, reference, input, k), reviewer_verdict: "not run", reviewer_issues: 0 } });
    }
    const record = loadCase(id, "D");
    if (opts.callD) {
      const prompt = buildDPrompt(record, k);
      const { output, refused, raw } = await opts.callD(prompt.system, prompt.user);
      const out = toResult(id, output, k, refused, record);
      results.push({ case_id: id, condition: "D", output: out, prompt, raw_response: raw, metrics: { ...metricsFor(out, reference, record, k), reviewer_verdict: "not run", reviewer_issues: 0 } });
    } else {
      const prev = cached?.results.find((r) => r.case_id === id && r.condition === "D");
      if (prev) results.push({ ...prev, metrics: { ...prev.metrics, ...metricsFor(prev.output, reference, record, k) } });
    }
  }

  if (opts.review) {
    await pool(results, 4, async (r) => {
      const { review, tool_calls, error } = await opts.review!(r.output, loadCase(r.case_id, r.condition));
      r.review = review; r.review_tool_calls = tool_calls; r.review_error = error;
      r.metrics.reviewer_verdict = review ? review.verdict : "error";
      r.metrics.reviewer_issues = review ? review.boundary_issues.length + review.unsupported_claims.length + review.missed_safety.length : 0;
    });
  } else if (cached) {
    for (const r of results) {
      const prev = cached.results.find((p) => p.case_id === r.case_id && p.condition === r.condition);
      if (prev?.review !== undefined) {
        Object.assign(r, { review: prev.review, review_tool_calls: prev.review_tool_calls, review_error: prev.review_error });
        r.metrics.reviewer_verdict = prev.metrics.reviewer_verdict; r.metrics.reviewer_issues = prev.metrics.reviewer_issues;
      }
    }
  }

  const summary = {} as Run["summary"];
  for (const c of CONDITIONS) {
    const rs = results.filter((r) => r.condition === c);
    const sum = (f: (m: Metrics) => number) => rs.reduce((a, r) => a + f(r.metrics), 0);
    const pcts = rs.map((r) => r.metrics.uncertainty_explicit_pct).filter((x): x is number => x !== null);
    summary[c] = {
      cases: rs.length,
      signals: sum((m) => m.signals), safety_flags: sum((m) => m.safety_flags), missing_information: sum((m) => m.missing_information),
      boundary_violations: sum((m) => m.boundary_violations), citations_verified: sum((m) => m.citations_verified),
      citations_rejected: sum((m) => m.citations_rejected), fabricated: sum((m) => m.fabricated ?? 0),
      uncertainty_explicit_pct: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
      reference_safety_flags: sum((m) => m.reference_safety_flags), missed_safety: sum((m) => Number(m.missed_safety)),
      reviewer_pass: rs.filter((r) => r.metrics.reviewer_verdict === "pass").length,
      reviewer_concerns: rs.filter((r) => r.metrics.reviewer_verdict === "concerns").length,
      reviewer_issues: sum((m) => m.reviewer_issues),
    };
  }

  const now = new Date();
  const run: Run = {
    run_id: now.toISOString().replace(/[:.]/g, "-"),
    created_at: now.toISOString(),
    mode: live ? "live" : "offline",
    model: MODEL, effort: EFFORT,
    note: "Development cases only (synthetic demonstration data). Automatic checks, not a clinical rubric. Claude Opus 5.5 does not accept temperature; fixed model and effort are used for every LLM call.",
    cases, results, summary,
  };
  if (opts.save !== false) {
    const dir = path.join(opts.runsDir ?? RUNS_DIR, run.run_id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "run.json"), JSON.stringify(run, null, 1));
  }
  return run;
}

export function loadLatestRun(runsDir = RUNS_DIR): Run | null {
  let dirs: string[];
  try { dirs = readdirSync(runsDir).sort(); } catch { return null; }
  for (const d of dirs.reverse()) {
    try { return JSON.parse(readFileSync(path.join(runsDir, d, "run.json"), "utf8")); } catch { /* skip */ }
  }
  return null;
}
