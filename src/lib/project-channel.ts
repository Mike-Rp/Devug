import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Subscribe to one authorized private project channel and track user presence.
 * Events invalidate authorized snapshots instead of publishing workspace contents;
 * successful subscriptions also refresh data after reconnects. The returned cleanup
 * disables callbacks before removing the channel, including late socket events.
 */
export function connectProjectChannel(client: SupabaseClient, projectId: string, userId: string, callbacks: {
  invalidate: () => void; presence: (ids: Set<string>) => void; connection: (status: string) => void; attachments?: () => void
}) {
  let active = true
  const channel = client.channel(`devug:project:${projectId}`, { config: { private: true, presence: { key: userId } } })
  const syncPresence = () => {
    if (!active) return
    const ids = new Set<string>()
    for (const entries of Object.values(channel.presenceState<{ user_id: string }>())) {
      for (const entry of entries) if (typeof entry.user_id === 'string') ids.add(entry.user_id)
    }
    callbacks.presence(ids)
  }
  channel.on('postgres_changes', { event: '*', schema: 'public', table: 'devug_project_events', filter: `project_id=eq.${projectId}` }, () => {
    if (active) { callbacks.invalidate(); callbacks.attachments?.() }
  }).on('postgres_changes', { event: '*', schema: 'public', table: 'task_attachments', filter: `project_id=eq.${projectId}` }, () => {
    if (active) callbacks.attachments?.()
  }).on('presence', { event: 'sync' }, syncPresence)
    .on('presence', { event: 'join' }, syncPresence)
    .on('presence', { event: 'leave' }, syncPresence)
    .subscribe(status => {
      if (!active) return
      callbacks.connection(status)
      if (status === 'SUBSCRIBED') { void Promise.resolve(channel.track({ user_id: userId })).catch(() => { /* Presence retries on the next subscription. */ }); callbacks.invalidate(); callbacks.attachments?.() }
      else callbacks.presence(new Set())
    })
  return () => { active = false; void Promise.resolve(client.removeChannel(channel)).catch(() => { /* Late callbacks are already disabled. */ }) }
}
