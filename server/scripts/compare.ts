// Runs one sentence through both cross-check engines and prints them side by side.
//   npm run compare                       (the test sentence)
//   npm run compare -- "your own sentence"
// The Claude column needs ANTHROPIC_API_KEY in server/.env (1 request, a few cents).
import { claudeProposer, crossCheck, type CrossCheckResult } from "../src/crosscheck.ts";
import { loadCatalog } from "../src/data.ts";
import { keywordProposer } from "../src/keywords.ts";

const SENTENCE = "My hair has been shedding for four months, I'm always cold and tired, and I passed out last week";
const transcript = process.argv[2] ?? SENTENCE;
const catalog = loadCatalog();
const input = { transcript, answers: {} };

const keyword = await crossCheck(input, catalog, keywordProposer(catalog), "keyword match");
let claude: CrossCheckResult | string;
if (!process.env.ANTHROPIC_API_KEY?.trim()) claude = "(no ANTHROPIC_API_KEY in server/.env)";
else {
  try {
    claude = await crossCheck(input, catalog, claudeProposer(), "claude");
  } catch (e) {
    claude = `(Claude call failed: ${(e as Error).message})`;
  }
}

const rows = (r: CrossCheckResult | string) =>
  typeof r === "string"
    ? [r]
    : r.suggestions.map((s, i) => `${i + 1}. ${s.is_red_flag ? "[RED FLAG] " : ""}${s.concept_id} — "${s.supporting_words}"`);
console.log(`Sentence: ${transcript}\n`);
const left = ["KEYWORD FALLBACK", ...rows(keyword)];
const right = ["CLAUDE", ...rows(claude)];
const width = Math.max(...left.map((l) => l.length)) + 4;
for (let i = 0; i < Math.max(left.length, right.length); i++) {
  console.log((left[i] ?? "").padEnd(width) + (right[i] ?? ""));
}
console.log("\nConfirm questions:");
for (const [name, r] of [["keyword", keyword], ["claude", claude]] as const) {
  if (typeof r === "string") continue;
  for (const s of r.suggestions) console.log(`  ${name.padEnd(8)} ${s.concept_id}: ${s.confirm_question}`);
}
