import type { CheckIn, Invite, Member, Notification, Project, ProjectCode, Prompt, Task } from '../data'

export interface WorkspaceDocument {
  schemaVersion: 1
  projects: Project[]
  tasks: Task[]
  prompts: Prompt[]
  checkins: CheckIn[]
  members: Member[]
  invites: Invite[]
  codes: ProjectCode[]
  notifications: Notification[]
}

export const emptyWorkspace = (): WorkspaceDocument => ({
  schemaVersion: 1, projects: [], tasks: [], prompts: [], checkins: [],
  members: [], invites: [], codes: [], notifications: [],
})

export function readWorkspace(value: unknown): WorkspaceDocument {
  if (!value || typeof value !== 'object') throw new Error('The saved workspace is invalid.')
  const doc = value as Record<string, unknown>
  if (doc.schemaVersion !== 1) throw new Error('This workspace uses an unsupported data version.')
  for (const field of Object.keys(emptyWorkspace()).filter((key) => key !== 'schemaVersion')) {
    if (!Array.isArray(doc[field]) || !doc[field].every((row: unknown) => row && typeof row === 'object' && typeof (row as { id?: unknown }).id === 'string')) {
      throw new Error(`The saved ${field} collection is invalid.`)
    }
  }
  return value as WorkspaceDocument
}
