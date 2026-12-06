// Synthetic development patients (SAN-*) for the provider demo. Never real patient data.
import { RECORDS } from '@/assets/data/records';
import type { TimelineRow } from '@/lib/engine';

export interface CompletenessItem {
  item: string;
  status: string;
  line: string | null;
}

export interface PatientRecord {
  record_id: string;
  patient: { age: number | null; age_band: string | null; life_stage: string | null };
  patient_reported: {
    hair_concern?: string | null;
    duration?: string | null;
    symptoms?: string[];
    history?: string[];
    prior_care?: string | null;
    referral_status?: string | null;
  };
  data_completeness?: Record<string, CompletenessItem[]>;
  timeline?: TimelineRow[];
}

export const patients = (RECORDS as PatientRecord[]).filter((r) => r.record_id.startsWith('SAN-'));

export function getPatient(id: string): PatientRecord | undefined {
  return patients.find((p) => p.record_id === id);
}
