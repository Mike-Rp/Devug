import AppErrorBoundary from './components/AppErrorBoundary'
import SettingsModal from './components/SettingsModal'
import ProfileCard from './components/ProfileCard'
import { MotionConfig } from 'motion/react'
import { lazy, Suspense, useEffect } from 'react'
import { StoreProvider, useStore } from './store'
import { Shell } from './shell'
import { CheckinModal, CommandPalette, NewTaskModal } from './overlays'
import { PromptEditor } from './components/PromptEditor'
import { PromptDetailModal, TaskDetailModal, TaskPage } from './details'
import { Toasts } from './ui'
import Landing from './screens/Landing'
import LegalPage from './screens/Legal'
import { legalLinks } from './components/LegalLinks'
import { Login } from './screens/Auth'
import Dashboard from './screens/Dashboard'
import Board from './screens/Board'
import Bugs from './screens/Bugs'
import Changelog from './screens/Changelog'
import Vault from './screens/Vault'
import Checkins from './screens/Checkins'
import { NotificationsPage } from './notifications'
import { FreshProjectInvite, JoinProjectModal, OpenProject, ProjectSettings } from './projects'
import { DatabaseProvider, useDatabase } from './database'
import DatabaseAuth from './screens/DatabaseAuth'
import DashboardPreview from './screens/landing/DashboardPreview'
import InviteJoin from './screens/InviteJoin'
import { pendingInvite } from './lib/invite-context'
import ProfileSetup from './screens/ProfileSetup'

const Planning = lazy(() => import('./screens/Planning'))
const Flow = lazy(() => import('./screens/Flow'))

export function Router() {
  const s = useStore()
  const { route } = s
  const database = useDatabase()
  if (database.live && database.authError && route === 'login') return <DatabaseAuth key="login" />
  if (database.live && database.recovery) return <DatabaseAuth />
  const me = database.initial?.members.find(member => member.id === database.session?.user.id)
  if (database.live && database.session && me?.onboarded === false) return <ProfileSetup member={me} />
  if (database.live && !database.session && route !== 'login' && route !== 'task' && pendingInvite('project')) return <InviteJoin />
  if (database.live && database.session && route === 'task' && database.access === 'invite_required') return <main className="mx-auto max-w-5xl px-6 py-12"><TaskPage /></main>
  if (database.live && database.session && database.access === 'invite_required') return <InviteJoin />
  if (database.live && database.session && database.accessNotice && !database.initial?.projects.length) return <InviteJoin />
  if (route === 'landing') return database.live && database.session ? <DashboardEntry /> : <Landing />
  if (database.live && !database.session) return route === 'join' ? <InviteJoin /> : <DatabaseAuth key={route} />
  if (database.live && (route === 'login' || route === 'join')) return <DashboardEntry />
  if (route === 'login') return <Login />
  if (route === 'join') return <InviteJoin />
  const page = { home: <Dashboard />, board: <Board />, planning: <Suspense fallback={<p className="p-6 text-sm text-label2">Opening Planning...</p>}><Planning /></Suspense>, flow: <Suspense fallback={<p className="p-6 text-sm text-label2">Opening Flow…</p>}><Flow /></Suspense>, bugs: <Bugs />, changelog: <Changelog />, vault: <Vault />, checkins: <Checkins />, settings: null, notifications: <NotificationsPage />, task: <TaskPage />, project: <ProjectSettings />, open: <OpenProject /> }[route]
  return (
    <>
      <Shell>
        <AppErrorBoundary resetKey={JSON.stringify([route, s.project, s.pageTaskId])}>{page}</AppErrorBoundary>
      </Shell>
      <AppErrorBoundary onDismiss={() => s.setOpenTaskId(null)}><TaskDetailModal /></AppErrorBoundary>
      <AppErrorBoundary onDismiss={() => s.setOpenPromptId(null)}><PromptDetailModal /></AppErrorBoundary>
      <AppErrorBoundary onDismiss={() => s.setNewTask(null)}><NewTaskModal /></AppErrorBoundary>
      <AppErrorBoundary onDismiss={() => s.setNewPromptOpen(false)}>
        {s.newPromptOpen && <PromptEditor request={s.newPromptOpen} />}
      </AppErrorBoundary>
      <AppErrorBoundary onDismiss={() => s.setCheckinOpen(false)}><CheckinModal /></AppErrorBoundary>
      <AppErrorBoundary onDismiss={() => s.setPaletteOpen(false)}><CommandPalette /></AppErrorBoundary>
      <AppErrorBoundary onDismiss={() => s.setFreshProjectInvite(null)}><FreshProjectInvite /></AppErrorBoundary>
      <AppErrorBoundary onDismiss={() => s.setSettingsSection(null)}><SettingsModal /></AppErrorBoundary>
      <AppErrorBoundary onDismiss={() => s.setProfileCard(null)}><ProfileCard /></AppErrorBoundary>
    </>
  )
}

function DashboardEntry() {
  const { route, go, openJoinModal } = useStore()
  useEffect(() => { if (route === 'join') openJoinModal(); go('home') }, [go, route, openJoinModal])
  return null
}

function JoinDialog() {
  const { setJoinModalOpen } = useStore()
  return <AppErrorBoundary onDismiss={() => setJoinModalOpen(false)}><JoinProjectModal /></AppErrorBoundary>
}

function AccountWorkspace() {
  const { session } = useDatabase()
  return <StoreProvider key={session?.user.id ?? 'signed-out'}><Router /><JoinDialog /><Toasts /></StoreProvider>
}

export default function App() {
  // Public documents also need to open when the workspace or auth service is unavailable.
  const path = window.location.pathname.replace(/\/$/, '')
  const legal = legalLinks.find(link => link.path === path)
  if (legal) return <LegalPage current={legal} />
  if (new URLSearchParams(window.location.search).get('preview') === 'dashboard') return <DashboardPreview />
  return (
    <MotionConfig reducedMotion="user">
      <DatabaseProvider><AccountWorkspace /></DatabaseProvider>
    </MotionConfig>
  )
}
