import { MotionConfig } from 'motion/react'
import { StoreProvider, useStore } from './store'
import { Shell } from './shell'
import { CheckinModal, CommandPalette, NewPromptModal, NewTaskModal } from './overlays'
import { PromptDetailModal, TaskDetailModal, TaskPage } from './details'
import { Toasts } from './ui'
import Landing from './screens/Landing'
import { Join, Login } from './screens/Auth'
import Dashboard from './screens/Dashboard'
import Board from './screens/Board'
import Bugs from './screens/Bugs'
import Changelog from './screens/Changelog'
import Vault from './screens/Vault'
import Checkins from './screens/Checkins'
import Settings from './screens/Settings'
import { NotificationsPage } from './notifications'
import { OpenProject, ProjectSettings } from './projects'

function Router() {
  const { route } = useStore()
  if (route === 'landing') return <Landing />
  if (route === 'login') return <Login />
  if (route === 'join') return <Join />
  const page = { home: <Dashboard />, board: <Board />, bugs: <Bugs />, changelog: <Changelog />, vault: <Vault />, checkins: <Checkins />, settings: <Settings />, notifications: <NotificationsPage />, task: <TaskPage />, project: <ProjectSettings />, open: <OpenProject /> }[route]
  return (
    <>
      <Shell>{page}</Shell>
      <TaskDetailModal />
      <PromptDetailModal />
      <NewTaskModal />
      <NewPromptModal />
      <CheckinModal />
      <CommandPalette />
    </>
  )
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <StoreProvider>
        <Router />
        <Toasts />
      </StoreProvider>
    </MotionConfig>
  )
}
