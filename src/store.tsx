import { adoptJoinedWorkspace, projectJoinError } from './lib/join-project'
import { navigateApp, readAppRoute, routePath } from './lib/app-route'
import { readPreference, savePreference } from './lib/preferences'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DatabaseSaveStatus, useDatabase } from './database'
import { supabase } from './lib/supabase'
import { defaultWorkspace, newWorkspace, projectWorkspace, workspaceList, type Workspace } from './lib/workspaces'
import { readWorkspace, type WorkspaceDocument } from './lib/workspace'
import { teamRpc, type CreatedInvite, type InviteCheck, type InviteOptions } from './lib/team'
import { useRealtimeProject } from './lib/realtime-project'
import { completionFields } from './lib/task-completion'
import { canOpenPlanning, hasProjectFlow, starterTasks, type ProjectType } from './lib/project-types'
import { buildTasks } from './lib/task-creation'
import {
  CHECKINS, INVITES, MEMBERS, NOTIFICATIONS, OWNER, PROJECTS, PROJECT_CODES, PROMPTS, TASKS, ME, setMe,
  type CheckIn, type Invite, type Member, type Notification, type Project, type ProjectCode, type Prompt, type Status, type Task,
} from './data'

export type SettingsSection = 'Profile' | 'Account' | 'Notifications' | 'General' | 'Members' | 'Invite codes'

export type Route =
  | 'landing' | 'login' | 'join'
  | 'home' | 'board' | 'flow' | 'planning' | 'bugs' | 'changelog' | 'vault' | 'checkins' | 'settings' | 'notifications' | 'task' | 'project' | 'open'

export const APP_ROUTES: Route[] = ['home', 'board', 'flow', 'planning', 'bugs', 'changelog', 'vault', 'checkins', 'settings', 'notifications', 'task', 'project', 'open']
/** Routes that only make sense inside a project. */
export const PROJECT_ROUTES: Route[] = ['home', 'board', 'flow', 'planning', 'bugs', 'changelog', 'vault', 'checkins', 'notifications', 'task']

/** Prototype "View as" presets. */
export type Viewer = 'mike' | 'lia' | 'new' | 'fresh'
export const VIEWERS: { id: Viewer; member: string; label: string; detail: string }[] = [
  { id: 'mike', member: 'mike', label: 'Mike', detail: 'Owner · sees all projects' },
  { id: 'lia', member: 'lia', label: 'Lia', detail: 'Member · Devug Web, Landing Revamp' },
  { id: 'new', member: 'ken', label: 'New user', detail: 'Member · no projects yet' },
  { id: 'fresh', member: 'mike', label: 'New owner', detail: 'Owner · first login, empty workspace' },
]

export const TODAY_LABEL = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const checkinCalendar = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'})
export const localDateKey = (date = new Date()) => checkinCalendar.format(date)

export interface Toast { id: number; text: string; tone: 'success' | 'warn' | 'info'; action?: { label:string; run:()=>void|Promise<void> } }

function readHash(): { route: Route; param: string | null } {
  return readAppRoute(window.location) as { route: Route; param: string | null }
}

function useStoreValue(preview = false) {
  const database = useDatabase()
  const initial = preview ? null : database.initial
  const live = !preview && database.live
  const [route, setRoute] = useState<Route>(() => preview ? 'home' : readHash().route)
  const [pageTaskId, setPageTaskId] = useState<string | null>(() => readHash().param)
  const [backRoute, setBackRoute] = useState<Route>('board')
  const [taskNav, setTaskNav] = useState<string[]>([])
  const [promptNav, setPromptNav] = useState<string[]>([])
  const [viewer, setViewerState] = useState<Viewer>('mike')
  const [projectPick, setProjectPick] = useState(() => preview ? 'web' : readPreference('sessionStorage', 'devug.current-project') ?? 'web')
  const setProject = useCallback((id: string) => { setProjectPick(id); if (!preview) savePreference('sessionStorage', 'devug.current-project', id) }, [preview])
  const [projects, setProjects] = useState<Project[]>(initial?.projects ?? (live ? [] : PROJECTS))
  const [codes, setCodes] = useState<ProjectCode[]>(initial?.codes ?? (live ? [] : PROJECT_CODES))
  const [highlightProject, setHighlightProject] = useState<string | null>(null)
  const [allNotifications, setNotifications] = useState<Notification[]>(initial?.notifications ?? (live ? [] : NOTIFICATIONS))
  const [mutedTasks, setMutedTasks] = useState<string[]>([])
  /** One-shot focus request for the task drawer (scroll + flash a section). */
  const [taskFocus, setTaskFocus] = useState<null | { id: string; key: string }>(null)
  const [highlightCheckin, setHighlightCheckin] = useState<string | null>(null)
  const [boardPreset, setBoardPreset] = useState<null | 'today' | 'overdue' | 'bugs'>(null)
  const [githubConnected, setGithubConnected] = useState(!live)
  const [guideDismissed, setGuideDismissedState] = useState(() => preview || readPreference('localStorage', 'devug.guide.dismissed') === '1')
  const setGuideDismissed = useCallback((v: boolean) => { if (!preview) savePreference('localStorage', 'devug.guide.dismissed', v ? '1' : '0'); setGuideDismissedState(v) }, [preview])
  const [seenCheckins, setSeenCheckins] = useState<string[]>(['k1'])
  const [allTasks, setTasks] = useState<Task[]>(initial?.tasks ?? (live ? [] : TASKS))
  const [allPrompts, setPrompts] = useState<Prompt[]>(initial?.prompts ?? (live ? [] : PROMPTS))
  const [allCheckins, setCheckins] = useState<CheckIn[]>(initial?.checkins ?? (live ? [] : CHECKINS))
  const [invites, setInvites] = useState<Invite[]>(initial?.invites ?? (live ? [] : INVITES))
  const [storedMembers, setMembers] = useState<Member[]>(initial?.members ?? (live ? [] : MEMBERS))
  const [highlightMembers, setHighlightMembers] = useState<string[]>([])
  const joinTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const joinToastIds = useRef(new Set<number>())
  const seenNotifications = useRef(new Set(initial?.notifications.map(item => item.id) ?? []))
  const [toasts, setToasts] = useState<Toast[]>([])
  const [freshProjectInvite, setFreshProjectInvite] = useState<CreatedInvite | null>(null)
  const [settingsSection, setSettingsSection] = useState<SettingsSection | null>(null)
  const openSettings = useCallback((section: SettingsSection = 'Profile') => setSettingsSection(section), [])
  const [profileCard, setProfileCard] = useState<{ id: string; anchor: HTMLElement } | null>(null)
  const showProfile = useCallback((id: string, anchor: HTMLElement) => setProfileCard({ id, anchor }), [])
  const [boardPerson, setBoardPerson] = useState<string | null>(null)
  const [joinModalOpen, setJoinModalOpen] = useState(false)
  const openJoinModal = useCallback(() => setJoinModalOpen(true), [])
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [checkinOpen, setCheckinOpen] = useState(false)
  const [newTask, setNewTask] = useState<null | { status: Status; type?: import('./data').TaskType }>(null)
  const [newPromptOpen, setNewPromptOpen] = useState<boolean | { prompt: Prompt; action: 'edit' | 'delete' }>(false)
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)
  const [boardRevealId,setBoardRevealId]=useState<string|null>(null)
  useEffect(()=>{if(route==='task'&&pageTaskId)setBoardRevealId(pageTaskId)},[route,pageTaskId])
  const [openPromptId, setOpenPromptId] = useState<string | null>(null)
  useEffect(() => { if (route === 'vault' && pageTaskId) setOpenPromptId(pageTaskId) }, [route, pageTaskId])
  const actionLog = useRef<number[]>([])
  const toastId = useRef(0)
  const document = useMemo<WorkspaceDocument>(() => ({
    schemaVersion: 1, projects, codes, notifications: allNotifications, tasks: allTasks,
    prompts: allPrompts, checkins: allCheckins, invites, members: storedMembers,
  }), [projects, codes, allNotifications, allTasks, allPrompts, allCheckins, invites, storedMembers])
  const currentDocument = useRef(document)
  useLayoutEffect(() => { currentDocument.current = document }, [document])
  useLayoutEffect(() => {
    const snapshot = database.incoming
    if (!live || !snapshot || !database.acceptRemote(snapshot, document)) return
    const next = snapshot.document
    setProjects(next.projects); setCodes(next.codes); setNotifications(next.notifications)
    setTasks(next.tasks); setPrompts(next.prompts); setCheckins(next.checkins)
    setInvites(next.invites); setMembers(next.members)
  }, [live, database.incoming, database.acceptRemote, document])
  const signOut = useCallback(async () => {
    if (!live) { window.location.hash = '/landing'; setRoute('landing'); return }
    try { await database.signOut() }
    catch (error) {
      const id = ++toastId.current
      setToasts((items) => [...items, { id, text: error instanceof Error ? error.message : 'Save changes before signing out.', tone: 'warn' }])
    }
  }, [live, database.signOut])

  /* ---------- Access ---------- */
  const isOwner = live ? database.access === 'owner' : viewer === 'mike' || viewer === 'fresh'
  // The Owner sees every project (the first-login preview starts from an empty workspace).
  const myProjects = useMemo(
    () => projects.filter((p) => live ? isOwner || p.members.includes(ME) : (viewer === 'fresh' ? p.fresh : viewer === 'mike' ? true : p.members.includes(ME))),
    // ME follows viewer, so viewer is the real dependency.
    [projects, viewer, live, isOwner],
  )
  const canAccess = useCallback((id?: string) => !!id && myProjects.some((p) => p.id === id), [myProjects])
  const [demoGroups, setDemoGroups] = useState<Workspace[]>([])
  const catalog = live ? database.session?.user.user_metadata?.devug_workspaces : demoGroups
  const workspaces = useMemo(() => workspaceList(myProjects, isOwner, catalog), [myProjects, isOwner, catalog])
  const picked = myProjects.find(p => p.id === projectPick)
  const workspace = (picked && projectWorkspace(picked))
    || workspaces.find(group => projectPick === 'workspace:' + group.id)
    || (myProjects.length ? projectWorkspace(myProjects[0]) : defaultWorkspace)
  const workspaceProjects = useMemo(() => myProjects.filter(p => projectWorkspace(p).id === workspace.id), [myProjects, workspace.id])
  const project = picked?.id ?? workspaceProjects[0]?.id ?? ''
  const currentProject = myProjects.find((p) => p.id === project)
  const { onlineIds, connection: realtimeConnection } = useRealtimeProject(live ? project : '')
  const members = useMemo(() => live ? storedMembers.map(member => ({ ...member, online: onlineIds.has(member.id) })) : storedMembers, [live, storedMembers, onlineIds])
  useEffect(() => {
    const joined = allNotifications.filter(item => !seenNotifications.current.has(item.id) && item.kind === 'invite' && item.text.startsWith('joined '))
    allNotifications.forEach(item => seenNotifications.current.add(item.id))
    if (!live || !isOwner || !joined.length) return
    const notices = joined.map(item => ({ id: ++toastId.current, text: `${item.lead} ${item.text}`, tone: 'info' as const }))
    notices.forEach(item => joinToastIds.current.add(item.id))
    setToasts(items => [...items.slice(-2), ...notices])
    setHighlightMembers(joined.map(item => item.who))
    clearTimeout(joinTimer.current)
    joinTimer.current = setTimeout(() => {
      setHighlightMembers([])
      const expired = new Set(joinToastIds.current)
      joinToastIds.current.clear()
      setToasts(items => items.filter(item => !expired.has(item.id)))
    }, 2400)
  }, [allNotifications, live, isOwner])
  useEffect(() => () => clearTimeout(joinTimer.current), [])
  /** Members of the current project. */
  const team = useMemo(() => members.filter((m) => currentProject?.members.includes(m.id)), [members, currentProject])
  /** Everyone who shares at least one project with the viewer. */
  const visibleMembers = useMemo(() => members.filter((m) => myProjects.some((p) => p.members.includes(m.id))), [members, myProjects])

  const tasks = useMemo(() => allTasks.filter((t) => canAccess(t.project)), [allTasks, canAccess])
  const prompts = useMemo(() => allPrompts.filter((p) => p.author === ME || (p.visibility === 'Project' && canAccess(p.project))), [allPrompts, canAccess])
  const [today, setToday] = useState(() => localDateKey())
  useEffect(() => {
    const tick = () => setToday(localDateKey())
    const timer = setInterval(tick, 30000)
    window.addEventListener('focus', tick)
    return () => {clearInterval(timer); window.removeEventListener('focus', tick)}
  }, [])
  const checkins = useMemo(() => {
    const yesterday = localDateKey(new Date(Date.parse(today+'T00:00:00+08:00')-86400000))
    return allCheckins.filter((c) => (!c.project || c.project===project) && team.some((m) => m.id === c.member) && (!c.date || c.date === today || c.date === yesterday))
      .map((c) => c.date ? { ...c, day: c.date === today ? 'Today' as const : 'Yesterday' as const } : c)
  }, [allCheckins, team,project,today])
  const notifications = useMemo(() => allNotifications.filter((n) => {
    if(n.kind==='project_deleted')return n.recipient===ME
    const task = n.task ? allTasks.find((t) => t.id === n.task) : undefined
    if (task) return canAccess(task.project)
    if (n.target.type === 'checkin') { const who = n.target.member; return team.some((m) => m.id === who) }
    if (n.target.type === 'prompt') { const id = n.target.id; return prompts.some((p) => p.id === id) }
    if (n.kind === 'invite') return isOwner
    return myProjects.length > 0
  }), [allNotifications, allTasks, canAccess, team, prompts, isOwner, myProjects.length])

  const setViewer = useCallback((v: Viewer) => {
    if (live) return
    setMe(VIEWERS.find((x) => x.id === v)!.member)
    setViewerState(v)
    setOpenTaskId(null)
    setOpenPromptId(null)
  }, [live])

  const flashProject = useCallback((id: string) => {
    setHighlightProject(id)
    setTimeout(() => setHighlightProject((h) => (h === id ? null : h)), 2400)
  }, [])

  /** Join a project with a 6-digit code. */
  const joinProject = useCallback(async (code: string): Promise<{ ok: true; project: Project } | { ok: false; error: string }> => {
    if (live) {
      try {
        await database.writer?.flush()
        const result = await teamRpc<InviteCheck>('redeem_devug_invite', { p_code: code, p_kind: 'project' })
        if (result.status === 'joined' && result.project) {
          const writer = database.writer
          if (!writer) throw new Error('Your session is still loading. Please try again.')
          const next = await adoptJoinedWorkspace({
            writer,
            current: () => currentDocument.current,
            adopt: database.acceptRemote,
            load: async () => {
              const rows = await teamRpc<{ document: unknown; revision: number }[]>('load_devug_workspace')
              const row = rows[0]
              if (!row || !Number.isSafeInteger(row.revision)) throw new Error('Could not refresh your project access.')
              return { document: readWorkspace(row.document), revision: row.revision }
            },
          })
          currentDocument.current = next
          setProjects(next.projects); setCodes(next.codes); setNotifications(next.notifications)
          setTasks(next.tasks); setPrompts(next.prompts); setCheckins(next.checkins)
          setInvites(next.invites); setMembers(next.members)
          setProject(result.project.id); flashProject(result.project.id)
          setRoute('home'); setPageTaskId(null); setOpenTaskId(null); setOpenPromptId(null)
          navigateApp('/home')
          return { ok: true, project: result.project }
        }
        return { ok: false, error: projectJoinError(result.status) }
      } catch (error) { database.refreshWorkspace(); return { ok: false, error: error instanceof Error ? error.message : 'Could not join this project.' } }
    }
    const c = codes.find((x) => x.code === code && !x.revoked)
    if (!c || c.used >= c.max || c.expiresIn <= 0) return { ok: false, error: 'That code is invalid or expired.' }
    const p = projects.find((x) => x.id === c.project)!
    if (canAccess(p.id)) return { ok: false, error: `You're already in ${p.name}.` }
    setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, members: [...x.members, ME], joined: { ...x.joined, [ME]: TODAY_LABEL } } : x)))
    setCodes((cs) => cs.map((x) => (x.id === c.id ? { ...x, used: x.used + 1 } : x)))
    setProject(p.id)
    flashProject(p.id)
    setRoute('home'); setPageTaskId(null); setOpenTaskId(null); setOpenPromptId(null)
    navigateApp('/home')
    return { ok: true, project: p }
  }, [codes, projects, canAccess, flashProject, live, database, setProject])

  const newCode = () => String(Math.floor(100000 + Math.random() * 900000))
  const createProject = useCallback(async (d: { name: string; prefix: string; color: string; repo: string; members: string[]; project_type?: ProjectType; starterTasks?: boolean; code?: { code: string; max: number; expiresIn: number } }) => {
    if (live && !isOwner) throw new Error('Only Mike-Rp can create projects.')
    const base = d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project'
    const id = live ? `${base}-${crypto.randomUUID().slice(0,8)}` : projects.some((p) => p.id === base) ? `${base}-${projects.length + 1}` : base
    const ids = [...new Set([OWNER, ...d.members])]
    const updatedProjects: Project[] = [...projects, {
      ...(workspace.id === defaultWorkspace.id ? {} : { workspace }),
      id, name: d.name, planning: { nodes: [], edges: [] }, project_type: d.project_type ?? 'web-system', progress: 0, milestone: 'v0.1', repo: d.repo, color: d.color, prefix: d.prefix,
      members: ids, joined: Object.fromEntries(ids.map((m) => [m, TODAY_LABEL])), fresh: viewer === 'fresh' || undefined,
    }]
    const tasks = d.starterTasks ? [...document.tasks, ...starterTasks(d.project_type ?? 'web-system', id, d.prefix, ME)] : document.tasks
    if (live && database.writer) { database.writer.update({ ...document, projects: updatedProjects, tasks }); await database.writer.flush() }
    setProjects(updatedProjects); setTasks(tasks)
    if (d.code && !live) setCodes((cs) => [...cs, { id: `pc${Date.now()}`, project: id, used: 0, ...d.code! }])
    setProject(id)
    flashProject(id)
    return id
  }, [projects, viewer, flashProject, live, isOwner, workspace, database.writer, document, setProject])
  const addProjectMembers = useCallback((pid: string, ids: string[]) => {
    setProjects((ps) => ps.map((p) => (p.id !== pid ? p : { ...p, members: [...new Set([...p.members, ...ids])], joined: { ...p.joined, ...Object.fromEntries(ids.filter((i) => !p.members.includes(i)).map((i) => [i, TODAY_LABEL])) } })))
  }, [])
  const removeProjectMember = useCallback((pid: string, id: string) => {
    setProjects((ps) => ps.map((p) => (p.id !== pid ? p : { ...p, members: p.members.filter((m) => m !== id) })))
  }, [])
  const generateCode = useCallback((pid: string, max = 5, expiresIn = 48) => {
    if (live) throw new Error('Use server-generated invitations in connected mode.')
    const code = newCode()
    setCodes((cs) => [...cs, { id: `pc${Date.now()}`, project: pid, code, used: 0, max, expiresIn }])
    return code
  }, [live])
  const revokeCode = useCallback(async (id: string) => {
    if (live) await teamRpc('revoke_devug_invite', { p_id: id })
    setCodes((cs) => cs.map((c) => (c.id === id ? { ...c, revoked: true } : c)))
  }, [live])

  useEffect(() => {
    const on = () => { const h = readHash(); setRoute(h.route); setPageTaskId(h.param) }
    window.addEventListener('hashchange', on)
    window.addEventListener('popstate', on)
    return () => { window.removeEventListener('hashchange', on); window.removeEventListener('popstate', on) }
  }, [])

  useEffect(() => {
    if (route === 'checkins') setSeenCheckins(checkins.map((c) => c.id))
  }, [route, checkins])

  useEffect(() => {
    if (route === 'settings') {
      setSettingsSection('Profile')
      const path = readPreference('sessionStorage', `devug.last-page:${ME}`)
      navigateApp(path && !path.includes('settings') ? path : '/home', true)
    } else if (!['landing', 'login', 'join'].includes(route)) {
      savePreference('sessionStorage', `devug.last-page:${ME}`, routePath(route, pageTaskId))
    }
  }, [route, pageTaskId])

  const go = useCallback((r: Route) => {
    if (r === 'settings') { setSettingsSection('Profile'); setPaletteOpen(false); return }
    if (r === 'join' && database.session) { openJoinModal(); return }
    navigateApp(routePath(r))
    setRoute(r)
    setPageTaskId(null)
    setPaletteOpen(false)
    window.scrollTo({ top: 0 })
  }, [database.session, openJoinModal])

  // An explicit switch takes precedence over an earlier task deep link.
  const switchProject = useCallback((id: string, destination?: 'home' | 'board') => {
    setBoardRevealId(null)
    setOpenTaskId(null)
    setOpenPromptId(null)
    setProject(id)
    if (destination) go(destination)
    else if (route === 'task' || route === 'project' || route === 'open' || (route === 'vault' && pageTaskId)) go('home')
  }, [setProject, route, pageTaskId, go])

  function switchWorkspace(id: string) {
    if (!workspaces.some(group => group.id === id) || id === workspace.id) return
    switchProject(myProjects.find(p => projectWorkspace(p).id === id)?.id ?? 'workspace:' + id, 'home')
  }

  async function createWorkspace(raw: string) {
    if (!isOwner || preview) throw new Error('Only the owner can add a workspace.')
    let groups = workspaces
    if (live) {
      if (!supabase || database.session?.user.id !== ME) throw new Error('Sign in again to add a workspace.')
      const { data, error } = await supabase.auth.getUser()
      if (error || data.user?.id !== ME) throw new Error('Could not verify your account. Sign in again.')
      groups = workspaceList(myProjects, true, data.user.user_metadata.devug_workspaces)
    }
    const item = newWorkspace(raw, groups)
    const next = [...groups.filter(group => group.id !== defaultWorkspace.id), item]
    if (live && supabase) {
      const { error } = await supabase.auth.updateUser({ data: { devug_workspaces: next } })
      if (error) throw new Error('Could not save the workspace. Please try again.')
    } else setDemoGroups(next)
    switchProject('workspace:' + item.id, 'home')
    toast('Created ' + item.name)
  }

  useEffect(() => {
    if (route === 'planning' && currentProject && !canOpenPlanning(currentProject, isOwner)) go('home')
    if (route === 'flow' && currentProject && !hasProjectFlow(currentProject.project_type)) go('home')
  }, [route, currentProject?.id, currentProject?.project_type, !!currentProject?.planning, isOwner, go])

  /** Open a task in the detail modal; `list` defines the ↑/↓ (J/K) order. */
  const openTask = useCallback((id: string, list?: string[]) => {
    setTaskNav(list && list.includes(id) ? list : [])
    setOpenTaskId(id)
    if(!list)setBoardRevealId(id)
  }, [])
  const openPrompt = useCallback((id: string, list?: string[]) => {
    setPromptNav(list && list.includes(id) ? list : [])
    setOpenPromptId(id)
  }, [])
  /** Routes that carry an id: project settings (#/project/:id) and project links (#/open/:id). */
  const goWith = useCallback((r: 'project' | 'open', id: string) => {
    if (r === 'project') { switchProject(id); setSettingsSection('General'); return }
    navigateApp(routePath(r, id))
    setRoute(r)
    setPageTaskId(id)
    setPaletteOpen(false)
    window.scrollTo({ top: 0 })
  }, [switchProject])

  const goTaskPage = useCallback((id: string) => {
    setBackRoute((b) => (route === 'task' ? b : route))
    setOpenTaskId(null)
    navigateApp(routePath('task', id))
    setRoute('task')
    setPageTaskId(id)
    window.scrollTo({ top: 0 })
  }, [route])

  const toast = useCallback((text: string, tone: Toast['tone'] = 'success', options?: { duration?:number;action?:Toast['action'] }) => {
    const id = ++toastId.current
    setToasts((t) => [...t.filter(item=>item.action), ...t.filter(item=>!item.action).slice(-2), { id, text, tone, action:options?.action }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), options?.duration ?? 2600)
  }, [])
  const dismissToast = useCallback((id:number)=>setToasts(items=>items.filter(item=>item.id!==id)),[])

  const importMutation = useCallback(async <T,>(name:string,parameters:Record<string,unknown>):Promise<T> => {
    const writer=database.writer
    if(!writer)throw new Error('Your session is still loading. Please try again.')
    await writer.flush()
    const result=await teamRpc<T>(name,parameters)
    try {
      const next=await adoptJoinedWorkspace({writer,current:()=>currentDocument.current,adopt:database.acceptRemote,load:async()=>{
        const [row]=await teamRpc<{document:unknown;revision:number}[]>('load_devug_workspace')
        if(!row)throw new Error('Could not refresh imported records.')
        return {document:readWorkspace(row.document),revision:row.revision}
      }})
      currentDocument.current=next;setTasks(next.tasks);setProjects(next.projects);setCodes(next.codes);setNotifications(next.notifications);setPrompts(next.prompts);setCheckins(next.checkins);setInvites(next.invites);setMembers(next.members)
    } catch { database.refreshWorkspace();throw new Error('The change was saved, but the workspace could not refresh. Reload to see the saved result.') }
    return result
  },[database.writer,database.acceptRemote,database.refreshWorkspace])

  /** Returns false (and shows the slow-down toast) when actions arrive too fast. */
  const throttle = useCallback(() => {
    const now = Date.now()
    actionLog.current = actionLog.current.filter((t) => now - t < 2500)
    actionLog.current.push(now)
    if (actionLog.current.length > 5) {
      toast('Slow down a bit — try again in a few seconds.', 'warn')
      return false
    }
    return true
  }, [toast])

  const copy = useCallback((text: string, label = 'Copied') => {
    if (!throttle()) return
    navigator.clipboard?.writeText(text).catch(() => {})
    toast(label)
  }, [throttle, toast])

  const moveTask = useCallback((id: string, status: Status) => {
    setTasks((ts) => ts.map((t) => {
      if (t.id !== id || t.status === status) return t
      const done = status === 'Done'
      const verb = t.type === 'Bug' ? (done ? 'marked as fixed' : t.status === 'Done' ? 'reopened' : `moved to ${status}`) : `moved to ${status}`
      return {
        ...t, status,
        prevStatus: done ? t.status : undefined,
        ...completionFields(t, done, ME, TODAY_LABEL),
        activity: [...t.activity, { id: `a${Date.now()}`, who: ME, text: verb, when: 'just now' }],
      }
    }))
  }, [])
  /** Check circle: mark done, or undo back to where it was. */
  const toggleDone = useCallback((id: string) => {
    setTasks((ts) => {
      const t = ts.find((x) => x.id === id)
      if (!t) return ts
      const to: Status = t.status === 'Done' ? t.prevStatus && t.prevStatus !== 'Done' ? t.prevStatus : 'To Do' : 'Done'
      return ts.map((x) => (x.id !== id ? x : {
        ...x, status: to,
        prevStatus: to === 'Done' ? x.status : undefined,
        ...completionFields(x, to === 'Done', ME, TODAY_LABEL),
        activity: [...x.activity, { id: `a${Date.now()}`, who: ME, text: to === 'Done' ? (x.type === 'Bug' ? 'marked as fixed' : 'marked as done') : x.type === 'Bug' ? 'reopened' : `moved back to ${to}`, when: 'just now' }],
      }))
    })
  }, [])

  const updateTask = useCallback((id: string, patch: Partial<Task>) => {
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }, [])

  const addTask = useCallback(async (t: Omit<Task, 'id' | 'commits' | 'comments' | 'activity' | 'reporter'>) => {
    const [created] = buildTasks([t],allTasks,projects,ME,TODAY_LABEL)
    const id=created.id,next=[...allTasks,created]
    // Persist the task before Storage validates its project/task folder.
    if (live && database.writer) { database.writer.update({ ...document, tasks: next }); await database.writer.flush() }
    setTasks(next)
    return id
  }, [projects, allTasks, live, database.writer, document])

  const duplicateTask = useCallback((id: string) => {
    let nid = ''
    setTasks((ts) => {
      const src = ts.find((t) => t.id === id)
      if (!src) return ts
      const prefix = src.id.split('-')[0]
      nid = `${prefix}-${Math.max(...ts.filter((x) => x.id.startsWith(`${prefix}-`)).map((x) => parseInt(x.id.split('-')[1], 10))) + 1}`
      return [...ts, { ...src, ...completionFields(src, false, ME, TODAY_LABEL), prevStatus: undefined, id: nid, title: `${src.title} (copy)`, status: 'To Do', pr: undefined, commits: [], comments: [],
        activity: [{ id: `a${Date.now()}`, who: ME, text: `duplicated from ${id}`, when: 'just now' }] }]
    })
    return nid
  }, [])
  const deleteTask = useCallback((id: string) => setTasks((ts) => ts.filter((t) => t.id !== id)), [])

  const createInvite = useCallback(async (options: InviteOptions) => {
    await database.writer?.flush()
    const result = await teamRpc<CreatedInvite>('create_devug_invite', {
      p_kind: options.kind, p_name: options.name ?? '', p_project: options.project ?? null,
      p_max_uses: options.maxUses ?? 1, p_hours: options.hours ?? 48,
    })
    setCodes(items => [result.invite, ...items]); setFreshProjectInvite(result)
    return result
  }, [database.writer])
  const revokeInvite = useCallback(async (id: string) => {
    await teamRpc('revoke_devug_invite', { p_id: id })
    setInvites(items => items.map(item => item.id === id ? { ...item, status: 'Revoked' } : item))
    setCodes(items => items.map(item => item.id === id ? { ...item, revoked: true } : item))
  }, [])
  const removeMember = useCallback(async (id: string) => {
    await database.writer?.flush()
    await teamRpc('remove_devug_member', { p_user_id: id })
    database.reload()
  }, [database])
  const votePrompt = useCallback(async (id: string) => {
    const prompt = allPrompts.find(item => item.id === id)
    if (!prompt) return
    if (!live) { setPrompts(items => items.map(item => item.id === id ? { ...item, upvoted: !item.upvoted, upvotes: item.upvotes + (item.upvoted ? -1 : 1) } : item)); return }
    try {
      const vote = await teamRpc<{ upvoted: boolean; upvotes: number }>('vote_devug_prompt', { p_id: id, p_voted: !prompt.upvoted })
      setPrompts(items => items.map(item => item.id === id ? { ...item, ...vote } : item))
    } catch (error) { toast(error instanceof Error ? error.message : 'Could not vote on this prompt.', 'warn') }
  }, [allPrompts, live, toast])

  return {
    joinModalOpen, setJoinModalOpen, openJoinModal,
    settingsSection, setSettingsSection, openSettings, profileCard, setProfileCard, showProfile, boardPerson, setBoardPerson,
    live, preview, document, signOut, createInvite, revokeInvite, removeMember, votePrompt, freshProjectInvite, setFreshProjectInvite, highlightMembers, realtimeConnection,
    toggleDone, boardPreset, setBoardPreset, githubConnected, setGithubConnected, guideDismissed, setGuideDismissed,
    workspace, workspaces, workspaceProjects, createWorkspace, switchWorkspace,
    viewer, setViewer, isOwner, myProjects, canAccess, currentProject, team, visibleMembers, allTasks,
    codes, setCodes, joinProject, createProject, addProjectMembers, removeProjectMember, generateCode, revokeCode, highlightProject,
    route, go, goWith, pageTaskId, backRoute, goTaskPage, taskNav, promptNav, openTask, openPrompt, duplicateTask, deleteTask, project, setProject, switchProject, projects, setProjects, seenCheckins,
    notifications, setNotifications, mutedTasks, setMutedTasks, taskFocus, setTaskFocus, highlightCheckin, setHighlightCheckin, tasks, setTasks, moveTask, updateTask, addTask,
    prompts, setPrompts, checkins, setCheckins, invites, setInvites, members, setMembers,
    toasts, toast, dismissToast, throttle, copy, importMutation,
    paletteOpen, setPaletteOpen, checkinOpen, setCheckinOpen, newTask, setNewTask,
    newPromptOpen, setNewPromptOpen, openTaskId, setOpenTaskId, boardRevealId, setBoardRevealId, openPromptId, setOpenPromptId,
  }
}

type Store = ReturnType<typeof useStoreValue>
const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children, preview = false }: { children: ReactNode; preview?: boolean }) {
  const value = useStoreValue(preview)
  return <Ctx.Provider value={value}>{children}{value.live && <DatabaseSaveStatus document={value.document} />}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside provider')
  return s
}
export const useOptionalStore = () => useContext(Ctx)

export function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const on = () => setMatch(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return match
}

export const useIsMobile = () => useMedia('(max-width: 767px)')

export function useProjectTasks() {
  const { tasks, project } = useStore()
  return useMemo(() => tasks.filter((t) => t.project === project), [tasks, project])
}
