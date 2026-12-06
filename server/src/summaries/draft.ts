// Drafts a 1-minute plain-language summary of a paper from its FULL TEXT, for the clinician brief's literature
// briefing. Three gates, all must pass before anything is written:
//   1. the writer (Claude) drafts the summary and quotes the paper for every statement;
//   2. code checks: every quote is word-for-word in the paper, every number in the summary is in a quote,
//      no 6+ word run copied from the paper, no treatment/drug/dose wording, length, closing sentence;
//   3. an independent checker (a second Claude call that sees the paper and the summary, not the writer's
//      quotes) marks each statement SUPPORTED / MISSTATED / NOT_IN_PAPER / OVERSTATED.
// A failed draft goes back to the writer with the problems, up to `rounds` times. The result is always a DRAFT:
// a clinician still verifies it (status/verified_by in paper_summaries.csv).
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

export const MODEL = "claude-opus-5-5";
export const MAX_WORDS = 175;
export const MIN_WORDS = 80;
export const CLOSING = "In this app it is cited for";

export const Draft = z.object({
  cannot_summarise: z.boolean().describe("true if the text is not the full paper (e.g. only an abstract or a landing page)"),
  summary_text: z.string(),
  statements: z.array(z.object({
    statement: z.string().describe("one factual statement from the summary"),
    quote: z.string().describe("a continuous passage copied exactly from the paper that supports it"),
  })),
});
export type Draft = z.infer<typeof Draft>;

export const Check = z.object({
  statements: z.array(z.object({
    statement: z.string(),
    verdict: z.enum(["SUPPORTED", "MISSTATED", "NOT_IN_PAPER", "OVERSTATED"]),
    paper_says: z.string().describe("the exact sentence from the paper, or what it actually says"),
    fix: z.string().describe("smallest wording change that would fix it; empty if SUPPORTED"),
  })),
  treatment_content: z.boolean().describe("true if the summary mentions any treatment, medication, supplement or dose"),
});
export type Check = z.infer<typeof Check>;

export interface Usage { input_tokens: number; output_tokens: number }
export type Model<T> = (system: string, user: string) => Promise<{ output: T | null; usage: Usage; refused?: boolean }>;

export interface PaperToSummarise {
  key: string; // first identifier, e.g. DOI:10.1/x
  citation: string;
  claims: string[]; // what the app cites the paper for (evidence.csv claim_supported)
}

export interface DraftResult {
  ok: boolean;
  summary_text: string;
  rounds: number;
  problems: string[];
  log: { round: number; draft: Draft | null; local_problems: string[]; check: Check | null }[];
  usage: Usage;
}

// ---------- prompts ----------

export const WRITER_SYSTEM = `You write 1-minute plain-language summaries of medical papers for clinicians, shown in a women's hair-health demo app next to the patient's brief.

Rules:
- Use ONLY the paper text you are given. Never add a finding, number, population detail or claim that is not in it. If the text is not the full paper (only an abstract, a landing page, an error page), set cannot_summarise to true and leave the summary empty.
- ${MIN_WORDS + 50}–${MAX_WORDS - 5} words, hard maximum ${MAX_WORDS}. Plain language, in your own words: never copy 6 or more consecutive words from the paper.
- Cover: what was studied and how (design), in whom, the main finding(s) relevant to the app's claims, and one key limitation. Say whether a limitation is stated by the authors or evident from the design.
- Keep the paper's level of certainty ("associated with", "may"). Do not generalise beyond the population studied.
- No treatment, medication, supplement or dose content at all, even if the paper discusses it. No advice.
- End with exactly one sentence starting "${CLOSING}" that says only what the app cites it for (from the claims given), with no new medical claim.
- For EVERY factual statement in the summary, give a supporting quote copied exactly from the paper (one continuous passage). Every number in the summary must appear in one of your quotes.`;

export const CHECKER_SYSTEM = `You are an independent fact-checker. You get a paper's full text and a short plain-language summary of it written by someone else. Check every factual statement in the summary (every number, population, design description, finding and limitation) against the paper.

Verdicts: SUPPORTED (the paper says this; give the exact sentence), MISSTATED (the paper says something different), NOT_IN_PAPER (the paper doesn't say it), OVERSTATED (the summary is more certain or more general than the paper). The closing sentence ("${CLOSING} …") is SUPPORTED if it only describes how the app uses the paper and makes no new medical claim. Be strict: a clinician will rely on this. Set treatment_content to true if the summary mentions any treatment, medication, supplement or dose.`;

export function writerMessage(paper: PaperToSummarise, text: string, feedback: string[] = [], previous?: string): string {
  return [
    `Citation: ${paper.citation}`,
    `The app cites this paper for:\n${paper.claims.map((c) => `- ${c}`).join("\n")}`,
    previous ? `Your previous draft:\n${previous}\n\nIt failed these checks; fix every one and keep everything else:\n${feedback.map((f) => `- ${f}`).join("\n")}` : "",
    `<paper>\n${text}\n</paper>`,
  ].filter(Boolean).join("\n\n");
}

export const checkerMessage = (summary: string, text: string) => `<paper>\n${text}\n</paper>\n\n<summary>\n${summary}\n</summary>`;

// ---------- code checks ----------

const norm = (s: string) => s.toLowerCase()
  .replace(/[​‌‍﻿]/g, "")
  .replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―−]/g, "-").replace(/·/g, ".")
  .replace(/\s+/g, " ").trim();
const tokens = (s: string) => norm(s).match(/[a-z0-9]+(?:[.'][a-z0-9]+)*/g) ?? [];
const numbers = (s: string) => new Set(norm(s).replace(/(\d),(\d{3})/g, "$1$2").match(/\d+(?:\.\d+)?/g) ?? []);
export const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Doses and drug or treatment wording ("25 μg/L" is a concentration and allowed; "100 mg" is not). */
export const TREATMENT = /\b\d+(?:\.\d+)?\s?(?:mg|mcg|µg|μg)\b(?!\s*\/)|you should (?:take|start|stop)|prescrib\w*|levothyroxine|minoxidil|spironolactone|finasteride|iron (?:tablets?|pills?|infusion)/i;

/** 6-word runs the summary shares with the paper, ignoring runs that are mostly numbers (e.g. lists of years). */
export function copiedRuns(summary: string, paper: string, n = 6): string[] {
  const grams = (w: string[]) => new Set(w.slice(0, Math.max(0, w.length - n + 1)).map((_, i) => w.slice(i, i + n).join(" ")));
  const fromPaper = grams(tokens(paper));
  return [...grams(tokens(summary))].filter((g) => fromPaper.has(g) && g.split(" ").filter((t) => /[a-z]/.test(t)).length >= 3);
}

export function localProblems(d: Draft, paper: string): string[] {
  const p: string[] = [];
  const s = d.summary_text.trim();
  const wc = wordCount(s);
  if (wc > MAX_WORDS) p.push(`The summary has ${wc} words; the maximum is ${MAX_WORDS}.`);
  if (wc < MIN_WORDS) p.push(`The summary has ${wc} words; write at least ${MIN_WORDS}.`);
  if (/\n/.test(s)) p.push("The summary must be a single paragraph.");
  const sentences = s.split(/(?<=[.?!])\s+/);
  if (!sentences.at(-1)?.startsWith(CLOSING)) p.push(`The last sentence must start "${CLOSING}".`);
  const text = norm(paper);
  for (const st of d.statements) {
    if (!text.includes(norm(st.quote))) p.push(`This quote is not word-for-word in the paper: "${st.quote.slice(0, 120)}"`);
  }
  const quoted = new Set(d.statements.flatMap((st) => [...numbers(st.quote)]));
  for (const n of numbers(s)) if (!quoted.has(n)) p.push(`The number ${n} is not in any supporting quote.`);
  for (const run of copiedRuns(s, paper)) p.push(`Copied from the paper (reword it): "${run}"`);
  const t = s.match(TREATMENT);
  if (t) p.push(`Remove treatment or dose wording: "${t[0]}".`);
  return p;
}

// ---------- the loop ----------

const add = (a: Usage, b: Usage): Usage => ({ input_tokens: a.input_tokens + b.input_tokens, output_tokens: a.output_tokens + b.output_tokens });

export async function draftSummary(
  paper: PaperToSummarise, text: string, models: { write: Model<Draft>; check: Model<Check> }, rounds = 2,
): Promise<DraftResult> {
  let usage: Usage = { input_tokens: 0, output_tokens: 0 };
  const log: DraftResult["log"] = [];
  let feedback: string[] = [];
  let previous: string | undefined;
  for (let round = 1; round <= rounds; round++) {
    const w = await models.write(WRITER_SYSTEM, writerMessage(paper, text, feedback, previous));
    usage = add(usage, w.usage);
    const draft = w.output;
    if (w.refused || !draft) return { ok: false, summary_text: "", rounds: round, problems: ["the writer returned no draft"], log, usage };
    if (draft.cannot_summarise) {
      log.push({ round, draft, local_problems: [], check: null });
      return { ok: false, summary_text: "", rounds: round, problems: ["the writer says the text is not the full paper"], log, usage };
    }
    const local = localProblems(draft, text);
    let check: Check | null = null;
    let problems = local;
    if (!local.length) {
      const c = await models.check(CHECKER_SYSTEM, checkerMessage(draft.summary_text, text));
      usage = add(usage, c.usage);
      check = c.output;
      if (!check) problems = ["the checker returned no result"];
      else {
        problems = check.statements.filter((st) => st.verdict !== "SUPPORTED")
          .map((st) => `${st.verdict}: "${st.statement}". The paper says: ${st.paper_says}. Fix: ${st.fix}`);
        if (check.treatment_content) problems.push("The checker found treatment, medication, supplement or dose content; remove it.");
      }
    }
    log.push({ round, draft, local_problems: local, check });
    if (!problems.length) return { ok: true, summary_text: draft.summary_text.trim(), rounds: round, problems: [], log, usage };
    feedback = problems;
    previous = draft.summary_text;
  }
  return { ok: false, summary_text: "", rounds, problems: feedback, log, usage };
}

// ---------- Claude ----------

function claudeModel<T>(schema: z.ZodType<T>, client: Anthropic): Model<T> {
  return async (system, user) => {
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: "high", format: zodOutputFormat(schema) },
      system,
      messages: [{ role: "user", content: user }],
    });
    const usage = { input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens };
    if (response.stop_reason === "refusal") return { output: null, usage, refused: true };
    return { output: (response.parsed_output as T | null) ?? null, usage };
  };
}

export function claudeModels(client: Anthropic = new Anthropic()) {
  return { write: claudeModel(Draft, client), check: claudeModel(Check, client) };
}
