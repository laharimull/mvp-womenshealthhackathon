// RESEARCH PROTOTYPE, SYNTHETIC DATA, NOT CLINICALLY APPROVED.
// Mechanics tests for the offline evidence-DB demo. They use a TEST-ONLY allowlist (every candidate ticked) so the
// mechanics can be checked before the evidence team's review; that file is never used for demo output.
//   node --test research_prototype/evidence_db_demo/demo.test.ts
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { loadKnowledge } from "../../server/src/engine/load.ts";
import { factsFor, loadAllowlist, loadDb } from "./match.ts";
import { demoCases, runCase } from "./run.ts";

const db = loadDb();
const { ids } = loadAllowlist(path.join(import.meta.dirname, "test_fixtures/allowlist_all_candidates_TEST_ONLY.csv"), db);
const k = loadKnowledge();
const cases = Object.fromEntries(demoCases().map((c) => [c.record_id, c]));
const run = (id: string) => runCase(cases[id], db, ids, k);
const found = (id: string) => run(id).c_evidence_db.map((e) => e.evidence_id);

test("C retrieves rows from the evidence DB (v0.1.1 and v0.1.2 staging), not from evidence.csv", () => {
  const r = run("DEMO-03");
  assert.ok(r.c_evidence_db.length > 0);
  for (const e of r.c_evidence_db) assert.match(e.source, /^evidence_db v0\.1\.(1|2-staging)$/);
  assert.ok(r.c_evidence_db.some((e) => e.source === "evidence_db v0.1.2-staging"), "5B diet-iron rows come from staging");
  assert.equal(r.b.research_findings, 0);
});

test("lab values change selection: ferritin 18 vs 88 ng/mL", () => {
  const lo = found("DEMO-01");
  const hi = structuredClone(cases["DEMO-01"]);
  hi.biological = hi.biological!.map((b) => (b.test === "Ferritin" ? { ...b, value: 88 } : b));
  const hiIds = runCase(hi, db, ids, k).c_evidence_db.map((e) => e.evidence_id);
  for (const id of ["EV-IRON-10", "EV-IRON-46"]) { assert.ok(lo.includes(id), id); assert.ok(!hiIds.includes(id), id); }
});

test("diet, menstrual history, life stage and trends are used", () => {
  assert.ok(found("DEMO-03").includes("EV-IRON-57"), "vegetarian diet");
  assert.ok(found("DEMO-02").includes("EV-IRON-24"), "heavy periods");
  assert.ok(found("DEMO-06").includes("EV-XD-20"), "postmenopausal + ferritin");
  const ferr = run("DEMO-05").c_evidence_db.find((e) => e.evidence_id === "EV-IRON-46")!;
  assert.ok(ferr.why_it_may_apply.some((w) => /fell from 44 to 27/.test(w)), "ferritin trend shown");
});

test("supported cross-domain evidence is retrieved only when she has data in each domain", () => {
  const r = run("DEMO-05");
  const xd = r.c_evidence_db.filter((e) => e.cross_domain);
  assert.ok(xd.some((e) => e.evidence_id === "EV-XD-07"), "iron + thyroid + midlife");
  const d4 = run("DEMO-04");
  assert.ok(d4.not_used.some((n) => n.evidence_id === "EV-THY-26" && n.reasons.some((x) => /no data in: midlife/.test(x))));
});

test("every finding has a citation, link, limitation, tier and review badge", () => {
  for (const id of Object.keys(cases)) for (const e of run(id).c_evidence_db) {
    assert.ok(e.citation && /^https?:\/\//.test(e.link), `${e.evidence_id} citation/link`);
    assert.ok(e.limitation && e.tier && /not reviewed or approved by a clinician/.test(e.review));
    assert.equal(e.finding, db.get(e.evidence_id)!.claim, "claim copied word for word");
  }
});

test("B and C keep identical signals, safety flags and missing information on every case", () => {
  for (const id of Object.keys(cases)) assert.ok(run(id).b_c_clinical_identical, id);
});

test("missing or incompatible data never match and are never treated as normal", () => {
  const d7 = run("DEMO-07");
  assert.ok(!d7.c_evidence_db.some((e) => db.get(e.evidence_id)!.concept_ids.some((c) => c.startsWith("LAB_"))), "no lab-based finding without labs");
  assert.ok(d7.not_used.some((n) => n.status === "insufficient_data"));
  const f8 = factsFor(cases["DEMO-08"]);
  assert.ok(!f8.labs.has("Ferritin") && !f8.labs.has("Hemoglobin"), "unclear unit and implausible value are unusable");
  assert.ok(!found("DEMO-08").some((id) => ["EV-IRON-10", "EV-IRON-46", "EV-IRON-57", "EV-IRON-06"].includes(id)));
  // "No known anemia" is a negation, not a match for "known anemia".
  assert.ok(!factsFor(cases["DEMO-09"]).concepts.has("HX_KNOWN_ANEMIA"));
  // A claim limited to inflammation is not applied when CRP is normal.
  assert.ok(!found("DEMO-05").includes("EV-IRON-14"));
});

test("safety evidence is refused even if ticked", () => {
  const tmp = path.join(import.meta.dirname, "test_fixtures/allowlist_all_candidates_TEST_ONLY.csv");
  const safetyId = [...db.values()].find((r) => r.type === "red_flag")!.evidence_id;
  const fake = readFileSync(tmp, "utf8").trimEnd() + `\nx,,${safetyId}\n`;
  const p = path.join(process.env.TMPDIR ?? "/tmp", "allow_with_safety.csv");
  writeFileSync(p, fake);
  const { ids: got, refused } = loadAllowlist(p, db);
  assert.ok(!got.has(safetyId) && refused.some((r) => r.startsWith(safetyId)));
});
