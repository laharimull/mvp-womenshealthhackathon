// THE single place where a stylist or provider gets a client's data. Every stylist and provider screen reads and
// writes client data only through these functions, and each one applies accessRule() (src/lib/sharing.ts) first:
// nothing the client hasn't shared comes back, and withdrawing consent removes access at once.
// (A test checks that no stylist or provider screen imports the raw stores.)
import { type EngineOutput, type EngineResponse, type TimelineRow, caseOutput } from '@/lib/engine';
import { getLabs, type LabUpload } from '@/lib/labs';
import { type Answer, questionById } from '@/lib/questionnaire';
import { getPatient, patients } from '@/lib/records';
import {
  addMessage, addObservationRecord, addPhotoRecord, type Area, type Finding, getMessages, getObservations, getPhotos,
  type Message, newId, type Observation, type Photo,
} from '@/lib/salon';
import {
  accessRule, accountId, allConnections, type Category, getAccounts, logPhotoConsent, type ProKind,
} from '@/lib/sharing';
import { getAssessments, getOwner, type User } from '@/lib/storage';

export interface Viewer { id: string; name: string; kind: ProKind }

export function viewerFrom(user: User | null): Viewer | null {
  if (!user || (user.role !== 'stylist' && user.role !== 'provider')) return null;
  return { id: accountId(user.email), name: user.name, kind: user.role };
}

export interface ClientSummary { id: string; name: string; synthetic: boolean; shared: Category[] }

/** Clients connected to this viewer: synthetic demo patients with a demo consent, and the client on this device. */
export async function clientsFor(viewer: Viewer): Promise<ClientSummary[]> {
  const conns = await allConnections();
  const out: ClientSummary[] = [];
  for (const p of patients) {
    const a = accessRule(conns, viewer, p.record_id);
    if (a.connected) out.push({ id: p.record_id, name: `${p.record_id} (synthetic)`, synthetic: true, shared: a.shared });
  }
  const owner = await getOwner();
  if (owner) {
    const a = accessRule(conns, viewer, owner);
    const name = (await getAccounts()).find((x) => x.id === owner)?.name ?? owner;
    if (a.connected) out.unshift({ id: owner, name, synthetic: false, shared: a.shared });
  }
  return out;
}

export interface SurveyLine { question: string; answer: string }

export interface ClientView {
  id: string;
  name: string;
  synthetic: boolean;
  connected: boolean;
  shared: Category[];
  /** Each field is present only if the client shares that category with this viewer. */
  survey?: { about: string | null; lines: SurveyLine[] };
  labs?: { output: EngineOutput | null; files: LabUpload[] };
  signals?: EngineOutput | null;
  timeline?: TimelineRow[];
  observations?: Observation[];
  photos?: Photo[];
  source?: EngineResponse['source'];
  error?: string;
}

function formatAnswer(a: Answer): string {
  if (Array.isArray(a)) return a.join(', ');
  if (a && typeof a === 'object') return `${a.value} ${a.unit}`;
  return String(a);
}

/** What this viewer may see of one client. */
export async function clientView(
  viewer: Viewer, clientId: string, loadCase: (id: string) => Promise<EngineResponse> = caseOutput,
): Promise<ClientView> {
  const a = accessRule(await allConnections(), viewer, clientId);
  const synthetic = getPatient(clientId);
  const owner = await getOwner();
  const name = synthetic ? `${clientId} (synthetic)`
    : (await getAccounts()).find((x) => x.id === clientId)?.name ?? clientId;
  const view: ClientView = { id: clientId, name, synthetic: !!synthetic, connected: a.connected, shared: a.shared };
  if (!a.connected || (!synthetic && clientId !== owner)) return { ...view, connected: false, shared: [] };
  const has = (c: Category) => a.shared.includes(c);

  if (synthetic) {
    let res: EngineResponse | null = null;
    if (has('signals') || has('labs') || has('timeline')) {
      try { res = await loadCase(clientId); } catch (e) { view.error = (e as Error).message; }
    }
    view.source = res?.source;
    if (has('survey')) {
      const r = synthetic.patient_reported;
      view.survey = {
        about: [synthetic.patient.age != null ? `${synthetic.patient.age} y` : null, synthetic.patient.age_band, synthetic.patient.life_stage].filter(Boolean).join(' · ') || null,
        lines: [
          { question: 'Hair concern', answer: r.hair_concern ?? 'not recorded' },
          { question: 'How long', answer: r.duration ?? 'not recorded' },
          { question: 'Symptoms', answer: r.symptoms?.length ? r.symptoms.join(', ') : 'none recorded' },
          { question: 'History', answer: r.history?.length ? r.history.join(', ') : 'none recorded' },
          { question: 'Care so far', answer: r.prior_care ?? 'not recorded' },
        ],
      };
    }
    if (has('signals')) view.signals = res?.output ?? null;
    if (has('labs')) view.labs = { output: res?.output ?? null, files: [] };
    if (has('timeline')) view.timeline = res?.record?.timeline ?? synthetic.timeline ?? [];
  } else {
    const assessments = await getAssessments();
    const latest = assessments.find((x) => x.engine)?.engine ?? null;
    if (has('survey')) {
      const answers = assessments[0]?.answers ?? {};
      view.survey = {
        about: null,
        lines: Object.entries(answers).map(([qid, ans]) => ({ question: questionById(qid)?.text ?? qid, answer: formatAnswer(ans) })),
      };
    }
    if (has('signals')) view.signals = latest?.output ?? null;
    if (has('labs')) view.labs = { output: latest?.output ?? null, files: await getLabs() };
    if (has('timeline')) {
      view.timeline = [...assessments].reverse().map((x, i) => ({
        month: i, date: x.created_at.slice(0, 10), category: 'assessment', measure: 'Assessment completed',
        value: Object.keys(x.answers).length, unit: 'answers',
      }));
    }
  }
  if (has('observations')) view.observations = await getObservations(clientId);
  if (has('photos')) view.photos = await getPhotos(clientId);
  return view;
}

export class NotAllowed extends Error {}

async function ensureAccess(viewer: Viewer, clientId: string, category?: Category) {
  const a = accessRule(await allConnections(), viewer, clientId);
  if (!a.connected) throw new NotAllowed('This client is not connected with you (or withdrew consent).');
  if (category && !a.shared.includes(category)) throw new NotAllowed(`This client doesn't share ${category} with you.`);
  return a;
}

/** The check-in thread between this stylist and a client (connected clients only). */
export async function messagesWith(viewer: Viewer, clientId: string): Promise<Message[]> {
  await ensureAccess(viewer, clientId);
  return getMessages(clientId, viewer.id);
}

export async function sendAsPro(viewer: Viewer, clientId: string, text: string, now = new Date()): Promise<Message> {
  await ensureAccess(viewer, clientId);
  return addMessage({ id: newId('msg'), client_id: clientId, pro_id: viewer.id, from: 'pro', text: text.trim(), at: now.toISOString() });
}

/** Records what the stylist saw at a visit (only if the client shares stylist observations with them). */
export async function recordObservation(
  viewer: Viewer, clientId: string, seen: { area: Area; finding: Finding }[], note: string, now = new Date(),
): Promise<Observation> {
  await ensureAccess(viewer, clientId, 'observations');
  return addObservationRecord({ id: newId('obs'), client_id: clientId, pro_id: viewer.id, pro_name: viewer.name, at: now.toISOString(), seen, note: note.trim() });
}

/**
 * Saves one photo. The client must share photos with this stylist AND agree to this photo when asked; her
 * answer is logged either way. Returns null when she declines.
 */
export async function recordPhoto(
  viewer: Viewer, clientId: string, agreed: boolean, keep: () => Promise<string | null>, now = new Date(),
): Promise<Photo | null> {
  await ensureAccess(viewer, clientId, 'photos');
  await logPhotoConsent(clientId, viewer, agreed, now);
  if (!agreed) return null;
  const uri = await keep(); // takes the photo; null if the camera was cancelled
  if (!uri) return null;
  return addPhotoRecord({ id: newId('photo'), client_id: clientId, pro_id: viewer.id, pro_name: viewer.name, uri, at: now.toISOString() });
}
