import { taskLink } from '../lib/app-url'
import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bug, Check, Copy, Plus, ScrollText, Tag, Wrench } from 'lucide-react'
import { COMMIT_ENTRIES, memberById, type ChangeKind } from '../data'
import { useStore } from '../store'
import { PageHeader } from '../shell'
import { Button, CompletionCaption, CompletionMark, TaskTitle, EmptyState, Field, Input, Modal, SMOOTH, Segmented, TODAY, cx, parseDue } from '../ui'
import { completionActor } from '../lib/task-completion'
import { GithubIcon } from './Auth'

const KIND: Record<ChangeKind, { icon: typeof Plus; cls: string }> = {
  Added: { icon: Plus, cls: 'text-feat bg-feat/15' },
  Fixed: { icon: Bug, cls: 'text-bug bg-bug/15' },
  Changed: { icon: Wrench, cls: 'text-accent bg-accent/15' },
}
const KIND_ORDER: ChangeKind[] = ['Added', 'Fixed', 'Changed']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

interface Entry { kind: ChangeKind; text: string; by: string; date: string; task?: string; hash?: string; source: 'commit' | 'task' }

const mondayOf = (d: Date) => { const m = new Date(d); m.setDate(d.getDate() - ((d.getDay() + 6) % 7)); m.setHours(0, 0, 0, 0); return m }
const THIS_WEEK = mondayOf(TODAY).getTime()
function weekOf(date: string) {
  const d = parseDue(date) ?? TODAY
  const start = mondayOf(d)
  const diff = Math.round((THIS_WEEK - start.getTime()) / (7 * 86400000))
  const end = new Date(start); end.setDate(start.getDate() + 6)
  const label = diff === 0 ? 'This week' : diff === 1 ? 'Last week' : start.getMonth() === end.getMonth()
    ? `${MONTHS[start.getMonth()]} ${start.getDate()}–${end.getDate()}` : `${MONTHS[start.getMonth()]} ${start.getDate()} – ${MONTHS[end.getMonth()]} ${end.getDate()}`
  const range = `${MONTHS[start.getMonth()]} ${start.getDate()}–${start.getMonth() === end.getMonth() ? '' : MONTHS[end.getMonth()] + ' '}${end.getDate()}`
  return { key: start.getTime(), label, range }
}
const kindForTask = (type: string): ChangeKind => (type === 'Bug' ? 'Fixed' : type === 'Feature' ? 'Added' : 'Changed')

export default function Changelog() {
  const s = useStore()
  const [kind, setKind] = useState<'All' | ChangeKind>('All')
  const [versions, setVersions] = useState<Record<number, string>>({})
  const [versionOpen, setVersionOpen] = useState(false)
  const [versionName, setVersionName] = useState('')
  const project = s.projects.find((p) => p.id === s.project)!

  const entries = useMemo<Entry[]>(() => {
    const commits: Entry[] = s.githubConnected && s.project === 'web' ? COMMIT_ENTRIES.map((c) => ({ ...c, source: 'commit' as const })) : []
    const linked = new Set(commits.map((c) => c.task).filter(Boolean))
    const fromTasks: Entry[] = s.tasks
      .filter((t) => t.project === s.project && t.status === 'Done' && t.doneAt && !linked.has(t.id))
      .map((t) => ({ kind: kindForTask(t.type), text: t.title, by: completionActor(t) ?? t.reporter, date: t.doneAt!, task: t.id, source: 'task' as const }))
    return [...commits, ...fromTasks]
  }, [s.githubConnected, s.project, s.tasks])

  const weeks = useMemo(() => {
    const map = new Map<number, { label: string; range: string; items: Entry[] }>()
    for (const e of entries) {
      if (kind !== 'All' && e.kind !== kind) continue
      const w = weekOf(e.date)
      if (!map.has(w.key)) map.set(w.key, { label: w.label, range: w.range, items: [] })
      map.get(w.key)!.items.push(e)
    }
    return [...map.entries()].sort((a, b) => b[0] - a[0])
  }, [entries, kind])

  const md = () => weeks.map(([k, w]) => `## ${versions[k] ? `${versions[k]} — ` : ''}${w.label}\n` + KIND_ORDER.map((kd) => {
    const items = w.items.filter((i) => i.kind === kd)
    return items.length ? `### ${kd}\n${items.map((i) => `- ${i.task ? `[${i.text}](${taskLink(i.task)})` : i.text} by @${memberById(i.by)?.handle}${i.hash ? ` (${i.hash})` : ''}`).join('\n')}` : ''
  }).filter(Boolean).join('\n')).join('\n\n')

  const thisWeekKey = THIS_WEEK
  const createVersion = () => {
    const n = versionName.trim()
    if (!n) return
    setVersions((v) => ({ ...v, [thisWeekKey]: n }))
    setVersionOpen(false); setVersionName('')
    s.toast(`Tagged This week as ${n}`)
  }

  return (
    <>
      <PageHeader title="Changelog" sub="Auto-built from GitHub commits and completed tasks."
        actions={entries.length > 0 && <>
          <Button onClick={() => setVersionOpen(true)}><Tag className="h-4 w-4" /> Create version</Button>
          <Button onClick={() => s.copy(md(), 'Markdown copied')}><Copy className="h-4 w-4" /> Copy as Markdown</Button>
        </>} />

      <AnimatePresence initial={false}>
        {!s.githubConnected && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={SMOOTH} className="overflow-hidden">
            <div className="mb-6 flex flex-wrap items-center gap-3 rounded-[16px] bg-card p-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#24292F]"><GithubIcon className="h-[18px] w-[18px]" /></span>
              <p className="min-w-0 flex-1 text-[14px]">Connect GitHub to also add entries from commits. <span className="text-label2">Completed tasks are still listed below.</span></p>
              <Button variant="primary" size="sm" disabled={s.live} onClick={() => { s.setGithubConnected(true); s.toast('GitHub connected') }}>{s.live ? 'Coming later' : 'Connect'}</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {entries.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <EmptyState icon={<ScrollText className="h-6 w-6" />} title="Nothing shipped yet"
            line="This page lists finished work automatically. Move a task to Done and it shows up here." action={<Button variant="primary" onClick={() => s.go('board')}>Open the board</Button>} />
        </div>
      ) : (
        <>
          <div className="mb-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Segmented id="cl-kind" options={['All', 'Added', 'Fixed', 'Changed'] as const} value={kind} onChange={setKind} />
            <span className="flex items-center gap-4 text-[12px] text-label3">
              <span className="inline-flex items-center gap-1.5"><GithubIcon className="h-3.5 w-3.5" /> from a commit</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-done" /> from a finished task</span>
            </span>
          </div>
          <div className="space-y-12">
            {weeks.map(([k, w]) => (
              <article key={k} className="grid gap-4 md:grid-cols-[180px_1fr] md:gap-10">
                <div className="md:sticky md:top-20 md:self-start">
                  <div className="flex flex-wrap items-baseline gap-x-2 md:block">
                    <h2 className="font-display text-[22px] font-semibold tracking-[-0.3px]">{w.label}</h2>
                    <div className="text-[14px] text-label2">{w.range} · {w.items.length} {w.items.length === 1 ? 'entry' : 'entries'}</div>
                    {versions[k] && <span className="mt-0 inline-flex h-[22px] items-center gap-1 rounded-md bg-accent/15 px-2 font-mono text-[12px] font-medium text-accent md:mt-2"><Tag className="h-3 w-3" />{versions[k]}</span>}
                  </div>
                </div>
                <div className="space-y-6 rounded-[20px] bg-card p-5 md:p-6">
                  {KIND_ORDER.map((kd) => {
                    const items = w.items.filter((i) => i.kind === kd)
                    if (!items.length) return null
                    const K = KIND[kd]
                    return (
                      <section key={kd}>
                        <h3 className="mb-2 flex items-center gap-2 text-[15px] font-semibold">
                          <span className={cx('flex h-6 w-6 items-center justify-center rounded-[7px]', K.cls)}><K.icon className="h-3.5 w-3.5" /></span>{kd}
                        </h3>
                        <ul>
                          {items.map((i) => {
                            const task = i.source === 'task' ? s.tasks.find(t => t.id === i.task) : undefined
                            return (
                            <li data-task-item key={(i.hash ?? i.task) + i.text} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 pl-8 text-[15px]">
                              <span className="-ml-6 flex w-4 justify-center" title={i.source === 'commit' ? 'From a GitHub commit' : 'From a task moved to Done'}>
                                {i.source === 'commit' ? <GithubIcon className="h-3.5 w-3.5 text-label2" /> : <CompletionMark done size={18} />}
                              </span>
                              <span>{task ? <><TaskTitle task={task} /><CompletionCaption task={task} /></> : i.text}</span>
                              {i.task && <a href={taskLink(i.task!)} onClick={event => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) { event.preventDefault(); s.openTask(i.task!) } }} className="font-mono text-[12px] text-label2 hover:text-label">{i.task}</a>}
                              {!task && <span className="text-[13px] text-label2">by <span className="text-label">@{memberById(i.by)?.handle}</span></span>}
                              <span className="ml-auto">
                                {i.hash
                                  ? <button onClick={() => s.copy(i.hash!)} className="press rounded-md bg-white/6 px-2 py-1 font-mono text-[12px] text-accent hover:bg-white/10">{i.hash}</button>
                                  : !task && <span className="text-[12px] text-label3">Done {i.date}</span>}
                              </span>
                            </li>
                          )})}
                        </ul>
                      </section>
                    )
                  })}
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      <Modal open={versionOpen} onClose={() => setVersionOpen(false)} title="Create version" width={420}
        footer={<><Button variant="ghost" onClick={() => setVersionOpen(false)}>Cancel</Button><Button variant="primary" disabled={!versionName.trim()} onClick={createVersion}>Create</Button></>}>
        <p className="mb-4 text-[14px] text-label2">Optional. Versions label a week of changes for release notes. Without one, Devug just groups by date.</p>
        <Field label="Version name" hint="Applies to This week."><Input autoFocus value={versionName} onChange={(e) => setVersionName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && createVersion()} placeholder="e.g. v0.4" className="font-mono" /></Field>
      </Modal>
    </>
  )
}
