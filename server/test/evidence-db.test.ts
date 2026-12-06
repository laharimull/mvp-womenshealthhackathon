// Evidence database retrieval (version named in evidence_db/CURRENT) (condition C only, alongside evidence.csv). No network, no LLM.
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

import { checkFabrication } from "../src/engine/checks.ts";
import { runEngine } from "../src/engine/engine.ts";
import { CORE, DB_DIR, DB_SOURCE, DB_STATUS, DB_VERSION, EVIDENCE_POOL, loadEvidenceDb, PROVISIONAL, meetsThreshold, verifyRetrievedCitations } from "../src/engine/evidence_db.ts";
import { DEV_CASES, loadCase, loadKnowledge } from "../src/engine/load.ts";
import { toResult } from "../src/evaluation/conditionD.ts";

const k = loadKnowledge();
const db = k.db!;
const run = (id: string, c: "A" | "B" | "C" = "C", kn = k) => runEngine(loadCase(id, c), c, kn);

describe("evidence database retrieval", () => {
  test("the database named in evidence_db/CURRENT loads: v0.1.2, 197 rows, still 97 active, thresholds and relations", () => {
    assert.ok(db, "the evidence database is loaded by loadKnowledge");
    assert.equal(DB_VERSION, readFileSync(path.join(DB_DIR, "..", "CURRENT"), "utf8").trim());
    assert.equal(path.basename(DB_DIR), "v0.1.2");
    assert.equal(DB_SOURCE, "Evidence DB v0.1.2");
    assert.equal(db.rows.size, 197);
    assert.equal([...db.rows.values()].filter((r) => r.active).length, 97);
    // Rounds 5A/5B are loaded but none is active: approval and safety filters are unchanged.
    const r5 = [...db.rows.values()].filter((r) => /^EV-SAFE-(1[7-9]|[2-6]\d|7[01])$|^EV-IRON-(06|4[7-9]|5\d|60)$/.test(r.evidence_id));
    assert.equal(r5.length, 68);
    assert.ok(r5.every((r) => !r.active));
    assert.equal(r5.filter((r) => r.activation_status === "blocked_pending_clinical_safety_signoff").length, 53);
    assert.ok(db.thresholds.length > 0 && db.relations.length > 0);
  });

  test("only condition C retrieves; A, B and the benchmark D get empty fields", () => {
    for (const id of DEV_CASES) {
      for (const c of ["A", "B"] as const) {
        const out = run(id, c);
        assert.deepEqual([out.retrieved_evidence, out.retrieved_citations], [[], []], `${id} ${c}`);
        assert.ok(out.trace.some((t) => t.step === "evidence_db" && t.detail.includes("not used")), `${id} ${c} trace`);
      }
      const c = run(id, "C");
      assert.ok(c.retrieved_evidence.length > 0, `${id} C retrieves`);
      assert.ok(c.trace.some((t) => t.step === "evidence_db" && /rows/.test(t.detail)));
    }
    const d = toResult("SAN-001", null, k, false, loadCase("SAN-001", "D"));
    assert.deepEqual([d.retrieved_evidence, d.retrieved_citations], [[], []]);
  });

  test("deterministic: the same record gives the same rows in the same order (score, then ID, per group)", () => {
    for (const id of DEV_CASES) {
      const a = run(id), b = run(id);
      assert.deepEqual(a.retrieved_evidence, b.retrieved_evidence, id);
      assert.deepEqual(a.retrieved_citations, b.retrieved_citations, id);
      const groups = ["cross_domain", ...CORE];
      const rows = a.retrieved_evidence;
      for (let i = 1; i < rows.length; i++) {
        const [p, q] = [rows[i - 1], rows[i]];
        const order = groups.indexOf(p.group) - groups.indexOf(q.group);
        assert.ok(order < 0 || (order === 0 && (p.score > q.score || (p.score === q.score && p.evidence_id < q.evidence_id))), `${id}: ${p.evidence_id} before ${q.evidence_id}`);
      }
      for (const g of groups) assert.ok(rows.filter((r) => r.group === g).length <= 5, `${id} ${g} top 5`);
    }
  });

  test("SAN-001 retrieves EV-IRON-10 through TH-001, quoting her ferritin 14.5", () => {
    const row = run("SAN-001").retrieved_evidence.find((e) => e.evidence_id === "EV-IRON-10");
    assert.ok(row, "EV-IRON-10 retrieved");
    assert.equal(row.group, "iron");
    const m = row.threshold_matches.find((t) => t.threshold_id === "TH-001");
    assert.ok(m, "TH-001 matched");
    assert.equal(m.her_value, "Ferritin 14.5 ng/mL");
    assert.equal(m.threshold, "<= 30 ug/L");
    assert.ok(m.applies_when.length > 0, "quotes applies_when");
    assert.equal(row.source, DB_SOURCE);
    assert.equal(row.status, DB_STATUS);
  });

  test("a domain is touched only by a fired signal or a lab outside her range, never by a lab that was only measured", () => {
    // SAN-001: only iron signals fire and every lab is within her NHANES range, so only iron is touched:
    // no thyroid rows and no cross-domain rows (they need two touched domains), although her TSH was measured.
    const out = run("SAN-001");
    assert.ok(out.retrieved_evidence.length > 0);
    assert.ok(out.retrieved_evidence.every((e) => e.group === "iron"), out.retrieved_evidence.map((e) => `${e.evidence_id} ${e.group}`).join(", "));
    // Her TSH above her range touches thyroid: EV-XD-07 (ferritin 14.5 < 30, TH-015) comes back, listing its cross_domain_link.
    const rec = loadCase("SAN-001", "C");
    const high = { ...rec, biological: rec.biological!.map((b) => (b.test === "TSH" ? { ...b, value: 7.2 } : b)) };
    const xd = runEngine(high, "C", k).retrieved_evidence.find((e) => e.evidence_id === "EV-XD-07");
    assert.ok(xd, "EV-XD-07 retrieved once thyroid is touched");
    assert.equal(xd.group, "cross_domain");
    assert.equal(xd.threshold_matches.find((t) => t.threshold_id === "TH-015")?.her_value, "Ferritin 14.5 ng/mL");
    assert.deepEqual(xd.related.map((r) => r.evidence_id), ["EV-THY-12"], "cross_domain_link listed as related");
  });

  test("a lab with an unclear unit, a missing lab or a different unit is never compared", () => {
    const rec = loadCase("SAN-001", "C");
    const th = db.thresholds.find((t) => t.threshold_id === "TH-001")!;
    assert.ok(meetsThreshold(th, rec));
    const withFerritin = (patch: object) => ({ ...rec, biological: rec.biological!.map((b) => (b.test === "Ferritin" ? { ...b, ...patch } : b)) });
    for (const patch of [{ status: "unit_unclear", unit: null }, { status: "missing", value: null }, { unit: "pmol/L" }]) {
      const r = withFerritin(patch);
      assert.equal(meetsThreshold(th, r), null, JSON.stringify(patch));
      const out = runEngine(r, "C", k);
      assert.ok(!out.retrieved_evidence.some((e) => e.threshold_matches.some((t) => t.biomarker === "Ferritin")), JSON.stringify(patch));
      if ("status" in patch) assert.ok(!out.retrieved_evidence.some((e) => e.matched_concepts.some((c) => c.startsWith("LAB_FERRITIN"))), "LAB_FERRITIN counts only when present");
    }
    // SAN-005's Free T4 has an unclear unit: LAB_FREE_T4 is never counted for her.
    assert.ok(!run("SAN-005").retrieved_evidence.some((e) => e.matched_concepts.some((c) => c.startsWith("LAB_FREE_T4"))));
  });

  test("blocked rows are never used, and a row missing from the manifest is clinician-only and blocked", () => {
    for (const id of DEV_CASES) {
      for (const e of run(id).retrieved_evidence) assert.ok(db.rows.get(e.evidence_id)!.active, `${id}: ${e.evidence_id}`);
    }
    // EV-IRON-14 (ferritin <100, blocked until LAB_HB/LAB_TSAT exist) would match SAN-005's ferritin 43.1 on value alone.
    assert.equal(db.rows.get("EV-IRON-14")!.active, false);
    assert.ok(!run("SAN-005").retrieved_evidence.some((e) => e.evidence_id === "EV-IRON-14"));

    const dir = mkdtempSync(path.join(os.tmpdir(), "evdb-"));
    for (const f of ["mvp/evidence_mvp.csv", "mvp/evidence_mvp_manifest.csv", "tables/claim_thresholds.csv", "tables/claim_relations.csv"]) {
      mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      copyFileSync(path.join(DB_DIR, f), path.join(dir, f));
    }
    const manifest = path.join(dir, "mvp/evidence_mvp_manifest.csv");
    writeFileSync(manifest, readFileSync(manifest, "utf8").split("\n").filter((l) => !l.startsWith("EV-IRON-10,")).join("\n"));
    const partial = loadEvidenceDb(dir)!;
    const row = partial.rows.get("EV-IRON-10")!;
    assert.equal(row.active, false);
    assert.equal(row.clinician_only, true);
    assert.ok(!runEngine(loadCase("SAN-001", "C"), "C", { ...k, db: partial }).retrieved_evidence.some((e) => e.evidence_id === "EV-IRON-10"));
  });

  test("no rows about a hair pattern or life stage she doesn't have", () => {
    for (const id of DEV_CASES) {
      const mine = new Set(loadCase(id, "C").concepts ?? []);
      for (const e of run(id).retrieved_evidence) {
        for (const prefix of ["HAIR_", "STAGE_"]) {
          const cs = db.rows.get(e.evidence_id)!.concept_ids.filter((c) => c.startsWith(prefix));
          assert.ok(!cs.length || cs.some((c) => mine.has(c)), `${id}: ${e.evidence_id} lists ${cs.join(", ")}`);
        }
      }
    }
    // SAN-001 reports diffuse shedding: no alopecia-areata (patchy) rows.
    assert.ok(!run("SAN-001").retrieved_evidence.some((e) => db.rows.get(e.evidence_id)!.concept_ids.includes("HAIR_PATCHY")));
  });

  test("SAN-005: a cross-domain row is cited for both an iron and a thyroid signal", () => {
    const out = run("SAN-005");
    const xd = out.retrieved_evidence.filter((e) => e.group === "cross_domain").map((e) => e.evidence_id);
    const both = xd.filter((id) => {
      const domains = new Set(out.retrieved_citations.filter((c) => c.evidence_id === id).map((c) => c.domain));
      return domains.has("iron") && domains.has("thyroid");
    });
    assert.ok(both.includes("EV-XD-23"), `cross-domain rows cited for iron and thyroid: ${both.join(", ")}`);
  });

  test("citations go only to iron, thyroid or midlife signals: never safety flags or timing rules", () => {
    for (const id of DEV_CASES) {
      const out = run(id);
      const signals = new Map(out.signals.map((s) => [s.rule_id, s]));
      const safety = new Set(out.safety_flags.map((s) => s.rule_id));
      for (const c of out.retrieved_citations) {
        assert.ok(!safety.has(c.cited_for), `${id}: ${c.evidence_id} -> safety ${c.cited_for}`);
        const s = signals.get(c.cited_for);
        assert.ok(s && (CORE as readonly string[]).includes(s.domain), `${id}: ${c.evidence_id} -> ${c.cited_for}`);
      }
    }
    // The verifier rejects a link to a row that is blocked, unknown, or outside the signal's domain.
    const { verified, rejected } = verifyRetrievedCitations([
      { evidence_id: "EV-IRON-14", cited_for: "R-IRON-LAB-01", domain: "iron" },
      { evidence_id: "EV-NOPE-01", cited_for: "R-IRON-LAB-01", domain: "iron" },
      { evidence_id: "EV-IRON-10", cited_for: "R-THY-LAB-01", domain: "thyroid" },
      { evidence_id: "EV-IRON-10", cited_for: "R-IRON-LAB-01", domain: "iron" },
    ], db);
    assert.deepEqual(verified.map((c) => c.evidence_id), ["EV-IRON-10"]);
    assert.equal(rejected.length, 3);
  });

  test("signals, safety flags and verified citations are identical with and without the database (only confidence may move)", () => {
    const bare = (ss: { rule_id: string }[]) => ss.map(({ confidence, confidence_adjustment, ...rest }: any) => rest).sort((a, b) => (a.rule_id < b.rule_id ? -1 : 1));
    for (const id of DEV_CASES) {
      const withDb = run(id), without = run(id, "C", { ...k, db: null });
      assert.deepEqual(bare(without.signals), bare(withDb.signals), id);
      assert.deepEqual(without.safety_flags, withDb.safety_flags, id);
      assert.deepEqual(without.verified_citations, withDb.verified_citations, id);
      assert.deepEqual(without.cited_evidence, withDb.cited_evidence, id);
      assert.deepEqual([without.retrieved_evidence, without.retrieved_citations], [[], []]);
      assert.ok(without.trace.some((t) => t.step === "evidence_db" && t.detail === "no evidence database loaded"));
    }
  });

  test("the fabrication check catches edited rows, unmet thresholds, stray citations, and rows with no database", () => {
    const rec = loadCase("SAN-001", "C");
    const out = run("SAN-001");
    assert.deepEqual(checkFabrication(out, rec, k.evidence, k.summaries, db), []);
    const i = out.retrieved_evidence.findIndex((e) => e.evidence_id === "EV-IRON-10");
    assert.ok(i >= 0, "EV-IRON-10 retrieved");
    const edit = (f: (o: typeof out) => void) => {
      const o = structuredClone(out); f(o);
      return checkFabrication(o, rec, k.evidence, k.summaries, db).filter((x) => x.kind === "retrieved_evidence");
    };
    assert.match(edit((o) => { o.retrieved_evidence[i].claim += " Always."; })[0].detail, /text differs/);
    assert.match(edit((o) => { o.retrieved_evidence[i].clinician_only = !o.retrieved_evidence[i].clinician_only; })[0].detail, /text differs/);
    assert.match(edit((o) => { o.retrieved_evidence[i].threshold_matches[0].her_value = "Ferritin 9 ng/mL"; })[0].detail, /not met/);
    assert.match(edit((o) => { o.retrieved_evidence.push({ ...o.retrieved_evidence[i], evidence_id: "EV-XD-99" }); })[0].detail, /not in the evidence database/);
    assert.match(edit((o) => { o.retrieved_evidence.push({ ...o.retrieved_evidence[i], evidence_id: "EV-IRON-14" }); }).map((x) => x.detail).join(" "), /not active/);
    assert.match(edit((o) => { o.retrieved_citations.push({ evidence_id: "EV-IRON-10", cited_for: "S-IRON-01", domain: "iron" }); })[0].detail, /not a retrieved row linked to a signal/);
    // With no database, any retrieved row or citation is a finding.
    const noDb = checkFabrication(out, rec, k.evidence, k.summaries).filter((x) => x.kind === "retrieved_evidence");
    assert.equal(noDb.length, out.retrieved_evidence.length + out.retrieved_citations.length);
  });

  test("database claims are not run through the wording filter (quoted, provider-only source text)", () => {
    for (const id of DEV_CASES) {
      assert.ok(!run(id).boundary_violations.some((v) => v.field.startsWith("retrieved")), id);
      assert.deepEqual(run(id).boundary_violations, run(id, "C", { ...k, db: null }).boundary_violations, id);
    }
  });
});

describe("provisional demo evidence pool (EVIDENCE_POOL=provisional_internal_demo; internal synthetic-case demo only)", () => {
  const demo = loadEvidenceDb(DB_DIR, undefined, PROVISIONAL)!;
  const ids = (d: typeof demo) => new Set([...d.rows.values()].filter((r) => r.active).map((r) => r.evidence_id));
  test("default runs are unchanged: the pool is used only when asked for", () => {
    assert.equal(EVIDENCE_POOL, process.env.EVIDENCE_POOL === PROVISIONAL ? PROVISIONAL : "available_for_internal_evaluation");
    assert.equal(ids(loadEvidenceDb(DB_DIR, undefined, "available_for_internal_evaluation")!).size, 97);
  });
  test("the pool is 93 source-verified non-safety rows, including EV-IRON-06 v2, and never a safety row", () => {
    const pool = ids(demo);
    assert.equal(pool.size, 93);
    assert.ok(pool.has("EV-IRON-06"));
    assert.ok([...pool].every((id) => !id.startsWith("EV-SAFE")));
    assert.ok([...demo.rows.values()].filter((r) => r.active).every((r) => r.activation_status !== "blocked_pending_clinical_safety_signoff"));
  });
  test("the pool keeps the patient / clinician-only split", () => {
    for (const r of demo.rows.values()) if (r.active) assert.equal(r.clinician_only, r.output_scope !== "patient_and_clinician");
  });
});
