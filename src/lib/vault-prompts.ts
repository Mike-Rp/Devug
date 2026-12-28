import type { Prompt } from '../data'

export function promptEntries(items: readonly Prompt[], prompt: Prompt) {
  return items.filter(item => item.author === prompt.author &&
    (item.id === prompt.id || (prompt.shareGroup && item.shareGroup === prompt.shareGroup)))
}

type Draft = Pick<Prompt, 'title' | 'description' | 'tags' | 'skill'> & { body: string; projects: string[] }

type PromptActions = {
  throttle: () => boolean
  setPrompts: (items: Prompt[]) => void
  setNewPromptOpen: (open: false) => void
  toast: (message: string) => void
}

export function submitPrompt(actions: PromptActions, items: Prompt[], author: string, original: Prompt | undefined, draft: Draft | null) {
  if (draft && (!draft.title.trim() || !draft.body.trim())) return
  if (!actions.throttle()) return
  const date = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const next = changePrompt(items, author, original, draft && { ...draft, title: draft.title.trim() }, date)
  if (next === items) return
  actions.setPrompts(next)
  actions.setNewPromptOpen(false)
  actions.toast(!draft ? 'Prompt deleted' : original ? 'Prompt updated' : 'Prompt saved to Vault')
}

// Use one workspace batch. The server checks each entry's author and project membership.
export function changePrompt(items: Prompt[], author: string, original: Prompt | undefined, draft: Draft | null, date: string) {
  if (original && (original.author !== author || !items.some(p => p.id === original.id && p.author === author))) return items
  const group = original ? promptEntries(items, original) : []
  if (!draft) return items.filter(p => !group.includes(p))

  const { body, projects, ...fields } = draft
  const targets = projects.length ? Array.from(new Set(projects)) : [undefined]
  const shareGroup = original?.shareGroup ?? crypto.randomUUID()
  const entries = targets.map((project): Prompt => {
    // Only existing recipients keep their earlier versions and votes.
    const previous = project ? group.find(item => item.visibility === 'Project' && item.project === project) : group.find(item => item.id === original?.id)
    const versions = previous?.versions ?? []
    const latest = versions[0]
    return {
      ...previous, ...fields, author, project, shareGroup,
      id: previous?.id ?? 'p' + crypto.randomUUID(),
      visibility: project ? 'Project' : 'Private',
      upvotes: previous?.upvotes ?? 0, upvoted: previous?.upvoted ?? false,
      versions: latest?.body === body ? versions : [
        { v: (latest?.v ?? 0) + 1, date, body, note: latest ? 'Updated prompt' : 'First version' },
        ...versions,
      ],
    }
  })
  const existing = new Map(entries.map(entry => [entry.id, entry]))
  return [
    ...entries.filter(entry => !group.some(old => old.id === entry.id)),
    ...items.flatMap(item => group.includes(item) ? existing.get(item.id) ?? [] : item),
  ]
}

/** Scope already-authorized prompts to this project while keeping the viewer's private vault. */
export function projectVault(prompts: readonly Prompt[], projectId: string, viewerId: string) {
  const items = prompts.filter(prompt => prompt.visibility === 'Private'
    ? prompt.author === viewerId
    : Boolean(projectId) && prompt.project === projectId)
  return {
    prompts: items,
    counts: {
      All: items.length,
      Mine: items.filter(prompt => prompt.author === viewerId).length,
      Shared: items.filter(prompt => prompt.visibility === 'Project').length,
      Skills: items.filter(prompt => prompt.skill).length,
    },
  }
}
