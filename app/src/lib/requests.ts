// Lab requests: she asks a connected healthcare provider to discuss whether testing makes sense; the provider
// decides which tests. Stored on this device (demo). The request itself (her name, the date, her note) is always
// shared with the provider she sends it to; anything else follows her sharing choices (src/lib/sharing.ts).
// Providers read and answer requests only through src/lib/access.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { newId } from '@/lib/salon';
import { logLabRequest, notifySharingChange } from '@/lib/sharing';

export type RequestStatus = 'sent' | 'accepted' | 'declined';

export interface LabRequest {
  id: string;
  client_id: string;
  client_name: string;
  pro_id: string;
  pro_name: string;
  created_at: string;
  note: string;
  status: RequestStatus;
  /** The provider's message when accepting or declining. */
  response?: string;
  responded_at?: string;
}

export const STATUS_LABEL: Record<RequestStatus, string> = { sent: 'Sent', accepted: 'Accepted', declined: 'Declined' };

/** Your suggested wording; the provider can edit it before sending. */
export const ACCEPT_MESSAGE =
  'Your request is accepted. We can book a time to talk through the results once your lab results are processed.';

const KEY = 'hairhealth.lab_requests';

async function all(): Promise<LabRequest[]> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? (JSON.parse(raw) as LabRequest[]) : [];
}
async function save(list: LabRequest[]) { await AsyncStorage.setItem(KEY, JSON.stringify(list)); }

/** Her requests (newest first). Providers use requestsFor() in access.ts instead. */
export async function getRequests(clientId: string): Promise<LabRequest[]> {
  return (await all()).filter((r) => r.client_id === clientId).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function sendLabRequest(
  client: { id: string; name: string }, pro: { id: string; name: string }, note: string, now = new Date(),
): Promise<LabRequest> {
  const r: LabRequest = {
    id: newId('req'), client_id: client.id, client_name: client.name, pro_id: pro.id, pro_name: pro.name,
    created_at: now.toISOString(), note: note.trim(), status: 'sent',
  };
  await save([...(await all()), r]);
  await logLabRequest(client.id, pro, now);
  notifySharingChange();
  return r;
}

/** Used by access.ts after its checks. */
export async function setResponse(id: string, status: Exclude<RequestStatus, 'sent'>, response: string, now = new Date()): Promise<LabRequest> {
  const list = await all();
  const r = list.find((x) => x.id === id);
  if (!r) throw new Error('No such request');
  const updated = { ...r, status, response: response.trim(), responded_at: now.toISOString() };
  await save(list.map((x) => (x.id === id ? updated : x)));
  notifySharingChange();
  return updated;
}

/** Every request in storage (access.ts filters by viewer and consent). */
export const allRequests = all;

export async function forgetRequests(clientId: string): Promise<void> {
  await save((await all()).filter((r) => r.client_id !== clientId));
}
