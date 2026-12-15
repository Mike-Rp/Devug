import type { Prompt } from '../data'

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
