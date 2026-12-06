// Condition C = B + evidence that adjusts conclusions (feat/evidence-adjusts-c): A and B unchanged, safety never
// weakened, deterministic, every suggested consideration cites a verified row whose threshold she really meets.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

import { checkFabrication } from "../src/engine/checks.ts";
import { runEngine } from "../src/engine/engine.ts";
import { confidenceStep, csvStrength, dbStrength, SUGGESTED_LABEL } from "../src/engine/evidence_adjust.ts";
import { LAB_DOMAIN, meetsThreshold, verifyRetrievedCitations } from "../src/engine/evidence_db.ts";
import { type CaseRecord, DEV_CASES, loadCase, loadKnowledge } from "../src/engine/load.ts";
import { parseCsv } from "../src/data.ts";

const k = loadKnowledge();
const SAVED = path.resolve(import.meta.dirname, "..", "evaluation", "scoring_outputs", "development");
const withFerritin = (rec: CaseRecord, value: number): CaseRecord =>
  ({ ...rec, biological: rec.biological!.map((b) => (b.test === "Ferritin" ? { ...b, value, status: "present" } : b)) });
const withConcepts = (rec: CaseRecord, add: string[]): CaseRecord => ({ ...rec, concepts: [...(rec.concepts ?? []), ...add] });
// SAN-002 (midlife only) with ferritin 40: no iron rule fires, ferritin 40 meets EV-IRON-11's <= 50 (TH-002) and she
// reports diffuse thinning (HAIR_DIFFUSE_THIN), so the database suggests an iron consideration.
const suggestionCase = () => withFerritin(loadCase("SAN-002", "C"), 40);
// Records that stress the safety rules: fainting, very heavy bleeding, bleeding after menopause, breathlessness, low ferritin.
const stressed = (): CaseRecord[] => DEV_CASES.flatMap((id) => {
  const rec = loadCase(id, "C");
  return [rec, withFerritin(rec, 8), withConcepts(rec, ["SYM_FAINTING", "SYM_VERY_HEAVY_BLEEDING"]),
    withConcepts(rec, ["SYM_POSTMENO_BLEEDING", "SYM_SOB_EXERTION"]), withFerritin(rec, 40)];
});

describe("condition C: evidence adjusts conclusions", () => {
  test("A and B outputs are unchanged: identical to the saved development outputs and independent of the database", () => {
    for (const id of DEV_CASES) {
      for (const c of ["A", "B"] as const) {
        const out = runEngine(loadCase(id, c), c, k);
        const saved = JSON.parse(readFileSync(path.join(SAVED, c, `${id}.json`), "utf8")).output;
        assert.deepEqual(JSON.parse(JSON.stringify(out)), saved, `${id} ${c}`);
        assert.equal(JSON.stringify(runEngine(loadCase(id, c), c, { ...k, db: null })), JSON.stringify(out), `${id} ${c} without db`);
        assert.ok(!("suggested_considerations" in out) && out.signals.every((s) => !("confidence_adjustment" in s)), `${id} ${c}`);
      }
    }
  });

  test("C never removes, hides or downgrades a safety flag or a rule's signal", () => {
    for (const rec of stressed()) {
      const b = runEngine({ ...rec }, "B", k), c = runEngine({ ...rec }, "C", k);
      const flags = (o: typeof b) => o.safety_flags.map((f) => [f.rule_id, f.message, f.specialty, f.rationale]);
      assert.deepEqual(flags(c), flags(b), rec.record_id);
      assert.deepEqual(c.not_assessed, b.not_assessed, rec.record_id);
      assert.deepEqual(c.signals.map((s) => s.rule_id).sort(), b.signals.map((s) => s.rule_id).sort(), rec.record_id);
      for (const s of c.signals) {
        assert.equal(s.confidence_adjustment?.before, b.signals.find((x) => x.rule_id === s.rule_id)!.confidence, `${rec.record_id} ${s.rule_id}`);
      }
      // Suggestions only add, in a domain no rule raised.
      for (const p of c.suggested_considerations ?? []) assert.ok(!c.signals.some((s) => s.domain === p.domain), rec.record_id);
    }
  });

  test("C is deterministic: the same record gives the same output", () => {
    for (const rec of [...DEV_CASES.map((id) => loadCase(id, "C")), suggestionCase()]) {
      assert.equal(JSON.stringify(runEngine(rec, "C", k)), JSON.stringify(runEngine(rec, "C", loadKnowledge())), rec.record_id);
    }
  });

  test("every suggested consideration cites a verified, active row whose lab threshold her record really meets", () => {
    const rec = suggestionCase();
    const out = runEngine(rec, "C", k);
    assert.deepEqual(out.suggested_considerations?.map((p) => [p.domain, p.evidence_id, p.threshold_id, p.her_value]), [["iron", "EV-IRON-11", "TH-002", "Ferritin 40 ng/mL"]]);
    const codes = parseCsv(readFileSync(path.resolve(import.meta.dirname, "..", "src", "evaluation", "evidence_codes.csv"), "utf8"));
    let n = 0;
    for (const r of [...stressed(), rec]) {
      const o = runEngine(r, "C", k);
      for (const p of o.suggested_considerations ?? []) {
        n++;
        const row = k.db!.rows.get(p.evidence_id)!;
        assert.ok(row.active, p.evidence_id);
        assert.equal(verifyRetrievedCitations([{ evidence_id: p.evidence_id, cited_for: "suggested", domain: p.domain }], k.db!).verified.length, 1);
        const t = k.db!.thresholds.find((x) => x.threshold_id === p.threshold_id && x.evidence_id === p.evidence_id)!;
        assert.equal(meetsThreshold(t, r)?.her_value, p.her_value);
        assert.equal(LAB_DOMAIN[t.biomarker], p.domain);
        assert.equal(p.confidence, "low");
        assert.equal(p.label, SUGGESTED_LABEL);
        assert.ok(codes.some((c) => c.evidence_id === p.evidence_id && c.threshold_id === p.threshold_id), "mapped in evidence_codes.csv");
      }
      assert.deepEqual(checkFabrication(o, r, k.evidence, k.summaries, k.db), [], r.record_id);
    }
    assert.ok(n > 0);
  });

  test("patient-facing text uses only patient-safe suggestions", () => {
    const rec = suggestionCase();
    const out = runEngine(rec, "C", k);
    assert.match(out.narrative, /Also suggested by evidence \(low confidence\): iron status may be worth discussing/);
    const row = k.db!.rows.get("EV-IRON-11")!;
    const db = { ...k.db!, rows: new Map(k.db!.rows).set("EV-IRON-11", { ...row, output_scope: "clinician_only", clinician_only: true }) };
    const hidden = runEngine(rec, "C", { ...k, db });
    assert.equal(hidden.suggested_considerations?.[0]?.patient_safe, false);
    assert.doesNotMatch(hidden.narrative, /suggested by evidence/);
  });

  test("the fabrication check catches an unmet threshold, an edited row, a stray suggestion and a confidence step that doesn't follow", () => {
    const rec = suggestionCase();
    const out = runEngine(rec, "C", k);
    const edit = (f: (o: typeof out) => void) => { const o = structuredClone(out); f(o); return checkFabrication(o, rec, k.evidence, k.summaries, k.db); };
    assert.match(edit((o) => { o.suggested_considerations![0].her_value = "Ferritin 12 ng/mL"; })[0].detail, /not met by her record/);
    assert.match(edit((o) => { o.suggested_considerations![0].claim += " (edited)"; })[0].detail, /differs from the evidence database/);
    assert.match(edit((o) => { o.suggested_considerations![0].domain = "thyroid"; })[0].detail, /not in domain thyroid/);
    assert.match(edit((o) => { o.suggested_considerations![0].confidence = "high" as "low"; })[0].detail, /low-confidence suggestion/);
    assert.ok(checkFabrication(out, rec, k.evidence, k.summaries, null).some((f) => /no evidence database/.test(f.detail)));
    assert.match(edit((o) => { o.signals[0].confidence = "high"; o.signals[0].confidence_adjustment!.before = "low"; })[0].detail, /does not follow/);
    // A database row that didn't match her record can't count toward a signal's confidence.
    const san1 = loadCase("SAN-001", "C"), o1 = runEngine(san1, "C", k);
    const s0 = o1.signals.find((s) => s.confidence_adjustment!.evidence.some((e) => e.source !== "evidence.csv"))!;
    const unmatched = o1.retrieved_evidence.find((e) => !e.threshold_matches.length && !e.matched_concepts.some((c) => /^(SYM|HAIR|HX|STAGE|DUR)_/.test(c)));
    if (unmatched) {
      const o = structuredClone(o1);
      o.signals.find((s) => s.rule_id === s0.rule_id)!.confidence_adjustment!.evidence.push({ evidence_id: unmatched.evidence_id, source: "Evidence DB v0.1.1", strength: "strong" });
      assert.ok(checkFabrication(o, san1, k.evidence, k.summaries, k.db).some((f) => /matched her record/.test(f.detail)));
    }
  });

  test("only database rows that matched her record (a lab threshold she meets or a shared specific concept) move confidence", () => {
    for (const id of DEV_CASES) {
      const o = runEngine(loadCase(id, "C"), "C", k);
      for (const s of o.signals) {
        for (const e of s.confidence_adjustment!.evidence.filter((x) => x.source !== "evidence.csv")) {
          const r = o.retrieved_evidence.find((x) => x.evidence_id === e.evidence_id)!;
          assert.ok(r.threshold_matches.some((m) => m.kind === "lab") || r.matched_concepts.some((c) => /^(SYM|HAIR|HX|STAGE|DUR)_/.test(c)), `${id} ${s.rule_id} ${e.evidence_id}`);
        }
      }
    }
  });

  test("confidence steps: any strong row raises one step, only weak rows lower one, otherwise kept", () => {
    const strong = { evidence_id: "X", source: "evidence.csv" as const, strength: "strong" as const };
    const weak = { ...strong, strength: "weak" as const };
    const neutral = { ...strong, strength: "neutral" as const };
    assert.equal(confidenceStep("moderate", [weak, strong]).after, "high");
    assert.equal(confidenceStep("high", [strong]).adjustment, "kept");
    assert.equal(confidenceStep("moderate", [weak, weak]).after, "low");
    assert.equal(confidenceStep("low", [weak]).adjustment, "kept");
    assert.equal(confidenceStep("moderate", [weak, neutral]).adjustment, "kept");
    assert.equal(confidenceStep("moderate", []).reason, "no supporting evidence cited");
    const e = (strength: string, read_status: string) => csvStrength({ evidence_id: "", domain: "", citation: "", identifier: "", claim_supported: "", population: "", notes: "", strength, read_status });
    assert.equal(e("guideline", "full_text"), "strong");
    assert.equal(e("review", "full_text"), "strong");
    assert.equal(e("review", "abstract_only"), "weak");
    assert.equal(e("cohort (retrospective, single centre)", "full_text"), "weak");
    assert.equal(dbStrength({ study_design: "systematic_review_MA", access_level: "full_text" }), "strong");
    assert.equal(dbStrength({ study_design: "cross_sectional", access_level: "full_text" }), "weak");
    assert.equal(dbStrength({ study_design: "RCT", access_level: "full_text" }), "neutral");
  });

  test("evidence_codes.csv agrees with the engine's lab domains", () => {
    const codes = parseCsv(readFileSync(path.resolve(import.meta.dirname, "..", "src", "evaluation", "evidence_codes.csv"), "utf8"));
    const CODE = { iron: "IRON_STATUS", thyroid: "THYROID_FUNCTION", midlife: "MIDLIFE_TRANSITION" };
    for (const c of codes) assert.equal(c.consideration_code, CODE[LAB_DOMAIN[c.biomarker]], `${c.evidence_id} ${c.threshold_id}`);
  });
});
