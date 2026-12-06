// The CDC gold-standard exporter (scripts/export-cdc.ts) and the engine's reproductive_context.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

import { cdcIds, COLUMNS, exportCdc, ExportRefused, rowsFor, toCsv } from "../scripts/export-cdc.ts";
import { OUTPUTS_DIR } from "../scripts/save-outputs.ts";
import { runEngine } from "../src/engine/engine.ts";
import { DEV_CASES, HeldOutError, loadCase, loadKnowledge } from "../src/engine/load.ts";

const SERVER = path.resolve(import.meta.dirname, "..");
const k = loadKnowledge();
const ids = cdcIds("development");
const reproId = ids.find((id) => Object.values(loadCase(id, "C").reproductive ?? {}).some((r) => r.status === "present"))!;
const labId = ids.find((id) => (loadCase(id, "C").biological ?? []).length > 0)!;

/** Every local file the exporter imports, followed through relative imports. */
function importGraph(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/^import\s[^;]*?from\s+"(\.[^"]+)"/gms)) {
    const next = path.resolve(path.dirname(file), m[1]);
    if (existsSync(next)) importGraph(next, seen);
  }
  return seen;
}

describe("CDC export", () => {
  test("the exporter imports nothing that reads data_layer/records (or the answer key) directly", () => {
    const files = [...importGraph(path.join(SERVER, "scripts", "export-cdc.ts"))];
    assert.ok(files.some((f) => f.endsWith(path.join("engine", "load.ts"))), "loads through loadCase");
    for (const f of files) {
      const code = readFileSync(f, "utf8").split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join("\n");
      assert.doesNotMatch(code, /["'`/]records["'`/]/, `${path.relative(SERVER, f)} names the records folder`);
      // load.ts names answer_key only to refuse it.
      if (!f.endsWith("load.ts")) assert.doesNotMatch(code, /answer_key/, `${path.relative(SERVER, f)} names answer_key`);
    }
  });

  test("condition A (and D) export is refused", () => {
    assert.throws(() => exportCdc({ condition: "A", k }), ExportRefused);
    assert.throws(() => exportCdc({ condition: "D", k }), ExportRefused);
  });

  test("held-out records need ENGINE_HELD_OUT=1", () => {
    assert.throws(() => cdcIds("held_out", {}), HeldOutError);
    assert.throws(() => exportCdc({ split: "held_out", env: {}, k }), HeldOutError);
  });

  test("development: the 20 CDC records, gold-standard columns, values copied from the engine output", () => {
    assert.equal(ids.length, 20);
    const rows = exportCdc({ k });
    assert.deepEqual(new Set(rows.map((r) => r.record_id)), new Set(ids));
    assert.equal(toCsv(rows).split("\n")[0], COLUMNS.join(","));

    const out = runEngine(loadCase(labId, "C"), "C", k);
    for (const l of out.lab_context) {
      const row = rows.find((r) => r.record_id === labId && r.field === l.test)!;
      assert.deepEqual(row, { record_id: labId, field: l.test, expected_value: l.value === null ? "" : String(l.value),
        expected_unit: l.unit ?? "", expected_status: l.status });
    }
  });

  test("reproductive rows only for collected fields, with the decoded label and no unit", () => {
    const out = runEngine(loadCase(reproId, "C"), "C", k);
    const rows = rowsFor(out);
    assert.equal(rows.length, out.reproductive_context.length);
    assert.ok(rows.every((r) => r.expected_unit === ""));
    const lab = rowsFor(runEngine(loadCase(labId, "C"), "C", k));
    assert.ok(lab.every((r) => !out.reproductive_context.some((c) => c.field === r.field)), "not_collected fields are not exported");
  });
});

describe("reproductive_context", () => {
  test("in conditions B and C, copied from the record; empty in condition A", () => {
    const record = loadCase(reproId, "C");
    for (const c of ["B", "C"] as const) {
      const rc = runEngine(loadCase(reproId, c), c, k).reproductive_context;
      assert.deepEqual(rc, Object.entries(record.reproductive!).map(([field, r]) => ({ field, value: r.value, code: r.code ?? null, status: r.status })));
      assert.ok(rc.some((r) => r.status === "present" && r.code !== null && typeof r.value === "string"));
    }
    for (const id of DEV_CASES) assert.deepEqual(runEngine(loadCase(id, "A"), "A", k).reproductive_context, []);
  });

  test("saved SAN outputs carry it (the other fields are checked by the saved-output test)", () => {
    for (const id of DEV_CASES) {
      const saved = JSON.parse(readFileSync(path.join(OUTPUTS_DIR, `${id}.json`), "utf8"));
      assert.equal(saved.output.reproductive_context.length, 5, id);
    }
  });

  test("adding it changed no rule output", () => {
    for (const id of [...DEV_CASES, ...ids]) {
      const record = loadCase(id, "C");
      const without = runEngine({ ...record, reproductive: undefined }, "C", k);
      const withRepro = runEngine(record, "C", k);
      assert.deepEqual({ ...withRepro, reproductive_context: [] }, { ...without, reproductive_context: [] }, id);
    }
  });
});
