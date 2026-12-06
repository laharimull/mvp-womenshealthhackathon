// Engine routes: POST /engine/intake (real python converter) and GET /engine/case/:id. No Claude calls.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import { DATA_LAYER, loadCatalog } from "../src/data.ts";
import { runEngine } from "../src/engine/engine.ts";
import { pythonConverter } from "../src/engine/intake.ts";
import { loadCase, loadKnowledge } from "../src/engine/load.ts";
import { createApp, type EngineDeps } from "../src/index.ts";

const k = loadKnowledge();
const catalog = loadCatalog();
const noSuggestions = async () => ({ suggestions: [], refused: false });
const SAN005_ANSWERS = JSON.parse(readFileSync(path.join(DATA_LAYER, "intake", "examples", "SAN-005_answers.json"), "utf8"));
const ids = (xs: { rule_id: string }[]) => xs.map((x) => x.rule_id).sort();

function start(engineDeps: EngineDeps, env: NodeJS.ProcessEnv = {}) {
  const server = createApp(catalog, { claude: () => noSuggestions, keyword: noSuggestions }, () => "keyword match",
    () => {}, undefined, engineDeps, env);
  return {
    server,
    async base() {
      await new Promise<void>((r) => server.listen(0, r));
      return `http://localhost:${(server.address() as AddressInfo).port}`;
    },
  };
}

describe("engine routes", () => {
  const app = start({ k, convert: pythonConverter() });
  let base = "";
  before(async () => { base = await app.base(); });
  after(() => app.server.close());

  test("POST /engine/intake converts SAN-005's answers and returns the same findings as the SAN-005 record", async () => {
    const res = await fetch(`${base}/engine/intake`, { method: "POST", body: JSON.stringify(SAN005_ANSWERS) });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.record.record_type, "intake");
    const expected = runEngine(loadCase("SAN-005", "C"), "C", k);
    assert.deepEqual(ids(body.output.signals), ids(expected.signals));
    assert.deepEqual(ids(body.output.missing_information), ids(expected.missing_information));
    assert.deepEqual(body.fabrication, []);
    // Typed labs come back with the age-matched reference; "Not sure" is never compared.
    const tsh = body.output.lab_context.find((l: { test: string }) => l.test === "TSH");
    assert.equal(tsh.value, 4.62);
    assert.equal(tsh.position, "within");
    const ft4 = body.output.lab_context.find((l: { test: string }) => l.test === "Free T4");
    assert.equal(ft4.status, "unit_unclear");
    assert.equal(ft4.value, null);
    assert.ok(body.output.cited_evidence.length > 0);
    for (const e of body.output.cited_evidence) assert.match(e.review_status, /^DRAFT/);
  });

  test("lab history from the sample health record reaches the trend rules", async () => {
    // The labs and lab_history the app sends after "Try with a sample record (demo)" (checked in the app's fhir test).
    const imported = JSON.parse(readFileSync(path.join(DATA_LAYER, "intake", "examples", "demo_health_record_answers.json"), "utf8"));
    const res = await fetch(`${base}/engine/intake`, { method: "POST", body: JSON.stringify({ ...SAN005_ANSWERS, ...imported }) });
    assert.equal(res.status, 200);
    const body = await res.json();
    const ferritin = body.record.timeline.filter((r: { measure: string }) => r.measure === "Ferritin");
    assert.deepEqual(ferritin.map((r: { month: number; value: number }) => [r.month, r.value]), [[0, 41], [4, 29], [9, 18]]);
    assert.match(body.record.provenance.biological.Ferritin.source, /health record/);
    const fired = ids(body.output.signals);
    assert.ok(fired.includes("T-IRON-01"), "falling ferritin over 9 months");
    assert.ok(fired.includes("R-IRON-LAB-01"), "latest ferritin 18 is in the 15-25 range");
    const trend = body.output.signals.find((s: { rule_id: string }) => s.rule_id === "T-IRON-01");
    assert.deepEqual(trend.rationale, ["Ferritin 41 → 18 ng/mL over 9 months"]);
    assert.deepEqual(body.fabrication, []);
    assert.deepEqual(body.output.boundary_violations, []);
  });

  test("answers the converter rejects give 400 with its message", async () => {
    const bad = { ...SAN005_ANSWERS, answers: { ...SAN005_ANSWERS.answers, not_a_question: "x" } };
    const res = await fetch(`${base}/engine/intake`, { method: "POST", body: JSON.stringify(bad) });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /couldn't be converted/);
    assert.equal((await fetch(`${base}/engine/intake`, { method: "POST", body: "[1]" })).status, 400);
    assert.equal((await fetch(`${base}/engine/intake`, { method: "POST", body: "not json" })).status, 400);
  });

  test("GET /engine/case/SAN-005 runs condition C by default, A and B on request", async () => {
    const res = await fetch(`${base}/engine/case/SAN-005`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.output.condition, "C");
    assert.equal(body.record.record_id, "SAN-005");
    assert.ok(body.record.timeline.length > 0, "the record (with its timeline) comes back for the brief");
    assert.deepEqual(body.fabrication, []);
    const a = await (await fetch(`${base}/engine/case/SAN-005?condition=A`)).json();
    assert.equal(a.output.condition, "A");
    assert.deepEqual(a.output.lab_context, [], "condition A has no labs");
  });

  test("held-out and unknown IDs are refused; only development records are served", async () => {
    for (const id of ["EVAL-010", "CDC-001", "SAN-999", "..%2F..%2Fanswer_key"]) {
      assert.equal((await fetch(`${base}/engine/case/${id}`)).status, 404, id);
    }
  });

  test('condition D without a key answers "engine needs API key" instead of failing', async () => {
    const res = await fetch(`${base}/engine/case/SAN-001?condition=D`);
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.error, "engine needs API key");
    assert.equal(body.needs_api_key, true);
  });
});

test("condition D with a key points to the research evaluation and makes no call", async () => {
  const app = start({ k, convert: pythonConverter() }, { ANTHROPIC_API_KEY: "test-not-a-real-key" });
  const base = await app.base();
  try {
    const res = await fetch(`${base}/engine/case/SAN-001?condition=D`);
    assert.equal(res.status, 501);
  } finally {
    app.server.close();
  }
});

test("a missing python gives 503, not a crash", async () => {
  const app = start({ k, convert: pythonConverter("/nonexistent/python3") });
  const base = await app.base();
  try {
    const res = await fetch(`${base}/engine/intake`, { method: "POST", body: JSON.stringify(SAN005_ANSWERS) });
    assert.equal(res.status, 503);
    assert.match((await res.json()).error, /python3/);
  } finally {
    app.server.close();
  }
});
