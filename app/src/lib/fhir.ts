// Reads lab results from a FHIR R4 Bundle: what a patient-access API (e.g. Epic MyChart, via SMART on FHIR)
// returns for Observation?category=laboratory. For now the app reads a synthetic sample file; signing in to a
// real health record is a later step. Only the labs the intake asks about are used, matched by LOINC code.
// Values are copied as they are, never computed. A unit the questionnaire doesn't list becomes "Not sure",
// which the data layer records as unit_unclear, so the value is never interpreted.
import sample from '@/assets/data/demo_health_record_fhir.json';
import { type Lab, type LabEntry, NOT_SURE } from '@/lib/questionnaire';

/** LOINC codes for the intake's labs (checked against the NLM LOINC table, 2026-12-05). */
export const LOINC: Record<string, string> = {
  '2276-4': 'Ferritin', // Ferritin [Mass/volume] in Serum or Plasma
  '3016-3': 'TSH', // Thyrotropin [Units/volume] in Serum or Plasma
  '11580-8': 'TSH', // Thyrotropin ... by Detection limit <= 0.005 mIU/L
  '3024-7': 'Free T4', // Thyroxine (T4) free [Mass/volume] in Serum or Plasma
  '14920-3': 'Free T4', // Thyroxine (T4) free [Moles/volume] in Serum or Plasma
  '8099-4': 'TPO antibodies', // Thyroperoxidase Ab [Units/volume] in Serum or Plasma
  '8098-6': 'Tg antibodies', // Thyroglobulin Ab [Units/volume] in Serum or Plasma
};
const LOINC_SYSTEM = 'http://loinc.org';
/** Results that are complete; preliminary, cancelled and entered-in-error results are skipped. */
const USABLE = new Set(['final', 'amended', 'corrected']);

export const HEALTH_RECORD = 'health_record' as const;

export interface ImportedResult {
  test: string;
  value: number;
  /** One of the questionnaire's units for this test, or "Not sure". */
  unit: string;
  /** The unit as the record printed it. */
  unit_reported: string;
  date: string;
}

export interface SkippedResult {
  name: string;
  date: string | null;
  reason: string;
}

export interface LabImport {
  results: ImportedResult[];
  skipped: SkippedResult[];
}

/** An earlier result in the answers file's lab_history. */
export interface LabHistoryEntry {
  test: string;
  value: number;
  unit: string;
  date: string;
  source: typeof HEALTH_RECORD;
}

type Coding = { system?: string; code?: string; display?: string };
type Observation = {
  resourceType?: string;
  status?: string;
  code?: { coding?: Coding[]; text?: string };
  effectiveDateTime?: string;
  effectivePeriod?: { start?: string };
  issued?: string;
  valueQuantity?: { value?: unknown; unit?: string; code?: string; comparator?: string };
};

// UCUM writes m[IU]/L and u[IU]/mL; reports also print µ for u.
const norm = (u: string) => u.replace(/[[\]]/g, '').replace(/[µμ]/g, 'u').trim().toLowerCase();

function unitFor(lab: Lab, printed: string[]): string {
  for (const p of printed) {
    const hit = lab.units.find((u) => u !== NOT_SURE && norm(u) === norm(p));
    if (hit) return hit;
  }
  return NOT_SURE;
}

/** The lab results in a FHIR Bundle that the intake can use, and what was left out and why. */
export function parseLabBundle(bundle: unknown, labs: Lab[]): LabImport {
  const byTest = new Map(labs.map((l) => [l.test, l]));
  const entries = (bundle as { entry?: { resource?: Observation }[] })?.entry;
  const results: ImportedResult[] = [];
  const skipped: SkippedResult[] = [];
  const seen = new Set<string>();
  for (const { resource: o } of Array.isArray(entries) ? entries : []) {
    if (!o || o.resourceType !== 'Observation') continue;
    const name = o.code?.text || o.code?.coding?.find((c) => c.display)?.display || 'Unnamed result';
    const when = o.effectiveDateTime ?? o.effectivePeriod?.start ?? o.issued;
    const date = when && /^\d{4}-\d{2}-\d{2}/.test(when) ? when.slice(0, 10) : null;
    const skip = (reason: string) => skipped.push({ name, date, reason });
    const code = o.code?.coding?.find((c) => c.system === LOINC_SYSTEM && c.code && LOINC[c.code]);
    const lab = code ? byTest.get(LOINC[code.code!]) : undefined;
    if (!lab) { skip('not a test this tool reads'); continue; }
    if (!USABLE.has(o.status ?? '')) { skip(`result is ${o.status ?? 'without a status'}, not final`); continue; }
    if (!date) { skip('no test date'); continue; }
    const q = o.valueQuantity;
    if (!q || typeof q.value !== 'number' || !Number.isFinite(q.value)) { skip('no number in the result'); continue; }
    if (q.comparator) { skip(`reported as ${q.comparator} ${q.value}, not a plain number`); continue; }
    const printed = [q.unit, q.code].filter((u): u is string => Boolean(u));
    const key = `${lab.test}|${date}|${q.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({ test: lab.test, value: q.value, unit: unitFor(lab, printed), unit_reported: printed[0] ?? '', date });
  }
  results.sort((a, b) => a.date.localeCompare(b.date) || a.test.localeCompare(b.test));
  return { results, skipped };
}

/** The sample health record (synthetic) the demo reads instead of a real sign-in. */
export const readSampleRecord = (labs: Lab[]) => parseLabBundle(sample, labs);

/** Her latest result for each test, as form entries marked as imported. */
export function latestEntries(imp: LabImport): Record<string, NonNullable<LabEntry>> {
  const out: Record<string, NonNullable<LabEntry>> = {};
  for (const r of imp.results) out[r.test] = { value: String(r.value), unit: r.unit, date: r.date, source: HEALTH_RECORD };
  return out;
}

/** Every imported result, for the answers file's lab_history. */
export const historyEntries = (imp: LabImport): LabHistoryEntry[] =>
  imp.results.map((r) => ({ test: r.test, value: r.value, unit: r.unit, date: r.date, source: HEALTH_RECORD }));

/** One line per test, e.g. "Ferritin: 3 results, latest 18 ng/mL on 2026-11-03". */
export function summaryLines(imp: LabImport): string[] {
  const tests = [...new Set(imp.results.map((r) => r.test))];
  return tests.map((t) => {
    const rs = imp.results.filter((r) => r.test === t);
    const last = rs.at(-1)!;
    const unit = last.unit === NOT_SURE ? `${last.unit_reported} (unit not recognised)` : last.unit;
    return `${t}: ${rs.length} result${rs.length === 1 ? '' : 's'}, latest ${last.value} ${unit} on ${last.date}`;
  });
}
