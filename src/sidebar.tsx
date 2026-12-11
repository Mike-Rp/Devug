import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Folder, KeyRound, LogOut, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Plus, Settings, Settings2 } from 'lucide-react'
import { ME, memberById } from './data'
import { useMedia, useProjectTasks, useStore, type Route } from './store'
import { Avatar, LogoMark, MenuItem, Popover, Wordmark, cx } from './ui'
import { CreateProjectModal, JoinProjectModal, MemberStack } from './projects'

import { NAV } from './navigation'
export { NAV } from './navigation'

export const SHORTCUTS: Record<string, Route> = { h: 'home', b: 'board', u: 'bugs', c: 'changelog', v: 'vault', k: 'checkins', s: 'settings' }
const KEY_FOR: Partial<Record<Route, string>> = Object.fromEntries(Object.entries(SHORTCUTS).map(([k, r]) => [r, `G ${k.toUpperCase()}`]))

const W_COLLAPSED = 64
const W_EXPANDED = 240
const STORAGE_KEY = 'devug.sidebar.expanded'
/** Labels leave first; the rail and content then share the same 200ms tween. */
export const widthTransition = (expanded: boolean) => ({ type: 'tween' as const, ease: [0.22, 1, 0.36, 1] as const, duration: 0.2, delay: expanded ? 0 : 0.08 })

/* ---------------- State ---------------- */

export function useSidebarState() {
  const { preview } = useStore()
  const storageKey = `${STORAGE_KEY}:${ME}`
  const desktop = useMedia('(min-width: 1280px)')
  const tablet = useMedia('(min-width: 768px) and (max-width: 1279px)')
  const [stored, setStored] = useState(() => {
    try { return preview || localStorage.getItem(storageKey) !== '0' } catch { return true }
  })
  const [overlayOpen, setOverlayOpen] = useState(false)
  // Desktop restores the remembered state; tablet always starts collapsed.
  const expanded = desktop ? stored : tablet ? overlayOpen : false
  useEffect(() => { if (!tablet) setOverlayOpen(false) }, [tablet])

  const toggle = useCallback(() => {
    if (desktop) setStored((v) => {
      if (!preview) { try { localStorage.setItem(storageKey, v ? '0' : '1') } catch { /* Keep the current session usable when storage is blocked. */ } }
      return !v
    })
    else if (tablet) setOverlayOpen((v) => !v)
  }, [desktop, tablet, preview, storageKey])
  const close = useCallback(() => setOverlayOpen(false), [])
  return { expanded, desktop, tablet, toggle, close, width: expanded ? W_EXPANDED : W_COLLAPSED }
}

/** ⌘B / Ctrl+B toggles the sidebar; "G then key" jumps between pages. */
export function useNavShortcuts(toggle: () => void) {
  const { go } = useStore()
  const gAt = useRef(0)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); toggle(); return }
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest?.('input, textarea, select, [contenteditable="true"]')) return
      const k = e.key.toLowerCase()
      if (k === 'g') { gAt.current = Date.now(); return }
      if (Date.now() - gAt.current < 1200 && SHORTCUTS[k]) { e.preventDefault(); gAt.current = 0; go(SHORTCUTS[k]) }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [toggle, go])
}

function useBadges() {
  const s = useStore()
  const tasks = useProjectTasks()
  return {
    board: tasks.filter((t) => t.status !== 'Done').length,
    bugs: tasks.filter((t) => t.type === 'Bug' && t.status !== 'Done').length,
    checkins: s.checkins.filter((c) => c.day === 'Today' && c.member !== ME && !s.seenCheckins.includes(c.id)).length,
  }
}

/* ---------------- Pieces ---------------- */

/** Label content: fades + slides 4px in after the width settles, fades out first on collapse. */
function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.span
      className={cx('flex min-w-0 flex-1 items-center overflow-hidden whitespace-nowrap', className)}
      initial={{ opacity: 0, x: -4 }}
      animate={{ opacity: 1, x: 0, transition: { delay: 0.2, duration: 0.15, ease: 'easeOut' } }}
      exit={{ opacity: 0, transition: { duration: 0.08 } }}
    >
      {children}
    </motion.span>
  )
}

function Tooltip({ label, shortcut }: { label: string; shortcut?: string }) {
  return (
    <span className="menu-material pointer-events-none absolute top-1/2 left-[calc(100%+14px)] z-50 flex -translate-y-1/2 items-center gap-3 !rounded-[6px] !px-2.5 !py-1.5 text-[12px] font-medium whitespace-nowrap text-label opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
      {label}
      {shortcut && <span className="font-mono text-[11px] tracking-[0.12em] text-label3">{shortcut}</span>}
    </span>
  )
}

const NO_PROJECT_HINT = 'Create or join a project first'

function Row({ icon, label, active, expanded, onClick, badge, dot, shortcut, touch, disabled }: {
  icon: ReactNode; label: string; active?: boolean; expanded: boolean; onClick: () => void
  badge?: ReactNode; dot?: ReactNode; shortcut?: string; touch?: boolean; disabled?: boolean
}) {
  return (
    <button
      onClick={disabled ? undefined : onClick}
      aria-label={expanded ? undefined : label}
      aria-current={active ? 'page' : undefined}
      aria-disabled={disabled || undefined}
      className={cx(
        'group relative flex w-full shrink-0 items-center gap-3 rounded-[10px] px-[10px] text-left transition-colors duration-150',
        touch ? 'h-11' : 'h-9',
        disabled ? 'cursor-not-allowed text-label2 opacity-40' : active ? 'press bg-accent/15 text-accent' : 'press text-label2 hover:bg-white/6 hover:text-label',
      )}
    >
      <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
        {icon}
        {!expanded && dot}
      </span>
      <AnimatePresence initial={false}>
        {expanded && (
          <Reveal key="l">
            <span className={cx('truncate text-[14px] font-medium', active ? 'text-accent' : 'text-label')}>{label}</span>
            {badge && <span className="ml-auto pl-2">{badge}</span>}
          </Reveal>
        )}
      </AnimatePresence>
      {disabled ? (!touch && <Tooltip label={expanded ? NO_PROJECT_HINT : `${label} · ${NO_PROJECT_HINT}`} />) : !expanded && <Tooltip label={label} shortcut={shortcut} />}
    </button>
  )
}

const CountBadge = ({ n }: { n: number }) => <span className="font-mono text-[12px] text-label3 tabular-nums">{n}</span>

function WorkspaceSwitcher({ onNavigate }: { onNavigate?: () => void }) {
  const s = useStore()
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="press flex w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left hover:bg-white/6">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-elev text-[12px] font-semibold">DT</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 text-[14px] font-medium">Devug Team <ChevronDown className="h-3.5 w-3.5 text-label3" /></span>
          <span className="block text-[12px] text-label3">{s.myProjects.length} project{s.myProjects.length === 1 ? '' : 's'}</span>
        </span>
      </button>
      <Popover open={open} onClose={() => setOpen(false)} align="left" className="w-[216px]">
        <div className="px-2.5 pt-1.5 pb-1 text-[12px] text-label3">Workspaces</div>
        <MenuItem active onClick={() => setOpen(false)}>
          <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-elev text-[10px] font-semibold">DT</span> Devug Team
        </MenuItem>
        <div className="mx-2.5 my-1 h-px bg-sep" />
        <MenuItem onClick={() => { setOpen(false); onNavigate?.(); s.go('join') }}><KeyRound className="h-4 w-4 text-label2" /> Join with invite code</MenuItem>
      </Popover>
    </div>
  )
}

function ProjectList({ onPick, onNew, onJoin }: { onPick: () => void; onNew: () => void; onJoin: () => void }) {
  const s = useStore()
  const action = 'press flex h-9 w-full items-center gap-3 rounded-[10px] px-[10px] text-left text-[14px] text-label2 hover:bg-white/6 hover:text-label'
  return (
    <>
      <AnimatePresence initial={false}>
        {s.myProjects.map((p) => {
          const on = p.id === s.project && s.route !== 'project'
          const lit = s.highlightProject === p.id
          return (
            <motion.div key={p.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="group/p relative">
              <button onClick={() => { s.setProject(p.id); if (s.route === 'project' || s.route === 'open' || s.route === 'task') s.go('home'); onPick() }} aria-pressed={on}
                className={cx('press relative flex h-9 w-full items-center gap-3 overflow-hidden rounded-[10px] px-[10px] text-left transition-colors', on ? 'bg-white/[0.07]' : 'hover:bg-white/6')}>
                {lit && <motion.span aria-hidden className="absolute inset-0 rounded-[10px] bg-accent/25" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 2.2, ease: 'easeOut' }} />}
                <span className="relative flex h-5 w-5 shrink-0 items-center justify-center"><span className="h-2 w-2 rounded-full" style={{ background: p.color }} /></span>
                <span className={cx('relative min-w-0 flex-1 truncate text-[14px]', on ? 'font-medium text-label' : 'text-label2')}>{p.name}</span>
                <span className={cx('relative font-mono text-[12px] text-label3 tabular-nums', s.isOwner && 'group-hover/p:opacity-0')}>{p.progress}%</span>
              </button>
              {/* Owner: who's in it, plus a shortcut to project settings */}
              {s.isOwner && (
                <span className="pointer-events-none absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-1 opacity-0 transition-opacity group-hover/p:pointer-events-auto group-hover/p:opacity-100">
                  <MemberStack ids={p.members} size={18} max={3} />
                  <button aria-label={`${p.name} settings`} title="Project settings" onClick={() => { s.goWith('project', p.id); onPick() }}
                    className="press inline-flex h-7 w-7 items-center justify-center rounded-full text-label3 hover:bg-white/10 hover:text-label"><Settings2 className="h-3.5 w-3.5" /></button>
                </span>
              )}
            </motion.div>
          )
        })}
      </AnimatePresence>
      {s.myProjects.length === 0 && <div className="px-[10px] py-1.5 text-[13px] text-label3">No projects yet</div>}
      <div className="mt-1 flex flex-col gap-0.5">
        {s.isOwner && (
          <button onClick={onNew} className={action}><span className="flex h-5 w-5 shrink-0 items-center justify-center"><Plus className="h-4 w-4" /></span> New project</button>
        )}
        {!s.preview && <button onClick={onJoin} className={action}><span className="flex h-5 w-5 shrink-0 items-center justify-center"><KeyRound className="h-4 w-4" /></span> Join with code</button>}
      </div>
    </>
  )
}

function UserCard({ expanded, onNavigate }: { expanded: boolean; onNavigate?: () => void }) {
  const s = useStore()
  const [open, setOpen] = useState(false)
  const me = memberById(ME)!
  const menu = (
    <Popover open={open} onClose={() => setOpen(false)} align={expanded ? 'up' : 'side-end'} className="w-52">
      <div className="px-2.5 pt-1.5 pb-2">
        <div className="text-[14px] font-semibold">{me.name}</div>
        <div className="font-mono text-[12px] text-label2">@{me.handle}</div>
      </div>
      <MenuItem onClick={() => { setOpen(false); onNavigate?.(); s.go('settings') }}><Settings className="h-4 w-4 text-label2" /> Settings</MenuItem>
      <MenuItem danger onClick={() => { onNavigate?.(); void s.signOut() }}><LogOut className="h-4 w-4" /> Sign out</MenuItem>
    </Popover>
  )
  if (!expanded) {
    return (
      <div className="relative flex justify-center">
        <button aria-label="Account" onClick={() => setOpen((o) => !o)} className="group press relative flex h-10 w-10 items-center justify-center rounded-full">
          <Avatar id={ME} size={32} />
          {!open && <Tooltip label={`${me.first} · ${me.role}`} />}
        </button>
        {menu}
      </div>
    )
  }
  return (
    <div className="relative">
      <div className="flex items-center gap-3 rounded-[12px] bg-white/[0.04] p-2">
        <Avatar id={ME} size={32} />
        <Reveal className="flex-col !items-start">
          <span className="text-[14px] leading-tight font-medium">{me.name}</span>
          <span className="text-[12px] leading-tight text-label3">{me.role}</span>
        </Reveal>
        <button aria-label="Account menu" onClick={() => setOpen((o) => !o)} className="press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-label2 hover:bg-white/8 hover:text-label">
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>
      {menu}
    </div>
  )
}

/* ---------------- Body (shared by rail, overlay and mobile sheet) ---------------- */

export function SidebarBody({ expanded, onNavigate, touch = false, onToggle }: { expanded: boolean; onNavigate?: () => void; touch?: boolean; onToggle?: () => void }) {
  const s = useStore()
  const badges = useBadges()
  const [projOpen, setProjOpen] = useState(false)
  const [newProject, setNewProject] = useState(false)
  const [joining, setJoining] = useState(false)
  const nav = (r: Route) => { s.go(r); onNavigate?.() }
  const noProjects = s.myProjects.length === 0

  const badgeFor = (r: Route) => {
    if (r === 'board') return <CountBadge n={badges.board} />
    if (r === 'bugs' && badges.bugs) return <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-bug/18 px-1.5 font-mono text-[11px] font-semibold text-bug tabular-nums">{badges.bugs}</span>
    if (r === 'checkins' && badges.checkins) return <span className="inline-flex items-center gap-1.5 font-mono text-[12px] text-accent tabular-nums"><span className="h-1.5 w-1.5 rounded-full bg-accent" />{badges.checkins}</span>
    return null
  }
  const dotFor = (r: Route) => {
    if (r === 'bugs' && badges.bugs) return <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-bug ring-2 ring-[#1c1c1e]" />
    if (r === 'checkins' && badges.checkins) return <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-accent ring-2 ring-[#1c1c1e]" />
    return null
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className={cx('flex flex-col gap-3', touch ? 'mb-4' : 'mb-5')}>
        {!touch && (
          <div className="flex h-10 items-center gap-2">
            {!expanded && onToggle ? (
              <button type="button" onClick={onToggle} aria-label="Expand sidebar" aria-expanded={false} aria-controls="devug-sidebar" className="group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-accent">
                <span className="inline-flex transition-opacity duration-150 group-hover:opacity-0 group-focus-visible:opacity-0"><LogoMark size={34} /></span>
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-label2 opacity-0 transition-opacity duration-150 group-hover:text-white group-hover:opacity-100 group-focus-visible:text-white group-focus-visible:opacity-100"><PanelLeftOpen className="h-[18px] w-[18px]" /></span>
                <Tooltip label="Expand sidebar" shortcut="⌘B" />
              </button>
            ) : (
              <button type="button" onClick={() => nav('home')} className="press flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] px-[3px]" aria-label="Devug home">
                <LogoMark size={34} />
                <AnimatePresence initial={false}>{expanded && <Reveal key="w"><Wordmark className="text-[18px]" /></Reveal>}</AnimatePresence>
              </button>
            )}
            {expanded && onToggle && <button type="button" onClick={onToggle} aria-label="Collapse sidebar" aria-expanded={true} aria-controls="devug-sidebar" className="group relative flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-label2 outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-accent">
              <PanelLeftClose className="h-[18px] w-[18px]" />
              <Tooltip label="Collapse sidebar" shortcut="⌘B" />
            </button>}
          </div>
        )}
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div key="ws" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, transition: { height: { type: 'spring', bounce: 0, duration: 0.25 }, opacity: { delay: 0.18, duration: 0.18 } } }}
              exit={{ height: 0, opacity: 0, transition: { opacity: { duration: 0.08 }, height: { delay: 0.06, duration: 0.2 } } }}>
              <WorkspaceSwitcher onNavigate={onNavigate} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Nav */}
      <nav className="flex flex-col gap-1">
        {NAV.slice(0, 6).map((n) => (
          <Row key={n.route} touch={touch} expanded={expanded} label={n.label} active={s.route === n.route} shortcut={KEY_FOR[n.route]}
            icon={<n.icon className={cx('h-5 w-5', s.route === n.route ? 'text-accent' : '')} />}
            badge={noProjects ? null : badgeFor(n.route)} dot={noProjects ? null : dotFor(n.route)} onClick={() => nav(n.route)}
            disabled={noProjects} />
        ))}
      </nav>

      {/* Projects */}
      <div className="mt-6">
        <AnimatePresence initial={false} mode="wait">
        {expanded ? (
          <motion.div key="project-list" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.2, duration: 0.15 } }} exit={{ opacity: 0, transition: { duration: 0.08 } }}>
            <Reveal className="mb-1.5 h-5 px-[10px]"><span className="text-[12px] font-medium tracking-wide text-label3 uppercase">Projects</span></Reveal>
            <motion.div className="flex flex-col gap-0.5" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.18, duration: 0.18 } }}>
              <ProjectList onPick={() => onNavigate?.()} onNew={() => setNewProject(true)} onJoin={() => setJoining(true)} />
            </motion.div>
          </motion.div>
        ) : (
          <motion.div key="project-icons" className="flex flex-col gap-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }}>
            <div className="relative">
            <Row expanded={false} label="Projects" icon={<Folder className="h-5 w-5" />} onClick={() => setProjOpen((o) => !o)} active={false} />
            <Popover open={projOpen} onClose={() => setProjOpen(false)} align="side-start" className="w-60">
              <div className="px-[10px] pt-1.5 pb-1 text-[12px] font-medium tracking-wide text-label3 uppercase">Projects</div>
              <ProjectList onPick={() => setProjOpen(false)} onNew={() => { setProjOpen(false); setNewProject(true) }} onJoin={() => { setProjOpen(false); setJoining(true) }} />
            </Popover>
            </div>
            <Row touch={touch} expanded={false} label="Join with code" icon={<KeyRound className="h-5 w-5" />} onClick={() => setJoining(true)} />
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      <div className="min-h-6 flex-1" />

      {/* Bottom */}
      <div className="flex flex-col gap-2">
        <Row touch={touch} expanded={expanded} label="Settings" active={s.route === 'settings'} shortcut={KEY_FOR.settings}
          icon={<Settings className={cx('h-5 w-5', s.route === 'settings' ? 'text-accent' : '')} />} onClick={() => nav('settings')} />
        <UserCard expanded={expanded} onNavigate={onNavigate} />
      </div>

      <CreateProjectModal open={newProject} onClose={() => setNewProject(false)} />
      <JoinProjectModal open={joining} onClose={() => setJoining(false)} />
    </div>
  )
}

/* ---------------- Rail (desktop + tablet) ---------------- */

export function Sidebar({ expanded, overlay, toggle, close }: { expanded: boolean; overlay: boolean; toggle: () => void; close: () => void }) {
  return (
    <>
      <AnimatePresence>
        {overlay && expanded && (
          <motion.div className="fixed inset-0 z-[39] hidden bg-black/45 md:block" onClick={close}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
        )}
      </AnimatePresence>
      <motion.aside
        id="devug-sidebar"
        className={cx('fixed top-3 bottom-3 left-3 z-40 hidden flex-col rounded-[16px] px-3 py-3 md:flex', overlay && expanded && 'float-shadow')}
        style={{ background: '#0C0C0E', border: '1px solid rgba(255,255,255,0.06)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.03)' }}
        initial={false}
        animate={{ width: expanded ? W_EXPANDED : W_COLLAPSED }}
        transition={widthTransition(expanded)}
        aria-label="Sidebar"
      >
        <SidebarBody expanded={expanded} onNavigate={overlay ? close : undefined} onToggle={toggle} />
      </motion.aside>
    </>
  )
}

