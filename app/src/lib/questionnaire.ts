// The survey is rendered entirely from data_layer/intake/questionnaire.json (copied to assets/data).
// Nothing here knows about individual questions.
import raw from '@/assets/data/questionnaire.json';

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
  units?: string[];
  show_if?: { question_id: string; equals: string };
  note?: string;
}

export interface Section {
  section: string;
  title: string;
  status?: string;
  note?: string;
}

export interface Questionnaire {
  title: string;
  version: string;
  sections: Section[];
  questions: Question[];
}

export type Duration = { value: number; unit: string };
export type Answer = string | string[] | number | Duration;
export type Answers = Record<string, Answer>;

export const questionnaire = raw as unknown as Questionnaire;

export const RED_FLAG_SECTION = 'red_flags';

export function questionsIn(section: string, q: Questionnaire = questionnaire): Question[] {
  return q.questions.filter((x) => x.section === section);
}

/** A question is shown unless its show_if condition is unmet. */
export function isShown(question: Question, answers: Answers): boolean {
  const cond = question.show_if;
  return !cond || answers[cond.question_id] === cond.equals;
}

/** Number questions with options list derived buckets (e.g. duration); the answer is still a number. */
export function hasUnits(question: Question): boolean {
  return question.answer_type === 'number' && !!question.units?.length;
}

function isEmpty(a: Answer | undefined): boolean {
  if (a === undefined || a === null) return true;
  if (typeof a === 'string') return a.trim() === '';
  if (Array.isArray(a)) return a.length === 0;
  if (typeof a === 'number') return Number.isNaN(a);
  return Number.isNaN(a.value) || !a.unit;
}

/**
 * Answers in the format answers_to_record.py expects:
 * {"record_id": ..., "answers": {question_id: answer}}. Unanswered and hidden questions are left out
 * (the converter rejects answers to questions that show_if skips).
 */
export function buildAnswersDoc(recordId: string, answers: Answers, q: Questionnaire = questionnaire) {
  const out: Answers = {};
  for (const question of q.questions) {
    const a = answers[question.question_id];
    if (isEmpty(a) || !isShown(question, answers)) continue;
    out[question.question_id] = typeof a === 'string' ? a.trim() : a;
  }
  return { record_id: recordId, answers: out };
}

/** Sets an answer the way an accepted cross-check suggestion asks (multi_choice adds to the list). */
export function applyAnswer(
  answers: Answers,
  target: { question_id: string; answer_type: AnswerType; label: string },
): Answers {
  if (target.answer_type === 'multi_choice') {
    const current = Array.isArray(answers[target.question_id]) ? (answers[target.question_id] as string[]) : [];
    return current.includes(target.label)
      ? answers
      : { ...answers, [target.question_id]: [...current, target.label] };
  }
  return { ...answers, [target.question_id]: target.label };
}
