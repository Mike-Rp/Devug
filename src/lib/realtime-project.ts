import { useEffect, useState } from 'react'
import { useDatabase } from '../database'
import { supabase } from './supabase'
import { connectProjectChannel } from './project-channel'
import { notifyAttachments } from './attachment-events'

const EMPTY = new Set<string>()

/** One project channel serves every project screen, with no document payloads. */
export function useRealtimeProject(projectId: string) {
  const { session, refreshWorkspace, live } = useDatabase()
  const userId = session?.user.id
  const [presence, setPresence] = useState({ project: '', ids: EMPTY })
  const [connection, setConnection] = useState('CLOSED')
  useEffect(() => {
    if (!live || !supabase || !userId || !projectId) return
    const touch = () => { if (!document.hidden) void supabase!.rpc('touch_devug_presence').then(() => {}, () => {}) }
    touch()
    const heartbeat = setInterval(touch, 120000)
    const disconnect = connectProjectChannel(supabase, projectId, userId, {
      invalidate: refreshWorkspace,
      presence: ids => setPresence({ project: projectId, ids }),
      connection: setConnection,
      attachments: () => notifyAttachments(projectId),
    })
    return () => { clearInterval(heartbeat); disconnect() }
  }, [live, userId, projectId, refreshWorkspace])
  return { onlineIds: presence.project === projectId ? presence.ids : EMPTY, connection }
}
