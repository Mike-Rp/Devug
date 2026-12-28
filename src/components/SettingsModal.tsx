import { invokeFlow } from '../lib/flow-api'
import GitHubRepoField from './GitHubRepoField'
import { normalizeGitHubRepository } from '../lib/github-repositories'
import { PROJECT_TYPES, projectTypeSetting } from '../lib/project-types'
import { safeLiveUrl } from '../lib/flow-utils'
import ProjectColorPicker from './ProjectColorPicker'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ChevronRight, GitBranch, Upload, X } from 'lucide-react'
import { ME, type Member } from '../data'
import { useDatabase } from '../database'
import { useIsMobile, useStore, type SettingsSection } from '../store'
import { Avatar, Button, Field, Input, Select, Toggle, cx } from '../ui'
import { ProjectMembers } from '../projects'
import { DEVELOPER_ROLES, validUsername } from '../lib/member-profile'
import { validateAvatar } from '../lib/avatars'
import { teamRpc } from '../lib/team'
import { supabase } from '../lib/supabase'
import { authRedirectUrl, captureAuthDestination } from '../lib/auth-return'
import AvatarCrop from './AvatarCrop'
import ProjectDangerZone from './ProjectDangerZone'
import { pendingDeletion } from '../lib/project-deletion'

function SaveFooter({ dirty, busy, onCancel, children }: { dirty: boolean; busy?: boolean; onCancel: () => void; children?: ReactNode }) {
  if (!dirty) return null
  return <footer className="sticky bottom-0 z-10 -mx-6 mt-auto flex shrink-0 items-center gap-2 border-t border-white/10 bg-[#1C1C1E] px-6 py-4">
    <span className="mr-auto text-xs text-label2">Unsaved changes</span><Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>{children ?? <Button variant="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>}
  </footer>
}

function ProfileSection({ member }: { member: Member }) {
  const s = useStore(), database = useDatabase()
  const [username, setUsername] = useState(member.handle), [role, setRole] = useState(member.specialty ?? 'Still exploring')
  const [file, setFile] = useState<File | null>(null), [photo, setPhoto] = useState<Blob | null>(null), [remove, setRemove] = useState(false)
  const [preview, setPreview] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!photo) { setPreview(''); return }; const url = URL.createObjectURL(photo); setPreview(url); return () => URL.revokeObjectURL(url) }, [photo])
  const dirty = username !== member.handle || role !== (member.specialty ?? 'Still exploring') || Boolean(photo) || remove
  const cancel = () => { setUsername(member.handle); setRole(member.specialty ?? 'Still exploring'); setPhoto(null); setRemove(false); setError('') }
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); if (!dirty || busy) return
    const textChanged = username !== member.handle || role !== (member.specialty ?? 'Still exploring')
    if (textChanged && !validUsername(username)) { setError('Use 3–24 letters, numbers, underscores or hyphens.'); return }
    setBusy(true); setError('')
    try {
      await database.writer?.flush()
      if (s.live) {
        if (textChanged) await teamRpc('update_devug_profile', { p_username: username.trim(), p_specialty: role })
        if (photo || remove) {
          const bucket = supabase!.storage.from('avatars'), path = `${ME}/avatar.webp`
          const result = photo ? await bucket.upload(path, photo, { upsert: true, contentType: 'image/webp', cacheControl: '0' }) : await bucket.remove([path])
          if (result.error) throw result.error
        }
      }
      s.setMembers(members => members.map(item => item.id === ME ? { ...item, ...(textChanged ? { name: username.trim(), first: username.trim(), handle: username.trim().toLowerCase(), specialty: role } : {}), ...(photo || remove ? { avatarVersion: photo ? new Date().toISOString() : null } : {}) } : item))
      if (textChanged) setUsername(username.trim().toLowerCase()); setPhoto(null); setRemove(false)
      database.refreshWorkspace(); s.toast('Profile saved')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your profile.') }
    finally { setBusy(false) }
  }
  return <form onSubmit={event => { void save(event) }} className="flex min-h-full flex-col gap-6">
    <div><h2 className="text-xl font-semibold">Profile</h2><p className="mt-1 text-sm text-label2">How you appear to your teammates.</p></div>
    <div className="flex items-center gap-5">
      <button type="button" aria-label="Upload profile photo" disabled={busy} onClick={() => input.current?.click()} className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent">
        {preview ? <img src={preview} alt="New profile photo" className="h-[88px] w-[88px] rounded-full object-cover" /> : remove ? <span className="flex h-[88px] w-[88px] items-center justify-center rounded-full text-2xl font-semibold" style={{ background: member.color }}>{member.name.slice(0, 2)}</span> : <Avatar id={ME} size={88} interactive={false} />}
      </button>
      <div><Button type="button" disabled={busy} onClick={() => input.current?.click()}><Upload className="h-4 w-4" /> Upload photo</Button>{(member.avatarVersion || photo) && !remove && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setPhoto(null); setRemove(true) }}>Remove</Button>}<p className="mt-2 text-xs text-label3">PNG, JPG or WebP · up to 2 MB</p></div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Choose profile photo" onChange={event => { const chosen = event.target.files?.[0]; event.target.value = ''; if (!chosen) return; const message = validateAvatar(chosen); setError(message); if (!message) setFile(chosen) }} />
    </div>
    <Field label="Preferred username"><Input aria-label="Preferred username" value={username} disabled={busy} onChange={event => setUsername(event.target.value)} maxLength={24} /></Field>
    <Field label="Developer role" hint="Helps teammates find the right person for a task. It does not change permissions."><Select label="Developer role" value={role} options={[...DEVELOPER_ROLES]} onChange={setRole} disabled={busy} /></Field>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <div className="flex-1" /><SaveFooter dirty={dirty} busy={busy} onCancel={cancel} />
    {file && <AvatarCrop file={file} onClose={() => setFile(null)} onApply={blob => { setPhoto(blob); setRemove(false); setFile(null) }} />}
  </form>
}

function AccountSection() {
  const database = useDatabase(), s = useStore()
  const [message, setMessage] = useState(''), [busy, setBusy] = useState(false)
  const user = database.session?.user
  const github = user?.identities?.find(identity => identity.provider === 'github')
  const action = async (kind: 'reset' | 'github') => {
    if (!supabase || busy) return
    setBusy(true); setMessage('')
    try {
      captureAuthDestination(window.location.href)
      if (kind === 'reset') {
        if (!user?.email) throw new Error('Add an email to your GitHub account before requesting a reset.')
        const result = await supabase.auth.resetPasswordForEmail(user.email, { redirectTo: authRedirectUrl() }); if (result.error) throw result.error
        setMessage('Check your email for a secure password reset link.')
      } else { const result = await supabase.auth.linkIdentity({ provider: 'github', options: { redirectTo: authRedirectUrl() } }); if (result.error) throw result.error }
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not complete this request.') } finally { setBusy(false) }
  }
  return <section className="space-y-6"><h2 className="text-xl font-semibold">Account</h2><Field label="Email"><Input value={user?.email ?? 'Preview account'} readOnly aria-label="Account email" /></Field>
    <Field label="Password" hint="Set or change your password through a secure email link."><Button disabled={!s.live || busy} onClick={() => { void action('reset') }}>Send password reset email</Button></Field>
    <div className="rounded-xl border border-white/10 p-4"><div className="flex items-center gap-2 text-sm font-medium"><GitBranch className="h-5 w-5" /> GitHub</div><p className="mt-2 text-sm text-label2">{github ? `Connected as @${github.identity_data?.user_name ?? github.identity_data?.preferred_username ?? 'GitHub user'}` : 'Connect your GitHub account to sign in with GitHub.'}</p>{!github && <Button className="mt-3" disabled={busy || !s.live} onClick={() => { void action('github') }}>Connect GitHub</Button>}</div>
    {message && <p role="status" className="text-sm text-label2">{message}</p>}
  </section>
}

function NotificationSection({ member }: { member: Member }) {
  const s = useStore(), database = useDatabase()
  const initial = member.notificationPreferences ?? { mentions: true, activity: true }
  const [mentions, setMentions] = useState(initial.mentions), [activity, setActivity] = useState(initial.activity), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const dirty = mentions !== initial.mentions || activity !== initial.activity
  return <form className="flex min-h-full flex-col gap-6" onSubmit={event => { event.preventDefault(); if (busy) return; setBusy(true); setError(''); void (async () => { try { if (s.live) await teamRpc('update_devug_preferences', { p_mentions: mentions, p_activity: activity }); s.setMembers(items => items.map(item => item.id === ME ? { ...item, notificationPreferences: { mentions, activity } } : item)); database.refreshWorkspace(); s.toast('Notification preferences saved') } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save preferences.') } finally { setBusy(false) } })() }}>
    <div><h2 className="text-xl font-semibold">Notifications</h2><p className="mt-1 text-sm text-label2">Choose what appears in your notification bell.</p></div>
    <div className="flex items-center justify-between gap-4"><div><p className="text-sm font-medium">Mentions and comments</p><p className="mt-1 text-xs text-label3">Conversations that need your attention.</p></div><Toggle label="Mentions and comments" on={mentions} onChange={setMentions} /></div>
    <div className="flex items-center justify-between gap-4"><div><p className="text-sm font-medium">Project activity</p><p className="mt-1 text-xs text-label3">Tasks, commits, invitations and team updates.</p></div><Toggle label="Project activity" on={activity} onChange={setActivity} /></div>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}<div className="flex-1" /><SaveFooter dirty={dirty} busy={busy} onCancel={() => { setMentions(initial.mentions); setActivity(initial.activity) }} />
  </form>
}

const pendingHook = 'devug.github.authorize'
function GitHubAutomation({ project, repo }: {project:string; repo:string}) {
  const [privateRepo,setPrivateRepo] = useState(false)
  const [error,setError] = useState('')
  async function authorize() {
    if (!supabase) return
    try {
      captureAuthDestination(window.location.href)
      sessionStorage.setItem(pendingHook, JSON.stringify({project,repo}))
      const result = await supabase.auth.signInWithOAuth({provider:'github',options:{
        scopes: privateRepo ? 'repo admin:repo_hook' : 'public_repo admin:repo_hook',
        redirectTo: authRedirectUrl(),
      }})
      if (result.error) throw result.error
    } catch {
      sessionStorage.removeItem(pendingHook)
      setError('GitHub authorization failed. Please try again.')
    }
  }
  return <section className="space-y-3 rounded-xl border border-white/10 p-4 text-sm">
    <h3 className="font-medium">GitHub automation</h3>
    <p className="text-label2">Authorize repository hooks for {repo}. On the default branch, mention a task ID to link it or start a line with “Fixes” and the ID to complete it. Daily updates run at 12:01 AM Philippine time.</p>
    <label className="flex items-center gap-2"><input type="checkbox" checked={privateRepo} onChange={e=>setPrivateRepo(e.target.checked)}/>Include private repositories</label>
    <Button type="button" onClick={()=>void authorize()}>Authorize GitHub sync</Button>
    {error&&<p role="alert" className="text-danger">{error}</p>}
  </section>
}

function GeneralSection() {
  const s = useStore(), database = useDatabase(), p = s.currentProject!
  const [name, setName] = useState(p.name), [color, setColor] = useState(p.color), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [projectType, setProjectType] = useState(projectTypeSetting(p.project_type)), [repo, setRepo] = useState(p.repo), [liveUrl, setLiveUrl] = useState(p.live_url ?? '')
  const normalizedRepo = !repo || repo === 'none' ? '' : normalizeGitHubRepository(repo)
  const validUrl = !liveUrl.trim() || !!safeLiveUrl(liveUrl.trim())
  const dirty = name !== p.name || color !== p.color || projectType !== projectTypeSetting(p.project_type) || (normalizedRepo ?? repo) !== p.repo || liveUrl !== (p.live_url ?? '')
  return <form className="flex min-h-full flex-col gap-6" onSubmit={event => { event.preventDefault(); if (name.trim().length < 2 || busy || normalizedRepo === null || !validUrl || !projectType) return; setBusy(true); const next = s.projects.map(item => item.id === p.id ? { ...item, name: name.trim(), color, project_type: projectType, repo: normalizedRepo, live_url: liveUrl.trim() ? safeLiveUrl(liveUrl.trim())! : '' } : item); void (async () => { try { if (s.live) { database.writer?.update({ ...s.document, projects: next }); await database.writer?.flush() } s.setProjects(next); s.toast('Project saved'); if (s.live && normalizedRepo && normalizedRepo !== p.repo) { try { const result = await invokeFlow(p.id, 'configure', database.session?.provider_token); if (result.message) s.toast(result.message, 'info') } catch { s.toast('Authorize GitHub sync in project settings.', 'info') } } } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save project.') } finally { setBusy(false) } })() }}>
    <h2 className="text-xl font-semibold">General</h2><Field label="Project name"><Input value={name} aria-label="Project name" onChange={event => setName(event.target.value)} minLength={2} required /></Field><ProjectColorPicker value={color} onChange={setColor} projectName={name} disabled={busy} /><Field label="Task prefix"><Input value={p.prefix} readOnly /></Field><Field label="Project type"><Select label="Project type" value={projectType} onChange={setProjectType} options={PROJECT_TYPES.map(item => item.value)} render={value => PROJECT_TYPES.find(item => item.value === value)?.title ?? 'Choose project type'} /></Field><GitHubRepoField value={repo} onChange={setRepo} /><Field label="Production URL (optional)"><Input value={liveUrl} aria-label="Production URL" placeholder="https://your-site.com" onChange={event => setLiveUrl(event.target.value)} />{!validUrl && <p role="alert" className="mt-2 text-xs text-danger">Enter a public HTTPS URL.</p>}</Field>
    {s.isOwner && s.live && !dirty && p.repo && <GitHubAutomation project={p.id} repo={p.repo} />}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}<ProjectDangerZone project={p} /><div className="flex-1" /><SaveFooter dirty={dirty} busy={busy} onCancel={() => { setName(p.name); setColor(p.color); setProjectType(projectTypeSetting(p.project_type)); setRepo(p.repo); setLiveUrl(p.live_url ?? ''); setError('') }}><Button variant="primary" type="submit" disabled={busy || !projectType}>{busy ? 'Saving…' : 'Save'}</Button></SaveFooter>
  </form>
}

export default function SettingsModal() {
  const s = useStore(), mobile = useIsMobile()
  const [drill, setDrill] = useState(false)
  const token = useDatabase().session?.provider_token
  useEffect(()=>{
    if (!s.live || !s.isOwner || !token) return
    const raw = sessionStorage.getItem(pendingHook)
    if (!raw) return
    sessionStorage.removeItem(pendingHook)
    let target
    try { target = JSON.parse(raw) } catch { return }
    if (!s.projects.some(p=>p.id===target?.project && p.repo===target.repo)) return
    void invokeFlow(target.project,'configure',token).then(result=>{
      if(result.webhook_ready) s.toast('GitHub sync enabled')
      else s.toast(result.message || 'Check repository hook permissions and try again.', 'warn')
    }).catch(()=>s.toast('Could not connect GitHub. Check repository access and try again.', 'warn'))
  },[s.live,s.isOwner,s.projects,s.toast,token])
  const panel = useRef<HTMLDivElement>(null)
  const open = Boolean(s.settingsSection), close = useCallback(() => s.setSettingsSection(null), [s.setSettingsSection])
  useEffect(() => {
    const pending=pendingDeletion()
    if(pending && pending.actor===ME && s.isOwner && s.projects.some(project=>project.id===pending.project)) {
      s.setProject(pending.project);s.openSettings('General')
    }
  },[s.isOwner,s.setProject,s.openSettings])
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key === ',') { event.preventDefault(); s.openSettings() } }
    window.addEventListener('keydown', shortcut); return () => window.removeEventListener('keydown', shortcut)
  }, [s.openSettings])
  useEffect(() => { setDrill(false) }, [open])
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'; panel.current?.focus()
    const key = (event: KeyboardEvent) => {
      if (document.querySelector('[data-anchored-menu]') || document.querySelector('[data-profile-popover]') || document.querySelectorAll('[role="dialog"]').length > 1) return
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() }
      if (event.key === 'Tab') { const elements = [...(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]') ?? [])].filter(element => element.getClientRects().length); const first = elements[0], last = elements.at(-1); if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last?.focus() } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() } }
    }
    document.addEventListener('keydown', key, true)
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', key, true); before?.focus() }
  }, [open, close])
  if (!open) return null
  const member = s.members.find(item => item.id === ME)
  if (!member) return null
  const account: SettingsSection[] = ['Profile', 'Account', 'Notifications']
  const project: SettingsSection[] = !s.currentProject ? [] : s.isOwner ? ['General', 'Members', 'Invite codes'] : ['Members']
  const selected = [...account, ...project].includes(s.settingsSection!) ? s.settingsSection! : 'Profile'
  return createPortal(<div className="devug-settings fixed inset-0 z-[55] flex items-center justify-center md:p-6">
    <div className="absolute inset-0 bg-black/60 backdrop-blur-[10px]" onClick={close} />
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Settings" className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#1C1C1E] shadow-2xl outline-none md:h-[80vh] md:max-w-[min(760px,92vw)] md:rounded-[20px]">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/8 px-6"><div className="flex items-center gap-3">{mobile && drill && <button aria-label="Back to settings" onClick={() => setDrill(false)} className="rounded-lg p-1 hover:bg-white/8"><ArrowLeft className="h-5 w-5" /></button>}<h1 className="text-[17px] font-semibold">{mobile && drill ? selected : 'Settings'}</h1></div><button aria-label="Close settings" onClick={close} className="rounded-full p-2 text-label2 hover:bg-white/8"><X className="h-[18px] w-[18px]" /></button></header>
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Settings sections" className={cx('thin-scroll shrink-0 overflow-y-auto border-white/8 p-3 md:w-[200px] md:border-r', mobile ? drill ? 'hidden' : 'w-full' : '')}>
          {[{ label: 'Account', items: account }, { label: `${s.isOwner ? 'Project' : 'Project members'} · ${s.currentProject?.name ?? ''}`, items: project }].map(group => group.items.length > 0 && <div key={group.label} className="mb-6"><p className="px-3 pb-2 pt-2 text-[10px] font-medium tracking-[.08em] text-label3 uppercase">{group.label}</p>{group.items.map(section => <button key={section} onClick={() => { s.setSettingsSection(section); setDrill(true) }} aria-current={selected === section ? 'page' : undefined} className={cx('flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-left text-sm hover:bg-white/6', selected === section && !mobile ? 'bg-white/8 text-white' : 'text-label2')}>{section}{mobile && <ChevronRight className="h-4 w-4" />}</button>)}</div>)}
        </nav>
        <div key={`${selected}-${s.project}`} className={cx('thin-scroll min-w-0 flex-1 overflow-y-auto px-6 pt-6', mobile && !drill && 'hidden')}>
          {selected === 'Profile' && <ProfileSection member={member} />}{selected === 'Account' && <AccountSection />}{selected === 'Notifications' && <NotificationSection member={member} />}
          {s.currentProject && selected === 'General' && s.isOwner && <GeneralSection />}{s.currentProject && (selected === 'Members' || selected === 'Invite codes') && <div className="pb-6"><ProjectMembers p={s.currentProject} section={selected} /></div>}
        </div>
      </div>
    </div>
  </div>, document.body)
}
