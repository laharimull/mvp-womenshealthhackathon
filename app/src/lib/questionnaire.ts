// The survey is rendered entirely from data_layer/intake/questionnaire.json (copied to assets/data).
// Nothing here knows about individual questions.
import raw from '@/assets/data/questionnaire.json';
import type { LabHistoryEntry } from '@/lib/fhir';

export type AnswerType = 'single_choice' | 'multi_choice' | 'yes_no' | 'number' | 'free_text';

export interface Option {
  label: string;
  concept_id: string;
  record_text: string;
}

export interface Question {
  question_id: string;
  section: string;
  text: string;
  answer_type: AnswerType;
  options: Option[];
  required: boolean;
  allow_other?: boolean;
  none_option?: string;
  severity?: string[];
  rank_top?: number;
  units?: string[];
  /** "equals": shown only for that answer. "not_equals": hidden once she gives that answer. */
  show_if?: { question_id: string; equals?: string; not_equals?: string };
  /** The answer recorded when the question is hidden (e.g. "I have periods" means a period in the past year). */
  when_hidden?: string;
  note?: string;
}

export interface FollowUp {
  follow_up_id: string;
  section: string;
  trigger: { question_id: string; any_of: string[] };
  text: string;
  answer_type: 'yes_no' | 'number' | 'free_text';
  units?: string[];
}

export interface Lab {
  test: string;
  label: string;
  units: string[];
  concept_id: string | null;
}

export interface Section {
  section: string;
  title: string;
  status?: string;
  note?: string;
  in_ring?: boolean;
}

export interface Questionnaire {
  title: string;
  version: string;
  sections: Section[];
  questions: Question[];
  follow_ups: FollowUp[];
  labs: Lab[];
}

export type Duration = { value: number; unit: string };
export type Answer = string | string[] | number | Duration;
export type Answers = Record<string, Answer>;

/**
 * A lab as typed in the form; null means "I don't have this result". source is set when the value came from
 * her health record and is dropped as soon as she edits it.
 */
export type LabEntry = { value: string; unit: string; date: string; source?: 'health_record' } | null;

/** Everything the survey collects, in app form. buildAnswersDoc turns it into the answers file. */
export interface IntakeState {
  answers: Answers;
  other: Record<string, string>;
  severity: Record<string, string>;
  rank: string[];
  followUps: Record<string, Answer>;
  labs: Record<string, LabEntry>;
  /** Names of lab report files saved on "My lab results" (kept on the device, never read). */
  labFiles: string[];
  /** Earlier results imported from her health record (the latest of each is also in labs). */
  labHistory: LabHistoryEntry[];
}

export const emptyState = (): IntakeState => ({
  answers: {}, other: {}, severity: {}, rank: [], followUps: {}, labs: {}, labFiles: [], labHistory: [],
});

export const questionnaire = raw as unknown as Questionnaire;

export const OTHER = 'Other';
export const NOT_SURE = 'Not sure';
export const RED_FLAG_SECTION = 'red_flags';
export const LABS_SECTION = 'labs';

export function questionsIn(section: string, q: Questionnaire = questionnaire): Question[] {
  return q.questions.filter((x) => x.section === section);
}

export function questionById(id: string, q: Questionnaire = questionnaire): Question | undefined {
  return q.questions.find((x) => x.question_id === id);
}

function conditionMet(question: Question, eff: Answers): boolean {
  const cond = question.show_if;
  if (!cond) return true;
  const a = eff[cond.question_id];
  return cond.equals !== undefined ? a === cond.equals : a !== cond.not_equals;
}

/**
 * Her answers as the questionnaire reads them, in question order (as answers_to_record.py does): answers to
 * hidden questions are left out, and a hidden question with when_hidden gets that answer.
 */
export function effectiveAnswers(answers: Answers, q: Questionnaire = questionnaire): Answers {
  const eff: Answers = {};
  for (const question of q.questions) {
    const id = question.question_id;
    if (conditionMet(question, eff)) {
      if (answers[id] !== undefined) eff[id] = answers[id];
    } else if (question.when_hidden !== undefined) {
      eff[id] = question.when_hidden;
    }
  }
  return eff;
}

/**
 * Answers the current questionnaire still asks for: drops questions that no longer exist or are now hidden.
 * Check-ins saved by an older version of the app can then still be analysed.
 */
export function currentAnswers(answers: Answers, q: Questionnaire = questionnaire): Answers {
  return Object.fromEntries(q.questions
    .filter((x) => answers[x.question_id] !== undefined && isShown(x, answers, q))
    .map((x) => [x.question_id, answers[x.question_id]]));
}

/** A question is shown unless its show_if condition is unmet (a condition on a hidden question is unmet). */
export function isShown(question: Question, answers: Answers, q: Questionnaire = questionnaire): boolean {
  return conditionMet(question, effectiveAnswers(answers, q));
}

export function hasUnits(question: Question): boolean {
  return question.answer_type === 'number' && !!question.units?.length;
}

/** Labels picked for a choice question (one for single_choice). */
export function picked(answers: Answers, id: string): string[] {
  const a = answers[id];
  return Array.isArray(a) ? a : typeof a === 'string' ? [a] : [];
}

export function triggeredFollowUps(question: Question, answers: Answers, q: Questionnaire = questionnaire): FollowUp[] {
  const chosen = picked(answers, question.question_id);
  return q.follow_ups.filter(
    (f) => f.trigger.question_id === question.question_id && f.trigger.any_of.some((l) => chosen.includes(l)),
  );
}

/** Symptoms that can get a severity and a rank: selected, excluding the "none" answer. */
export function rankableSymptoms(state: IntakeState, q: Questionnaire = questionnaire): string[] {
  const symptoms = q.questions.find((x) => x.severity);
  if (!symptoms) return [];
  return picked(state.answers, symptoms.question_id).filter((l) => l !== symptoms.none_option);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(text: string): boolean {
  if (!DATE.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(text);
}

export function toNumber(text: string): number | undefined {
  const cleaned = text.replace(',', '.').trim();
  if (cleaned === '') return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

/** A typed-in lab is complete when it has a number and a unit, and the date (if any) is valid. */
export function labComplete(entry: LabEntry | undefined): boolean {
  if (entry === null) return true;
  if (!entry) return false;
  return toNumber(entry.value) !== undefined && !!entry.unit && (entry.date === '' || isValidDate(entry.date));
}

function isAnswered(question: Question, state: IntakeState): boolean {
  const a = state.answers[question.question_id];
  if (a === undefined || a === null) return false;
  if (typeof a === 'string') {
    if (a.trim() === '') return false;
    return a !== OTHER || !!state.other[question.question_id]?.trim();
  }
  if (Array.isArray(a)) {
    if (a.length === 0) return false;
    return !a.includes(OTHER) || !!state.other[question.question_id]?.trim();
  }
  if (typeof a === 'number') return Number.isFinite(a);
  return Number.isFinite(a.value) && !!a.unit;
}

/** A section is complete when every shown required question is answered (labs: every test filled in or declined). */
export function sectionComplete(section: string, state: IntakeState, q: Questionnaire = questionnaire): boolean {
  if (section === LABS_SECTION) return q.labs.every((lab) => labComplete(state.labs[lab.test]));
  return questionsIn(section, q)
    .filter((x) => x.required && isShown(x, state.answers, q))
    .every((x) => isAnswered(x, state));
}

export interface Segment {
  section: string;
  title: string;
  complete: boolean;
}

/** One ring segment per section in the ring (all but "About you"). */
export function ringSegments(state: IntakeState, q: Questionnaire = questionnaire): Segment[] {
  return q.sections
    .filter((s) => s.in_ring !== false)
    .map((s) => ({ section: s.section, title: s.title, complete: sectionComplete(s.section, state, q) }));
}

export function ringProgress(state: IntakeState, q: Questionnaire = questionnaire): number {
  const segments = ringSegments(state, q);
  return segments.filter((s) => s.complete).length / segments.length;
}

/** Finish needs every red-flag question answered; other sections can be skipped. */
export function canFinish(state: IntakeState, q: Questionnaire = questionnaire): boolean {
  return sectionComplete(RED_FLAG_SECTION, state, q);
}

function isEmpty(a: Answer | undefined): boolean {
  if (a === undefined || a === null) return true;
  if (typeof a === 'string') return a.trim() === '';
  if (Array.isArray(a)) return a.length === 0;
  if (typeof a === 'number') return Number.isNaN(a);
  return Number.isNaN(a.value) || !a.unit;
}

export interface AnswersDoc {
  record_id: string;
  answers: Answers;
  other?: Record<string, string>;
  severity?: Record<string, string>;
  rank?: string[];
  follow_ups?: Record<string, Answer>;
  labs?: Record<string, { value: number; unit: string; date: string | null; source?: 'health_record' } | null>;
  lab_history?: LabHistoryEntry[];
  lab_files?: string[];
}

/**
 * The answers file in the format answers_to_record.py expects. Unanswered and hidden questions,
 * "Other" text without "Other" chosen, untriggered follow-ups and half-filled labs are left out.
 */
export function buildAnswersDoc(recordId: string, state: IntakeState, q: Questionnaire = questionnaire): AnswersDoc {
  const answers: Answers = {};
  const other: Record<string, string> = {};
  const followUps: Record<string, Answer> = {};
  for (const question of q.questions) {
    const a = state.answers[question.question_id];
    if (isEmpty(a) || !isShown(question, state.answers, q)) continue;
    answers[question.question_id] = typeof a === 'string' ? a.trim() : a;
    if (picked(state.answers, question.question_id).includes(OTHER)) {
      const text = state.other[question.question_id]?.trim();
      if (text) other[question.question_id] = text;
      else {
        // "Other" without text is not an answer yet.
        const rest = picked(state.answers, question.question_id).filter((l) => l !== OTHER);
        if (question.answer_type === 'multi_choice' && rest.length) answers[question.question_id] = rest;
        else delete answers[question.question_id];
      }
    }
    for (const f of triggeredFollowUps(question, state.answers, q)) {
      const fa = state.followUps[f.follow_up_id];
      if (!isEmpty(fa)) followUps[f.follow_up_id] = typeof fa === 'string' ? fa.trim() : fa;
    }
  }
  const symptoms = rankableSymptoms({ ...state, answers }, q);
  const severity = Object.fromEntries(Object.entries(state.severity).filter(([l]) => symptoms.includes(l)));
  const rank = state.rank.filter((l) => symptoms.includes(l));

  const labs: NonNullable<AnswersDoc['labs']> = {};
  for (const lab of q.labs) {
    const e = state.labs[lab.test];
    if (e === null) labs[lab.test] = null;
    else if (e && labComplete(e)) {
      labs[lab.test] = { value: toNumber(e.value)!, unit: e.unit, date: e.date || null, ...(e.source ? { source: e.source } : {}) };
    }
  }
  // Earlier results, except for a test she then marked "I don't have this result".
  const history = (state.labHistory ?? []).filter((h) => state.labs[h.test] !== null);

  const doc: AnswersDoc = { record_id: recordId, answers };
  if (Object.keys(other).length) doc.other = other;
  if (Object.keys(severity).length) doc.severity = severity;
  if (rank.length) doc.rank = rank;
  if (Object.keys(followUps).length) doc.follow_ups = followUps;
  if (Object.keys(labs).length) doc.labs = labs;
  if (history.length) doc.lab_history = history;
  if (state.labFiles.length) doc.lab_files = state.labFiles;
  return doc;
}

/** Text the cross-check reads: her own words plus every "Other" answer she typed. */
export function crossCheckText(transcript: string, state: IntakeState): string {
  const others = Object.entries(state.other)
    .filter(([id, text]) => text.trim() && picked(state.answers, id).includes(OTHER))
    .map(([, text]) => text.trim());
  return [transcript.trim(), ...others].filter(Boolean).join('\n');
}

/** Sets an answer the way an accepted cross-check suggestion asks (multi_choice adds to the list). */
export function applyAnswer(
  answers: Answers,
  target: { question_id: string; answer_type: AnswerType; label: string },
  q: Questionnaire = questionnaire,
): Answers {
  if (target.answer_type === 'multi_choice') {
    const none = questionById(target.question_id, q)?.none_option;
    const current = picked(answers, target.question_id).filter((l) => l !== none);
    return current.includes(target.label)
      ? { ...answers, [target.question_id]: current }
      : { ...answers, [target.question_id]: [...current, target.label] };
  }
  return { ...answers, [target.question_id]: target.label };
}
