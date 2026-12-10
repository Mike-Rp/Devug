import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { setWorkspaceIdentity, type Member } from './data'
import { databaseConfigError, databaseConfigured, supabase } from './lib/supabase'
import { readWorkspace, type WorkspaceDocument } from './lib/workspace'
import { WorkspaceWriter } from './lib/workspace-writer'

interface DatabaseContext {
  live: boolean
  session: Session | null
  initial: WorkspaceDocument | null
  writer: WorkspaceWriter<WorkspaceDocument> | null
  recovery: boolean
  finishRecovery: () => void
  signOut: () => Promise<void>
}
const Context = createContext<DatabaseContext | null>(null)
const previewDatabase: DatabaseContext = {
  live: false, session: null, initial: null, writer: null, recovery: false,
  finishRecovery: () => {}, signOut: async () => {},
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
  const [, redraw] = useState(0)
  const writerRef = useRef<WorkspaceWriter<WorkspaceDocument> | null>(null)
  const userId = session?.user.id

  useEffect(() => {
    if (!supabase) return
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, value) => {
      if (!active) return
      setSession(value)
      setAuthReady(true)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') setRecovery(false)
    })
    // The listener handles INITIAL_SESSION; this also catches storage/URL errors.
    void supabase.auth.getSession().then(({ error: authError }) => {
      if (active && authError) { setError(authError.message); setAuthReady(true) }
    }).catch(() => { if (active) { setError('Could not restore your session. Reload to try again.'); setAuthReady(true) } })
    return () => { active = false; subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (!supabase || !userId) { setInitial(null); setLoadedFor(''); return }
    const client = supabase
    let active = true
    setError('')
    setInitial(null)
    setLoadedFor('')
    void (async () => {
      const { data, error: loadError } = await client.rpc('load_devug_workspace')
      if (loadError) throw loadError
      const row = data?.[0]
      if (!row || !Number.isSafeInteger(row.revision)) throw new Error('The workspace response is invalid.')
      const original = readWorkspace(row.document)
      const { data: { user }, error: userError } = await client.auth.getUser()
      if (userError || !user || user.id !== userId) throw new Error('Your session changed. Sign in again.')
      const name = (typeof user.user_metadata.name === 'string' ? user.user_metadata.name : user.email?.split('@')[0]) || 'You'
      const me: Member = {
        id: userId, name, first: name.split(' ')[0], handle: name.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32) || 'you',
        role: 'Owner', joined: new Date(user.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        color: '#0A84FF', online: true,
      }
      // Accounts start empty. Demo identities never become real accounts.
      const document = { ...original, members: [me] }
      if (!active) return
      setWorkspaceIdentity(me)
      writerRef.current = new WorkspaceWriter(original, row.revision, async (value, revision) => {
        const { data: next, error: saveError } = await client.rpc('save_devug_workspace', {
          p_owner_id: userId, p_document: value, p_revision: revision,
        })
        if (saveError) throw new Error(saveError.message)
        if (!Number.isSafeInteger(next)) throw new Error('The database did not confirm this save.')
        return next
      }, () => { if (active) redraw((n) => n + 1) })
      setInitial(document)
      setLoadedFor(userId)
    })().catch((cause) => {
      if (!active) return
      const message = cause && typeof cause === 'object' && 'message' in cause ? String(cause.message) : 'Could not reach Supabase.'
      setError(message)
    })
    return () => { active = false; writerRef.current?.stop(); writerRef.current = null }
  }, [userId, attempt])

  const signOut = useCallback(async () => {
    if (!supabase) return
    await writerRef.current?.flush()
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) throw new Error(signOutError.message)
    window.location.hash = '/login'
  }, [])

  if (databaseConfigError) return <DatabaseMessage title="Check database configuration" message={databaseConfigError} />
  if (databaseConfigured && (!authReady || (userId && loadedFor !== userId && !error))) {
    return <DatabaseMessage title="Opening your workspace…" message="Connecting to your saved data." />
  }
  if (databaseConfigured && error) return (
    <DatabaseMessage title="Database setup or connection needs attention" message={error}>
      <p className="mt-4 text-sm text-label2">If this is your first connection, run <code>supabase/migrations/202612100001_workspace_storage.sql</code> in the Supabase SQL Editor.</p>
      <button className="mt-5 rounded-lg bg-accent px-4 py-2 text-white" onClick={() => { setError(''); setAttempt((n) => n + 1) }}>Try again</button>
      {session && <button className="ml-4 text-sm text-label2" onClick={() => { void signOut().catch(() => setError('Could not sign out. Try again.')) }}>Sign out</button>}
    </DatabaseMessage>
  )
  return <Context.Provider value={{ live: databaseConfigured, session, initial, writer: loadedFor === userId ? writerRef.current : null, recovery, finishRecovery: () => setRecovery(false), signOut }}>{children}</Context.Provider>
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
  return <div role="status" aria-live="polite" className="pointer-events-none fixed right-4 bottom-[74px] z-50 rounded-full border border-white/10 bg-card/95 px-3 py-1 text-[11px] text-label2 md:bottom-3">{writer.status === 'saved' ? 'Saved to database' : 'Saving changes…'}</div>
}

// Avoid shadowing the workspace document prop when creating a download link.
const documentElement = (tag: 'a') => window.document.createElement(tag)
