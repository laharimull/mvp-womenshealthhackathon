// Signal profile, clinician brief and the assessment -> engine hand-off. No network: the engine is mocked or saved.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { router, useLocalSearchParams } from 'expo-router';

import PatientBrief from '@/app/provider/[id]';
import { MatchedEvidence } from '@/components/MatchedEvidence';
import { SuggestedByEvidence } from '@/components/EngineOutput';
import { Signals as PatientSignals } from '@/components/ProfileView';
import SignalProfile from '@/app/profile';
import { caseOutput, type EngineResponse, SAVED } from '@/lib/engine';
import { getAssessments } from '@/lib/storage';

const SERVER_OUTPUTS = path.join(__dirname, '../../server/engine_outputs');
const IDS = ['SAN-001', 'SAN-002', 'SAN-003', 'SAN-004', 'SAN-005'];
const signInProvider = () => AsyncStorage.setItem('hairhealth.user', JSON.stringify({ name: 'Dr Test', email: 'dr.test@example.com', role: 'provider' }));
const params = useLocalSearchParams as jest.Mock;

afterEach(async () => {
  params.mockReturnValue({});
  await AsyncStorage.clear();
});

test('saved engine outputs in the app match server/engine_outputs (run `npm run sync-data` if this fails)', () => {
  for (const id of IDS) {
    const copy = readFileSync(path.join(__dirname, `../assets/data/engine/${id}.json`), 'utf8');
    expect(copy).toBe(readFileSync(path.join(SERVER_OUTPUTS, `${id}.json`), 'utf8'));
    expect(SAVED[id].fabrication).toEqual([]);
  }
});

test('caseOutput falls back to the saved output when the server is unreachable', async () => {
  const res = await caseOutput('SAN-005');
  expect(res.source).toBe('saved');
  expect(res.output.case_id).toBe('SAN-005');
});

describe('My signal profile', () => {
  test('the SAN-005 example shows every section, labelled as an example', async () => {
    params.mockReturnValue({ example: 'SAN-005' });
    await render(<SignalProfile />);
    expect(screen.getByTestId('profile-example-note')).toBeTruthy();
    const out = SAVED['SAN-005'].output;
    for (const s of out.signals) {
      expect(screen.getByTestId(`signal-${s.rule_id}`)).toBeTruthy();
      expect(screen.getByTestId(`confidence-${s.rule_id}`).props.children).toBe(`${s.confidence} confidence`);
    }
    // Labs: one short row each; the engine's full sentence is the row's spoken label and sits behind "Show details".
    expect(screen.getByTestId('lab-TSH').props.accessibilityLabel).toMatch(/4\.62 mIU\/L.*women aged 45-54.*0\.5 to 8\.21.*within that range/);
    expect(within(screen.getByTestId('lab-TSH')).getByText('Within usual range')).toBeTruthy();
    expect(within(screen.getByTestId('lab-TPO antibodies')).getByText('Above usual range')).toBeTruthy();
    expect(screen.getByTestId('lab-Free T4').props.accessibilityLabel).toMatch(/wasn't clear.*isn't compared/);
    expect(within(screen.getByTestId('lab-Free T4')).getByText('Not compared')).toBeTruthy();
    // Three questions shown, the rest one tap away.
    const [q1, q2, q3, ...rest] = out.advocacy_questions;
    for (const q of [q1, q2, q3]) expect(screen.getByText(q)).toBeTruthy();
    for (const q of rest) expect(screen.queryByText(q)).toBeNull();
    await fireEvent.press(screen.getByTestId('questions-more'));
    for (const q of rest) expect(screen.getByText(q)).toBeTruthy();
    // care_navigation is shown as the specialist card, with the engine's own wording kept
    const card = within(screen.getByTestId('specialists'));
    for (const c of out.care_navigation) {
      expect(card.getAllByText(new RegExp(c.replace(/[()]/g, '\\$&')), { exact: false }).length).toBeGreaterThan(0);
    }
    expect(screen.getByText('• Free thyroxine unit unclear; confirm with the lab report')).toBeTruthy();
    // Evidence is closed by default, says it is draft, and each source is marked draft once opened.
    expect(screen.queryByTestId('evidence-draft')).toBeNull();
    expect(within(screen.getByTestId('evidence')).getByText(new RegExp(`${out.cited_evidence.length} sources, still drafts`))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('evidence-more'));
    expect(screen.getByTestId('evidence-draft')).toBeTruthy();
    expect(screen.getAllByText('DRAFT')).toHaveLength(out.cited_evidence.length);
    expect(screen.getByText(out.disclaimer)).toBeTruthy();
    expect(screen.getByTestId('disclaimer')).toBeTruthy();
  });

  test('shows her own latest result when an assessment has one', async () => {
    const output = { ...SAVED['SAN-001'].output, case_id: 'INTAKE-1' };
    await AsyncStorage.setItem('hairhealth.assessments', JSON.stringify([
      { record_id: 'INTAKE-1', created_at: '2026-12-05T10:00:00Z', answers: {}, accepted_suggestions: [],
        engine: { output, received_at: '2026-12-05T10:00:05Z' } },
    ]));
    await render(<SignalProfile />);
    await waitFor(() => expect(screen.getByTestId('safety-flags')).toBeTruthy());
    expect(screen.queryByTestId('profile-example-note')).toBeNull();
    expect(screen.getAllByText(/below common iron-deficiency cut-offs/i, { exact: false }).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('not-assessed')).toBeNull();
    // Ferritin is within the age-matched survey range but below iron-deficiency cut-offs (a safety flag):
    // its row must not say "within", only point to the note.
    const ferritin = within(screen.getByTestId('lab-Ferritin'));
    expect(ferritin.getByText('See the note above')).toBeTruthy();
    expect(ferritin.queryByText('Within usual range')).toBeNull();
  });

  test('a symptom the tool does not assess shows its note above the signals', async () => {
    const note = "This symptom isn't assessed by this tool. Please talk to a clinician.";
    const output = { ...SAVED['SAN-001'].output, case_id: 'INTAKE-2', not_assessed: [note] };
    await AsyncStorage.setItem('hairhealth.assessments', JSON.stringify([
      { record_id: 'INTAKE-2', created_at: '2026-12-05T10:00:00Z', answers: {}, accepted_suggestions: [],
        engine: { output, received_at: '2026-12-05T10:00:05Z' } },
    ]));
    await render(<SignalProfile />);
    await waitFor(() => expect(screen.getByTestId('not-assessed')).toBeTruthy());
    expect(within(screen.getByTestId('not-assessed')).getByText(note)).toBeTruthy();
    expect(screen.getByTestId('signal-R-IRON-COMB-01')).toBeTruthy();
  });

  test('without a result it offers the assessment and an example', async () => {
    await render(<SignalProfile />);
    await waitFor(() => expect(screen.getByTestId('profile-example')).toBeTruthy());
    expect(screen.getByTestId('profile-start')).toBeTruthy();
  });
});

describe('clinical brief', () => {
  test('SAN-005: findings, labs vs reference, missing data, follow-up, literature and the timeline', async () => {
    params.mockReturnValue({ id: 'SAN-005' });
    await signInProvider();
    const record = JSON.parse(readFileSync(path.join(__dirname, '../assets/data/records/SAN-005.json'), 'utf8'));
    const load = jest.fn(async () => ({ ...SAVED['SAN-005'], source: 'live' as const, record }));
    await render(<PatientBrief load={load} />);
    await waitFor(() => expect(screen.getByTestId('signals')).toBeTruthy());
    expect(load).toHaveBeenCalledWith('SAN-005');
    expect(screen.getByText(/computed just now/)).toBeTruthy();
    expect(screen.getByText('Findings')).toBeTruthy();
    expect(screen.getByTestId('lab-TPO antibodies')).toBeTruthy();
    expect(screen.getByTestId('follow-up')).toBeTruthy();
    expect(screen.getByTestId('literature-briefing')).toBeTruthy();
    for (const m of new Set(record.timeline.filter((r: { category: string }) => r.category !== 'Event').map((r: { measure: string }) => r.measure))) {
      expect(screen.getByTestId(`timeline-${m}`)).toBeTruthy();
    }
    expect(screen.queryByTestId('brief-placeholder')).toBeNull();
  });

  test('SAN-005: "Evidence matched to her record" shows database rows, cross-domain first, labelled DRAFT', async () => {
    params.mockReturnValue({ id: 'SAN-005' });
    await signInProvider();
    await render(<PatientBrief />);
    await waitFor(() => expect(screen.getByTestId('matched-evidence')).toBeTruthy());
    const rows = SAVED['SAN-005'].output.retrieved_evidence ?? [];
    expect(rows.length).toBeGreaterThan(0);
    expect(screen.getByTestId('matched-evidence-draft')).toBeTruthy();
    expect(screen.getAllByText('DRAFT')).toHaveLength(rows.filter((r) => r.supports.length).length);
    expect(rows[0].group).toBe('cross_domain');
    expect(screen.getByTestId('matched-group-cross_domain')).toBeTruthy();
    // EV-IRON-11 quotes her ferritin against the threshold it meets.
    expect([screen.getByTestId('matched-threshold-EV-IRON-11-TH-002').props.children].flat().join('')).toMatch(/^Her value: Ferritin 43\.1 ng\/mL \(threshold <= 50 ug\/L; applies when: .+\)$/);
    for (const e of rows.filter((r) => r.clinician_only)) expect(screen.getByTestId(`matched-clinician-${e.evidence_id}`)).toBeTruthy();
  });

  test('SAN-001 brief: each signal shows how the evidence moved its confidence', async () => {
    params.mockReturnValue({ id: 'SAN-001' });
    await signInProvider();
    await render(<PatientBrief />);
    await waitFor(() => expect(screen.getByTestId('confidence-adjustment-R-IRON-COMB-01')).toBeTruthy());
    expect([screen.getByTestId('confidence-adjustment-R-IRON-COMB-01').props.children].flat().join('')).toMatch(/^Confidence by evidence: moderate → high \(raised\): supported by a guideline or full-text review \(/);
  });

  test('suggestions by evidence: the brief shows all, her own view only patient-safe ones', async () => {
    const out = SAVED['SAN-002'].output;
    const base = { domain: 'iron', consideration: 'Iron status may be worth discussing with a clinician', label: 'suggested by evidence' as const, confidence: 'low' as const,
      evidence_id: 'EV-IRON-11', threshold_id: 'TH-002', biomarker: 'Ferritin', her_value: 'Ferritin 40 ng/mL', threshold: '<= 50 ug/L', applies_when: 'adults',
      matched_concepts: ['HAIR_DIFFUSE_THIN'], source: 'Evidence DB v0.1.1', status: 'DRAFT', citation: 'c', link: 'l', claim: 'claim', output_scope: 'patient_and_clinician', patient_safe: true };
    const withOne = (patient_safe: boolean) => ({ ...out, suggested_considerations: [{ ...base, patient_safe, output_scope: patient_safe ? 'patient_and_clinician' : 'clinician_only' }] });
    await render(<SuggestedByEvidence output={withOne(false)} audience="clinician" />);
    expect(screen.getByTestId('suggested-iron')).toBeTruthy();
    await render(<PatientSignals output={withOne(false)} />);
    expect(screen.queryByTestId('suggested-iron')).toBeNull();
    await render(<PatientSignals output={withOne(true)} />);
    expect(screen.getByTestId('suggested-iron')).toBeTruthy();
  });

  test('rows that support no signal are listed under a collapsed "Context (no matching signal)"', async () => {
    const out = SAVED['SAN-005'].output;
    const rows = out.retrieved_evidence ?? [];
    const [ctx, ...rest] = rows;
    await render(<MatchedEvidence output={{ ...out, retrieved_evidence: [{ ...ctx, supports: [] }, ...rest] }} />);
    expect(screen.queryByTestId(`matched-${ctx.evidence_id}`)).toBeNull();
    for (const e of rest) expect(screen.getByTestId(`matched-${e.evidence_id}`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('matched-context-toggle'));
    expect(within(screen.getByTestId('matched-context')).getByTestId(`matched-${ctx.evidence_id}`)).toBeTruthy();
  });

  test('her own profile never shows database evidence', () => {
    for (const file of ['../src/components/ProfileView.tsx', '../src/components/EngineOutput.tsx', '../src/app/profile.tsx']) {
      const src = readFileSync(path.join(__dirname, file), 'utf8');
      expect(src).not.toMatch(/MatchedEvidence|retrieved_evidence|retrieved_citations/);
    }
  });

  test('labels the saved output when the server is unreachable', async () => {
    params.mockReturnValue({ id: 'SAN-001' });
    await signInProvider();
    await render(<PatientBrief />);
    await waitFor(() => expect(screen.getByTestId('brief-source')).toBeTruthy());
    expect(screen.getByText(/^Saved engine output/)).toBeTruthy();
    expect(screen.getByTestId('safety-flags')).toBeTruthy();
    expect(screen.getByTestId('timeline')).toBeTruthy();
  });
});

describe('consumer home', () => {
  test('"My signal profile" opens the example until she has a result', async () => {
    const ConsumerHome = require('@/app/consumer').default;
    await render(<ConsumerHome />);
    await fireEvent.press(screen.getByTestId('open-profile'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/profile', params: { example: 'SAN-005' } });
  });
});

describe('assessment -> engine', () => {
  // Reuses the survey's quickest finish: red flags answered, everything else skipped.
  async function finish(analyse: jest.Mock) {
    const AssessmentScreen = require('@/app/assessment').default;
    const { questionnaire } = require('@/lib/questionnaire');
    await render(<AssessmentScreen check={async () => []} analyse={analyse} />);
    await fireEvent.press(screen.getByTestId('ring-segment-red_flags'));
    for (const q of questionnaire.questions.filter((x: { section: string }) => x.section === 'red_flags')) {
      await fireEvent.press(screen.getByTestId(`option-${q.question_id}-No`));
    }
    await fireEvent.press(screen.getByTestId('next'));
    await fireEvent.press(screen.getByTestId('finish'));
  }

  test('the answers go to the engine and the result is saved with the assessment', async () => {
    const analyse = jest.fn(async () => SAVED['SAN-005']);
    await finish(analyse);
    await waitFor(() => expect(screen.getByTestId('see-profile')).toBeTruthy());
    expect((analyse.mock.calls[0] as unknown[])[0]).toHaveProperty('answers');
    const [saved] = await getAssessments();
    expect(saved.engine?.output.case_id).toBe('SAN-005');
  });

  test('if the engine is unreachable, the answers are still saved and an example is offered', async () => {
    const analyse = jest.fn(async (): Promise<EngineResponse> => { throw new Error("We couldn't reach the analysis service."); });
    await finish(analyse);
    await waitFor(() => expect(screen.getByTestId('analysis-failed')).toBeTruthy());
    expect(screen.getByTestId('see-example')).toBeTruthy();
    const [saved] = await getAssessments();
    expect(saved.engine).toBeUndefined();
    // Try again uses the same answers; once the server answers, her own result is saved.
    analyse.mockImplementationOnce(async () => SAVED['SAN-005']);
    await fireEvent.press(screen.getByTestId('retry-analysis'));
    await waitFor(() => expect(screen.getByTestId('see-profile')).toBeTruthy());
    expect(analyse.mock.calls[1]).toEqual(analyse.mock.calls[0]);
    expect((await getAssessments())[0].engine?.output.case_id).toBe('SAN-005');
  });
});
