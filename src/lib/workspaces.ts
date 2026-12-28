import type { Project } from '../data'

export type Workspace = { id: string; name: string }
export const defaultWorkspace = { id: 'default', name: 'Devug Team' }

function valid(value: unknown): value is Workspace {
  const item = value as Partial<Workspace> | null
  return typeof item?.id === 'string' && /^[a-f0-9-]{36}$/i.test(item.id)
    && typeof item.name === 'string' && !!item.name.trim() && item.name.length <= 60
}

export function projectWorkspace(project: Project) {
  return valid(project.workspace) ? project.workspace : defaultWorkspace
}

// The owner catalog remembers empty groups. Membership always comes from project access.
export function workspaceList(projects: Project[], owner: boolean, catalog: unknown) {
  const entries = new Map<string, Workspace>()
  if (owner || !projects.length) entries.set(defaultWorkspace.id, defaultWorkspace)
  if (owner && Array.isArray(catalog)) {
    for (const item of catalog) if (valid(item)) entries.set(item.id, { id: item.id, name: item.name })
  }
  for (const project of projects) {
    const item = projectWorkspace(project)
    entries.set(item.id, item)
  }
  return [...entries.values()]
}

export function newWorkspace(raw: string, existing: Workspace[]) {
  const name = raw.trim().replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 60) throw new Error('Use 2 to 60 characters for the workspace name.')
  if (existing.some(item => item.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('A workspace with this name already exists.')
  }
  return { id: crypto.randomUUID(), name }
}
