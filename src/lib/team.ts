import { supabase } from './supabase'
import type { WorkspaceDocument } from './workspace'
import type { Invite, ProjectCode } from '../data'

export type InviteCheck = { status: 'valid' | 'invalid' | 'expired' | 'locked' | 'joined' | 'already_member'; kind?: import('./invite-context').InviteKind; remaining?: number; retryAfter?: number; project?: import('../data').Project }
export interface CreatedInvite { code: string; invite: Invite & ProjectCode }
export interface InviteOptions { kind: 'project'; name?: string; project?: string; maxUses?: number; hours?: number }
export { PENDING_PROJECT_INVITE } from './invite-context'

/**
 * Call an authenticated RPC; the server remains responsible for authorization.
 * Preserve database error codes for callers without logging sensitive parameters.
 */
export async function teamRpc<T>(name: string, parameters?: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Database connection is not configured.')
  const { data, error } = await supabase.rpc(name, parameters)
  if (error) throw Object.assign(new Error(error.message), { code: error.code })
  return data as T
}

const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().filter(key => (value as Record<string, unknown>)[key] !== undefined).map(key => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(',')}}`
  return JSON.stringify(value)
}
type Collection = 'projects' | 'tasks' | 'prompts' | 'checkins' | 'notifications'
export interface RecordChange { collection: Collection; id: string; before: unknown; after: unknown }
/**
 * Build ID-based record changes for server comparison against previous values.
 * Exclude derived prompt votes and order project creation before dependent records
 * (deletion after them). This diff is not an authorization decision.
 */
export function workspaceChanges(before: WorkspaceDocument, after: WorkspaceDocument): RecordChange[] {
  const changes: RecordChange[] = []
  for (const collection of ['projects', 'tasks', 'prompts', 'checkins', 'notifications'] as const) {
    const normalize = (record: { id: string }) => {
      const clean = JSON.parse(JSON.stringify(record))
      if (collection === 'prompts') { delete clean.upvotes; delete clean.upvoted }
      return clean
    }
    const previous = new Map(before[collection].map(record => [record.id, normalize(record)]))
    const next = new Map(after[collection].map(record => [record.id, normalize(record)]))
    for (const id of new Set([...previous.keys(), ...next.keys()])) {
      const oldRecord = previous.get(id) ?? null
      const newRecord = next.get(id) ?? null
      if (canonical(oldRecord) !== canonical(newRecord)) changes.push({ collection, id, before: oldRecord, after: newRecord })
    }
  }
  // New projects precede their tasks; deleted projects follow dependent record removals.
  return changes.sort((a, b) => (a.collection === 'projects' ? a.after ? -1 : 1 : 0) - (b.collection === 'projects' ? b.after ? -1 : 1 : 0))
}
