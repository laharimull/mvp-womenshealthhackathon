// Automatic paper summaries: full-text fetching, the code checks and the write/check loop, with a fake network
// and a fake model (no API calls, no key). Run: npm test
import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

import { main as draftMain, papersWithoutSummary, writeSummary } from "../scripts/draft-summaries.ts";
import { parseCsv } from "../src/data.ts";
import { SUMMARIES_FILE } from "../src/engine/load.ts";
import { identifierFor, loadRows, loadSummaryTexts, paperKey, SOURCES } from "../src/summaries/sources.ts";
import {
  type Check, CLOSING, copiedRuns, type Draft, draftSummary, localProblems, type Model,
} from "../src/summaries/draft.ts";
import {
  type Fetch, fetchFullText, htmlToText, mapLimit, MIN_FULL_TEXT_WORDS, parseIdentifier, xmlToText,
} from "../src/summaries/fulltext.ts";

// A fake "paper": filler sentences plus a few facts the summary can cite.
const FILLER = Array.from({ length: MIN_FULL_TEXT_WORDS / 5 }, (_, i) => `Filler sentence number ${i} about unrelated background material here.`).join(" ");
const FACTS = "We enrolled 412 women aged 20 to 45 with diffuse hair shedding. Low ferritin was found in 37% of them. The study had no control group, which limits causal conclusions.";
const PAPER = `${FACTS} ${FILLER}`;

const SUMMARY = `This was a clinic study of hair shedding in adult women. It included 412 women between 20 and 45 years old who `
  + `had diffuse shedding of hair. Around 37% had a low ferritin result on testing. Because nobody without hair loss was `
  + `studied for comparison, it cannot show that low iron caused the shedding, which is the main weakness the authors `
  + `point out themselves. The findings describe a single group of patients seen for shedding rather than the wider `
  + `population, and the results may not apply to women outside that clinic setting or to other age groups. `
  + `${CLOSING} the link between low ferritin and diffuse shedding in women of reproductive age.`;
const GOOD: Draft = {
  cannot_summarise: false,
  summary_text: SUMMARY,
  statements: [
    { statement: "412 women aged 20 to 45", quote: "We enrolled 412 women aged 20 to 45 with diffuse hair shedding." },
    { statement: "37% low ferritin", quote: "Low ferritin was found in 37% of them." },
    { statement: "no control group", quote: "The study had no control group, which limits causal conclusions." },
  ],
};
const ALL_SUPPORTED: Check = { statements: [{ statement: "all", verdict: "SUPPORTED", paper_says: "", fix: "" }], treatment_content: false };
const usage = { input_tokens: 100, output_tokens: 10 };
const seq = <T>(outs: (T | null)[]): Model<T> & { calls: string[] } => {
  const calls: string[] = [];
  const m = (async (_s: string, user: string) => { calls.push(user); return { output: outs[Math.min(calls.length - 1, outs.length - 1)], usage }; }) as Model<T> & { calls: string[] };
  m.calls = calls;
  return m;
};
const PAPER_INFO = { key: "DOI:10.1/x", citation: "Doe J. A study. J Test. 2020;1:1-2.", claims: ["Low ferritin is common in women with shedding."] };

describe("full text", () => {
  test("identifiers parse", () => {
    assert.deepEqual(parseIdentifier("DOI:10.1159/000519952; PMID:35415182"), { doi: "10.1159/000519952", pmid: "35415182" });
    assert.deepEqual(parseIdentifier("PMID:1"), { pmid: "1" });
  });

  test("XML and HTML become text without the reference list", () => {
    const xml = `<article><body><sec><title>Results</title><p>Ferritin was low &amp; common.</p></sec></body><back><ref-list><ref>Smith 2001</ref></ref-list></back></article>`;
    assert.match(xmlToText(xml), /Results\nFerritin was low & common\./);
    assert.doesNotMatch(xmlToText(xml), /Smith/);
    const html = `<html><nav>menu</nav><article><h2>Methods</h2><p>We enrolled&nbsp;412 women.</p><section class="ref-list">Jones 1999</section></article><footer>x</footer></html>`;
    assert.equal(htmlToText(html), "Methods\nWe enrolled 412 women.");
  });

  const net = (routes: Record<string, string | number>): Fetch & { urls: string[] } => {
    const urls: string[] = [];
    const f = (async (url: string) => {
      urls.push(url);
      const hit = Object.entries(routes).find(([k]) => url.includes(k))?.[1];
      if (hit === undefined || typeof hit === "number") return new Response("", { status: typeof hit === "number" ? hit : 404 });
      return new Response(hit);
    }) as Fetch & { urls: string[] };
    f.urls = urls;
    return f;
  };
  const SEARCH_HIT = JSON.stringify({ resultList: { result: [{ pmcid: "PMC123" }] } });
  const SEARCH_NONE = JSON.stringify({ resultList: { result: [{}] } });

  test("uses Europe PMC XML when it has the full text", async () => {
    const f = net({ "search?": SEARCH_HIT, "PMC123/fullTextXML": `<article><p>${PAPER}</p></article>` });
    const r = await fetchFullText("DOI:10.1/x; PMID:9", f);
    assert.ok(r.ok && r.source === "europepmc-xml" && r.pmcid === "PMC123" && r.text.startsWith("We enrolled 412"));
  });

  test("falls back to the PubMed Central page when the XML is refused", async () => {
    const f = net({ "search?": SEARCH_HIT, "fullTextXML": 500, "pmc.ncbi.nlm.nih.gov/articles/PMC123/": `<article><p>${PAPER}</p></article>` });
    const r = await fetchFullText("DOI:10.1/x", f);
    assert.ok(r.ok && r.source === "pmc-html");
  });

  test("no open copy, or only an abstract: no full text, and nothing to summarise", async () => {
    const none = await fetchFullText("DOI:10.1/x; PMID:9", net({ "search?": SEARCH_NONE }));
    assert.ok(!none.ok && /not open access/.test(none.reason));
    const abstractOnly = await fetchFullText("DOI:10.1/x", net({ "search?": SEARCH_HIT, "fullTextXML": `<article><p>${FACTS}</p></article>`, "pmc.ncbi": 403 }));
    assert.ok(!abstractOnly.ok && /couldn't be downloaded/.test(abstractOnly.reason));
  });

  test("a bot-check page is never taken for the paper, and the reason says to retry", async () => {
    const challenge = `<html><head><base href="https://www.google.com/recaptcha/challengepage/"></head><body>${PAPER}</body></html>`;
    const r = await fetchFullText("DOI:10.1/x", net({ "search?": SEARCH_HIT, "fullTextXML": 500, "pmc.ncbi": challenge }));
    assert.ok(!r.ok && /bot check; try again later/.test(r.reason));
  });
});

describe("code checks on a draft", () => {
  test("a faithful draft passes", () => {
    assert.deepEqual(localProblems(GOOD, PAPER), []);
  });

  test("catches invented quotes, unquoted numbers, copying, treatment wording, length and the closing sentence", () => {
    const bad: Draft = {
      ...GOOD,
      summary_text: SUMMARY.replace("Around 37%", "Around 52%").replace("This was a clinic study",
        "We enrolled 412 women aged 20 to 45 with diffuse hair shedding, and doctors should prescribe 100 mg daily; this was a clinic study"),
      statements: [...GOOD.statements, { statement: "x", quote: "Ferritin above 50 cured everyone." }],
    };
    const p = localProblems(bad, PAPER).join("\n");
    assert.match(p, /not word-for-word in the paper: "Ferritin above 50/);
    assert.match(p, /The number 52 is not in any supporting quote/);
    assert.match(p, /The number 100 is not in any supporting quote/);
    assert.match(p, /Copied from the paper/);
    assert.match(p, /treatment or dose wording/);
    assert.match(localProblems({ ...GOOD, summary_text: "Too short." }, PAPER).join("\n"), /at least 80[\s\S]*must start "In this app/);
  });

  test("copy check ignores runs that are mostly numbers (e.g. survey years)", () => {
    assert.deepEqual(copiedRuns("data from 2003 06 2007 10 and 2015 18 were used", "we used 2003 06 2007 10 and 2015 18 data"), []);
    assert.equal(copiedRuns("we enrolled 412 women aged 20 to 45", PAPER).length > 0, true);
  });

  test("a concentration is not a dose", () => {
    const d = { ...GOOD, summary_text: SUMMARY.replace("Around 37% had a low ferritin result", "Around 37% had ferritin under 30 μg/L") };
    assert.doesNotMatch(localProblems(d, PAPER + " under 30 μg/L").join("\n"), /treatment/);
  });
});

describe("write → check loop (fake model)", () => {
  test("a draft that passes both gates is returned after one round, with token usage", async () => {
    const write = seq<Draft>([GOOD]);
    const check = seq<Check>([ALL_SUPPORTED]);
    const r = await draftSummary(PAPER_INFO, PAPER, { write, check });
    assert.ok(r.ok);
    assert.equal(r.summary_text, SUMMARY);
    assert.equal(r.rounds, 1);
    assert.deepEqual(r.usage, { input_tokens: 200, output_tokens: 20 });
    assert.match(write.calls[0], /<paper>\nWe enrolled 412/);
    assert.match(write.calls[0], /The app cites this paper for:\n- Low ferritin/);
    assert.doesNotMatch(check.calls[0], /We enrolled 412 women aged 20 to 45 with diffuse hair shedding\.\n.*statement/, "checker gets no writer quotes");
  });

  test("the checker's objections go back to the writer; fixed on round 2", async () => {
    const write = seq<Draft>([GOOD, GOOD]);
    const objection: Check = { statements: [{ statement: "Around 37%", verdict: "OVERSTATED", paper_says: "37% of them", fix: "say 'about a third'" }], treatment_content: false };
    const check = seq<Check>([objection, ALL_SUPPORTED]);
    const r = await draftSummary(PAPER_INFO, PAPER, { write, check });
    assert.ok(r.ok);
    assert.equal(r.rounds, 2);
    assert.match(write.calls[1], /Your previous draft:[\s\S]*OVERSTATED: "Around 37%"[\s\S]*Fix: say 'about a third'/);
  });

  test("code-check failures skip the checker call and go back to the writer", async () => {
    const copied = { ...GOOD, summary_text: GOOD.summary_text.replace("This was", "We enrolled 412 women aged 20 to 45 with diffuse hair shedding. This was") };
    const write = seq<Draft>([copied, GOOD]);
    const check = seq<Check>([ALL_SUPPORTED]);
    const r = await draftSummary(PAPER_INFO, PAPER, { write, check });
    assert.ok(r.ok);
    assert.equal(check.calls.length, 1);
    assert.match(write.calls[1], /Copied from the paper/);
  });

  test("still failing after the last round: nothing is returned to write", async () => {
    const r = await draftSummary(PAPER_INFO, PAPER, {
      write: seq<Draft>([GOOD]),
      check: seq<Check>([{ statements: [], treatment_content: true }]),
    }, 2);
    assert.ok(!r.ok);
    assert.equal(r.summary_text, "");
    assert.match(r.problems.join(), /treatment/);
  });

  test("writer says it's not the full paper, or refuses: nothing written", async () => {
    const r = await draftSummary(PAPER_INFO, PAPER, { write: seq<Draft>([{ ...GOOD, cannot_summarise: true }]), check: seq<Check>([ALL_SUPPORTED]) });
    assert.ok(!r.ok && r.summary_text === "");
    const refused: Model<Draft> = async () => ({ output: null, usage, refused: true });
    assert.ok(!(await draftSummary(PAPER_INFO, PAPER, { write: refused, check: seq<Check>([ALL_SUPPORTED]) })).ok);
  });
});

describe("knowledge base", () => {
  for (const source of Object.values(SOURCES)) {
    test(`${source.name}: lists only papers with no summary on any row, grouped by paper`, () => {
      const rows = loadRows(source);
      const texts = loadSummaryTexts(source.summaries);
      const todo = papersWithoutSummary(rows, texts);
      for (const p of todo) for (const id of p.evidence_ids) assert.equal(texts.get(id) ?? "", "");
      const keys = new Set(rows.map((e) => e.key));
      const summarised = new Set(rows.filter((e) => texts.get(e.evidence_id)).map((e) => e.key));
      assert.equal(todo.length, keys.size - summarised.size);
      assert.ok(rows.every((e) => !e.key.startsWith("unknown:")), "every row resolves to a paper");
    });
  }

  test("paper keys match the Python sync (DOI, else PMID, else link); web pages aren't fetched", () => {
    assert.equal(paperKey("DOI:10.1159/000519952; PMID:35415182"), "doi:10.1159/000519952");
    assert.equal(paperKey("https://doi.org/10.1016/S0140-6736(17)30703-1"), "doi:10.1016/s0140-6736(17)30703-1");
    assert.equal(paperKey("https://pubmed.ncbi.nlm.nih.gov/12345/", "x"), "pmid:12345");
    assert.equal(paperKey("https://www.nice.org.uk/guidance/ng88", "NICE NG88."), "url:https://www.nice.org.uk/guidance/ng88");
    assert.equal(identifierFor("doi:10.1/x"), "DOI:10.1/x");
    assert.equal(identifierFor("pmid:5"), "PMID:5");
    assert.equal(identifierFor("url:https://www.nice.org.uk/guidance/ng88"), null);
  });

  test("an evidence ID reused for a different paper in the evidence database resolves to different papers", () => {
    const cur = new Map(loadRows(SOURCES.current).map((r) => [r.evidence_id, r.key]));
    const v011 = new Map(loadRows(SOURCES.db).map((r) => [r.evidence_id, r.key]));
    assert.equal(cur.get("EV-THY-03"), "doi:10.1016/s0140-6736(17)30703-1"); // Chaker 2017
    assert.notEqual(v011.get("EV-THY-03"), cur.get("EV-THY-03"));
  });

  test("writeSummary fills only that paper's empty rows, as draft, and keeps the CSV readable", () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), "summ-")), "paper_summaries.csv");
    copyFileSync(SUMMARIES_FILE, file);
    const before = parseCsv(readFileSync(file, "utf8"));
    const empty = before.find((r) => !r.summary_text)!;
    const full = before.find((r) => r.summary_text)!;
    const text = 'A summary, with "quotes" and commas.';
    assert.equal(writeSummary(file, [empty.evidence_id, full.evidence_id], text), 1);
    const after = parseCsv(readFileSync(file, "utf8"));
    assert.equal(after.length, before.length);
    assert.deepEqual(after.find((r) => r.evidence_id === empty.evidence_id), { evidence_id: empty.evidence_id, summary_text: text, status: "draft", verified_by: "" });
    assert.deepEqual(after.find((r) => r.evidence_id === full.evidence_id), full);
  });
});

describe("checking several papers at once", () => {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  test("mapLimit keeps the order and never runs more than the limit at once", async () => {
    let inFlight = 0, most = 0;
    const out = await mapLimit([30, 5, 20, 1, 10, 2, 15], 3, async (ms, i) => {
      inFlight++; most = Math.max(most, inFlight);
      await sleep(ms);
      inFlight--;
      return i;
    });
    assert.deepEqual(out, [0, 1, 2, 3, 4, 5, 6]);
    assert.equal(most, 3);
    assert.deepEqual(await mapLimit([], 4, async () => 1), []);
  });

  test("dry run on the evidence database checks papers in parallel, counts each outcome and makes no Claude call", async () => {
    let inFlight = 0, most = 0, calls = 0;
    const fakeNet: Fetch = async (url) => {
      calls++; inFlight++; most = Math.max(most, inFlight);
      await sleep(5);
      inFlight--;
      // Every paper: found in Europe PMC; odd DOIs have open XML, the rest are refused.
      if (url.includes("search?")) return new Response(JSON.stringify({ resultList: { result: [{ pmcid: url.length % 2 ? "PMC1" : "PMC2" }] } }));
      if (url.includes("PMC1/fullTextXML")) return new Response(`<article><p>${PAPER}</p></article>`);
      return new Response("", { status: 403 });
    };
    const lines: string[] = [];
    const noModels = () => { throw new Error("no Claude call in a dry run"); };
    const r = await draftMain(["--source", "db", "--concurrency", "6"], fakeNet, noModels, (l: string) => lines.push(l));
    const todo = papersWithoutSummary(loadRows(SOURCES.db), loadSummaryTexts(SOURCES.db.summaries));
    const web = todo.filter((p) => p.key.startsWith("url:")).length;
    assert.equal(r.drafted, 0);
    assert.equal(r.counts.open + r.counts.not_open + r.counts.bot_check + r.counts.web_page, todo.length);
    assert.equal(r.counts.web_page, web);
    assert.ok(r.counts.open > 0 && r.counts.not_open > 0);
    assert.ok(most > 1 && most <= 6, `ran ${most} at once`);
    assert.ok(calls > 0);
    assert.equal(lines.filter((l) => /^\[\s*\d+\/\d+\]/.test(l)).length, todo.length, "one numbered line per paper");
    assert.match(lines.at(-1)!, new RegExp(`Checked ${todo.length} paper\\(s\\), 6 at a time: ${r.counts.open} open`));
  });
});
