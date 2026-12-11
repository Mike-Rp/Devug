import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  AlertTriangle, ArrowRight, ArrowUp, BookMarked, Bug, Copy, CornerDownLeft, GitCommitHorizontal, GitPullRequest,
  ImagePlus, Link2, Lock, MessageSquareText, Plus, Search, SquareKanban, UserPlus, Users, X, History, Sparkles, ArrowDown,
} from 'lucide-react'
import {
  COMMITS, ME, MEMBERS, PRIORITIES, SEVERITIES, STATUSES, TYPES, memberById,
  type Priority, type Prompt, type Severity, type Status, type TaskType,
} from './data'
import { useIsMobile, useStore, type Route } from './store'
import { projectNavigation } from './navigation'
import { UpdateLabel } from './screens/Checkins'
import ScreenshotUploader, { type ScreenshotUploaderHandle } from './components/ScreenshotUploader'
import RemarksEditor from './components/RemarksEditor'
import { taskField } from './lib/task-schema'
import type { BugScreenshot } from './data'
import {
  Avatar, Button, CompletionCaption, TaskTitle, CommitTag, DatePicker, Field, Input, Kbd, Modal, Mono, PrIcon, Shortcut, SMOOTH, SPRING, Select, SeverityBadge,
  PropList, PropRow, StatusPill, Textarea, Toggle, TypeTag, UNASSIGNED, assigneeHandle, assigneeIcon, assigneeName, cx, memberIcon, memberName,
  priorityIcon, severityIcon, statusIcon, typeIcon,
} from './ui'

/* ---------------- Command palette ---------------- */

interface Cmd { id: string; group: string; label: ReactNode; hint?: ReactNode; icon: ReactNode; run: () => void; keywords: string }

export function CommandPalette() {
  const s = useStore()
  const { paletteOpen: open, setPaletteOpen } = s
  const mobile = useIsMobile()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!(APP as string[]).includes(s.route)) return
        e.preventDefault()
        setPaletteOpen(!open)
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [open, setPaletteOpen, s.route])

  useEffect(() => { if (open) { setQ(''); setSel(0); setTimeout(() => inputRef.current?.focus(), 30) } }, [open])

  const close = () => setPaletteOpen(false)
  const goto = (r: Route) => { s.go(r); close() }

  const cmds: Cmd[] = useMemo(() => {
    const ico = 'h-4 w-4'
    const actions: Cmd[] = [
      { id: 'a-task', group: 'Quick actions', label: 'New task', icon: <Plus className={ico} />, hint: <Kbd>N</Kbd>, keywords: 'new task create', run: () => { close(); s.go('board'); s.setNewTask({ status: 'To Do' }) } },
      { id: 'a-check', group: 'Quick actions', label: 'Post daily update', icon: <MessageSquareText className={ico} />, keywords: 'daily update check in standup status', run: () => { close(); s.setCheckinOpen(true) } },
      { id: 'a-prompt', group: 'Quick actions', label: 'New prompt', icon: <Sparkles className={ico} />, keywords: 'new prompt vault', run: () => { close(); s.go('vault'); s.setNewPromptOpen(true) } },
      ...(s.isOwner ? [{ id: 'a-invite', group: 'Quick actions', label: 'Invite member', icon: <UserPlus className={ico} />, keywords: 'invite member code', run: () => goto('settings') }] : []),
      ...projectNavigation(s.currentProject?.project_type).map((n) => ({ id: `g-${n.route}`, group: 'Go to', label: n.label, icon: <n.icon className={ico} />, keywords: `go ${n.label}`, run: () => goto(n.route) })),
    ]
    const tasks: Cmd[] = s.tasks.map((t) => ({
      id: t.id, group: 'Tasks', icon: t.type === 'Bug' ? <Bug className={cx(ico, 'text-bug')} /> : <SquareKanban className={ico} />,
      label: <span data-task-item className="flex min-w-0 items-center gap-2"><Mono className="text-label3">{t.id}</Mono><span className="min-w-0"><TaskTitle task={t} className="block truncate" /><CompletionCaption task={t} /></span></span>,
      hint: <StatusPill s={t.status} />, keywords: `${t.id} ${t.title} ${t.type}`,
      run: () => { close(); s.openTask(t.id, results.filter((r) => r.group === 'Tasks').map((r) => r.id)) },
    }))
    const prompts: Cmd[] = s.prompts.map((p) => ({
      id: p.id, group: 'Prompts', icon: <BookMarked className={ico} />, label: p.title, hint: <VisibilityBadge p={p} />,
      keywords: `${p.title} ${p.tags.join(' ')}`, run: () => { close(); s.go('vault'); s.openPrompt(p.id) },
    }))
    const projects: Cmd[] = s.myProjects.map((p) => ({
      id: `p-${p.id}`, group: 'Projects', icon: <span className="flex h-4 w-4 items-center justify-center"><span className="h-2 w-2 rounded-full" style={{ background: p.color }} /></span>, label: p.name,
      hint: <Mono className="text-label3">{p.prefix}</Mono>, keywords: `project ${p.name} ${p.prefix}`, run: () => { close(); s.setProject(p.id); s.go('home') },
    }))
    const people: Cmd[] = s.visibleMembers.map((m) => ({
      id: m.id, group: 'Members', icon: <Avatar id={m.id} size={20} />, label: m.name, hint: <Mono className="text-label3">@{m.handle}</Mono>,
      keywords: `${m.name} ${m.handle} ${m.role} ${m.specialty ?? ''}`, run: () => goto('settings'),
    }))
    return [...actions, ...projects, ...tasks, ...prompts, ...people]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.tasks, s.prompts, s.visibleMembers, s.myProjects, s.isOwner, s.currentProject?.project_type])

  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return cmds.filter((c) => c.group === 'Quick actions' || (c.group === 'Tasks' && ['DVG-14', 'DVG-19', 'DVG-17'].includes(c.id)))
    return cmds.filter((c) => c.keywords.toLowerCase().includes(t)).slice(0, 14)
  }, [q, cmds])

  useEffect(() => setSel(0), [q])
  useEffect(() => { listRef.current?.querySelector(`[data-idx="${sel}"]`)?.scrollIntoView({ block: 'nearest' }) }, [sel])

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((i) => Math.min(i + 1, results.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((i) => Math.max(i - 1, 0)) }
    if (e.key === 'Enter') results[sel]?.run()
    if (e.key === 'Escape') close()
  }

  const groups = [...new Set(results.map((r) => r.group))]
  let idx = -1

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex justify-center md:items-start md:p-6 md:pt-[12vh]">
          <motion.div className="absolute inset-0 bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} />
          <motion.div
            role="dialog" aria-label="Command palette"
            className="menu-material relative flex h-full w-full flex-col overflow-hidden !rounded-none !p-0 md:h-auto md:max-h-[min(560px,76vh)] md:max-w-[640px] md:!rounded-[14px]"
            initial={mobile ? { opacity: 0, y: 24 } : { opacity: 0, scale: 0.96, filter: 'blur(8px)' }}
            animate={mobile ? { opacity: 1, y: 0 } : { opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={mobile ? { opacity: 0, y: 24 } : { opacity: 0, scale: 0.97, filter: 'blur(6px)' }}
            transition={SMOOTH}
          >
            <div className="hairline-b flex items-center gap-3 px-4 pt-[env(safe-area-inset-top)] md:px-5">
              <Search className="h-5 w-5 shrink-0 text-label2" />
              <input
                ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
                placeholder="Search tasks, prompts, members…"
                className="h-14 flex-1 bg-transparent text-[17px] outline-none placeholder:text-label3"
              />
              {mobile ? <button onClick={close} className="h-11 text-[17px] text-accent">Cancel</button> : <Kbd>esc</Kbd>}
            </div>
            <div ref={listRef} className="thin-scroll flex-1 overflow-y-auto p-2">
              {results.length === 0 && <div className="px-4 py-12 text-center text-[14px] text-label2">No results for “{q}”. Try a task ID like <Mono>DVG-15</Mono>.</div>}
              {groups.map((g) => (
                <div key={g} className="mb-1">
                  <div className="px-3 pt-2.5 pb-1.5 text-[12px] font-medium text-label3">{g}</div>
                  {results.filter((r) => r.group === g).map((r) => {
                    idx++
                    const i = idx
                    return (
                      <button
                        key={r.id} data-idx={i} onMouseMove={() => setSel(i)} onClick={r.run}
                        className={cx('flex min-h-11 w-full items-center gap-3 rounded-[8px] px-3 text-left text-[14px] md:min-h-9', sel === i ? 'bg-white/8' : '')}
                      >
                        <span className="flex w-5 shrink-0 justify-center text-label2">{r.icon}</span>
                        <span className="min-w-0 flex-1 truncate">{r.label}</span>
                        {r.hint}
                        {sel === i && !mobile && <CornerDownLeft className="h-3.5 w-3.5 text-label3" />}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
            <div className="hairline-t hidden items-center gap-4 px-5 py-2.5 text-[12px] text-label3 md:flex">
              <span className="flex items-center gap-1"><Kbd><ArrowUp className="h-3 w-3" /></Kbd><Kbd><ArrowDown className="h-3 w-3" /></Kbd> navigate</span>
              <span className="flex items-center gap-1"><Kbd><CornerDownLeft className="h-3 w-3" /></Kbd> open</span>
              <span className="ml-auto flex items-center gap-1.5"><Shortcut keys={['Ctrl', 'K']} /> search</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
const APP = ['home', 'board', 'flow', 'bugs', 'changelog', 'vault', 'checkins', 'settings', 'notifications', 'task']

/* ---------------- Daily update ---------------- */

const OTHER = 'other'
export function CheckinModal() {
  const { checkinOpen, setCheckinOpen, setCheckins, toast, throttle, tasks, live, project } = useStore()
  const mine = tasks.filter((t) => t.assignee === ME && t.status !== 'Done')
  const [done, setDone] = useState('')
  const [pick, setPick] = useState<string>(OTHER)
  const [doing, setDoing] = useState('')
  const [blocked, setBlocked] = useState('')
  useEffect(() => {
    if (checkinOpen) { setDone(live ? '' : 'Changelog grouping by week'); setPick(mine[0]?.id ?? OTHER); setDoing(''); setBlocked('') }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkinOpen])
  const picked = tasks.find((t) => t.id === pick)
  const workingOn = picked ? `${picked.id} ${picked.title}` : doing.trim()
  const submit = () => {
    if (!throttle()) return
    const now = new Date()
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    setCheckins((c) => [{ id: `k${Date.now()}`, project, member: ME, done: done.trim(), doing: workingOn, blocked: blocked.trim(), when: now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), day: 'Today', date }, ...c.filter((x) => !(x.member === ME && x.project===project && (x.date ? x.date === date : x.day === 'Today')))])
    setCheckinOpen(false)
    toast('Update posted')
  }
  return (
    <Modal open={checkinOpen} onClose={() => setCheckinOpen(false)} title="Post your update"
      footer={<><Button variant="ghost" onClick={() => setCheckinOpen(false)}>Cancel</Button><Button variant="primary" disabled={!done.trim() || !workingOn} onClick={submit}>Post update</Button></>}>
      <p className="mb-5 text-[14px] text-label2">A 30-second daily status so the team knows what's happening.</p>
      <div className="space-y-4">
        <Field label={<UpdateLabel kind="done" />}><Textarea value={done} onChange={(e) => setDone(e.target.value)} placeholder="What did you finish since your last update?" className="min-h-[64px]" /></Field>
        <Field label={<UpdateLabel kind="doing" />}>
          <Select label="Working on" value={pick} onChange={setPick} options={[...mine.map((t) => t.id), OTHER]}
            render={(id) => (id === OTHER ? 'Something else…' : `${id} · ${tasks.find((t) => t.id === id)?.title}`)}
            icon={(id) => (id === OTHER ? <span className="h-2 w-2 rounded-full bg-label3" /> : typeIcon(tasks.find((t) => t.id === id)!.type))} />
        </Field>
        {pick === OTHER && <Input autoFocus value={doing} onChange={(e) => setDoing(e.target.value)} placeholder="What are you working on?" />}
        <Field label={<UpdateLabel kind="blocked" />} hint="Leave empty if nothing is in your way."><Textarea value={blocked} onChange={(e) => setBlocked(e.target.value)} placeholder="Anything in your way?" className="min-h-[64px]" /></Field>
      </div>
    </Modal>
  )
}

/* ---------------- New task ---------------- */

export function NewTaskModal() {
  const { newTask, setNewTask, addTask, updateTask, project, team, toast, throttle, live } = useStore()
  const [screenshots, setScreenshots] = useState<BugScreenshot[]>([])
  const [uploading, setUploading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const uploader = useRef<ScreenshotUploaderHandle>(null)
  const createdId = useRef('')
  const creatingRef = useRef(false)
  const [title, setTitle] = useState('')
  const [remarks, setRemarks] = useState('')
  const [type, setType] = useState<TaskType>('Feature')
  const [assignee, setAssignee] = useState(ME)
  const [priority, setPriority] = useState<Priority>('Medium')
  const [status, setStatus] = useState<Status>('To Do')
  const [due, setDue] = useState('')
  const [touched, setTouched] = useState(false)
  useEffect(() => { if (newTask) { setTitle(''); setRemarks(''); setType(newTask.type ?? 'Feature'); setAssignee(newTask.type === 'Bug' ? UNASSIGNED : ME); setPriority(newTask.type === 'Bug' ? 'High' : 'Medium'); setStatus(newTask.status); setDue(''); setTouched(false); setScreenshots([]); setCreateError(''); createdId.current = '' } }, [newTask])
  const invalid = title.trim().length < taskField('title').minLength! || title.trim().length > taskField('title').maxLength!
  const insertRemarks = (text: string) => {
    const description = remarks ? `${remarks}\n\n${text}` : text
    setRemarks(description)
    if (createdId.current) updateTask(createdId.current, { description })
  }
  const create = async () => {
    setTouched(true)
    if (creatingRef.current || uploading || invalid || !throttle()) return
    creatingRef.current = true; setCreating(true); setCreateError('')
    try {
      const id = createdId.current || await addTask({ project, title: title.trim(), type, assignee: assignee === UNASSIGNED ? undefined : assignee, priority, status, due, description: remarks, severity: type === 'Bug' ? 'High' : undefined, steps: type === 'Bug' ? [] : undefined, screenshots: live ? undefined : screenshots })
      createdId.current = id
      await uploader.current?.upload(id)
      setNewTask(null)
      toast(`${id} created`)
    } catch (cause) { setCreateError(createdId.current ? 'Task created. Some attachments could not upload. Retry to finish attaching them.' : cause instanceof Error ? cause.message : 'Could not create task.') }
    finally { creatingRef.current = false; setCreating(false) }
  }
  return (
    <Modal open={!!newTask} onClose={() => { if (!uploading && !creating) setNewTask(null) }} title={type === 'Bug' ? 'Report bug' : 'New task'} maxHeight="86vh"
      footer={<><Button variant="ghost" disabled={uploading || creating} onClick={() => setNewTask(null)}>Cancel</Button><Button variant="primary" className="!shadow-none" disabled={uploading || creating} onClick={() => void create()}>{creating ? 'Saving…' : type === 'Bug' ? 'Report bug' : 'Create task'}</Button></>}>
      <div className="space-y-4">
        <fieldset disabled={creating || !!createdId.current} className="space-y-4">
        <Field label={taskField('title').label} hint={touched && invalid ? <span className="text-bug">Use 3–500 characters.</span> : undefined}>
          <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void create() }} placeholder="e.g. Add Telegram webhook" />
        </Field>
        <RemarksEditor value={remarks} onChange={setRemarks} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={taskField('type').label}><Select label={taskField('type').label} value={type} onChange={setType} options={taskField('type').options!.map(option=>option.value as TaskType)} icon={typeIcon} disabled={uploading} /></Field>
          <Field label={taskField('status').label}><Select label={taskField('status').label} value={status} onChange={setStatus} options={taskField('status').options!.map(option=>option.value as Status)} icon={statusIcon} /></Field>
          <Field label="Assignee (optional)"><Select label="Assignee" value={assignee} onChange={setAssignee} options={[UNASSIGNED, ...(team.length ? team : MEMBERS.filter((m) => m.id === ME)).map((m) => m.id)]} render={assigneeName} icon={assigneeIcon} detail={assigneeHandle} /></Field>
          <Field label="Priority"><Select label="Priority" value={priority} onChange={setPriority} options={PRIORITIES} icon={priorityIcon} /></Field>
          <div className="col-span-2"><Field label="Due date (optional)"><DatePicker value={due} onChange={setDue} /></Field></div>
        </div>
        </fieldset>
        <div><p className="mb-1.5 text-[13px] font-medium text-label2">{type === 'Bug' ? 'Screenshots & files (optional)' : 'Attachments (optional)'}</p>
          <p className="mb-3 text-xs text-label2">Mockups, screenshots, or .md docs that help explain it.</p>
          {newTask && <ScreenshotUploader ref={uploader} project={project} task={createdId.current || undefined} screenshots={screenshots} onChange={setScreenshots} live={live} onBusyChange={setUploading} onInsertRemarks={insertRemarks} />}
        </div>
        {createError && <p role="alert" className="text-sm text-danger">{createError}</p>}
      </div>
    </Modal>
  )
}

/* ---------------- New prompt ---------------- */

export function NewPromptModal() {
  const { newPromptOpen, setNewPromptOpen, setPrompts, promptsThisHour, setPromptsThisHour, toast, throttle } = useStore()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [tags, setTags] = useState('')
  const { project } = useStore()
  const [vis, setVis] = useState('Private')
  const [skill, setSkill] = useState(false)
  useEffect(() => { if (newPromptOpen) { setTitle(''); setBody('Explain this {{language}} error and suggest a fix:\n{{error}}'); setTags('debugging'); setVis(project ? `project:${project}` : 'Private'); setSkill(false) } }, [newPromptOpen, project])
  const limited = promptsThisHour >= 30
  const create = () => {
    if (limited || !title.trim() || !throttle()) return
    setPrompts((p) => [{
      id: `p${Date.now()}`, title: title.trim(), description: 'New prompt', tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
      author: ME, ...visFromValue(vis), upvotes: 0, skill,
      versions: [{ v: 1, date: 'Today', note: 'First version', body }],
    }, ...p])
    setPromptsThisHour((n) => n + 1)
    setNewPromptOpen(false)
    toast('Prompt saved to Vault')
  }
  return (
    <Modal open={newPromptOpen} onClose={() => setNewPromptOpen(false)} title="New prompt" width={560}
      footer={<><Button variant="ghost" onClick={() => setNewPromptOpen(false)}>Cancel</Button><Button variant="primary" disabled={limited || !title.trim()} onClick={create}>Save prompt</Button></>}>
      {limited && (
        <div className="mb-4 flex gap-2.5 rounded-[12px] bg-[#FFD60A]/10 p-3 text-[13px] text-[#FFD60A]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>You've hit the hourly limit for new prompts (30/hr). Your draft stays here — try again in a little while.</span>
        </div>
      )}
      <div className="space-y-4">
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Error explainer" /></Field>
        <Field label="Prompt" hint={<>Wrap variables in double braces, like <Mono className="text-feat">{'{{error}}'}</Mono>.</>}>
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[140px] font-mono !text-[13px] leading-relaxed" />
        </Field>
        <Field label="Tags" hint="Comma separated"><Input value={tags} onChange={(e) => setTags(e.target.value)} /></Field>
        <Field label="Who can see it"><VisibilitySelect value={vis} onChange={setVis} /></Field>
        <div className="overflow-hidden rounded-[12px] bg-elev/60">
          <label className="flex min-h-12 items-center justify-between px-4"><span className="text-[15px]">Mark as Skill</span><Toggle on={skill} onChange={setSkill} label="Mark as skill" /></label>
        </div>
        <p className="text-right text-[12px] text-label3">{promptsThisHour}/30 prompts this hour</p>
      </div>
    </Modal>
  )
}

/* ---------------- Prompt visibility ---------------- */

type Vis = Pick<Prompt, 'visibility' | 'project'>
/** Select value: 'Private' or 'project:<id>'. */
export const visValue = (p: Vis) => (p.visibility === 'Private' ? 'Private' : `project:${p.project}`)
export const visFromValue = (v: string): Vis => (v === 'Private' ? { visibility: 'Private', project: undefined } : { visibility: 'Project', project: v.slice(8) })

export function VisibilityBadge({ p }: { p: Vis }) {
  const { projects } = useStore()
  const name = projects.find((x) => x.id === p.project)?.name
  const shared = p.visibility === 'Project'
  return (
    <span title={shared ? `Project · ${name}` : 'Private · only you'} className={cx('inline-flex h-[22px] max-w-[160px] shrink-0 items-center gap-1 rounded-md px-2 text-[12px] font-medium', shared ? 'bg-accent/15 text-accent' : 'bg-white/8 text-label2')}>
      {shared ? <Users className="h-3 w-3 shrink-0" /> : <Lock className="h-3 w-3 shrink-0" />}<span className="truncate">{shared ? name : 'Private'}</span>
    </span>
  )
}

export function VisibilitySelect({ value, onChange, variant = 'field' }: { value: string; onChange: (v: string) => void; variant?: 'field' | 'ghost' }) {
  const { myProjects, projects } = useStore()
  const options = ['Private', ...myProjects.map((p) => `project:${p.id}`)]
  const proj = (v: string) => projects.find((p) => p.id === v.slice(8))
  return (
    <Select variant={variant} label="Visibility" value={options.includes(value) ? value : 'Private'} onChange={onChange} options={options}
      render={(v) => (v === 'Private' ? 'Private' : `Project · ${proj(v)?.name}`)}
      icon={(v) => (v === 'Private' ? <Lock className="h-4 w-4 text-label2" /> : <Users className="h-4 w-4 text-accent" />)}
      detail={(v) => (v === 'Private' ? 'Only you' : `${proj(v)?.members.length} members`)} />
  )
}

export function SkillBadge() {
  return <span className="inline-flex h-[22px] items-center gap-1 rounded-md bg-[#FFD60A]/12 px-2 text-[12px] font-medium text-[#FFD60A]"><Sparkles className="h-3 w-3" />Skill</span>
}

export function UpvoteButton({ n, on, onClick }: { n: number; on: boolean; onClick: () => void }) {
  return (
    <button onClick={(e) => { e.stopPropagation(); onClick() }} aria-pressed={on} aria-label="Upvote"
      className={cx('press inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-full px-3 text-[13px] font-medium md:h-9', on ? 'bg-accent/18 text-accent' : 'bg-white/[0.07] text-label2 hover:text-label')}>
      <motion.span key={n} initial={{ y: on ? 6 : -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={SPRING} className="inline-flex items-center gap-1">
        <ArrowUp className="h-4 w-4" />{n}
      </motion.span>
    </button>
  )
}

