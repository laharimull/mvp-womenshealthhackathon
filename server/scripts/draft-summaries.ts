// Drafts 1-minute summaries for papers in an evidence database that don't have one yet. Full text comes from free
// open-access sources; papers without open full text are skipped (never summarised from an abstract).
//   --source current (default): drafts/rules_evidence/evidence.csv -> data_layer/evidence/paper_summaries.csv
//   --source db:                evidence_db/<CURRENT>/mvp/evidence_mvp.csv -> data_layer/evidence/paper_summaries_<CURRENT>.csv
// Papers are matched by DOI/PMID (see src/summaries/sources.ts); run `npm run save-outputs` afterwards so
// sync_summaries.py copies a new summary to the same paper's rows in the other file too.
//
//   npm run draft-summaries                     dry run: lists papers without a summary and whether their full
//                                               text is open. No Claude calls, no key needed.
//   npm run draft-summaries -- --run            drafts ONE paper (paid Claude calls; needs ANTHROPIC_API_KEY in .env)
//   npm run draft-summaries -- --run --limit 5  drafts up to 5 papers
//   npm run draft-summaries -- --source db [--run]                      the evidence database named in evidence_db/CURRENT
//   npm run draft-summaries -- --paper doi:10.1159/000519952 [--run]    one paper (as listed by the dry run)
//   --concurrency N   how many papers' full text to fetch at once (default 4, max 8). Drafting with Claude is
//                     always one paper at a time.
//
// Writes the summary to every row of that paper as status "draft" (a clinician verifies it later), and an audit
// file per paper to server/summary_runs/ (gitignored): each statement with its quote, the checker's verdicts
// and token usage. Then run: npm run save-outputs && (cd ../app && npm run sync-data)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { parseCsv } from "../src/data.ts";
import { claudeModels, draftSummary, type PaperToSummarise } from "../src/summaries/draft.ts";
import { type Fetch, fetchFullText, type FullText, mapLimit, type NoFullText } from "../src/summaries/fulltext.ts";
import { identifierFor, type KbRow, loadRows, loadSummaryTexts, SOURCES, type Source } from "../src/summaries/sources.ts";

export const RUNS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../summary_runs");

export interface Paper extends PaperToSummarise { evidence_ids: string[] }

/** Papers whose rows all have an empty summary, grouped by paper, in database order. */
export function papersWithoutSummary(rows: KbRow[], summaries: Map<string, string>): Paper[] {
  const byKey = new Map<string, Paper>();
  for (const e of rows) {
    const p = byKey.get(e.key) ?? { key: e.key, citation: e.citation, claims: [], evidence_ids: [] };
    p.evidence_ids.push(e.evidence_id);
    p.claims.push(e.claim);
    byKey.set(e.key, p);
  }
  return [...byKey.values()].filter((p) => p.evidence_ids.every((id) => !summaries.get(id)));
}

const csvField = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Sets the summary on the given rows (status draft, verified_by empty); only rows that are empty now. */
export function writeSummary(file: string, evidenceIds: string[], text: string): number {
  const rows = parseCsv(readFileSync(file, "utf8"));
  const header = ["evidence_id", "summary_text", "status", "verified_by"];
  let changed = 0;
  for (const r of rows) {
    if (evidenceIds.includes(r.evidence_id) && !r.summary_text.trim()) {
      Object.assign(r, { summary_text: text, status: "draft", verified_by: "" });
      changed++;
    }
  }
  writeFileSync(file, [header.join(","), ...rows.map((r) => header.map((h) => csvField(r[h] ?? "")).join(","))].join("\n") + "\n");
  return changed;
}

export async function main(argv: string[], fetchImpl: Fetch = fetch, models = () => claudeModels(), log = console.log) {
  const { values } = parseArgs({
    args: argv,
    options: {
      run: { type: "boolean", default: false }, limit: { type: "string", default: "1" }, paper: { type: "string" },
      source: { type: "string", default: "current" }, concurrency: { type: "string", default: "4" },
    },
  });
  const source: Source | undefined = SOURCES[values.source as Source["name"]];
  if (!source) throw new Error(`--source must be one of: ${Object.keys(SOURCES).join(", ")}`);
  let todo = papersWithoutSummary(loadRows(source), loadSummaryTexts(source.summaries));
  if (values.paper) todo = todo.filter((p) => p.key === values.paper!.toLowerCase());
  log(`${source.name}: ${todo.length} paper(s) without a summary${values.paper ? ` matching ${values.paper}` : ""}.`);
  if (values.run && !process.env.ANTHROPIC_API_KEY) {
    throw new Error("--run makes Claude calls and needs ANTHROPIC_API_KEY in server/.env. Without --run this is a dry run.");
  }
  const limit = Math.max(1, Number(values.limit) || 1);
  const concurrency = Math.min(8, Math.max(1, Number(values.concurrency) || 4));

  // 1. Check full text for every paper, several at a time (free). Each result prints as it arrives.
  type Checked = { kind: "web" } | NoFullText | FullText;
  const width = String(todo.length).length;
  const counts = { open: 0, not_open: 0, bot_check: 0, web_page: 0 };
  const checked = await mapLimit<Paper, Checked>(todo, concurrency, async (p, i) => {
    const id = identifierFor(p.key);
    const r: Checked = id ? await fetchFullText(id, fetchImpl) : { kind: "web" };
    const tag = `[${String(i + 1).padStart(width)}/${todo.length}] ${p.key} (${p.evidence_ids.join(", ")})`;
    if ("kind" in r) { counts.web_page++; log(`${tag}: skipped, a web page rather than a journal article; summarise it by hand from the page`); }
    else if (!r.ok) { if (/bot check/.test(r.reason)) counts.bot_check++; else counts.not_open++; log(`${tag}: skipped, ${r.reason}`); }
    else { counts.open++; log(`${tag}: full text open (${r.source}, ${r.text.split(/\s+/).length} words)${values.run ? "" : "; would draft with --run"}`); }
    return r;
  });
  log(`Checked ${todo.length} paper(s), ${concurrency} at a time: ${counts.open} open, ${counts.not_open} not open access, `
    + `${counts.bot_check} bot check (try again later), ${counts.web_page} web page.`);
  if (!values.run) return { drafted: 0, total: { input_tokens: 0, output_tokens: 0 }, counts };

  // 2. Draft with Claude, one paper at a time, in database order (paid).
  let drafted = 0;
  const total = { input_tokens: 0, output_tokens: 0 };
  for (const [i, p] of todo.entries()) {
    const ft = checked[i];
    if ("kind" in ft || !ft.ok) continue;
    if (drafted >= limit) { log(`- ${p.key}: not drafted (--limit ${limit} reached)`); continue; }
    drafted++;
    const res = await draftSummary(p, ft.text, models());
    total.input_tokens += res.usage.input_tokens;
    total.output_tokens += res.usage.output_tokens;
    mkdirSync(RUNS_DIR, { recursive: true });
    writeFileSync(path.join(RUNS_DIR, `${p.key.replace(/[^A-Za-z0-9.-]+/g, "_")}.json`),
      JSON.stringify({ paper: p, source: { pmcid: ft.pmcid, url: ft.url }, ...res }, null, 1) + "\n");
    const tokens = `${res.usage.input_tokens} input + ${res.usage.output_tokens} output tokens`;
    if (res.ok) {
      const n = writeSummary(source.summaries, p.evidence_ids, res.summary_text);
      log(`- ${p.key}: drafted (${res.summary_text.split(/\s+/).length} words, ${res.rounds} round(s), ${tokens}); written to ${n} row(s) as draft`);
    } else {
      log(`- ${p.key}: NOT written after ${res.rounds} round(s) (${tokens}). Problems:\n    ${res.problems.join("\n    ")}`);
    }
  }
  if (values.run) log(`Total: ${total.input_tokens} input + ${total.output_tokens} output tokens. Audit files in summary_runs/.`);
  if (drafted) log("Next: npm run save-outputs (copies new summaries to the same paper in the other file) && (cd ../app && npm run sync-data); a clinician verifies each draft.");
  return { drafted, total, counts };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
