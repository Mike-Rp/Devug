const listeners = new Map<string, Set<() => void>>()
export function notifyAttachments(project: string) { listeners.get(project)?.forEach(refresh => refresh()) }
export function watchAttachments(project: string, refresh: () => void) {
  const group = listeners.get(project) ?? new Set<() => void>()
  group.add(refresh); listeners.set(project, group)
  return () => { group.delete(refresh); if (!group.size) listeners.delete(project) }
}
