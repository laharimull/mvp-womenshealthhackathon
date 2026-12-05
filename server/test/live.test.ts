// Live cross-check against the Claude API (costs a few cents: 2 requests).
// Run: npm run test:live   (needs ANTHROPIC_API_KEY in server/.env, or an `ant auth login` profile)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

import { claudeProposer, crossCheck } from "../src/crosscheck.ts";
import { DATA_LAYER } from "../src/data.ts";
import { assertValidSuggestions, catalog } from "./helpers.ts";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8").trim();
const SAN005 = JSON.parse(readFileSync(path.join(DATA_LAYER, "intake/examples/SAN-005_answers.json"), "utf8"));

describe("live Claude cross-check", { timeout: 180_000 }, () => {
  const propose = claudeProposer();

  test("SAN-005 example: valid suggestions, including dry skin", async () => {
    const input = { transcript: fixture("SAN-005_transcript.txt"), answers: SAN005.answers };
    const result = await crossCheck(input, catalog, propose);
    console.log(JSON.stringify(result, null, 2));
    assert.ok(!result.refused);
    assertValidSuggestions(result, input);
    assert.ok(result.suggestions.some((s) => s.concept_id === "SYM_DRY_SKIN"));
  });

  test("red-flag transcript: fainting is suggested first", async () => {
    const input = { transcript: fixture("red_flag_transcript.txt"), answers: {} };
    const result = await crossCheck(input, catalog, propose);
    console.log(JSON.stringify(result, null, 2));
    assertValidSuggestions(result, input);
    assert.equal(result.suggestions[0]?.concept_id, "SYM_FAINTING");
    assert.equal(result.suggestions[0]?.is_red_flag, true);
  });
});
