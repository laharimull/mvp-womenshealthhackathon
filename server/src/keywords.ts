// Keyword fallback for the cross-check, used when there is no Claude API key (or CROSSCHECK_MODE=keyword).
// Matches the text against match_terms in concepts.csv plus data_layer/concepts/synonyms.csv. It proposes;
// the same validate() step as the Claude version decides what reaches her.
import { readFileSync } from "node:fs";
import path from "node:path";

import type { Proposer, RawSuggestion } from "./crosscheck.ts";
import { type Catalog, DATA_LAYER, parseCsv } from "./data.ts";

export interface Term {
  term: string;
  concept_id: string;
}

// A match is skipped when one of these comes within the 3 words before it ("not tired", "never fainted").
const NEGATIONS = new Set(["not", "no", "never", "don't", "dont", "didn't", "didnt", "haven't", "havent", "without", "isn't", "isnt", "wasn't", "wasnt"]);

export function loadTerms(catalog: Catalog, dataLayer = DATA_LAYER): Term[] {
  const terms: Term[] = [];
  for (const id of catalog.suggestable.keys()) {
    for (const t of catalog.concepts.get(id)!.match_terms) terms.push({ term: t, concept_id: id });
  }
  for (const row of parseCsv(readFileSync(path.join(dataLayer, "concepts", "synonyms.csv"), "utf8"))) {
    if (catalog.suggestable.has(row.concept_id)) terms.push({ term: row.term, concept_id: row.concept_id });
  }
  // Longer terms first, so "nearly fainted" wins over "fainted" as the supporting words.
  return terms.sort((a, b) => b.term.length - a.term.length);
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Regex for a term: whole words, any punctuation or spacing between them, straight or curly apostrophes. */
function termRegex(term: string): RegExp {
  const words = term.toLowerCase().split(/[^a-z0-9']+/).filter(Boolean).map((w) => escape(w).replace(/'/g, "['’]"));
  return new RegExp(`(?<![a-z0-9])${words.join("[^a-z0-9']+")}(?![a-z0-9])`, "gi");
}

function negated(text: string, index: number): boolean {
  const before = text.slice(0, index).toLowerCase().replace(/’/g, "'").split(/[^a-z']+/).filter(Boolean).slice(-3);
  return before.some((w) => NEGATIONS.has(w));
}

/** First non-negated match per concept, in order of where it appears in the text. */
export function keywordMatches(text: string, terms: Term[]): RawSuggestion[] {
  const found = new Map<string, { at: number; words: string }>();
  for (const { term, concept_id } of terms) {
    for (const m of text.matchAll(termRegex(term))) {
      if (negated(text, m.index)) continue;
      const prev = found.get(concept_id);
      if (!prev || m.index < prev.at) found.set(concept_id, { at: m.index, words: m[0] });
      break;
    }
  }
  return [...found.entries()]
    .sort((a, b) => a[1].at - b[1].at)
    .map(([concept_id, { words }]) => ({
      concept_id,
      supporting_words: words,
      // A neutral question; validate() swaps in the red-flag wording for red flags.
      confirm_question: "",
    }));
}

export function keywordProposer(catalog: Catalog): Proposer {
  const terms = loadTerms(catalog);
  return async (_system, _user, input) => ({ suggestions: keywordMatches(input.transcript, terms), refused: false });
}
