import type { SupabaseClient } from '@supabase/supabase-js';

export type Family = { family_id: string; display_name: string };
export type Parent = {
  parent_id: string; family_id: string; name: string; preferred_name: string;
  routine: string; family_facts: string[]; calming_topics: string[]; topics_to_avoid: string[];
};
export type Contact = { contact_id: string; display_name: string; phone_number: string; priority: number };
export type CallDetail = {
  call_id: string; parent_id: string | null; started_at: string; duration_seconds: number;
  urgency: 'routine' | 'urgent' | 'lost'; summary_status: 'processing' | 'completed' | 'failed';
  summary: string | null; topic: string | null; mood: string | null;
};
export type CallRecord = {
  id: string; day: string; time: string; duration: string; title: string; summary: string;
  tag: 'Routine' | 'Urgent' | 'Lost'; summaryStatus: CallDetail['summary_status'];
};
export type AlertRecord = {
  id: string; label: string; when: string; details: string; callId: string; icon: 'location' | 'conversation';
};
/** The part of a workspace that changes as calls come in. */
export type Activity = {
  calls: CallRecord[]; callCount: number; alerts: AlertRecord[]; reviewedIds: string[];
};
export type Workspace = Activity & { family: Family; parents: Parent[]; contacts: Contact[] };
export const PAGE_SIZE = 20;
export const CALL_FIELDS = 'call_id,parent_id,started_at,duration_seconds,urgency,summary_status,summary,topic,mood';
export function toCall(row: CallDetail): CallRecord {
  const date = new Date(row.started_at);
  // Hung up before anyone spoke: there is nothing to summarize, so it isn't an error.
  const endedEarly = row.summary_status === 'failed' && row.duration_seconds === 0;
  return {
    id: row.call_id,
    day: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
    time: date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    duration: `${Math.floor(row.duration_seconds / 60)}m ${row.duration_seconds % 60}s`,
    title: row.topic ?? (endedEarly ? 'Call ended early' : row.summary_status === 'processing' ? 'Summary processing' : row.summary_status === 'failed' ? 'Summary unavailable' : 'Conversation'),
    summary: row.summary_status === 'processing' ? 'This summary is still being prepared.'
      : endedEarly ? 'The call ended before a conversation started.'
      : row.summary_status === 'failed' ? 'The summary could not be generated.' : row.summary ?? 'No summary available.',
    tag: row.urgency === 'lost' ? 'Lost' : row.urgency === 'urgent' ? 'Urgent' : 'Routine',
    summaryStatus: row.summary_status,
  };
}

// Calls and alerts, for the first load and every refresh after it. call_details is
// a view that enforces RLS; family_id only scopes the workspace. Reads use the C03
// field list, never transcript/provider/billing columns. Realtime can't subscribe to
// a view, only to its base tables.
export async function loadActivity(client: SupabaseClient, familyId: string, page = 0): Promise<Activity> {
  const [calls, alerts, acknowledgments] = await Promise.all([
    client.from('call_details').select(CALL_FIELDS, { count: 'exact' }).eq('family_id', familyId)
      .order('started_at', { ascending: false }).order('call_id', { ascending: false })
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1),
    client.from('alerts').select('alert_id,call_id,type,reason,created_at').eq('family_id', familyId).order('created_at', { ascending: false }),
    client.from('acknowledgments').select('alert_id').eq('family_id', familyId),
  ]);
  for (const result of [calls, alerts, acknowledgments]) if (result.error) throw result.error;
  return {
    calls: ((calls.data ?? []) as unknown as CallDetail[]).map(toCall),
    callCount: calls.count ?? 0,
    alerts: ((alerts.data ?? []) as { alert_id: string; call_id: string; type: string; reason: string; created_at: string }[]).map(a => ({
      id: a.alert_id, callId: a.call_id, label: a.type === 'lost' ? 'Lost alert' : 'Urgent alert',
      details: a.reason, when: new Date(a.created_at).toLocaleString(), icon: a.type === 'lost' ? 'location' : 'conversation',
    })),
    reviewedIds: ((acknowledgments.data ?? []) as { alert_id: string }[]).map(a => a.alert_id),
  };
}

export async function loadWorkspace(client: SupabaseClient, family: Family, page = 0): Promise<Workspace> {
  const [parents, contacts, activity] = await Promise.all([
    client.from('parents').select('*').eq('family_id', family.family_id).order('parent_id'),
    client.from('contacts').select('contact_id,display_name,phone_number,priority').eq('family_id', family.family_id).order('priority'),
    loadActivity(client, family.family_id, page),
  ]);
  if (parents.error) throw parents.error;
  if (contacts.error) throw contacts.error;
  return { family, parents: parents.data ?? [], contacts: contacts.data as Contact[], ...activity };
}
