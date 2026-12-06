// Saves the engine's condition C output for the development patients (SAN-001…005) to engine_outputs/,
// so the app can show a profile and a brief when the server can't be reached. No Claude call.
// Run after changing the engine, rules or evidence:  npm run save-outputs  (then cd ../app && npm run sync-data)
// First brings data_layer/evidence/paper_summaries.csv in step with evidence.csv (sync_summaries.py).
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DATA_LAYER } from "../src/data.ts";
import { checkFabrication } from "../src/engine/checks.ts";
import { runEngine } from "../src/engine/engine.ts";
import { DEV_CASES, type Knowledge, loadCase, loadKnowledge } from "../src/engine/load.ts";

export const OUTPUTS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../engine_outputs");

export function savedOutput(id: string, k: Knowledge) {
  const record = loadCase(id, "C");
  const output = runEngine(record, "C", k);
  return { source: "saved", condition: "C", record_id: id, output, fabrication: checkFabrication(output, record, k.evidence, k.summaries, k.db) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  execFileSync(process.env.PYTHON ?? "python3", [path.join(DATA_LAYER, "evidence", "sync_summaries.py")], { stdio: "inherit" });
  const k = loadKnowledge();
  mkdirSync(OUTPUTS_DIR, { recursive: true });
  for (const id of DEV_CASES) {
    const saved = savedOutput(id, k);
    if (saved.fabrication.length) throw new Error(`${id}: fabrication check found ${saved.fabrication.length} problem(s)`);
    writeFileSync(path.join(OUTPUTS_DIR, `${id}.json`), JSON.stringify(saved, null, 1) + "\n");
  }
  console.log(`Saved condition C output for ${DEV_CASES.join(", ")} to engine_outputs/ (fabrication check: 0 findings)`);
}
