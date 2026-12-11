import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bug, ChevronRight, Plus, Sparkles } from 'lucide-react'
import { SEVERITIES, memberById, type Severity, type Task } from '../data'
import { useIsMobile, useProjectTasks, useStore } from '../store'
import { PageHeader } from '../shell'
import { Avatar, BugStatusPill, Button, CheckCircle, CompletionCaption, TaskTitle, DueChip, EmptyState, Mono, SMOOTH, Segmented, SeverityBadge, cx } from '../ui'
import { completionActor } from '../lib/task-completion'

const SEV_ORDER: Record<Severity, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 }

export default function Bugs() {
  const s = useStore()
  const mobile = useIsMobile()
  const tasks = useProjectTasks()
  const [tab, setTab] = useState<'Open' | 'Fixed'>('Open')
  const [sev, setSev] = useState<Severity | null>(null)
  const bugs = tasks.filter((t) => t.type === 'Bug')
  const open = bugs.filter((b) => b.status !== 'Done')
  const fixed = bugs.filter((b) => b.status === 'Done')
  const list = useMemo(() => (tab === 'Open' ? open : fixed)
    .filter((b) => tab === 'Fixed' || !sev || b.severity === sev)
    .sort((a, b) => SEV_ORDER[a.severity ?? 'Low'] - SEV_ORDER[b.severity ?? 'Low']), [open, fixed, tab, sev])
  const report = () => s.setNewTask({ status: 'To Do', type: 'Bug' })
  const toggle = (b: Task) => { s.toggleDone(b.id); s.toast(b.status === 'Done' ? `${b.id} reopened` : `${b.id} marked as fixed`, b.status === 'Done' ? 'info' : 'success') }
  const openBug = (b: Task) => s.openTask(b.id, list.map((x) => x.id))

  return (
    <>
      <PageHeader title="Bugs" sub={<>Things that are broken. Tick the circle when one is fixed · <span className="text-bug">{open.length} open</span></>}
        actions={<Button variant="primary" onClick={report}><Plus className="h-4 w-4" /> Report bug</Button>} />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented id="bugs-tab" options={['Open', 'Fixed'] as const} value={tab} onChange={setTab} counts={{ Open: open.length, Fixed: fixed.length }} />
        {tab === 'Open' && (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {SEVERITIES.map((k) => {
              const n = open.filter((b) => b.severity === k).length
              const on = sev === k
              return (
                <motion.button key={k} whileTap={{ scale: 0.97 }} onClick={() => setSev(on ? null : k)} aria-pressed={on} disabled={!n && !on}
                  className={cx('inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors md:h-9', on ? 'bg-bug/18 text-bug' : 'bg-elev text-label2 hover:text-label disabled:text-label3')}>
                  {k} <span className="font-mono text-[12px] tabular-nums opacity-70">{n}</span>
                </motion.button>
              )
            })}
          </div>
        )}
      </div>

      {list.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          {tab === 'Open'
            ? <EmptyState icon={<Sparkles className="h-6 w-6" />} title="No open bugs" line="This is where broken things go until someone fixes them. Enjoy the quiet." action={<Button variant="primary" onClick={report}>Report bug</Button>} />
            : <EmptyState icon={<Bug className="h-6 w-6" />} title="Nothing fixed yet" line="Fixed bugs land here, and in the Changelog, once they're marked as fixed." />}
        </div>
      ) : mobile ? (
        <div className="space-y-2">
          <AnimatePresence initial={false} mode="popLayout">
            {list.map((b) => {
              const done = b.status === 'Done'
              return (
                <motion.div layout key={b.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={SMOOTH}
                  data-task-item onClick={() => openBug(b)} role="button" className="press flex gap-3 rounded-[16px] bg-card p-4">
                  <span className="pt-0.5"><CheckCircle done={done} onToggle={() => toggle(b)} label={done ? `Reopen ${b.id}` : `Mark ${b.id} as fixed`} size={22} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><Mono className="text-label3">{b.id}</Mono><SeverityBadge s={b.severity ?? 'Low'} /><div className="flex-1" /><BugStatusPill s={b.status} /></div>
                    <TaskTitle task={b} className="mt-2 block text-[16px] font-medium" /><CompletionCaption task={b} />
                    <div className="mt-3 flex items-center gap-2 text-[13px] text-label2">
                      <Avatar id={b.assignee} size={20} /> {memberById(b.assignee)?.first}
                      {!done && <span className="text-label3">· <DueChip due={b.due} /></span>}
                      <ChevronRight className="ml-auto h-4 w-4 text-label3" />
                    </div>
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      ) : (
        <div className="overflow-hidden rounded-[20px] bg-card">
          <table className="w-full text-left text-[14px]">
            <thead>
              <tr className="hairline-b text-[12px] text-label3">
                <th className="w-12 py-3 pl-5"><span className="sr-only">Fixed</span></th>
                <th className="py-3 font-medium">ID</th>
                <th className="py-3 font-medium">Title</th>
                <th className="py-3 font-medium">Severity</th>
                <th className="py-3 font-medium">Status</th>
                <th className="hidden py-3 font-medium lg:table-cell">{tab === 'Open' ? 'Due' : 'Fixed'}</th>
                <th className="hidden py-3 font-medium lg:table-cell">Reporter</th>
                <th className="py-3 pr-5 font-medium">{tab === 'Open' ? 'Assignee' : 'Fixed by'}</th>
              </tr>
            </thead>
            <tbody className="[&>tr+tr]:hairline-t">
              <AnimatePresence initial={false}>
                {list.map((b) => {
                  const done = b.status === 'Done'
                  const who = done ? completionActor(b) : b.assignee
                  return (
                    <motion.tr key={b.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={SMOOTH}
                      data-task-item onClick={() => openBug(b)} className="cursor-pointer transition-colors hover:bg-bug/[0.04]">
                      <td className="h-14 pl-5"><CheckCircle done={done} onToggle={() => toggle(b)} label={done ? `Reopen ${b.id}` : `Mark ${b.id} as fixed`} /></td>
                      <td><Mono className="text-label2">{b.id}</Mono></td>
                      <td className="py-2 pr-4"><TaskTitle task={b} /><CompletionCaption task={b} /></td>
                      <td><SeverityBadge s={b.severity ?? 'Low'} /></td>
                      <td><BugStatusPill s={b.status} /></td>
                      <td className="hidden lg:table-cell">{done ? <span className="text-[12px] text-label2">{b.doneAt}</span> : <DueChip due={b.due} />}</td>
                      <td className="hidden lg:table-cell"><span className="flex items-center gap-2 text-label2"><Avatar id={b.reporter} size={22} />{memberById(b.reporter)?.first}</span></td>
                      <td className="pr-5"><span className="flex items-center gap-2"><Avatar id={who} size={22} /><span className="hidden lg:inline">{memberById(who)?.first}</span></span></td>
                    </motion.tr>
                  )
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
