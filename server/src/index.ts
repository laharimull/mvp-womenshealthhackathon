// Cross-check server: POST /cross-check {transcript, answers} -> {suggestions, dropped}.
// Demo only: no auth. The Claude credential stays here (server/.env), never in the app.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";

import Anthropic from "@anthropic-ai/sdk";

import { claudeProposer, crossCheck, parseInput, type Proposer, type SuggestionSource } from "./crosscheck.ts";
import { type Catalog, loadCatalog } from "./data.ts";
import { keywordProposer } from "./keywords.ts";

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
): Server {
  const hits = new Map<string, number[]>();
  return createServer(async (req, res) => {
    if (req.method === "OPTIONS") return send(res, 204, null);
    if (req.method === "GET" && req.url === "/health") return send(res, 200, { ok: true, mode: mode() });
    if (req.method !== "POST" || req.url !== "/cross-check") return send(res, 404, { error: "Not found" });

    const ip = req.socket.remoteAddress ?? "?";
    const now = Date.now();
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= RATE_LIMIT_PER_MINUTE) return send(res, 429, { error: "Too many requests; try again in a minute" });
    hits.set(ip, [...recent, now]);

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
  createApp(catalog, defaultEngines(catalog)).listen(port, () => {
    console.log(`Cross-check server on http://localhost:${port}  (POST /cross-check, GET /health)`);
    console.log(`Mode: ${chooseMode() === "claude" ? "Claude" : "keyword fallback (no ANTHROPIC_API_KEY)"}`);
  });
}
