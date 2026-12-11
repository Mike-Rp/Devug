import { BookMarked, Bug, House, MessageSquareText, ScrollText, Settings, SquareKanban, Workflow } from 'lucide-react'
import type { Route } from './store'
import { hasProjectFlow } from './lib/project-types'

export const NAV: { route: Route; label: string; icon: typeof House }[] = [
  { route: 'home', label: 'Home', icon: House },
  { route: 'board', label: 'Board', icon: SquareKanban },
  { route: 'flow', label: 'Flow', icon: Workflow },
  { route: 'bugs', label: 'Bugs', icon: Bug },
  { route: 'changelog', label: 'Changelog', icon: ScrollText },
  { route: 'vault', label: 'Prompt Vault', icon: BookMarked },
  { route: 'checkins', label: 'Daily updates', icon: MessageSquareText },
]
export const projectNavigation = (type?: string) => NAV.filter(item => item.route !== 'flow' || hasProjectFlow(type))
