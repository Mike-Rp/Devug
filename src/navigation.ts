import { BookMarked, Bug, House, MessageSquareText, ScrollText, Settings, SquareKanban } from 'lucide-react'
import type { Route } from './store'

export const NAV: { route: Route; label: string; icon: typeof House }[] = [
  { route: 'home', label: 'Home', icon: House },
  { route: 'board', label: 'Board', icon: SquareKanban },
  { route: 'bugs', label: 'Bugs', icon: Bug },
  { route: 'changelog', label: 'Changelog', icon: ScrollText },
  { route: 'vault', label: 'Prompt Vault', icon: BookMarked },
  { route: 'checkins', label: 'Daily updates', icon: MessageSquareText },
  { route: 'settings', label: 'Settings', icon: Settings },
]
