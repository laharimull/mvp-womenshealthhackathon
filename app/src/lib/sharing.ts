// Consent and sharing: who a client is connected to (stylists, healthcare providers), what each one may see, and
// a log of every consent decision. Stored on this device only (demo). Nothing is shared by default.
// Screens never read a client's data from here directly: they go through src/lib/access.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { SpecialtyId } from '@/lib/care';
import type { Role, User } from '@/lib/storage';

export type Category = 'survey' | 'labs' | 'signals' | 'timeline' | 'observations' | 'photos';

export const CATEGORIES: { id: Category; label: string; explain: string }[] = [
  { id: 'survey', label: 'Survey answers', explain: 'Your answers to the assessment questions.' },
  { id: 'labs', label: 'Lab results', explain: 'Lab values you entered, how they compare with women your age, and lab files you uploaded.' },
  { id: 'signals', label: 'Signal profile', explain: 'Signals worth discussing, questions to ask and where to seek care.' },
  { id: 'timeline', label: 'Timeline', explain: 'The dates of your assessments and changes over time.' },
  { id: 'observations', label: 'Stylist observations', explain: 'What a stylist recorded seeing at your visits.' },
  { id: 'photos', label: 'Photos', explain: 'Photos of your hair and scalp taken at visits.' },
];
export const categoryLabel = (c: Category) => CATEGORIES.find((x) => x.id === c)!.label;

export type ProKind = 'stylist' | 'provider';
export const KIND_LABEL: Record<ProKind, string> = { stylist: 'stylist', provider: 'healthcare provider' };

/** Someone a client can connect to. specialty: what a network provider does, matched to "Which specialist might help". */
export interface Professional { id: string; name: string; kind: ProKind; demo: boolean; specialty?: SpecialtyId }

export interface Connection {
  client_id: string;
  pro_id: string; // "*" in the built-in synthetic demo connections: any stylist / provider
  pro_name: string;
  kind: ProKind;
  active: boolean;
  shared: Category[];
  since: string;
  /** Built-in consent of a synthetic demo patient (SAN-…), not a real person's decision. */
  synthetic?: boolean;
}

export type ConsentWhat = 'connection' | Category | 'photo' | 'lab_request';
export interface ConsentEvent {
  at: string;
  client_id: string;
  pro_id: string;
  pro_name: string;
  what: ConsentWhat;
  action: 'granted' | 'withdrawn' | 'declined';
}

const CONNECTIONS_KEY = 'hairhealth.connections';
const LOG_KEY = 'hairhealth.consent_log';
const ACCOUNTS_KEY = 'hairhealth.accounts';

// ---------- directory ----------

/**
 * The HerSignal network (demo accounts, fictional people): sign up with one of these emails (any name) to see that
 * side. Each provider has the specialty the profile can suggest, so a suggestion has someone to connect with.
 */
export const DEMO_PROFESSIONALS: Professional[] = [
  { id: 'rosa.stylist@example.com', name: 'Rosa (demo stylist)', kind: 'stylist', demo: true },
  { id: 'dr.lee@example.com', name: 'Dr Lee (demo clinician)', kind: 'provider', demo: true, specialty: 'primary_care' },
  { id: 'dr.okafor@example.com', name: 'Dr Okafor (demo dermatologist)', kind: 'provider', demo: true, specialty: 'dermatology' },
  { id: 'dr.alvarez@example.com', name: 'Dr Alvarez (demo gynecologist)', kind: 'provider', demo: true, specialty: 'gynecology' },
  { id: 'dr.chen@example.com', name: 'Dr Chen (demo endocrinologist)', kind: 'provider', demo: true, specialty: 'endocrinology' },
];
export const isNetwork = (id: string) => DEMO_PROFESSIONALS.some((p) => p.id === id);

/** Network people for her suggestions: providers whose specialty was suggested, in the suggestions' order, then stylists. */
export function networkFor(suggested: SpecialtyId[]): Professional[] {
  const providers = suggested.flatMap((s) => DEMO_PROFESSIONALS.filter((p) => p.specialty === s));
  return [...providers, ...DEMO_PROFESSIONALS.filter((p) => p.kind === 'stylist')];
}

export interface Account { id: string; name: string; role: Role }
export const accountId = (email: string) => email.trim().toLowerCase();

export async function getAccounts(): Promise<Account[]> {
  const raw = await AsyncStorage.getItem(ACCOUNTS_KEY);
  return raw ? (JSON.parse(raw) as Account[]) : [];
}

/** Remembers who signed up on this device, so a client can find a stylist or provider who did. */
export async function registerAccount(user: User): Promise<void> {
  const id = accountId(user.email);
  const rest = (await getAccounts()).filter((a) => a.id !== id);
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...rest, { id, name: user.name, role: user.role }]));
}

/** Stylists and providers a client can connect to: the demo ones plus those who signed up on this device. */
export async function directory(): Promise<Professional[]> {
  const signedUp = (await getAccounts())
    .filter((a): a is Account & { role: ProKind } => a.role === 'stylist' || a.role === 'provider')
    .map((a) => ({ id: a.id, name: a.name, kind: a.role, demo: false }))
    .filter((a) => !DEMO_PROFESSIONALS.some((d) => d.id === a.id));
  return [...DEMO_PROFESSIONALS, ...signedUp];
}

// ---------- synthetic demo consents ----------

const DEMO_SINCE = '2026-11-01T00:00:00.000Z';
/** Synthetic patients SAN-001…005: what they "share". Labelled as demo consent wherever shown. */
export const SYNTHETIC_CONNECTIONS: Connection[] = [
  ...['SAN-001', 'SAN-002', 'SAN-003', 'SAN-004', 'SAN-005'].map((id): Connection => ({
    client_id: id, pro_id: '*', pro_name: 'any healthcare provider (demo)', kind: 'provider', active: true,
    shared: ['survey', 'labs', 'signals', 'timeline'], since: DEMO_SINCE, synthetic: true,
  })),
  { client_id: 'SAN-002', pro_id: '*', pro_name: 'any stylist (demo)', kind: 'stylist', active: true, shared: ['survey', 'observations', 'photos'], since: DEMO_SINCE, synthetic: true },
  { client_id: 'SAN-005', pro_id: '*', pro_name: 'any stylist (demo)', kind: 'stylist', active: true, shared: ['observations', 'timeline'], since: DEMO_SINCE, synthetic: true },
  { client_id: 'SAN-003', pro_id: '*', pro_name: 'any stylist (demo)', kind: 'stylist', active: true, shared: [], since: DEMO_SINCE, synthetic: true },
];

// ---------- change notifications (so open screens hide data the moment consent is withdrawn) ----------

const listeners = new Set<() => void>();
export function onSharingChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const notify = () => listeners.forEach((fn) => fn());
/** Tells open screens that sharing-related data changed (e.g. a lab request was sent or answered). */
export const notifySharingChange = notify;

// ---------- connections and the consent log ----------

export async function getConnections(): Promise<Connection[]> {
  const raw = await AsyncStorage.getItem(CONNECTIONS_KEY);
  return raw ? (JSON.parse(raw) as Connection[]) : [];
}
async function setConnections(c: Connection[]) { await AsyncStorage.setItem(CONNECTIONS_KEY, JSON.stringify(c)); }

export async function getConsentLog(clientId?: string): Promise<ConsentEvent[]> {
  const raw = await AsyncStorage.getItem(LOG_KEY);
  const all = raw ? (JSON.parse(raw) as ConsentEvent[]) : [];
  return clientId ? all.filter((e) => e.client_id === clientId) : all;
}
/** The log is append-only: entries are added, never edited. */
async function log(e: Omit<ConsentEvent, 'at'>, now: Date) {
  const all = await getConsentLog();
  await AsyncStorage.setItem(LOG_KEY, JSON.stringify([...all, { ...e, at: now.toISOString() }]));
}

const same = (c: Connection, clientId: string, proId: string) => c.client_id === clientId && c.pro_id === proId;

/** Connects a client to a stylist or provider after her explicit consent. Nothing is shared yet. */
export async function connect(clientId: string, pro: Professional, now = new Date()): Promise<Connection> {
  const rest = (await getConnections()).filter((c) => !same(c, clientId, pro.id));
  const c: Connection = { client_id: clientId, pro_id: pro.id, pro_name: pro.name, kind: pro.kind, active: true, shared: [], since: now.toISOString() };
  await setConnections([...rest, c]);
  await log({ client_id: clientId, pro_id: pro.id, pro_name: pro.name, what: 'connection', action: 'granted' }, now);
  notify();
  return c;
}

/** Turns one category on or off for one connection. */
export async function setShared(clientId: string, proId: string, category: Category, on: boolean, now = new Date()): Promise<void> {
  const all = await getConnections();
  const c = all.find((x) => same(x, clientId, proId) && x.active);
  if (!c) throw new Error('Not connected');
  if (on === c.shared.includes(category)) return;
  c.shared = on ? [...c.shared, category] : c.shared.filter((x) => x !== category);
  await setConnections(all);
  await log({ client_id: clientId, pro_id: proId, pro_name: c.pro_name, what: category, action: on ? 'granted' : 'withdrawn' }, now);
  notify();
}

/** Withdraws consent: disconnects and stops sharing everything at once. */
export async function withdraw(clientId: string, proId: string, now = new Date()): Promise<void> {
  const all = await getConnections();
  const c = all.find((x) => same(x, clientId, proId) && x.active);
  if (!c) return;
  for (const cat of c.shared) await log({ client_id: clientId, pro_id: proId, pro_name: c.pro_name, what: cat, action: 'withdrawn' }, now);
  c.active = false;
  c.shared = [];
  await setConnections(all);
  await log({ client_id: clientId, pro_id: proId, pro_name: c.pro_name, what: 'connection', action: 'withdrawn' }, now);
  notify();
}

/** Records the client's answer when asked to agree to one photo. */
export async function logPhotoConsent(clientId: string, pro: { id: string; name: string }, agreed: boolean, now = new Date()): Promise<void> {
  await log({ client_id: clientId, pro_id: pro.id, pro_name: pro.name, what: 'photo', action: agreed ? 'granted' : 'declined' }, now);
}

/** Logs that she sent a lab request to a provider (the request itself is always shared with that provider). */
export async function logLabRequest(clientId: string, pro: { id: string; name: string }, now = new Date()): Promise<void> {
  await log({ client_id: clientId, pro_id: pro.id, pro_name: pro.name, what: 'lab_request', action: 'granted' }, now);
}

/** Removes a client's connections and consent log (used by "Delete my data"). */
export async function forgetClient(clientId: string): Promise<void> {
  await setConnections((await getConnections()).filter((c) => c.client_id !== clientId));
  await AsyncStorage.setItem(LOG_KEY, JSON.stringify((await getConsentLog()).filter((e) => e.client_id !== clientId)));
  notify();
}

// ---------- the rule ----------

export interface Access { connected: boolean; shared: Category[]; connection: Connection | null }

/**
 * THE access rule (pure): what a stylist or provider may see of a client. Only an active connection of the
 * viewer's own kind, to this viewer (or a synthetic demo connection to "any"), grants anything, and only the
 * categories the client turned on.
 */
export function accessRule(connections: Connection[], viewer: { id: string; kind: ProKind }, clientId: string): Access {
  const c = connections.find((x) => x.client_id === clientId && x.kind === viewer.kind && x.active
    && (x.pro_id === viewer.id || (x.synthetic === true && x.pro_id === '*')));
  return c ? { connected: true, shared: [...c.shared], connection: c } : { connected: false, shared: [], connection: null };
}

/** Built-in synthetic connections plus those stored on this device. */
export async function allConnections(): Promise<Connection[]> {
  return [...SYNTHETIC_CONNECTIONS, ...(await getConnections())];
}
