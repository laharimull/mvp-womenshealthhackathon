// Server: POST /cross-check {transcript, answers} -> {suggestions, dropped};
// POST /engine/intake (answers JSON) and GET /engine/case/:id -> engine output; research evaluation routes.
// Demo only: no auth. The Claude credential stays here (server/.env), never in the app.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";

import Anthropic from "@anthropic-ai/sdk";

import { claudeProposer, crossCheck, parseInput, type Proposer, type SuggestionSource } from "./crosscheck.ts";
import { type Catalog, loadCatalog } from "./data.ts";
import { keywordProposer } from "./keywords.ts";
import { checkFabrication } from "./engine/checks.ts";
import { runEngine } from "./engine/engine.ts";
import { ConvertError, type Converter, ConverterUnavailable, pythonConverter } from "./engine/intake.ts";
import { DEV_CASES, type Knowledge, loadCase, loadKnowledge } from "./engine/load.ts";
import { claudeD } from "./evaluation/conditionD.ts";
import { claudeReviewer } from "./evaluation/reviewer.ts";
import { loadLatestRun, type RunOptions, runEvaluation } from "./evaluation/runner.ts";

/** Evaluation dependencies; live pieces (Claude calls) are optional so tests can inject fakes. */
export interface EvalDeps {
  k: RunOptions["k"];
  live?: Pick<RunOptions, "callD" | "review">;
  runsDir?: string;
}

/** Engine routes: the rules and evidence, and the intake converter (injectable for tests). */
export interface EngineDeps {
  k: Knowledge;
  convert: Converter;
}

const MAX_BODY_BYTES = 64 * 1024;
const RATE_LIMIT_PER_MINUTE = 20;

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export interface Engines {
  claude: () => Proposer;
  keyword: Proposer;
}

/**
 * CROSSCHECK_MODE=keyword or claude forces a mode. Otherwise: Claude when ANTHROPIC_API_KEY is set,
 * the keyword fallback when it is not. Checked on every request.
 */
export function chooseMode(env: NodeJS.ProcessEnv = process.env): SuggestionSource {
  const forced = (env.CROSSCHECK_MODE ?? "").trim().toLowerCase();
  if (forced === "keyword") return "keyword match";
  if (forced === "claude") return "claude";
  return env.ANTHROPIC_API_KEY?.trim() ? "claude" : "keyword match";
}

export function defaultEngines(catalog: Catalog): Engines {
  let claude: Proposer | null = null;
  return { claude: () => (claude ??= claudeProposer()), keyword: keywordProposer(catalog) };
}

export function createApp(
  catalog: Catalog,
  engines: Engines,
  mode: () => SuggestionSource = () => chooseMode(),
  log: (line: string) => void = (line) => console.log(line),
  evalDeps?: EvalDeps,
  engineDeps?: EngineDeps,
  env: NodeJS.ProcessEnv = process.env,
): Server {
  const hits = new Map<string, number[]>();
  let evalRunning = false;
  const limited = (req: IncomingMessage): boolean => {
    const ip = req.socket.remoteAddress ?? "?";
    const now = Date.now();
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= RATE_LIMIT_PER_MINUTE) return true;
    hits.set(ip, [...recent, now]);
    return false;
  };
  return createServer(async (req, res) => {
    if (req.method === "OPTIONS") return send(res, 204, null);
    if (req.method === "GET" && req.url === "/health") return send(res, 200, { ok: true, mode: mode() });

    // ---- engine (deterministic rules; no Claude call) ----
    const url = new URL(req.url ?? "/", "http://localhost");
    const caseMatch = url.pathname.match(/^\/engine\/case\/([^/]+)$/);
    if (engineDeps && req.method === "GET" && caseMatch) {
      const id = decodeURIComponent(caseMatch[1]);
      const condition = (url.searchParams.get("condition") ?? "C").toUpperCase();
      if (!(DEV_CASES as readonly string[]).includes(id)) {
        return send(res, 404, { error: `Only the development records ${DEV_CASES.join(", ")} are available` });
      }
      if (condition === "D") {
        // Condition D is general-purpose Claude; it runs only in the research evaluation, which costs money.
        return env.ANTHROPIC_API_KEY?.trim()
          ? send(res, 501, { error: "Condition D runs only in the research evaluation (POST /evaluation/run)" })
          : send(res, 503, { error: "engine needs API key", needs_api_key: true,
            detail: "Condition D calls Claude. Put ANTHROPIC_API_KEY in server/.env; conditions A, B and C need no key." });
      }
      if (!["A", "B", "C"].includes(condition)) return send(res, 400, { error: "condition must be A, B, C or D" });
      const record = loadCase(id, condition as "A" | "B" | "C");
      const output = runEngine(record, condition as "A" | "B" | "C", engineDeps.k);
      log(`engine: ${id} condition ${condition}, ${output.signals.length} signals, ${output.safety_flags.length} safety flags`);
      return send(res, 200, { source: "live", record, output, fabrication: checkFabrication(output, record, engineDeps.k.evidence, engineDeps.k.summaries, engineDeps.k.db) });
    }
    if (engineDeps && req.method === "POST" && url.pathname === "/engine/intake") {
      if (limited(req)) return send(res, 429, { error: "Too many requests; try again in a minute" });
      let answers: unknown;
      try { answers = await readJson(req); } catch { return send(res, 400, { error: "Body must be the answers JSON (at most 64 KB)" }); }
      if (!answers || typeof answers !== "object" || Array.isArray(answers)) return send(res, 400, { error: "Body must be the answers JSON object" });
      try {
        const record = await engineDeps.convert(answers);
        const output = runEngine(record, "C", engineDeps.k);
        // Logs counts only, never her answers.
        log(`engine: intake, ${output.signals.length} signals, ${output.safety_flags.length} safety flags`);
        return send(res, 200, { source: "live", record, output, fabrication: checkFabrication(output, record, engineDeps.k.evidence, engineDeps.k.summaries, engineDeps.k.db) });
      } catch (error) {
        if (error instanceof ConvertError) return send(res, 400, { error: `The answers couldn't be converted: ${error.message}` });
        if (error instanceof ConverterUnavailable) {
          console.error(`intake converter: ${error.message}`);
          return send(res, 503, { error: "The intake converter isn't available on the server (needs python3 with pandas)" });
        }
        console.error(error);
        return send(res, 500, { error: "The engine failed on these answers" });
      }
    }

    // ---- research evaluation (development cases only) ----
    if (evalDeps && req.method === "GET" && req.url === "/evaluation/latest") {
      const run = loadLatestRun(evalDeps.runsDir);
      return run ? send(res, 200, run) : send(res, 404, { error: "No evaluation run yet" });
    }
    if (evalDeps && req.method === "POST" && req.url === "/evaluation/run") {
      let body: Record<string, unknown> = {};
      try { body = ((await readJson(req)) ?? {}) as Record<string, unknown>; } catch { return send(res, 400, { error: "Body must be JSON" }); }
      const live = body.mode === "live";
      if (live && body.confirm_cost !== true) {
        return send(res, 400, { error: "A live run calls Claude ~25 times and costs money: send confirm_cost: true" });
      }
      if (live && !evalDeps.live) return send(res, 500, { error: "Live evaluation is not configured on the server" });
      if (evalRunning) return send(res, 409, { error: "An evaluation is already running" });
      evalRunning = true;
      try {
        return send(res, 200, await runEvaluation({ k: evalDeps.k, runsDir: evalDeps.runsDir, ...(live ? evalDeps.live : {}) }));
      } catch (error) {
        console.error(error);
        if (error instanceof Anthropic.AuthenticationError) return send(res, 500, { error: "Claude credentials missing or invalid" });
        if (error instanceof Anthropic.APIError) return send(res, 502, { error: `Claude API error ${error.status}` });
        return send(res, 500, { error: "Evaluation failed" });
      } finally {
        evalRunning = false;
      }
    }

    if (req.method !== "POST" || req.url !== "/cross-check") return send(res, 404, { error: "Not found" });
    if (limited(req)) return send(res, 429, { error: "Too many requests; try again in a minute" });

    let body: unknown;
    try {
      body = await readJson(req);
    } catch {
      return send(res, 400, { error: "Body must be JSON (at most 64 KB)" });
    }
    const input = parseInput(body);
    if (typeof input === "string") return send(res, 400, { error: input });

    try {
      const m = mode();
      const propose = m === "claude" ? engines.claude() : engines.keyword;
      const result = await crossCheck(input, catalog, propose, m);
      // Logs which engine ran and how many suggestions survived; never the key or what she said.
      log(`cross-check: ${m === "claude" ? "Claude" : "keyword fallback"}, ${result.suggestions.length} suggestions` +
        `${result.dropped.length ? `, ${result.dropped.length} dropped` : ""}${result.refused ? ", refused" : ""}`);
      return send(res, 200, result);
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError) {
        console.error("Claude credentials missing or invalid: set ANTHROPIC_API_KEY in server/.env");
        return send(res, 500, { error: "Cross-check is not configured on the server" });
      }
      if (error instanceof Anthropic.RateLimitError) return send(res, 503, { error: "Cross-check is busy; try again shortly" });
      if (error instanceof Anthropic.APIError) {
        console.error(`Claude API error ${error.status}: ${error.message}`);
        return send(res, 502, { error: "Cross-check is unavailable right now" });
      }
      console.error(error);
      return send(res, 500, { error: "Cross-check failed" });
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.env.PORT ?? 8787);
  const catalog = loadCatalog();
  const k = loadKnowledge();
  const redFlags = [...catalog.concepts.values()].filter((c) => c.red_flag).map(({ concept_id, name }) => ({ concept_id, name }));
  const evalDeps: EvalDeps = { k, live: { callD: claudeD(), review: claudeReviewer(k, redFlags) } };
  const engineDeps: EngineDeps = { k, convert: pythonConverter() };
  createApp(catalog, defaultEngines(catalog), undefined, undefined, evalDeps, engineDeps).listen(port, () => {
    console.log(`Server on http://localhost:${port}  (POST /cross-check, POST /engine/intake, GET /engine/case/:id, ` +
      `GET /evaluation/latest, POST /evaluation/run, GET /health)`);
    console.log(`Mode: ${chooseMode() === "claude" ? "Claude" : "keyword fallback (no ANTHROPIC_API_KEY)"}`);
  });
}
