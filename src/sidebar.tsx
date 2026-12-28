import AccountMenu from './components/AccountMenu'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import { ArrowDownAZ, ChevronDown, Folder, FolderOpen, FolderPlus, KeyRound, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pin, Plus, Search, Settings2, SlidersHorizontal, X } from 'lucide-react'
import { Checkbox } from './ui'
import { readPreference, savePreference } from './lib/preferences'
import { ME, type Project } from './data'
import { useMedia, useProjectTasks, useStore, type Route } from './store'
import { Button, Input, Modal, AnchoredMenu, LogoMark, MenuItem, Popover, Shortcut, Wordmark, cx, useAnchor, useOutside } from './ui'
import { CreateProjectModal } from './projects'

import { canOpenPlanning } from './lib/project-types'
import { projectNavigation } from './navigation'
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

/** Ctrl+B (also the platform modifier on Mac) toggles; "G then key" jumps pages. */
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
      {shortcut && <Shortcut keys={shortcut.split(' ')} />}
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

function workspaceInitials(name: string) {
  return name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
}

function WorkspaceSwitcher({ onNavigate, onAdd }: { onNavigate?: () => void; onAdd: () => void }) {
  const s = useStore()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  const pos = useAnchor(open, trigger, 124 + s.workspaces.length * 44, 216)
  useOutside(open, [trigger, menu], close)
  useEffect(() => { if (!open) return; const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { close(); trigger.current?.focus() } }; window.addEventListener('keydown', escape); return () => window.removeEventListener('keydown', escape) }, [open, close])
  return (
    <div className="relative">
      <button ref={trigger} aria-label="Workspace switcher" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)} className="press flex w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left hover:bg-white/6">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-elev text-[12px] font-semibold">{workspaceInitials(s.workspace.name)}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 text-[14px] font-medium"><span className="truncate">{s.workspace.name}</span> <ChevronDown className="h-3.5 w-3.5 text-label3" /></span>
          <span className="block text-[12px] text-label3">{s.workspaceProjects.length} project{s.workspaceProjects.length === 1 ? '' : 's'}</span>
        </span>
      </button>
      <AnchoredMenu open={open} pos={pos} menuRef={menu} role="menu" className="workspace-menu !z-[125] w-[216px]">
        <div className="px-2.5 pt-1.5 pb-1 text-[12px] text-label3">Workspaces</div>
        <div className="max-h-[40dvh] overflow-y-auto">
          {s.workspaces.map(group => <MenuItem key={group.id} active={s.workspace.id === group.id}
            onClick={() => { close(); s.switchWorkspace(group.id); onNavigate?.() }}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-elev text-[10px] font-semibold">{workspaceInitials(group.name)}</span>
            <span className="truncate" title={group.name}>{group.name}</span>
          </MenuItem>)}
        </div>
        <div className="mx-2.5 my-1 h-px bg-sep" />
        {s.isOwner && <MenuItem onClick={() => { close(); onAdd() }}>
          <Plus className="h-4 w-4 text-label2" /> Add workspace
        </MenuItem>}
        <MenuItem onClick={() => { setOpen(false); onNavigate?.(); s.openJoinModal() }}><KeyRound className="h-4 w-4 text-label2" /> Join with invite code</MenuItem>
      </AnchoredMenu>
    </div>
  )
}

function ProjectRow({ project: p, onPick, pinned, onPin }: {
  project: Project; onPick: () => void; pinned: boolean; onPin?: () => void
}) {
  const s = useStore()
  const active = p.id === s.project && s.route !== 'project'
  const [tooltip, setTooltip] = useState(false)
  const [menuOpen,setMenuOpen]=useState(false)
  const menuButton=useRef<HTMLButtonElement>(null), menu=useRef<HTMLDivElement>(null)
  const menuPosition=useAnchor(menuOpen,menuButton,80,200)
  const closeMenu=useCallback(()=>setMenuOpen(false),[])
  useOutside(menuOpen,[menuButton,menu],closeMenu)
  useEffect(()=>{if(!menuOpen)return;const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){closeMenu();menuButton.current?.focus()}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[menuOpen,closeMenu])
  const name = useRef<HTMLSpanElement>(null), tip = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const tipId = useId()
  const pos = useAnchor(tooltip, name, 100, 240)
  const hide = () => { clearTimeout(timer.current); setTooltip(false) }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => { if (!tooltip) return; const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setTooltip(false) }; window.addEventListener('keydown', escape); return () => window.removeEventListener('keydown', escape) }, [tooltip])
  return <>
    <div data-project-row={p.id}
      className={cx('group/project relative flex h-9 min-w-0 shrink-0 items-center gap-2 rounded-[10px] px-[10px] transition-colors', active ? 'bg-white/[0.07]' : 'hover:bg-white/6')}>
      {s.highlightProject === p.id && <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-[10px] bg-accent/25" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 2.2, ease: 'easeOut' }} />}
      <button type="button" aria-label={p.name} aria-pressed={active} aria-describedby={tooltip ? tipId : undefined}
        onFocus={() => setTooltip(true)} onBlur={hide}
        onClick={() => { hide(); s.switchProject(p.id); onPick() }}
        className="press relative flex h-9 min-w-0 flex-1 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
        <span ref={name} data-project-name onMouseEnter={() => { clearTimeout(timer.current); timer.current = setTimeout(() => setTooltip(true), 500) }} onMouseLeave={hide}
          className={cx('block min-w-0 flex-1 truncate text-[14px]', active ? 'font-medium text-label' : 'text-label2')}>{p.name}</span>
      </button>
      <span data-project-right-slot className="relative h-7 w-7 shrink-0">
        {onPin ? <button type="button" onClick={onPin} aria-pressed={pinned} aria-label={'Pin ' + p.name}
          title={pinned ? 'Unpin project' : 'Pin to top'}
          className={cx('flex size-7 items-center justify-center rounded-lg hover:bg-white/8 focus-visible:ring-2 focus-visible:ring-accent', pinned ? 'text-accent' : 'text-label2')}>
          <Pin className={cx('size-4', pinned && 'fill-current')} />
        </button> : pinned && <Pin aria-label="Pinned" className={cx('absolute top-1.5 right-1.5 size-3.5 fill-current text-label2', s.isOwner && 'group-hover/project:opacity-0 group-focus-within/project:opacity-0')} />}
        {!onPin && s.isOwner && <button ref={menuButton} type="button" aria-label={p.name + ' project menu'} aria-haspopup="menu" aria-expanded={menuOpen} title="Project menu" onClick={() => { hide();setMenuOpen(value=>!value) }}
          className="pointer-events-none absolute inset-0 flex items-center justify-end rounded-md text-label2 opacity-0 outline-none transition-opacity duration-150 group-hover/project:pointer-events-auto group-hover/project:opacity-100 group-focus-within/project:pointer-events-auto group-focus-within/project:opacity-100 hover:text-white focus-visible:ring-2 focus-visible:ring-accent"><MoreHorizontal className="h-4 w-4" /></button>}
      </span>
    </div>
    <AnchoredMenu open={menuOpen} pos={menuPosition} menuRef={menu} role="menu" className="w-[200px]"><MenuItem onClick={()=>{setMenuOpen(false);s.switchProject(p.id);s.openSettings('General');onPick()}}><Settings2 className="h-4 w-4"/>Project settings</MenuItem></AnchoredMenu>
    <AnchoredMenu open={tooltip} pos={pos} menuRef={tip} role="tooltip" id={tipId} className="pointer-events-none w-60 max-w-[calc(100vw-16px)] !p-2.5">
      <p className="break-words text-xs font-medium">{p.name}</p><p className="mt-1 text-[11px] text-label2">{p.members.length} member{p.members.length === 1 ? '' : 's'}</p>
    </AnchoredMenu>
  </>
}

type ProjectFolder = { id: string; name: string; projects: string[]; collapsed: boolean }
type ProjectOrder = { pins: string[]; alphabetical: boolean; folders: ProjectFolder[] }

function validFolder(value: Partial<ProjectFolder> | null): value is ProjectFolder {
  return typeof value?.id === 'string' && typeof value.name === 'string' && !!value.name.trim()
    && typeof value.collapsed === 'boolean' && Array.isArray(value.projects)
    && value.projects.every(id => typeof id === 'string')
}

function readOrder(key: string): ProjectOrder {
  const saved = readPreference('localStorage', key)
  if (saved) {
    try {
      const order = JSON.parse(saved)
      if (Array.isArray(order?.pins) && order.pins.every((id: unknown) => typeof id === 'string')) {
        const folders = Array.isArray(order.folders) ? order.folders.filter(validFolder) : []
        return { pins: order.pins, alphabetical: order.alphabetical === true, folders }
      }
    } catch { /* Use the original order if the saved preference is unreadable. */ }
  }
  return { pins: [], alphabetical: false, folders: [] }
}

function ProjectList({ onPick, onNew }: { onPick: () => void; onNew: () => void }) {
  const s = useStore()
  const key = 'devug.project-order:' + ME + ':' + s.workspace.id
  const [order, setOrder] = useState(() => readOrder(key))
  const [draft, setDraft] = useState<ProjectFolder | null>(null)
  const [removing, setRemoving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [query, setQuery] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const change = (next: ProjectOrder) => {
    setOrder(next)
    savePreference('localStorage', key, JSON.stringify(next))
  }
  const close = () => { setEditing(false); setQuery('') }
  const pins = new Set(order.pins)
  const search = query.trim().toLowerCase()
  const projects = s.workspaceProjects
    .filter(p => !search || (p.name + ' ' + p.prefix).toLowerCase().includes(search))
    .sort((a, b) => Number(pins.has(b.id)) - Number(pins.has(a.id))
      || (order.alphabetical ? a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) : 0))
  const togglePin = (id: string) => change({ ...order, pins: pins.has(id) ? order.pins.filter(p => p !== id) : [...order.pins, id] })
  const grouped = new Map(order.folders.flatMap(folder => folder.projects.map(id => [id, folder] as const)))
  const editFolder = (folder: ProjectFolder) => {
    close()
    setRemoving(false)
    setDraft(folder)
  }
  if (draft) {
    const existing = order.folders.some(f => f.id === draft.id)
    const name = draft.name.trim()
    const duplicate = order.folders.some(f => f.id !== draft.id && f.name.toLowerCase() === name.toLowerCase())
    const save = () => {
      if (!name || duplicate) return
      const folder = { ...draft, name, collapsed: false }
      const selected = new Set(folder.projects)
      const folders = order.folders.map(f => f.id === draft.id ? folder
        : { ...f, projects: f.projects.filter(id => !selected.has(id)) })
      if (!existing) folders.push(folder)
      change({ ...order, folders })
      setDraft(null)
    }
    return <form className="thin-scroll flex min-h-32 flex-1 flex-col gap-2 overflow-y-auto px-1"
      onSubmit={e => { e.preventDefault(); if (!removing) save() }}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setDraft(null) } }}>
      <div className="flex items-center gap-2 text-sm font-medium"><Folder className="size-4 text-label2" />{existing ? 'Edit folder' : 'New folder'}</div>
      <Input autoFocus aria-label="Folder name" placeholder="Folder name" maxLength={50} value={draft.name}
        onChange={e => setDraft({ ...draft, name: e.target.value })} />
      {duplicate && <p role="alert" className="text-xs text-danger">Folder name already used.</p>}
      <p className="text-xs text-label2">Select projects to move here.</p>
      <div className="thin-scroll flex min-h-10 flex-1 flex-col overflow-y-auto">
        {projects.map(p => {
          const current = grouped.get(p.id)
          return <Checkbox key={p.id} className="shrink-0 text-left" checked={draft.projects.includes(p.id)}
            label={<span className="min-w-0 truncate text-[13px]" title={p.name}>{p.name}
              {current && current.id !== draft.id && <span className="block truncate text-xs text-label3">From {current.name}</span>}</span>}
            onChange={checked => setDraft(prev => prev && { ...prev,
              projects: checked ? [...prev.projects, p.id] : prev.projects.filter(id => id !== p.id)
            })} />
        })}
      </div>
      {existing && (removing ? <div className="text-xs text-label2">Projects will return to the main list.
        <Button type="button" variant="danger" size="sm" className="mt-1" onClick={() => {
          change({ ...order, folders: order.folders.filter(f => f.id !== draft.id) })
          setDraft(null)
        }}>Remove folder</Button>
      </div> : <button type="button" className="self-start text-xs text-danger" onClick={() => setRemoving(true)}>Delete folder</button>)}
      <div className="flex shrink-0 justify-end gap-1">
        <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)}>Cancel</Button>
        <Button type="submit" size="sm" variant="primary" disabled={!name || duplicate || removing}>{existing ? 'Save' : 'Create'}</Button>
      </div>
    </form>
  }
  const row = (project: Project) => <ProjectRow key={project.id} project={project} pinned={pins.has(project.id)}
    onPin={editing ? () => togglePin(project.id) : undefined} onPick={() => { close(); onPick() }} />
  return <>
    <div className="mb-1 flex shrink-0 items-center justify-between pr-1 pl-[10px]">
      <span className="mr-auto text-[12px] font-medium tracking-wide text-label3 uppercase">Projects</span>
      <button type="button" aria-label="New folder" title="New folder"
        className="grid size-7 place-items-center rounded-lg text-label2 hover:bg-white/8 hover:text-label focus-visible:ring-2 focus-visible:ring-accent"
        onClick={() => editFolder({ id: crypto.randomUUID(), name: '', projects: [], collapsed: false })}>
        <FolderPlus className="size-4" />
      </button>
      {!!s.workspaceProjects.length && <button type="button" ref={trigger} aria-expanded={editing} aria-label="Organize projects"
        title={editing ? 'Close organizer' : 'Organize projects'} onClick={() => editing ? close() : setEditing(true)}
        className="grid size-7 place-items-center rounded-lg text-label2 hover:bg-white/8 hover:text-label focus-visible:ring-2 focus-visible:ring-accent">
        {editing ? <X className="size-4" /> : <SlidersHorizontal className="size-4" />}
      </button>}
    </div>
    {editing && <div className="mb-1 flex items-center gap-1">
      <label className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg bg-white/6 px-2 focus-within:ring-1 focus-within:ring-accent">
        <Search className="size-3.5 shrink-0 text-label2" />
        <input type="search" autoFocus aria-label="Search projects" placeholder="Search projects" value={query}
          onChange={e => setQuery(e.target.value)} onKeyDown={e => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); trigger.current?.focus() }
          }} className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" />
      </label>
      <button type="button" title={order.alphabetical ? 'Restore original order' : 'Sort A–Z'} aria-label="Sort projects A–Z" aria-pressed={order.alphabetical}
        onClick={() => change({ ...order, alphabetical: !order.alphabetical })}
        className={cx('grid size-8 place-items-center rounded-lg focus-visible:ring-2 focus-visible:ring-accent', order.alphabetical ? 'bg-accent/15 text-accent' : 'text-label2 hover:bg-white/8')}>
        <ArrowDownAZ className="size-4" />
      </button>
    </div>}
    <div className="thin-scroll flex min-h-9 flex-col gap-0.5 overflow-y-auto">
      {order.folders.map(folder => {
        const items = projects.filter(p => grouped.get(p.id) === folder)
        if (search && !items.length) return null
        const open = !!search || !folder.collapsed
        const Icon = open ? FolderOpen : Folder
        return <div key={folder.id} className="shrink-0">
          <div className="flex items-center rounded-[10px] pr-1 hover:bg-white/6">
            <button type="button" aria-expanded={open} aria-label={folder.name} title={folder.name}
              className="flex h-9 min-w-0 flex-1 items-center gap-1.5 px-1.5 text-sm font-medium"
              onClick={() => {
                if (search) close()
                change({ ...order, folders: order.folders.map(f => f.id === folder.id ? { ...f, collapsed: open } : f) })
              }}>
              <ChevronDown className={cx('size-3 shrink-0 text-label2', !open && '-rotate-90')} />
              <Icon className="size-4 shrink-0 text-label2" />
              <span className="truncate">{folder.name}</span>
              <span className="ml-auto text-xs text-label3">{items.length}</span>
            </button>
            <button type="button" title="Edit folder" aria-label={'Edit folder ' + folder.name}
              className="grid size-7 place-items-center rounded-lg text-label2 hover:bg-white/8" onClick={() => editFolder(folder)}>
              <MoreHorizontal className="size-4" />
            </button>
          </div>
          {open && <div className="ml-3 flex flex-col gap-0.5 border-l border-sep pl-1">
            {items.map(row)}
            {!items.length && <button type="button" className="py-2 pl-2 text-left text-xs text-accent" onClick={() => editFolder(folder)}>Add projects</button>}
          </div>}
        </div>
      })}
      {projects.filter(p => !grouped.has(p.id)).map(row)}
      {!projects.length && <div className="px-[10px] py-1.5 text-[13px] text-label3">{search ? 'No matching projects' : 'No projects yet'}</div>}
    </div>
    {s.isOwner && <button type="button" onClick={() => { close(); onNew() }} className="press mt-1 flex h-9 w-full shrink-0 items-center gap-3 rounded-[10px] px-[10px] text-left text-[14px] text-label2 hover:bg-white/6 hover:text-label"><Plus className="h-4 w-4 shrink-0" /> New project</button>}
  </>
}

/* ---------------- Body (shared by rail, overlay and mobile sheet) ---------------- */

// Animate the gap with the row so the project list follows in normal document flow.
function NavigationSlot({ children, first, reduce }: { children: ReactNode; first: boolean; reduce: boolean }) {
  const present = useIsPresent()
  return (
    <motion.div
      inert={!present}
      initial={{ height: 0, opacity: 0, overflow: 'hidden' }}
      animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
      exit={{ height: 0, opacity: 0, overflow: 'hidden' }}
      transition={{ duration: reduce ? 0 : 0.2, ease: [0.25, 0.1, 0.25, 1],
        opacity: { duration: reduce ? 0 : 0.1, delay: present && !reduce ? 0.08 : 0 } }}
    >
      <div className={first ? undefined : 'pt-1'}>{children}</div>
    </motion.div>
  )
}

export function SidebarBody({ expanded, onNavigate, touch = false, onToggle }: { expanded: boolean; onNavigate?: () => void; touch?: boolean; onToggle?: () => void }) {
  const s = useStore()
  const reduceMotion = useMedia('(prefers-reduced-motion: reduce)')
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit() {
    if (busy || !name.trim()) return
    setBusy(true)
    try {
      await s.createWorkspace(name)
      setAdding(false)
      onNavigate?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the workspace. Try again.')
    } finally { setBusy(false) }
  }
  const openWorkspace = () => { setError(''); setName(''); setAdding(true) }
  const badges = useBadges()
  const [projOpen, setProjOpen] = useState(false)
  const [newProject, setNewProject] = useState(false)
  const nav = (r: Route) => { s.go(r); onNavigate?.() }
  const noProjects = s.workspaceProjects.length === 0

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
      <div className={cx('flex shrink-0 flex-col gap-3', touch ? 'mb-4' : 'mb-5')}>
        {!touch && (
          <div className="flex h-10 items-center gap-2">
            {!expanded && onToggle ? (
              <button type="button" onClick={onToggle} aria-label="Expand sidebar" aria-expanded={false} aria-controls="devug-sidebar" className="group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-accent">
                <span className="inline-flex transition-opacity duration-150 group-hover:opacity-0 group-focus-visible:opacity-0"><LogoMark size={34} /></span>
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-label2 opacity-0 transition-opacity duration-150 group-hover:text-white group-hover:opacity-100 group-focus-visible:text-white group-focus-visible:opacity-100"><PanelLeftOpen className="h-[18px] w-[18px]" /></span>
                <Tooltip label="Expand sidebar" shortcut="Ctrl B" />
              </button>
            ) : (
              <button type="button" onClick={() => nav('home')} className="press flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-[10px] px-[3px]" aria-label="Devug home">
                <LogoMark size={34} />
                <AnimatePresence initial={false}>{expanded && <Reveal key="w"><Wordmark className="text-[18px]" /></Reveal>}</AnimatePresence>
              </button>
            )}
            {expanded && onToggle && <button type="button" onClick={onToggle} aria-label="Collapse sidebar" aria-expanded={true} aria-controls="devug-sidebar" className="group relative flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-label2 outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-accent">
              <PanelLeftClose className="h-[18px] w-[18px]" />
              <Tooltip label="Collapse sidebar" shortcut="Ctrl B" />
            </button>}
          </div>
        )}
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div key="ws" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, transition: { height: { type: 'spring', bounce: 0, duration: 0.25 }, opacity: { delay: 0.18, duration: 0.18 } } }}
              exit={{ height: 0, opacity: 0, transition: { opacity: { duration: 0.08 }, height: { delay: 0.06, duration: 0.2 } } }}>
              <WorkspaceSwitcher onNavigate={onNavigate} onAdd={openWorkspace} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Nav */}
      <nav className="shrink-0">
        <AnimatePresence initial={false}>
          {projectNavigation(s.currentProject?.project_type, canOpenPlanning(s.currentProject, s.isOwner)).map((n, index) => (
            <NavigationSlot key={n.route} first={index === 0} reduce={reduceMotion}>
              <Row touch={touch} expanded={expanded} label={n.label} active={s.route === n.route} shortcut={KEY_FOR[n.route]}
                icon={<n.icon className={cx('h-5 w-5', s.route === n.route ? 'text-accent' : '')} />}
                badge={noProjects ? null : badgeFor(n.route)} dot={noProjects ? null : dotFor(n.route)} onClick={() => nav(n.route)}
                disabled={noProjects} />
            </NavigationSlot>
          ))}
        </AnimatePresence>
      </nav>

      {/* Projects */}
      <div className={cx('mt-6 min-h-0 flex-1', expanded && 'thin-scroll overflow-y-auto')}>
        <AnimatePresence initial={false} mode="wait">
        {expanded ? (
          <motion.div key="project-list" className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.2, duration: 0.15 } }} exit={{ opacity: 0, transition: { duration: 0.08 } }}>
            <motion.div className="flex h-full flex-col gap-0.5" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.18, duration: 0.18 } }}>
              <ProjectList key={ME + ':' + s.workspace.id} onPick={() => onNavigate?.()} onNew={() => setNewProject(true)} />
            </motion.div>
          </motion.div>
        ) : (
          <motion.div key="project-icons" className="flex flex-col gap-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }}>
            <div className="relative">
            <Row expanded={false} label="Projects" icon={<Folder className="h-5 w-5" />} onClick={() => setProjOpen((o) => !o)} active={false} />
            <Popover open={projOpen} onClose={() => setProjOpen(false)} align="side-start" className="flex max-h-[40dvh] w-60 flex-col">
              <ProjectList key={ME + ':' + s.workspace.id} onPick={() => setProjOpen(false)} onNew={() => { setProjOpen(false); setNewProject(true) }} />
            </Popover>
            </div>

          </motion.div>
        )}
        </AnimatePresence>
      </div>

      <div className="h-4 shrink-0" />

      {/* Bottom */}
      <div className="flex shrink-0 flex-col gap-2">
        {s.isOwner
          ? <Row touch={touch} expanded={expanded} label="Add workspace" icon={<Plus className="h-5 w-5" />} onClick={openWorkspace} />
          : <Row touch={touch} expanded={expanded} label="Join with code" icon={<KeyRound className="h-5 w-5" />} onClick={s.openJoinModal} />}
        {!touch && <AccountMenu expanded={expanded} onNavigate={onNavigate} />}
      </div>

      {s.isOwner && <Modal open={adding} onClose={() => { if (!busy) setAdding(false) }} title="Add workspace" width={420}>
        <form className="space-y-4 p-5" onSubmit={event => { event.preventDefault(); void submit() }}>
          <label className="block text-[13px] text-label2">Workspace name
            <Input autoFocus aria-label="Workspace name" className="mt-2" placeholder="Design team" maxLength={60}
              disabled={busy} value={name} onChange={event => { setName(event.target.value); setError('') }} />
          </label>
          <p className="text-[13px] text-label2">New workspaces start empty. Invite people to individual projects.</p>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" disabled={busy} onClick={() => setAdding(false)}>Cancel</Button>
            <Button variant="primary" type="submit" disabled={busy || !name.trim()}>{busy ? 'Creating…' : 'Create workspace'}</Button>
          </div>
        </form>
      </Modal>}
      <CreateProjectModal open={newProject} onClose={() => setNewProject(false)} />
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

