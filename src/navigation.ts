import { BookMarked, Bug, House, PanelsTopLeft, MessageSquareText, ScrollText, SquareKanban, Workflow } from 'lucide-react';
import type { Route } from './store'
import { hasProjectFlow } from './lib/project-types'

export const NAV: { route: Route; label: string; icon: typeof House }[] = [
  { route: 'home', label: 'Home', icon: House },
  { route: 'board', label: 'Board', icon: SquareKanban },
  { route: 'flow', label: 'Flow', icon: Workflow },
  { route: 'planning', label: 'Planning', icon: PanelsTopLeft },
  { route: 'bugs', label: 'Bugs', icon: Bug },
  { route: 'changelog', label: 'Changelog', icon: ScrollText },
  { route: 'vault', label: 'Prompt Vault', icon: BookMarked },
  { route: 'checkins', label: 'Daily updates', icon: MessageSquareText },
]
export const projectNavigation = (type?: string, planning = false) => NAV.filter(item =>
  item.route === 'planning' ? planning : item.route !== 'flow' || hasProjectFlow(type))
