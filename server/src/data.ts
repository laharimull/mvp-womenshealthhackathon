// Loads the concept dictionary and the intake questionnaire straight from data_layer/,
// so the server never trusts a copy sent by the app.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_LAYER = path.resolve(here, "../../data_layer");

export interface Concept {
  concept_id: string;
  name: string;
  type: string;
  match_terms: string[];
  red_flag: boolean;
}

export interface Option {
  label: string;
  concept_id: string;
  record_text: string;
  maps_to?: string;
}

export interface Question {
  question_id: string;
  section: string;
  text: string;
  answer_type: "single_choice" | "multi_choice" | "yes_no" | "number" | "free_text";
  options: Option[];
  maps_to: string;
  concept_id?: string;
  show_if?: { question_id: string; equals?: string; not_equals?: string };
  when_hidden?: string;
  units?: string[];
}

export interface Questionnaire {
  questions: Question[];
}

/** Where an accepted suggestion goes: answer `label` to question `question_id`. */
export interface AnswerTarget {
  question_id: string;
  answer_type: Question["answer_type"];
  label: string;
}

export interface Catalog {
  concepts: Map<string, Concept>;
  questionnaire: Questionnaire;
  /** Concepts the cross-check may suggest, with every questionnaire answer that records them. */
  suggestable: Map<string, AnswerTarget[]>;
}

/** Concept types a spoken transcript can add. Labs, reproductive answers and duration are left to the survey. */
export const SUGGESTABLE_TYPES = new Set(["hair_pattern", "symptom", "history", "care", "life_stage"]);

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.length > 1 || r[0] !== "");
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

export function loadCatalog(dataLayer = DATA_LAYER): Catalog {
  const rows = parseCsv(readFileSync(path.join(dataLayer, "concepts", "concepts.csv"), "utf8"));
  const concepts = new Map<string, Concept>();
  for (const r of rows) {
    concepts.set(r.concept_id, {
      concept_id: r.concept_id,
      name: r.name,
      type: r.type,
      match_terms: r.match_terms ? r.match_terms.split("|") : [],
      red_flag: r.red_flag_candidate === "Yes",
    });
  }
  const questionnaire: Questionnaire = JSON.parse(
    readFileSync(path.join(dataLayer, "intake", "questionnaire.json"), "utf8"),
  );
  const suggestable = new Map<string, AnswerTarget[]>();
  for (const q of questionnaire.questions) {
    if (!["single_choice", "multi_choice", "yes_no"].includes(q.answer_type)) continue;
    for (const o of q.options) {
      const c = concepts.get(o.concept_id);
      if (!c || !SUGGESTABLE_TYPES.has(c.type)) continue;
      const targets = suggestable.get(c.concept_id) ?? [];
      targets.push({ question_id: q.question_id, answer_type: q.answer_type, label: o.label });
      suggestable.set(c.concept_id, targets);
    }
  }
  return { concepts, questionnaire, suggestable };
}

export type Answers = Record<string, unknown>;

/** Concept IDs already recorded by a set of answers (same rules as answers_to_record.py). */
export function selectedConcepts(answers: Answers, questionnaire: Questionnaire): Set<string> {
  const out = new Set<string>();
  for (const q of questionnaire.questions) {
    const a = answers[q.question_id];
    if (a === undefined || a === null || a === "") continue;
    const pick = (label: unknown) => {
      const o = q.options.find((x) => x.label === label);
      if (o) out.add(o.concept_id);
    };
    if (q.answer_type === "single_choice") pick(a);
    else if (q.answer_type === "multi_choice" && Array.isArray(a)) a.forEach(pick);
    else if (q.answer_type === "yes_no" && a === "Yes") pick("Yes");
    else if (q.answer_type === "number" && q.concept_id) out.add(q.concept_id);
  }
  return out;
}
