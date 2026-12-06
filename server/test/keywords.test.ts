// Keyword fallback and mode switch (no API calls). Run: npm test
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

import { crossCheck, type Proposer } from "../src/crosscheck.ts";
import { chooseMode, createApp } from "../src/index.ts";
import { keywordMatches, keywordProposer, loadTerms } from "../src/keywords.ts";
import { assertValidSuggestions, catalog } from "./helpers.ts";

const keyword = keywordProposer(catalog);
const terms = loadTerms(catalog);
const SPEC = "My hair has been shedding for four months, I'm always cold and tired, and I passed out last week";

describe("keyword fallback", () => {
  test("the example transcript suggests cold intolerance, fatigue and fainting, fainting first", async () => {
    const input = { transcript: SPEC, answers: {} };
    const result = await crossCheck(input, catalog, keyword, "keyword match");
    const ids = result.suggestions.map((s) => s.concept_id);
    for (const id of ["SYM_COLD_INTOL", "SYM_FATIGUE", "SYM_FAINTING"]) assert.ok(ids.includes(id), id);
    assert.equal(ids[0], "SYM_FAINTING");
    assert.equal(result.mode, "keyword match");
    assert.ok(result.suggestions.every((s) => s.source === "keyword match"));
    assert.equal(result.suggestions[0].confirm_question, "Have you fainted or nearly fainted recently?");
    assert.equal(result.suggestions[0].supporting_words, "passed out");
    const cold = result.suggestions.find((s) => s.concept_id === "SYM_COLD_INTOL")!;
    assert.equal(cold.confirm_question, 'You said "always cold". Should we add "Cold intolerance" to your answers?');
    assertValidSuggestions(result, input);
  });

  test("already-answered concepts are not suggested again", async () => {
    const input = { transcript: SPEC, answers: { symptoms: ["Fatigue"], hair_pattern: ["Diffuse shedding"] } };
    const result = await crossCheck(input, catalog, keyword, "keyword match");
    assert.deepEqual(result.suggestions.map((s) => s.concept_id), ["SYM_FAINTING", "SYM_COLD_INTOL"]);
  });

  test("negated mentions are skipped", () => {
    const ids = keywordMatches("I'm not tired and I have never fainted, but my scalp burns", terms).map((s) => s.concept_id);
    assert.deepEqual(ids, ["SYM_SCALP_ITCH_BURN"]);
  });

  test("whole words only, any case and punctuation, longest wording quoted", () => {
    assert.deepEqual(keywordMatches("Retired, colder weather", terms), []);
    const [s] = keywordMatches("Last week I NEARLY  fainted.", terms);
    assert.deepEqual([s.concept_id, s.supporting_words], ["SYM_FAINTING", "NEARLY  fainted"]);
    assert.equal(keywordMatches("I can’t sleep", terms)[0].concept_id, "SYM_SLEEP_DISRUPT");
  });

  test("labs and reproductive concepts are never matched", () => {
    const ids = keywordMatches("my ferritin and TSH were checked after my hysterectomy", terms).map((s) => s.concept_id);
    assert.ok(ids.every((id) => !/^(LAB_|REPRO_|DUR_)/.test(id)), ids.join());
  });
});

describe("mode switch", () => {
  test("key decides unless CROSSCHECK_MODE forces a mode", () => {
    assert.equal(chooseMode({}), "keyword match");
    assert.equal(chooseMode({ ANTHROPIC_API_KEY: "  " }), "keyword match");
    assert.equal(chooseMode({ ANTHROPIC_API_KEY: "sk-test" }), "claude");
    assert.equal(chooseMode({ ANTHROPIC_API_KEY: "sk-test", CROSSCHECK_MODE: "keyword" }), "keyword match");
    assert.equal(chooseMode({ CROSSCHECK_MODE: "Claude" }), "claude");
  });

  let base = "";
  let mode: "claude" | "keyword match" = "keyword match";
  const claudeCalled: string[] = [];
  const claude: Proposer = async (_s, _u, input) => {
    claudeCalled.push(input.transcript);
    return { suggestions: [], refused: false };
  };
  const server = createApp(catalog, { claude: () => claude, keyword }, () => mode);
  before(async () => {
    await new Promise<void>((resolve) => server.listen(0, resolve));
    base = `http://localhost:${(server.address() as AddressInfo).port}`;
  });
  after(() => server.close());

  test("endpoint uses keywords without a key and Claude once one is set", async () => {
    const post = () => fetch(`${base}/cross-check`, { method: "POST", body: JSON.stringify({ transcript: SPEC, answers: {} }) });
    let result = await (await post()).json();
    assert.equal(result.mode, "keyword match");
    assert.equal(result.suggestions[0].concept_id, "SYM_FAINTING");
    assert.equal(claudeCalled.length, 0);
    assert.equal((await (await fetch(`${base}/health`)).json()).mode, "keyword match");

    mode = "claude";
    result = await (await post()).json();
    assert.equal(result.mode, "claude");
    assert.deepEqual(claudeCalled, [SPEC]);
  });
});
