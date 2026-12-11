import { captureAuthDestination, clearAuthDestination, resumeAuthDestination } from './lib/auth-return'
import { navigateApp } from './lib/app-route'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { setWorkspaceIdentity } from './data'
import { databaseConfigError, databaseConfigured, initialAuthError, supabase } from './lib/supabase'
import { readWorkspace, type WorkspaceDocument } from './lib/workspace'
import { WorkspaceWriter } from './lib/workspace-writer'
import { teamRpc, workspaceChanges, type InviteCheck } from './lib/team'
import { captureInviteLink, forgetInvite, pendingInvite } from './lib/invite-context'
import WorkspaceLoadingGate from './components/WorkspaceLoadingGate'
import { lostProjectAccess, WorkspaceSync } from './lib/workspace-sync'

export interface WorkspaceSnapshot { document: WorkspaceDocument; revision: number; generation: number }

interface DatabaseContext {
  live: boolean
  session: Session | null
  initial: WorkspaceDocument | null
  writer: WorkspaceWriter<WorkspaceDocument> | null
  recovery: boolean
  finishRecovery: () => void
  signOut: () => Promise<void>
  access: 'owner' | 'member' | 'invite_required' | null
  accessNotice: string
  authError: string
  clearAuthError: () => void
  reload: () => void
  incoming: WorkspaceSnapshot | null
  acceptRemote: (snapshot: WorkspaceSnapshot, current: WorkspaceDocument) => boolean
  refreshWorkspace: () => void
}
const Context = createContext<DatabaseContext | null>(null)
const previewDatabase: DatabaseContext = {
  live: false, session: null, initial: null, writer: null, recovery: false,
  finishRecovery: () => {}, signOut: async () => {}, access: null, accessNotice: '', authError: '', clearAuthError: () => {}, reload: () => {},
  incoming: null, acceptRemote: () => false,
  refreshWorkspace: () => {},
}

/** Public product preview: no account data is loaded and no database writer exists. */
export function PreviewDatabaseProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={previewDatabase}>{children}</Context.Provider>
}

export const useDatabase = () => {
  const context = useContext(Context)
  if (!context) throw new Error('Database provider is missing.')
  return context
}

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(!databaseConfigured)
  const [initial, setInitial] = useState<WorkspaceDocument | null>(null)
  const [loadedFor, setLoadedFor] = useState('')
  const [error, setError] = useState('')
  const [recovery, setRecovery] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [access, setAccess] = useState<DatabaseContext['access']>(null)
  const [accessNotice, setAccessNotice] = useState('')
  const [authError, setAuthError] = useState(initialAuthError)
  const [, redraw] = useState(0)
  const writerRef = useRef<WorkspaceWriter<WorkspaceDocument> | null>(null)
  const [incoming, setIncoming] = useState<WorkspaceSnapshot | null>(null)
  const adoptRef = useRef<DatabaseContext['acceptRemote']>(() => false)
  const authorizedProjectsRef = useRef<string[]>([])
  const refreshRef = useRef<() => void>(() => {})
  const refreshWorkspace = useCallback(() => refreshRef.current(), [])
  const acceptRemote = useCallback<DatabaseContext['acceptRemote']>((snapshot, current) => adoptRef.current(snapshot, current), [])
  const refreshAccess = useCallback(() => {
    // Stop queued writes and hide stale project screens in the same update.
    writerRef.current?.stop()
    adoptRef.current = () => false
    setIncoming(null)
    setLoadedFor('')
    setAttempt(value => value + 1)
  }, [])
  const userId = session?.user.id

  useEffect(() => {
    if (!supabase) return
    const capture = () => {
      const result = captureInviteLink(window.location.href)
      if (result.captured) window.history.replaceState(null, '', result.href)
      return result.captured
    }
    captureAuthDestination(window.location.href)
    capture()
    const captureChangedLink = () => { if (capture()) setAttempt(value => value + 1) }
    window.addEventListener('hashchange', captureChangedLink)
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, value) => {
      if (!active) return
      if (event === 'INITIAL_SESSION' && initialAuthError) window.location.hash = '/login'
      setSession(value)
      setAuthReady(true)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') setRecovery(false)
    })
    // The listener handles INITIAL_SESSION; this also catches storage/URL errors.
    void supabase.auth.getSession().then(({ error: authError }) => {
      if (active && authError) { if (!initialAuthError) setError(authError.message); setAuthReady(true) }
    }).catch(() => { if (active) { setError('Could not restore your session. Reload to try again.'); setAuthReady(true) } })
    return () => { active = false; subscription.unsubscribe(); window.removeEventListener('hashchange', captureChangedLink) }
  }, [])

  useEffect(() => {
    if (!supabase || !userId) { setInitial(null); setLoadedFor(''); setAccess(null); setAccessNotice(''); return }
    const client = supabase
    let active = true
    setError('')
    setAccessNotice('')
    setInitial(null)
    setIncoming(null)
    setLoadedFor('')
    void (async () => {
      let permission = await teamRpc<{ state: 'owner' | 'member' | 'invite_required'; owner_id?: string }>('devug_access')
      const pending = pendingInvite('workspace')
      if (permission.state === 'invite_required' && pending) {
        const redeemed = await teamRpc<InviteCheck>('redeem_devug_invite', { p_code: pending, p_kind: 'workspace' })
        if (!active) return
        forgetInvite('workspace')
        if (redeemed.status === 'joined' || redeemed.status === 'already_member') permission = await teamRpc('devug_access')
        else if (active) setAccessNotice(redeemed.status === 'locked' ? 'Too many attempts. Please wait 15 minutes before trying again.' : 'That invitation is invalid, expired, revoked, or already used. Ask Mike-Rp for a new code.')
      }
      const projectCode = pendingInvite('project')
      let joinedProject: InviteCheck['project']
      if (projectCode) {
        const result = await teamRpc<InviteCheck>('redeem_devug_invite', { p_code: projectCode, p_kind: 'project' })
        if (!active) return
        forgetInvite('project')
        if (result.status === 'joined' || result.status === 'already_member') {
          permission = await teamRpc('devug_access')
          joinedProject = result.project
        } else if (active) setAccessNotice('That project invitation is invalid, expired, revoked, or already used. Ask Mike-Rp for a new link.')
      }
      if (!active) return
      const callback = new URLSearchParams(window.location.search).get('auth') === 'callback'
      if (callback) {
        const callbackUrl = new URL(window.location.href)
        callbackUrl.searchParams.delete('auth')
        callbackUrl.searchParams.delete('next')
        window.history.replaceState(null, '', callbackUrl)
      }
      setAccess(permission.state)
      if (permission.state === 'invite_required') { resumeAuthDestination(); setLoadedFor(userId); return }
      forgetInvite('workspace')
      if (joinedProject) {
        sessionStorage.setItem('devug.current-project', joinedProject.id)
        window.location.hash = `/open/${encodeURIComponent(joinedProject.id)}`
      } else if (pending) window.location.hash = '/home'
      const { data, error: loadError } = await client.rpc('load_devug_workspace')
      if (loadError) throw loadError
      const row = data?.[0]
      if (!row || !Number.isSafeInteger(row.revision)) throw new Error('The workspace response is invalid.')
      const original = readWorkspace(row.document)
      const { data: { user }, error: userError } = await client.auth.getUser()
      if (userError || !user || user.id !== userId) throw new Error('Your session changed. Sign in again.')
      const me = original.members.find(member => member.id === userId)
      if (!me || !permission.owner_id) throw new Error('Your workspace membership could not be verified.')
      if (!active) return
      setWorkspaceIdentity(me, permission.owner_id, original.members)
      authorizedProjectsRef.current = original.projects.map(project => project.id)
      let baseline = original
      writerRef.current = new WorkspaceWriter(original, row.revision, async (value, revision) => {
        const changes = workspaceChanges(baseline, value)
        if (!changes.length) { baseline = value; return revision }
        let next: number
        try { next = await teamRpc<number>('apply_devug_changes', { p_changes: changes }) }
        catch (cause) {
          if (active && cause && typeof cause === 'object' && 'code' in cause && cause.code === '42501') refreshAccess()
          throw cause
        }
        if (!Number.isSafeInteger(next)) throw new Error('The database did not confirm this save.')
        baseline = value
        return next
      }, () => { if (active) redraw((n) => n + 1) })
      const writer = writerRef.current
      adoptRef.current = (snapshot, current) => {
        if (!active || writerRef.current !== writer || !writer.adoptRemote(snapshot.document, snapshot.revision, current, snapshot.generation)) return false
        baseline = snapshot.document
        authorizedProjectsRef.current = snapshot.document.projects.map(project => project.id)
        const member = snapshot.document.members.find(item => item.id === userId)
        if (member) setWorkspaceIdentity(member, permission.owner_id!, snapshot.document.members)
        setInitial(snapshot.document)
        return true
      }
      resumeAuthDestination(callback ? joinedProject ? `/open/${encodeURIComponent(joinedProject.id)}` : '/home' : undefined)
      setInitial(original)
      setLoadedFor(userId)
    })().catch((cause) => {
      if (!active) return
      const message = cause && typeof cause === 'object' && 'message' in cause ? String(cause.message) : 'Could not reach Supabase.'
      setError(message)
    })
    return () => { active = false; adoptRef.current = () => false; writerRef.current?.stop(); writerRef.current = null }
  }, [userId, attempt])

  useEffect(() => {
    if (!supabase || !userId || loadedFor !== userId) return
    const client = supabase
    const sync = new WorkspaceSync(async () => {
      if (access === 'invite_required') {
        const permission = await teamRpc<{ state: string }>('devug_access')
        return { admitted: permission.state !== 'invite_required', snapshot: null }
      }
      const writer = writerRef.current
      // Permission checks must continue even while a draft is pending or a save failed.
      if (!writer) return { admitted: false, snapshot: null }
      const generation = writer.generation
      const { data, error: loadError } = await client.rpc('load_devug_workspace')
      if (loadError) throw loadError
      const row = data?.[0]
      if (!row || !Number.isSafeInteger(row.revision)) throw new Error('Invalid workspace response.')
      return { admitted: false, snapshot: { document: readWorkspace(row.document), revision: row.revision, generation } }
    }, result => {
      if (result.admitted) setAttempt(value => value + 1)
      else if (result.snapshot) {
        if (access === 'member' && lostProjectAccess(authorizedProjectsRef.current, result.snapshot.document.projects)) refreshAccess()
        else setIncoming(result.snapshot)
      }
    }, cause => {
      // Access removals must take effect even if the page is already open.
      if (cause && typeof cause === 'object' && 'code' in cause && cause.code === '42501') refreshAccess()
      // Temporary connection failures retry on the next interval or reconnect.
    })
    const refresh = () => { if (!document.hidden && navigator.onLine) void sync.refresh() }
    refreshRef.current = () => sync.invalidate()
    const interval = window.setInterval(refresh, 3000)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    refresh()
    return () => {
      sync.stop()
      refreshRef.current = () => {}
      window.clearInterval(interval)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [userId, loadedFor, attempt, access, refreshAccess])

  const signOut = useCallback(async () => {
    if (!supabase) return
    await writerRef.current?.flush()
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) throw new Error(signOutError.message)
    clearAuthDestination()
    navigateApp('/login')
  }, [])

  const clearAuthError = useCallback(() => {
    setAuthError('')
    const url = new URL(window.location.href)
    for (const key of ['auth', 'error', 'error_code', 'error_description', 'sb']) url.searchParams.delete(key)
    if (new URLSearchParams(url.hash.slice(1)).has('error')) url.hash = '/login'
    window.history.replaceState(null, '', url)
  }, [])

  if (databaseConfigError) return <DatabaseMessage title="Check database configuration" message={databaseConfigError} />
  const loading = Boolean(databaseConfigured && (!authReady || (userId && loadedFor !== userId && !error)))
  const failure = databaseConfigured && error ? (
    <DatabaseMessage title="Database setup or connection needs attention" message={error}>
      <p className="mt-4 text-sm text-label2">Check that all migrations in <code>supabase/migrations</code> have been applied. Workspace ownership must be claimed by signing in with the Mike-Rp GitHub account.</p>
      <button className="mt-5 rounded-lg bg-accent px-4 py-2 text-white" onClick={() => { setError(''); setAttempt((n) => n + 1) }}>Try again</button>
      {session && <button className="ml-4 text-sm text-label2" onClick={() => { void signOut().catch(() => setError('Could not sign out. Try again.')) }}>Sign out</button>}
    </DatabaseMessage>
  ) : null
  return <WorkspaceLoadingGate loading={loading}>{failure || <Context.Provider value={{ live: databaseConfigured, session, initial, writer: loadedFor === userId ? writerRef.current : null, recovery, finishRecovery: () => setRecovery(false), signOut, access, accessNotice, authError, clearAuthError, reload: () => setAttempt(value => value + 1), incoming, acceptRemote, refreshWorkspace }}>{children}</Context.Provider>}</WorkspaceLoadingGate>
}

function DatabaseMessage({ title, message, children }: { title: string; message: string; children?: ReactNode }) {
  return <main className="flex min-h-dvh items-center justify-center bg-bg px-6 text-label"><div className="w-full max-w-xl rounded-2xl border border-white/10 bg-card p-7"><h1 className="text-xl font-semibold">{title}</h1><p role="status" className="mt-3 break-words text-sm text-label2">{message}</p>{children}</div></main>
}

export function DatabaseSaveStatus({ document }: { document: WorkspaceDocument }) {
  const { writer } = useDatabase()
  useEffect(() => { writer?.update(document) }, [writer, document])
  const dirty = Boolean(writer && writer.status !== 'saved')
  useEffect(() => {
    if (!dirty) return
    const onUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [dirty])
  if (!writer) return null
  const exportDraft = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(document, null, 2)], { type: 'application/json' }))
    const link = documentElement('a')
    link.href = url; link.download = 'devug-unsaved-workspace.json'; link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  if (writer.status === 'error') return (
    <div role="alert" className="fixed right-4 bottom-20 left-4 z-[100] rounded-xl border border-danger/40 bg-card p-4 text-sm text-label shadow-2xl md:bottom-4 md:left-auto md:max-w-lg">
      <p className="font-semibold text-danger">Changes are not saved</p><p className="mt-1">{writer.error}</p>
      <div className="mt-3 flex flex-wrap gap-4"><button className="text-accent" onClick={() => { void writer.retry().catch(() => {}) }}>Retry save</button><button onClick={exportDraft}>Export unsaved data</button><button onClick={() => window.location.reload()}>Reload saved version</button></div>
    </div>
  )
  return null
}

// Avoid shadowing the workspace document prop when creating a download link.
const documentElement = (tag: 'a') => window.document.createElement(tag)
