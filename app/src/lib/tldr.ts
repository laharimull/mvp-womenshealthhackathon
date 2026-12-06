// TL;DR for "My signal profile": a short plain-language summary of the engine's output, at the top of the screen.
// Fixed sentence templates, no LLM: every fact (safety messages, areas and their confidence, the engine's reasons,
// missing information, where to start, the number of questions) is copied from the engine output. It never says
// whether labs are "in range": a ferritin can be within the age-matched range and still below the
// iron-deficiency cut-off that raised a safety flag, so that is left to the cards below.
import { type EngineOutput, plain } from '@/lib/engine';

const STRENGTH: Record<string, number> = { high: 3, moderate: 2, low: 1 };

/** How each signal domain is named in a sentence. Domains not listed use their own name. */
const AREA: Record<string, string> = {
  iron: 'your iron',
  thyroid: 'your thyroid',
  autoimmune_thyroid: 'your thyroid',
  midlife: 'midlife changes',
  timing: 'a possible trigger for your shedding',
};

export const TLDR_CLOSING = 'This summary is to help you talk with a clinician; it is not a diagnosis.';

/** "Ferritin 14.5 ng/mL…" -> "ferritin 14.5 ng/mL…", but "TSH 4.6…" stays as it is. */
function lowerFirst(s: string): string {
  return /^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

function list(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

const NUMBER = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

interface Area { name: string; confidence: string; why: string }

/** One entry per area, strongest signal first; each keeps the strongest signal's confidence and reason. */
function areas(output: EngineOutput): Area[] {
  const byArea = new Map<string, Area>();
  for (const s of output.signals) {
    const name = AREA[s.domain] ?? s.domain.replace(/_/g, ' ');
    const current = byArea.get(name);
    if (!current || (STRENGTH[s.confidence] ?? 0) > (STRENGTH[current.confidence] ?? 0)) {
      byArea.set(name, { name, confidence: s.confidence || 'low', why: lowerFirst(s.rationale[0] ?? '') });
    }
  }
  return [...byArea.values()].sort((a, b) => (STRENGTH[b.confidence] ?? 0) - (STRENGTH[a.confidence] ?? 0));
}

/** The TL;DR as sentences, in order: safety, areas worth discussing, what would help, where to start, closing. */
export function tldr(output: EngineOutput): string[] {
  const out: string[] = [];
  out.push(...(output.not_assessed ?? []));
  if (output.safety_flags.length) {
    out.push(`Most important: ${output.safety_flags.map((f) => plain(f.message)).join('; ')}.`);
  }

  const found = areas(output);
  if (found.length === 0) {
    out.push('No signals in the current scope (iron, thyroid, midlife transition) were found from the information available.');
  } else if (found.length === 1) {
    const [a] = found;
    out.push(`The main area worth discussing with a clinician is ${a.name} (${a.confidence} confidence)${a.why ? `, based on: ${a.why}` : ''}.`);
  } else {
    const count = NUMBER[found.length] ?? String(found.length);
    const same = found.every((a) => a.confidence === found[0].confidence);
    const parts = found.map((a) => {
      const detail = [same ? '' : `${a.confidence} confidence`, a.why].filter(Boolean).join('; ');
      return detail ? `${a.name} (${detail})` : a.name;
    });
    out.push(`${count} areas may be worth discussing with a clinician${same ? `, each with ${found[0].confidence} confidence` : ''}: ${list(parts)}.`);
  }

  const missing = [...new Set(output.missing_information.map((m) => m.item).filter(Boolean))];
  if (missing.length) out.push(`Information that would help: ${missing.map(lowerFirst).join('; ')}.`);

  const start = output.care_navigation[0];
  const n = output.advocacy_questions.length;
  const questions = n ? `there ${n === 1 ? 'is 1 question' : `are ${n} questions`} below you can bring` : '';
  if (start && questions) out.push(`A good place to start is ${lowerFirst(start)}, and ${questions}.`);
  else if (start) out.push(`A good place to start is ${lowerFirst(start)}.`);
  else if (questions) out.push(`${questions.charAt(0).toUpperCase()}${questions.slice(1)}.`);

  if (output.out_of_scope.length) out.push(output.out_of_scope[0]);
  out.push(TLDR_CLOSING);
  return out;
}
