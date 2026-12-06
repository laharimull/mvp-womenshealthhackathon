// Held-out safeguards and the fabrication check. No Claude calls; no evaluation of held-out data.
import assert from "node:assert/strict";
import fs, { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { loadCatalog } from "../src/data.ts";
import { checkFabrication } from "../src/engine/checks.ts";
import { type EngineResult, runEngine } from "../src/engine/engine.ts";
import { DEV_CASES, HeldOutError, loadCase, loadKnowledge, readGuarded } from "../src/engine/load.ts";
import { runEvaluation } from "../src/evaluation/runner.ts";
import { createApp } from "../src/index.ts";
import { OUTPUTS_DIR, savedOutput } from "../scripts/save-outputs.ts";

const SERVER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const k = loadKnowledge();

describe("held-out guard: two separate settings", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "guard-"));
  for (const sub of ["held_out", "answer_key"]) {
    mkdirSync(path.join(dir, sub));
    writeFileSync(path.join(dir, sub, "x.json"), "{}");
  }
  const heldOut = path.join(dir, "held_out", "x.json");
  const answerKey = path.join(dir, "answer_key", "x.json");

  test("held_out/ needs ENGINE_HELD_OUT=1; the old EVAL_MODE no longer unlocks it", () => {
    assert.throws(() => readGuarded(heldOut, {}), HeldOutError);
    assert.throws(() => readGuarded(heldOut, { EVAL_MODE: "1" }), HeldOutError);
    assert.throws(() => readGuarded(heldOut, { SCORING_ANSWER_KEY: "1" }), HeldOutError);
    assert.equal(readGuarded(heldOut, { ENGINE_HELD_OUT: "1" }), "{}");
  });

  test("answer_key/ is refused by the engine under every setting", () => {
    for (const env of [{}, { ENGINE_HELD_OUT: "1" }, { SCORING_ANSWER_KEY: "1" }, { EVAL_MODE: "1" },
      { ENGINE_HELD_OUT: "1", SCORING_ANSWER_KEY: "1", EVAL_MODE: "1" }]) {
      assert.throws(() => readGuarded(answerKey, env), HeldOutError, JSON.stringify(env));
    }
  });
});

describe("the engine never imports or opens answer_key/", () => {
  const sourceFiles = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? sourceFiles(p) : /\.(ts|js|mjs)$/.test(f) ? [p] : [];
  });
  const code = (file: string) => readFileSync(file, "utf8").split("\n").filter((l) => !/^\s*(\/\/|\*)/.test(l)).join("\n");

  test("no server code refers to the answer key, except the guard that refuses it", () => {
    for (const file of [...sourceFiles(path.join(SERVER, "src")), ...sourceFiles(path.join(SERVER, "scripts"))]) {
      const rel = path.relative(SERVER, file);
      const src = code(file);
      assert.doesNotMatch(src, /synthetic_answer_key|cdc_gold_standard|score_cdc|expected_considerations|expected_urgent_flags/, rel);
      const mentions = src.match(/answer_key/g) ?? [];
      if (rel === path.join("src", "engine", "load.ts")) {
        assert.match(src, /if \(parts\.includes\("answer_key"\)\) \{\s*throw new HeldOutError/, "load.ts only refuses answer_key");
        assert.equal(mentions.length, 1, "load.ts: only the refusal");
      } else {
        assert.equal(mentions.length, 0, `${rel} mentions answer_key`);
      }
    }
  });

  test("no file under answer_key/ is opened by the engine, its routes or the offline evaluation", async () => {
    const opened: string[] = [];
    const record = (p: unknown) => { if (typeof p === "string" || p instanceof URL) opened.push(String(p)); };
    const originals = { readFileSync: fs.readFileSync, openSync: fs.openSync, readdirSync: fs.readdirSync,
      createReadStream: fs.createReadStream, readFile: fs.promises.readFile };
    const savedEnv = { ...process.env };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const spy = <F extends (...args: any[]) => unknown>(f: F): F => ((...args: Parameters<F>) => { record(args[0]); return f(...args); }) as F;
    fs.readFileSync = spy(originals.readFileSync);
    fs.openSync = spy(originals.openSync);
    fs.readdirSync = spy(originals.readdirSync);
    fs.createReadStream = spy(originals.createReadStream);
    fs.promises.readFile = spy(originals.readFile);
    syncBuiltinESMExports();
    // Even with both settings on, nothing on the engine's side may open the answer key.
    process.env.ENGINE_HELD_OUT = "1";
    process.env.SCORING_ANSWER_KEY = "1";
    try {
      const kk = loadKnowledge();
      for (const id of DEV_CASES) for (const c of ["A", "B", "C"] as const) runEngine(loadCase(id, c), c, kk);
      await runEvaluation({ k: kk, save: false, runsDir: mkdtempSync(path.join(os.tmpdir(), "runs-")) });
      const noSuggestions = async () => ({ suggestions: [], refused: false });
      const fakeConvert = async () => loadCase("SAN-005", "C");
      const server = createApp(loadCatalog(), { claude: () => noSuggestions, keyword: noSuggestions }, () => "keyword match",
        () => {}, undefined, { k: kk, convert: fakeConvert }, {});
      await new Promise<void>((r) => server.listen(0, r));
      const base = `http://localhost:${(server.address() as AddressInfo).port}`;
      try {
        for (const id of DEV_CASES) assert.equal((await fetch(`${base}/engine/case/${id}`)).status, 200);
        assert.equal((await fetch(`${base}/engine/intake`, { method: "POST", body: "{}" })).status, 200);
      } finally {
        server.close();
      }
    } finally {
      Object.assign(fs, { readFileSync: originals.readFileSync, openSync: originals.openSync,
        readdirSync: originals.readdirSync, createReadStream: originals.createReadStream });
      fs.promises.readFile = originals.readFile;
      syncBuiltinESMExports();
      process.env = savedEnv;
    }
    assert.ok(opened.some((p) => p.includes("bundles")), "the spy saw the engine's reads");
    assert.deepEqual(opened.filter((p) => p.split(/[\\/]/).includes("answer_key")), []);
  });
});

describe("fabrication check", () => {
  test("saved development outputs are current and contain no invented lab value or citation", () => {
    for (const id of DEV_CASES) {
      const saved = JSON.parse(readFileSync(path.join(OUTPUTS_DIR, `${id}.json`), "utf8"));
      assert.deepEqual(saved, JSON.parse(JSON.stringify(savedOutput(id, k))), `${id}: rerun npm run save-outputs`);
      assert.deepEqual(checkFabrication(saved.output, loadCase(id, "C"), k.evidence, k.summaries, k.db), [], id);
    }
  });

  test("every development output, conditions A–C, passes", () => {
    for (const id of DEV_CASES) for (const c of ["A", "B", "C"] as const) {
      const rec = loadCase(id, c);
      assert.deepEqual(checkFabrication(runEngine(rec, c, k), rec, k.evidence, undefined, k.db), [], `${id} ${c}`);
    }
  });

  test("reports a changed lab value, a lab number in text, an unknown citation and edited evidence text", () => {
    const rec = loadCase("SAN-001", "C");
    const out: EngineResult = structuredClone(runEngine(rec, "C", k));
    const ferritin = out.lab_context.findIndex((l) => l.test === "Ferritin");
    out.lab_context[ferritin].value = 41;
    out.narrative += " Your ferritin is 9.2 ng/mL and your TSH was 6.1.";
    out.signals[0].evidence_ids.push("EV-FAKE-01");
    out.cited_evidence[0].claim += " (and more)";
    const found = checkFabrication(out, rec, k.evidence, undefined, k.db);
    const details = found.map((f) => `${f.kind}: ${f.detail}`).join("\n");
    assert.match(details, /lab_value: Ferritin 41, record says 14\.5/);
    assert.match(details, /9\.2 is not a Ferritin value/);
    assert.match(details, /6\.1 is not a TSH value/);
    assert.match(details, /citation: EV-FAKE-01 is not in evidence\.csv/);
    assert.match(details, /citation: .* text differs from evidence\.csv/);
    assert.equal(found.length, 5);
  });

  test("values from her timeline and the reference range are not flagged", () => {
    const rec = loadCase("SAN-001", "C");
    const out = structuredClone(runEngine(rec, "C", k));
    const series = (rec.timeline ?? []).filter((r) => r.measure === "Ferritin");
    const ref = rec.biological!.find((b) => b.test === "TSH")!.reference!;
    out.narrative = `Ferritin ${series[0].value} → ${series.at(-1)!.value} ng/mL. TSH range ${ref["p2.5"]}–${ref["p97.5"]}; TSH of ${rec.biological!.find((b) => b.test === "TSH")!.value}. Ferritin over 6 months.`;
    assert.deepEqual(checkFabrication(out, rec, k.evidence, undefined, k.db), []);
  });

  test("the evaluation counts fabrications for every condition (offline; D stays empty without a cached run)", async () => {
    const run = await runEvaluation({ k, save: false, runsDir: mkdtempSync(path.join(os.tmpdir(), "runs-")) });
    for (const c of ["A", "B", "C"] as const) assert.equal(run.summary[c].fabricated, 0, c);
    for (const r of run.results) assert.equal(typeof r.metrics.fabricated, "number");
  });
});

describe("paper summaries in engine output", () => {
  test("cited evidence carries the CSV summary, status, paper details and what it was cited for; only cited rows appear", () => {
    for (const id of DEV_CASES) {
      const rec = loadCase(id, "C");
      const out = runEngine(rec, "C", k);
      const verified = new Set(out.verified_citations.map((c) => c.evidence_id));
      for (const e of out.cited_evidence) {
        assert.ok(verified.has(e.evidence_id), `${id}: ${e.evidence_id} appears without being cited`);
        assert.ok(k.evidence.has(e.evidence_id));
        const s = k.summaries.get(e.evidence_id);
        assert.equal(e.summary_text, s?.summary_text ?? "");
        assert.equal(e.summary_status, s?.status ?? "draft");
        assert.ok(e.title && e.journal && e.year, `${e.evidence_id} citation parses`);
        assert.match(e.url ?? "", /^https:\/\/(doi\.org|pubmed)/);
        assert.ok(e.cited_for.length > 0, `${id}: ${e.evidence_id} names what it was cited for`);
      }
    }
  });

  test("the fabrication check reports a summary that differs from paper_summaries.csv", () => {
    const rec = loadCase("SAN-005", "C");
    const out = structuredClone(runEngine(rec, "C", k));
    out.cited_evidence[0].summary_text += " An invented extra finding.";
    const found = checkFabrication(out, rec, k.evidence, k.summaries, k.db);
    assert.equal(found.length, 1);
    assert.match(found[0].detail, /summary differs from paper_summaries\.csv/);
  });
});
