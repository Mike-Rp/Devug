import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import {
  ChevronDown, Command, House, LogOut, MoreHorizontal, Search, Settings, Settings2,
} from 'lucide-react'
import { ME, memberById } from './data'
import { NotificationsBell } from './notifications'
import { PROJECT_ROUTES, useIsMobile, useStore, type Route } from './store'
import { NoProjects, ViewAsSwitcher } from './projects'
import { Sidebar, SidebarBody, useNavShortcuts, useSidebarState, widthTransition } from './sidebar'
import { NAV } from './navigation'
import { Avatar, Kbd, MenuItem, Modal, Popover, cx } from './ui'

export { NAV }

/** One header shape for every page: title + subtitle on the left, page actions on the right. */
export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="font-display text-[28px] leading-tight font-semibold tracking-[-0.4px]">{title}</h1>
        {sub && <div className="mt-1 text-[14px] text-label2">{sub}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

const LABEL: Partial<Record<Route, string>> = { ...Object.fromEntries(NAV.map((n) => [n.route, n.label])), notifications: 'Notifications' }

/** "Project / Page" (or "Project / Back page / DVG-12" on a task page). */
function Breadcrumb() {
  const { route, backRoute, pageTaskId, go, projects, canAccess } = useStore()
  const parent = route === 'task' ? (LABEL[backRoute] ? backRoute : 'board') : null
  // Project settings / project links name the project in the URL, not the current one.
  if (route === 'project' || route === 'open') {
    const p = projects.find((x) => x.id === pageTaskId)
    const known = p && canAccess(p.id)
    return (
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[14px]">
        <span className="truncate px-1.5 text-label2">Devug Team</span>
        <Slash />
        <span className="flex min-w-0 items-center gap-1.5 truncate px-1.5 font-medium">{known && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />}{known ? p.name : 'Project'}</span>
        {route === 'project' && known && <><Slash /><span aria-current="page" className="truncate px-1.5 text-label2">Settings</span></>}
      </nav>
    )
  }
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[14px]">
      <ProjectSwitcher />
      <Slash />
      {parent ? (
        <>
          <button onClick={() => go(parent)} className="press truncate rounded-[8px] px-1.5 py-1 text-label2 hover:bg-white/6 hover:text-label">{LABEL[parent]}</button>
          <Slash />
          <span aria-current="page" className="truncate px-1.5 font-mono text-[13px] font-medium">{pageTaskId}</span>
        </>
      ) : (
        <span aria-current="page" className="truncate px-1.5 font-medium">{LABEL[route]}</span>
      )}
    </nav>
  )
}
const Slash = () => <span aria-hidden className="text-label3">/</span>

function useScrolled() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 2)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return scrolled
}

function ProjectSwitcher() {
  const { project, setProject, myProjects: projects, currentProject: p, isOwner, goWith } = useStore()
  const [open, setOpen] = useState(false)
  if (!p) return <span className="truncate px-1.5 text-[14px] font-medium text-label2">Devug Team</span>
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label={`Project: ${p.name}. Switch project`} className="press flex h-8 items-center gap-1 rounded-[8px] px-1.5 text-label2 hover:bg-white/6 hover:text-label">
        <span className="truncate text-[14px] font-medium">{p.name}</span>
        <ChevronDown className="h-3.5 w-3.5 text-label3" />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} align="left" className="w-64">
        <div className="px-2.5 pt-1.5 pb-1 text-[12px] text-label3">Devug Team · Projects</div>
        {projects.map((x) => (
          <MenuItem key={x.id} active={x.id === project} onClick={() => { setProject(x.id); setOpen(false) }}>
            <span className="flex h-6 w-6 items-center justify-center"><span className="h-2 w-2 rounded-full" style={{ background: x.color }} /></span>
            <span className="flex-1">{x.name}</span>
            <span className="font-mono text-[12px] text-label3">{x.progress}%</span>
          </MenuItem>
        ))}
        {isOwner && <>
          <div className="mx-2.5 my-1 h-px bg-sep" />
          <MenuItem onClick={() => { setOpen(false); goWith('project', p.id) }}><Settings2 className="h-4 w-4 text-label2" /> {p.name} settings</MenuItem>
        </>}
      </Popover>
    </div>
  )
}

function AvatarMenu({ size = 30 }: { size?: number }) {
  const { go, signOut } = useStore()
  const [open, setOpen] = useState(false)
  const me = memberById(ME)!
  return (
    <div className="relative">
      <button aria-label="Account" onClick={() => setOpen((o) => !o)} className="press inline-flex h-11 w-11 items-center justify-center rounded-full md:h-9 md:w-9">
        <Avatar id={ME} size={size} />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} className="w-56">
        <div className="px-2.5 pt-1.5 pb-2">
          <div className="text-[14px] font-semibold">{me.name}</div>
          <div className="font-mono text-[12px] text-label2">@{me.handle} · {me.role}</div>
        </div>
        <MenuItem onClick={() => { go('settings'); setOpen(false) }}><Settings className="h-4 w-4 text-label2" /> Settings</MenuItem>
        <MenuItem danger onClick={() => { void signOut() }}><LogOut className="h-4 w-4" /> Sign out</MenuItem>
      </Popover>
    </div>
  )
}

function TopBar() {
  const { setPaletteOpen } = useStore()
  const scrolled = useScrolled()
  return (
    <header className={cx('sticky top-0 z-30 pt-[env(safe-area-inset-top)] transition-[background-color,box-shadow] duration-200',
      scrolled ? 'bg-[#050506]/75 backdrop-blur-[30px] backdrop-saturate-150 shadow-[0_0.5px_0_rgba(255,255,255,0.12)]' : 'bg-transparent shadow-none')}>
      {/* Same centered container + padding as <main>, so edges line up with the cards. */}
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-2 px-4 md:px-6">
        <Breadcrumb />
        <div className="flex-1" />
        <ViewAsSwitcher />
        <button onClick={() => setPaletteOpen(true)} className="press hidden h-9 w-60 items-center gap-2 rounded-[10px] bg-white/[0.07] px-3 text-[13px] text-label3 hover:bg-white/10 lg:flex">
          <Search className="h-4 w-4 shrink-0" /> <span className="truncate">Search tasks, prompts…</span>
          <span className="ml-auto flex gap-0.5"><Kbd><Command className="h-3 w-3" /></Kbd><Kbd>K</Kbd></span>
        </button>
        <button aria-label="Search" onClick={() => setPaletteOpen(true)} className="press inline-flex h-10 w-10 items-center justify-center rounded-full text-label2 hover:bg-white/8 lg:hidden"><Search className="h-[18px] w-[18px]" /></button>
        <NotificationsBell />
        <AvatarMenu />
      </div>
    </header>
  )
}

function TabBar() {
  const { route, go, myProjects } = useStore()
  const none = myProjects.length === 0
  const [more, setMore] = useState(false)
  const tabs = [NAV[0], NAV[1], NAV[2], { ...NAV[4], label: 'Vault' }]
  const moreActive = ['changelog', 'checkins', 'settings'].includes(route)
  return (
    <>
      <nav className="material hairline-t fixed right-0 bottom-0 left-0 z-40 flex pb-[env(safe-area-inset-bottom)] md:hidden">
        {tabs.map((t) => (
          <TabItem key={t.route} icon={t.icon} label={t.label} active={route === t.route} onClick={() => go(t.route)} disabled={none} />
        ))}
        <TabItem icon={MoreHorizontal} label="More" active={moreActive} onClick={() => setMore(true)} />
      </nav>
      <Modal open={more} onClose={() => setMore(false)} title="Menu">
        <SidebarBody expanded touch onNavigate={() => setMore(false)} />
      </Modal>
    </>
  )
}

function TabItem({ icon: Icon, label, active, onClick, disabled }: { icon: typeof House; label: string; active: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} title={disabled ? 'Create or join a project first' : undefined} aria-current={active ? 'page' : undefined}
      className={cx('press flex h-[54px] flex-1 flex-col items-center justify-center gap-0.5 disabled:opacity-35', active && !disabled ? 'text-accent' : 'text-label2')}>
      <Icon className="h-6 w-6" />
      <span className="text-[10px] font-medium">{label}</span>
    </button>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const { route, myProjects, viewer } = useStore()
  const mobile = useIsMobile()
  const blocked = PROJECT_ROUTES.includes(route) && myProjects.length === 0
  const sb = useSidebarState()
  useNavShortcuts(sb.toggle)
  // Desktop pushes content (the centered container re-centers as the padding springs); tablet overlays.
  // Sidebar floats 12px from the window edges, so content starts after it plus the same gap.
  const offset = mobile ? 0 : (sb.desktop ? sb.width : 64) + 24
  return (
      <div className="relative min-h-dvh bg-[#050506]">
        {/* faint top-left glow + page grain, both behind content */}
        <div aria-hidden className="pointer-events-none fixed inset-0 z-0" style={{ background: 'radial-gradient(circle 600px at 0 0, rgba(10,132,255,0.08), transparent)' }} />
        <div aria-hidden className="grain pointer-events-none fixed inset-0 z-0" />
        <Sidebar expanded={sb.expanded} overlay={sb.tablet} toggle={sb.toggle} close={sb.close} />
        <motion.div className="relative z-[1]" initial={false} animate={{ paddingLeft: offset }} transition={widthTransition(sb.expanded)}>
          <TopBar />
          <main className="mx-auto max-w-[1280px] px-4 pt-6 pb-[calc(96px+env(safe-area-inset-bottom))] md:px-6 md:pb-6">
            <div key={`${route}-${viewer}-${blocked}`} className="animate-page-in">{blocked ? <NoProjects /> : children}</div>
          </main>
        </motion.div>
        <TabBar />
      </div>
  )
}
