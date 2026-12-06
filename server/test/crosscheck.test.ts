// Cross-check tests with a fake model (no API calls). Run: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import { crossCheck, parseInput, type Proposer, type RawSuggestion, validate } from "../src/crosscheck.ts";
import { DATA_LAYER, parseCsv, selectedConcepts } from "../src/data.ts";
import { createApp } from "../src/index.ts";
import { assertValidSuggestions, catalog } from "./helpers.ts";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8").trim();
const SAN005 = JSON.parse(readFileSync(path.join(DATA_LAYER, "intake/examples/SAN-005_answers.json"), "utf8"));
const transcript = fixture("SAN-005_transcript.txt");
const input = { transcript, answers: SAN005.answers };

const fake = (suggestions: RawSuggestion[]): Proposer => async () => ({ suggestions, refused: false });

describe("data", () => {
  test("CSV parser handles quotes", () => {
    assert.deepEqual(parseCsv('a,b\n"x, y","say ""hi"""\n'), [{ a: "x, y", b: 'say "hi"' }]);
  });

  test("SAN-005 answers select the same concepts as answers_to_record.py (minus derived duration)", () => {
    assert.deepEqual([...selectedConcepts(SAN005.answers, catalog.questionnaire)].sort(), [
      "CARE_UNIT_AMBIGUOUS", "HAIR_DIFFUSE_SHED", "HX_NO_MEDICATION", "REF_NONE", "REPRO_FEMALE_HORMONES",
      "REPRO_HYSTERECTOMY", "REPRO_PERIOD_12MO", "STAGE_IRREGULAR", "SYM_COLD_INTOL", "SYM_FATIGUE",
    ]);
  });

  test("labs, reproductive answers and duration are never suggestable", () => {
    for (const id of catalog.suggestable.keys()) assert.doesNotMatch(id, /^(LAB_|REPRO_|DUR_)/);
    for (const id of catalog.concepts.keys()) {
      if (catalog.concepts.get(id)!.red_flag) assert.ok(catalog.suggestable.has(id), `red flag ${id} can be suggested`);
    }
  });
});

describe("validate", () => {
  test("keeps valid suggestions and drops the rest with a reason", () => {
    const result = validate([
      { concept_id: "SYM_DRY_SKIN", supporting_words: "skin has been really dry", confirm_question: "You said your skin is dry. Should we add dry skin?" },
      { concept_id: "SYM_FATIGUE", supporting_words: "tired all the time", confirm_question: "Add fatigue?" },
      { concept_id: "LAB_FERRITIN", supporting_words: "shedding", confirm_question: "Add ferritin?" },
      { concept_id: "SYM_ACNE", supporting_words: "breaking out with acne", confirm_question: "Add acne?" },
      { concept_id: "NOT_A_CONCEPT", supporting_words: "cold", confirm_question: "?" },
      { concept_id: "SYM_DRY_SKIN", supporting_words: "really dry", confirm_question: "Again?" },
    ], input, catalog);
    assert.deepEqual(result.suggestions.map((s) => s.concept_id), ["SYM_DRY_SKIN"]);
    assert.deepEqual(result.dropped, [
      { concept_id: "SYM_FATIGUE", reason: "already in her answers" },
      { concept_id: "LAB_FERRITIN", reason: "not something the transcript can add" },
      { concept_id: "SYM_ACNE", reason: "supporting words not in transcript" },
      { concept_id: "NOT_A_CONCEPT", reason: "unknown concept" },
      { concept_id: "SYM_DRY_SKIN", reason: "duplicate" },
    ]);
    assertValidSuggestions(result, input);
  });

  test("red flags come first and are asked in the questionnaire's own wording", () => {
    const t = { transcript: fixture("red_flag_transcript.txt"), answers: {} };
    const result = validate([
      { concept_id: "SYM_FATIGUE", supporting_words: "I've been so tired", confirm_question: "Should we add fatigue?" },
      { concept_id: "SYM_FAINTING", supporting_words: "nearly fainted on the stairs", confirm_question: "Did you faint?" },
    ], t, catalog);
    assert.deepEqual(result.suggestions.map((s) => s.concept_id), ["SYM_FAINTING", "SYM_FATIGUE"]);
    assert.equal(result.suggestions[0].confirm_question, "Have you fainted or nearly fainted recently?");
    assert.deepEqual(result.suggestions[0].apply, { question_id: "rf_sym_fainting", answer_type: "yes_no", label: "Yes" });
    assertValidSuggestions(result, t);
  });

  test("diagnostic or advice wording is replaced with a neutral question", () => {
    for (const bad of ["This is likely a thyroid disorder. Add it?", "You should take iron. Add dry skin?",
                       "Dry skin for 3 months?", "Add dry skin"]) {
      const result = validate([{ concept_id: "SYM_DRY_SKIN", supporting_words: "really dry", confirm_question: bad }], input, catalog);
      assert.equal(result.suggestions[0].confirm_question, 'You said "really dry". Should we add "Dry skin" to your answers?');
    }
  });

  test("picks the option she named when several record the same concept", () => {
    const t = { transcript: "I went vegetarian last year", answers: {} };
    const result = validate([{ concept_id: "DIET_PLANT_BASED", supporting_words: "went vegetarian", confirm_question: "Add a vegetarian diet?" }], t, catalog);
    assert.deepEqual(result.suggestions[0].apply, { question_id: "diet", answer_type: "multi_choice", label: "Vegetarian" });
  });
});

describe("POST /cross-check", () => {
  let base = "";
  const claude = fake([
    { concept_id: "SYM_DRY_SKIN", supporting_words: "skin has been really dry", confirm_question: "You mentioned dry skin. Should we add it?" },
    { concept_id: "HX_NO_SUPPLEMENTS", supporting_words: "not taking any supplements", confirm_question: "You said you don't take supplements. Should we add that?" },
  ]);
  const server = createApp(catalog, { claude: () => claude, keyword: fake([]) }, () => "claude");
  before(async () => {
    await new Promise<void>((resolve) => server.listen(0, resolve));
    base = `http://localhost:${(server.address() as AddressInfo).port}`;
  });
  after(() => server.close());

  const post = (body: unknown) => fetch(`${base}/cross-check`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });

  test("returns valid suggestions for the SAN-005 example", async () => {
    const res = await post(input);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("access-control-allow-origin"), "*");
    const result = await res.json();
    assert.equal(result.mode, "claude");
    assert.deepEqual(result.suggestions.map((s: { concept_id: string }) => s.concept_id), ["SYM_DRY_SKIN", "HX_NO_SUPPLEMENTS"]);
    assertValidSuggestions(result, input);
  });

  test("rejects bad input", async () => {
    assert.equal((await post({ answers: {} })).status, 400);
    assert.equal((await post({ transcript: "x".repeat(4001) })).status, 400);
    assert.equal((await post({ transcript: "hi", answers: [] })).status, 400);
    const res = await fetch(`${base}/cross-check`, { method: "POST", body: "not json" });
    assert.equal(res.status, 400);
    assert.equal((await fetch(`${base}/nope`)).status, 404);
    assert.equal((await fetch(`${base}/health`)).status, 200);
  });

  test("parseInput defaults answers to an empty object", () => {
    assert.deepEqual(parseInput({ transcript: "hello" }), { transcript: "hello", answers: {} });
  });
});

