// Shared checks for the mocked and live cross-check tests.
import assert from "node:assert/strict";

import type { CrossCheckResult } from "../src/crosscheck.ts";
import { loadCatalog, selectedConcepts } from "../src/data.ts";

export const catalog = loadCatalog();

/** Every suggestion the endpoint returns must satisfy these rules. */
export function assertValidSuggestions(result: CrossCheckResult, t: { transcript: string; answers: object }) {
  const already = selectedConcepts(t.answers as Record<string, unknown>, catalog.questionnaire);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
  let seenNonFlag = false;
  for (const s of result.suggestions) {
    assert.deepEqual(Object.keys(s).sort(),
      ["apply", "concept_id", "concept_name", "confirm_question", "is_red_flag", "source", "supporting_words"]);
    const c = catalog.concepts.get(s.concept_id);
    assert.ok(c, `${s.concept_id} exists in concepts.csv`);
    assert.ok(catalog.suggestable.has(s.concept_id), `${s.concept_id} has a questionnaire answer`);
    assert.ok(!already.has(s.concept_id), `${s.concept_id} was not already answered`);
    assert.ok(norm(t.transcript).includes(norm(s.supporting_words)), `"${s.supporting_words}" is in the transcript`);
    assert.equal(s.is_red_flag, c!.red_flag);
    assert.equal(s.source, result.mode);
    assert.ok(s.confirm_question.endsWith("?"));
    assert.doesNotMatch(s.confirm_question, /\d/);
    const q = catalog.questionnaire.questions.find((x) => x.question_id === s.apply.question_id);
    assert.ok(q?.options.some((o) => o.label === s.apply.label && o.concept_id === s.concept_id), "apply points at a real option");
    if (s.is_red_flag) assert.ok(!seenNonFlag, "red flags come first");
    else seenNonFlag = true;
  }
  assert.equal(new Set(result.suggestions.map((s) => s.concept_id)).size, result.suggestions.length);
}

