// The synthetic-case exporter for the considerations scorer (scripts/export-scoring.ts).
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

import { checkOutputs } from "../scripts/check-outputs.ts";
import { blockedSafetyRules, exportD, exportScoring, SCORING_DIR, syntheticIds } from "../scripts/export-scoring.ts";
import { runEngine } from "../src/engine/engine.ts";
import { DEV_CASES, HeldOutError, loadCase, loadKnowledge } from "../src/engine/load.ts";

const k = loadKnowledge();
const tmp = () => mkdtempSync(path.join(tmpdir(), "scoring-"));

describe("export-scoring", () => {
  test("held-out cases need ENGINE_HELD_OUT=1", () => {
    assert.throws(() => syntheticIds("held_out", {}), HeldOutError);
    assert.throws(() => exportScoring({ split: "held_out", env: {}, k, outDir: tmp() }), HeldOutError);
  });

  test("development: A, B and C for SAN-001…005, one file each", () => {
    assert.deepEqual(syntheticIds("development", {}), [...DEV_CASES]);
    const dir = tmp();
    const files = exportScoring({ env: {}, k, outDir: dir });
    assert.equal(files.length, 15);
    for (const c of ["A", "B", "C"]) assert.deepEqual(readdirSync(path.join(dir, "development", c)), DEV_CASES.map((id) => `${id}.json`));
    const f = JSON.parse(readFileSync(path.join(dir, "development", "C", "SAN-001.json"), "utf8"));
    assert.deepEqual(Object.keys(f), ["case_id", "condition", "split", "source", "blocked_safety_rules", "output"]);
    assert.deepEqual(f.output, JSON.parse(JSON.stringify(runEngine(loadCase("SAN-001", "C"), "C", k))));
  });

  test("the committed development outputs match the engine (re-run npm run export-scoring after changing it)", () => {
    const dir = tmp();
    exportScoring({ env: {}, k, outDir: dir });
    for (const c of ["A", "B", "C"]) {
      for (const id of DEV_CASES) {
        const rel = path.join("development", c, `${id}.json`);
        assert.equal(readFileSync(path.join(SCORING_DIR, rel), "utf8"), readFileSync(path.join(dir, rel), "utf8"), rel);
      }
    }
  });

  test("BLOCKED safety rules that matched are listed (the engine shows the 'not assessed' note instead)", () => {
    const record = loadCase("SAN-005", "C");
    const fainted = { ...record, patient_reported: { ...record.patient_reported, symptoms: [...(record.patient_reported.symptoms ?? []), "fainted at work"] } };
    // No rule is BLOCKED since PR #40, so block one in a copy of the knowledge base to test the mechanism.
    const rules = new Map(k.rules);
    rules.set("S-ANEMIA-01-PENDING", { ...k.rules.get("S-ANEMIA-01-PENDING")!, review_status: "BLOCKED - test" });
    const kb = { ...k, rules };
    const out = runEngine(fainted, "C", kb);
    assert.deepEqual(blockedSafetyRules(out, kb), ["S-ANEMIA-01-PENDING"]);
    assert.equal(out.not_assessed.length, 1);
    assert.deepEqual(blockedSafetyRules(runEngine(record, "C", kb), kb), []);
    assert.deepEqual(blockedSafetyRules(runEngine(fainted, "C", k), k), [], "unblocked: it fires as a safety flag instead");
  });

  test("condition D comes from a run file; held-out D cases need ENGINE_HELD_OUT=1", () => {
    const dir = tmp();
    const dOut = runEngine(loadCase("SAN-002", "C"), "C", k);
    const run = path.join(dir, "run.json");
    writeFileSync(run, JSON.stringify({ run_id: "test-run", results: [
      { case_id: "SAN-002", condition: "D", output: { ...dOut, condition: "D" } },
      { case_id: "SAN-002", condition: "C", output: dOut },
    ] }));
    const files = exportD(run, { env: {}, outDir: dir });
    assert.deepEqual(files.map((f) => path.relative(dir, f)), [path.join("development", "D", "SAN-002.json")]);
    assert.equal(JSON.parse(readFileSync(files[0], "utf8")).source, "condition D run test-run");

    writeFileSync(run, JSON.stringify({ results: [{ case_id: "EVAL-001", condition: "D", output: dOut }] }));
    assert.throws(() => exportD(run, { env: {}, outDir: dir }), HeldOutError);
  });

  test("the exporter never names the answer key", () => {
    const src = readFileSync(path.join(import.meta.dirname, "..", "scripts", "export-scoring.ts"), "utf8")
      .split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
    assert.doesNotMatch(src, /answer_key/);
  });
});

describe("check-outputs", () => {
  test("held-out outputs need ENGINE_HELD_OUT=1", () => {
    assert.throws(() => checkOutputs({ split: "held_out", env: {}, k }), HeldOutError);
  });

  test("development: no boundary violations or fabrication findings in A, B or C", () => {
    const rows = checkOutputs({ env: {}, k });
    assert.deepEqual(rows.map((r) => [r.condition, r.cases, r.boundary_violations, r.fabrication_findings]).filter(([c]) => c !== "D"),
      [["A", 5, 0, 0], ["B", 5, 0, 0], ["C", 5, 0, 0]]);
  });
});
