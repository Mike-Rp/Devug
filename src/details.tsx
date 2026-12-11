import CopyLinkButton from './components/CopyLinkButton'
import { taskLink, promptLink } from './lib/app-url'
import { useDatabase } from './database'
import { teamRpc } from './lib/team'
import { PageHeader } from './shell'
import { NoAccess } from './projects'
import ScreenshotUploader from './components/ScreenshotUploader'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useDragControls } from 'motion/react'
import {
  ArrowLeft, ArrowUp, BookMarked, Check, ChevronDown, Flag, ChevronLeft, ChevronUp, Copy, CopyPlus, FolderInput, GitCommitHorizontal,
  GitPullRequest, History, ImagePlus, Link2, MoreHorizontal, SquareArrowOutUpRight, Trash2, X,
} from 'lucide-react'
import { COMMITS, ME, MEMBERS, PRIORITIES, SEVERITIES, STATUSES, TYPES, memberById, type Prompt, type Task } from './data'
import { useIsMobile, useMedia, useStore } from './store'
import { SkillBadge, UpvoteButton, VisibilityBadge, VisibilitySelect, visFromValue, visValue } from './overlays'
import {
  AnchoredMenu, MemberName, Avatar, BUG_STATUSES, Button, CheckCircle, CompletionCaption, CommitTag, DatePicker, Input, Modal, Mono, Select, SeverityBadge, Textarea, TypeTag,
  UNASSIGNED, Shortcut, bugStatusIcon, bugStatusOf, statusForBug, assigneeHandle, assigneeIcon, assigneeName, cx, priorityIcon, severityIcon, statusIcon, typeIcon, useAnchor, useOutside,
} from './ui'

const OPEN_SPRING = { type: 'spring' as const, bounce: 0, duration: 0.25 }
const isTyping = (t: EventTarget | null) => !!(t as HTMLElement)?.closest?.('input, textarea, select, [contenteditable="true"]')
const menuOpen = () => !!document.querySelector('[data-anchored-menu]')

/* ================= Shell: centered modal / mobile sheet ================= */

function DetailShell({ open, onClose, header, children, blockEscape = false }: {
  open: boolean; onClose: () => void; header: ReactNode; children: ReactNode; blockEscape?: boolean
}) {
  const mobile = useIsMobile()
  const drag = useDragControls()
  useEffect(() => {
    if (!open) return
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape' && !blockEscape && !menuOpen()) onClose() }
    window.addEventListener('keydown', on)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', on); document.body.style.overflow = prev }
  }, [open, onClose, blockEscape])

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[58] flex items-end justify-center md:items-center md:p-6">
          <motion.div className="absolute inset-0 bg-black/55 backdrop-blur-[8px]" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
          <motion.div
            role="dialog"
            aria-modal
            className={cx('relative flex flex-col overflow-hidden bg-card',
              mobile ? 'h-[calc(100dvh-env(safe-area-inset-top)-12px)] w-full rounded-t-[20px]' : 'max-h-[86vh] w-[min(880px,92vw)] rounded-[20px]')}
            style={{ border: '1px solid rgba(255,255,255,0.08)', boxShadow: '0 24px 60px rgba(0,0,0,0.6)' }}
            initial={mobile ? { y: '100%' } : { opacity: 0, scale: 0.96 }}
            animate={mobile ? { y: 0 } : { opacity: 1, scale: 1 }}
            exit={mobile ? { y: '100%' } : { opacity: 0, scale: 0.96 }}
            transition={mobile ? { type: 'spring', bounce: 0.15, duration: 0.4 } : OPEN_SPRING}
            drag={mobile ? 'y' : false}
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.7 }}
            onDragEnd={(_, i) => { if (i.offset.y > 140 || i.velocity.y > 700) onClose() }}
          >
            {mobile && (
              <div className="flex h-5 shrink-0 cursor-grab touch-none items-center justify-center" onPointerDown={(e) => drag.start(e)} aria-hidden>
                <span className="h-[5px] w-9 rounded-full bg-white/25" />
              </div>
            )}
            <header className={cx('flex shrink-0 items-center gap-1.5 border-b border-white/8 bg-card/95 px-3 backdrop-blur md:px-4', mobile ? 'h-12' : 'h-14')}>
              {header}
            </header>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

const HeaderBtn = ({ label, onClick, children, disabled, className = '' }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; className?: string }) => (
  <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
    className={cx('press inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full text-[13px] text-label2 hover:bg-white/8 hover:text-label disabled:text-label3 disabled:hover:bg-transparent', className)}>
    {children}
  </button>
)

function NavArrows({ list, current, onGo }: { list: string[]; current: string; onGo: (id: string) => void }) {
  const i = list.indexOf(current)
  return (
    <span className="flex items-center">
      <HeaderBtn label="Previous (K)" disabled={i <= 0} onClick={() => onGo(list[i - 1])}><ChevronUp className="h-[18px] w-[18px]" /></HeaderBtn>
      <HeaderBtn label="Next (J)" disabled={i < 0 || i >= list.length - 1} onClick={() => onGo(list[i + 1])}><ChevronDown className="h-[18px] w-[18px]" /></HeaderBtn>
      {list.length > 1 && <span className="hidden px-1 font-mono text-[12px] text-label3 tabular-nums sm:inline">{i + 1}/{list.length}</span>}
    </span>
  )
}

function useJK(active: boolean, list: string[], current: string | null, onGo: (id: string) => void) {
  useEffect(() => {
    if (!active || !current) return
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || menuOpen()) return
      const i = list.indexOf(current)
      if (e.key === 'j' && i >= 0 && i < list.length - 1) onGo(list[i + 1])
      if (e.key === 'k' && i > 0) onGo(list[i - 1])
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [active, list, current, onGo])
}

/* ================= Property panel ================= */

type PropItem = { label: string; node: ReactNode }
type PropLayout = 'side' | 'grid' | 'list'

function useDetailLayout(): PropLayout {
  const mobile = useIsMobile()
  const wide = useMedia('(min-width: 1024px)')
  return mobile ? 'list' : wide ? 'side' : 'grid'
}

function PropPanel({ items, layout, caption }: { items: PropItem[]; layout: PropLayout; caption?: ReactNode }) {
  return (
    <div>
      {layout === 'list' ? (
        <div className="overflow-hidden rounded-[14px] bg-elev [&>*+*]:border-t [&>*+*]:border-white/[0.07]">
          {items.map((it) => (
            <div key={it.label} className="grid min-h-12 grid-cols-[96px_minmax(0,1fr)] items-center pr-2 pl-4">
              <span className="text-[15px] text-label2">{it.label}</span>
              <div className="min-w-0">{it.node}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className={cx('rounded-[14px] bg-elev p-2.5', layout === 'grid' ? 'grid grid-cols-2 gap-x-3 gap-y-2' : 'flex flex-col gap-2')}>
          {items.map((it) => (
            <div key={it.label} className="min-w-0">
              <div className="px-2 pt-1 text-[12px] font-medium text-label2">{it.label}</div>
              {it.node}
            </div>
          ))}
        </div>
      )}
      {caption && <p className="mt-2.5 px-2 text-[12px] leading-relaxed text-label3">{caption}</p>}
    </div>
  )
}

function PropStatic({ children }: { children: ReactNode }) {
  return <div className="flex h-10 min-w-0 items-center gap-2.5 px-2 text-[14px] [&>svg]:shrink-0">{children}</div>
}

/** Left (content) + right (properties) columns. In modal mode each column scrolls on its own. */
function Columns({ layout, scroll, main, props }: { layout: PropLayout; scroll: boolean; main: ReactNode; props: ReactNode }) {
  if (layout === 'side') {
    return (
      <div className={cx('flex min-h-0 flex-1 gap-6', scroll ? 'px-6' : '')}>
        <div className={cx('min-w-0 flex-1', scroll && 'overflow-x-hidden overflow-y-auto py-6 pr-1')}>{main}</div>
        <aside className={cx('w-[260px] shrink-0', scroll ? 'overflow-y-auto py-6' : 'sticky top-20 self-start')}>{props}</aside>
      </div>
    )
  }
  return (
    <div className={cx('min-h-0 min-w-0 flex-1', scroll && 'overflow-x-hidden overflow-y-auto px-4 py-5 pb-[max(20px,env(safe-area-inset-bottom))] md:px-6')}>
      <div className="mb-7">{props}</div>
      {main}
    </div>
  )
}

function Section({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <h3 className="mb-3 text-[13px] font-semibold text-label2">{title}</h3>
      {children}
    </section>
  )
}

/* ================= Task content (shared by modal + page) ================= */

function EditableTitle({ value, onChange, done }: { value: string; onChange: (v: string) => void; done: boolean }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  useEffect(() => { if (!editing) setDraft(value) }, [value, editing])
  const commit = () => { const v = draft.trim(); if (v) onChange(v); setEditing(false) }
  if (editing) {
    return (
      <textarea autoFocus value={draft} rows={2} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit() }
          if (e.key === 'Escape') { e.stopPropagation(); setDraft(value); setEditing(false) }
        }}
        className="task-detail-input w-full min-w-0 resize-none rounded-[10px] bg-elev px-2 py-1 font-display text-[22px] leading-tight font-semibold tracking-[-0.3px] outline-none" />
    )
  }
  return (
    <h2 data-complete={done} className="task-title cursor-text rounded-[10px] py-1 font-display text-[22px] leading-tight font-semibold tracking-[-0.3px] break-words hover:bg-white/[0.05]"
      tabIndex={0} role="button" aria-label="Edit title" onClick={() => setEditing(true)} onKeyDown={(e) => e.key === 'Enter' && setEditing(true)}>
      {value}
    </h2>
  )
}

function FakeShot({ name }: { name: string }) {
  return (
    <div className="relative aspect-[16/10] overflow-hidden rounded-[12px] bg-[#0d0d0f] p-2 ring-1 ring-white/8">
      <div className="mb-1.5 flex gap-1"><span className="h-1.5 w-1.5 rounded-full bg-danger/70" /><span className="h-1.5 w-1.5 rounded-full bg-[#FFD60A]/70" /><span className="h-1.5 w-1.5 rounded-full bg-done/70" /></div>
      <div className="grid h-[78%] grid-cols-3 gap-1">
        {[0, 1, 2].map((c) => (
          <div key={c} className="space-y-1 rounded bg-white/[0.04] p-1">
            <div className="h-3 rounded-sm bg-white/10" />
            {c === 0 && <div className="h-3 rounded-sm bg-bug/40 ring-1 ring-bug" />}
            <div className="h-3 rounded-sm bg-white/10" />
            {c === 2 && <div className="h-3 rounded-sm bg-bug/40 ring-1 ring-bug" />}
          </div>
        ))}
      </div>
      <span className="absolute right-2 bottom-1.5 font-mono text-[9px] text-label3">{name}</span>
    </div>
  )
}

function createdCaption(t: Task) {
  const created = t.activity.find((a) => /created|reported|duplicated/.test(a.text))
  const last = t.activity[t.activity.length - 1]
  return `Created ${created?.when ?? 'Dec 1'} by ${memberById(created?.who ?? t.reporter)?.first ?? 'Mike'} · Updated ${last?.when ?? 'recently'}`
}

export function TaskContent({ t, scroll }: { t: Task; scroll: boolean }) {
  const s = useStore()
  const layout = useDetailLayout()
  const isBug = t.type === 'Bug'
  const [comment, setComment] = useState('')
  const [flash, setFlash] = useState<string | null>(null)
  const commits = COMMITS.filter((c) => t.commits.includes(c.hash))
  const up = (patch: Partial<Task>) => s.updateTask(t.id, patch)

  // Notifications can request a scroll + flash on a section once the modal has opened.
  const { taskFocus, setTaskFocus } = s
  useEffect(() => {
    if (!taskFocus || taskFocus.id !== t.id) return
    const key = taskFocus.key
    const tm = setTimeout(() => {
      document.querySelector(`[data-focus-key="${key}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setFlash(key)
      setTaskFocus(null)
    }, 320)
    return () => clearTimeout(tm)
  }, [taskFocus, t.id, setTaskFocus])
  useEffect(() => { if (!flash) return; const tm = setTimeout(() => setFlash(null), 1900); return () => clearTimeout(tm) }, [flash])
  const flashCls = (key: string) => cx('rounded-[14px] transition-[background-color,box-shadow] duration-500', flash === key && 'bg-accent/10 shadow-[0_0_0_1px_rgba(10,132,255,0.5)]')

  const send = () => {
    if (!comment.trim() || !s.throttle()) return
    up({ comments: [...t.comments, { id: `c${Date.now()}`, author: ME, text: comment.trim(), when: 'just now' }] })
    setComment('')
  }

  const ghost = { variant: 'ghost' as const }
  const items: PropItem[] = [
    isBug
      ? { label: 'Status', node: <Select {...ghost} label="Status" value={bugStatusOf(t.status)} onChange={(v) => s.moveTask(t.id, statusForBug(v))} options={BUG_STATUSES} icon={bugStatusIcon} /> }
      : { label: 'Status', node: <Select {...ghost} label="Status" value={t.status} onChange={(v) => s.moveTask(t.id, v)} options={STATUSES} icon={statusIcon} /> },
    isBug
      ? { label: 'Severity', node: <Select {...ghost} label="Severity" value={t.severity ?? 'Low'} onChange={(v) => up({ severity: v })} options={SEVERITIES} icon={severityIcon} valueRender={(v) => <SeverityBadge s={v} size="md" />} /> }
      : { label: 'Priority', node: <Select {...ghost} label="Priority" value={t.priority} onChange={(v) => up({ priority: v })} options={PRIORITIES} icon={priorityIcon} /> },
    { label: 'Type', node: <Select {...ghost} label="Type" value={t.type} onChange={(v) => up({ type: v })} options={TYPES} icon={typeIcon} /> },
    { label: 'Assignee', node: <Select {...ghost} label="Assignee" value={t.assignee ?? UNASSIGNED} onChange={(v) => up({ assignee: v === UNASSIGNED ? undefined : v })} options={[UNASSIGNED, ...s.members.filter(member => s.projects.find(project => project.id === t.project)?.members.includes(member.id)).map(member => member.id)]} render={assigneeName} icon={assigneeIcon} detail={assigneeHandle} /> },
    { label: 'Due', node: <DatePicker variant="ghost" value={t.due} onChange={(v) => up({ due: v })} /> },
    { label: 'Reporter', node: <PropStatic><Avatar id={t.reporter} size={20} /><span className="truncate"><MemberName id={t.reporter} /></span></PropStatic> },
    ...(t.milestone ? [{ label: 'Milestone', node: <PropStatic><Flag className="h-4 w-4 text-label2" /><span className="truncate">{t.milestone}</span></PropStatic> }] : []),
  ]
  const fixed = isBug && t.status === 'Done'

  const main = (
    <div className="flex min-w-0 flex-col gap-8">
      <div data-task-item>
        <div className="flex items-start gap-3">
          <span className="mt-2"><CheckCircle done={t.status === 'Done'} onToggle={() => s.toggleDone(t.id)} label={t.status === 'Done' ? `Reopen ${t.id}` : isBug ? `Mark ${t.id} as fixed` : `Mark ${t.id} as done`} size={22} /></span>
          <div className="min-w-0 flex-1">
            <EditableTitle value={t.title} done={t.status === 'Done'} onChange={(v) => up({ title: v })} />
            <CompletionCaption task={t} />
          </div>
        </div>
        {isBug && !fixed && (
          <p className="mt-2 text-[13px] text-label3">Tip: committing <Mono className="rounded bg-white/6 px-1.5 py-0.5 text-bug">fix: … ({t.id})</Mono> marks this fixed automatically.</p>
        )}
      </div>

      <Section title="Description">
        <Textarea aria-label="Task description" value={t.description} onChange={(e) => up({ description: e.target.value })} placeholder="Add a short description…" className="task-detail-input min-h-[96px] !bg-white/[0.04] leading-relaxed" />
      </Section>

      {isBug && (
        <>
          <Section title="Steps to reproduce">
            <ol className="space-y-2.5">
              {(t.steps ?? []).map((st, i) => (
                <li key={i} className="flex gap-3 text-[15px]">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-bug/15 font-mono text-[12px] text-bug">{i + 1}</span>
                  <span className="pt-0.5">{st}</span>
                </li>
              ))}
              {(t.steps ?? []).length === 0 && <li className="text-[14px] text-label3">No steps yet.</li>}
            </ol>
          </Section>
        </>
      )}

      <Section title={isBug ? 'Screenshots' : 'References'}>
        {!isBug && <p className="mb-3 text-xs text-label2">Mockups, examples, or anything that helps explain it.</p>}
        <ScreenshotUploader key={`${t.project}/${t.id}`} project={t.project} task={t.id} screenshots={t.screenshots ?? []} onChange={screenshots => up({ screenshots })} live={s.live} compact />
      </Section>

      <div data-focus-key="prs" className={flashCls('prs')}>
        <Section title="Linked commits & PRs">
          <div className="overflow-hidden rounded-[12px] bg-white/[0.04] [&>*+*]:hairline-t">
            {t.pr && (
              <div className="flex min-h-12 items-center gap-3 px-3.5">
                <GitPullRequest className={cx('h-4 w-4 shrink-0', t.status === 'Done' ? 'text-feat' : 'text-done')} />
                <span className="min-w-0 flex-1 truncate text-[14px]">PR #{t.pr} · {t.title.toLowerCase()}</span>
                <span className={cx('text-[12px] font-medium', t.status === 'Done' ? 'text-feat' : 'text-done')}>{t.status === 'Done' ? 'Merged' : 'Open'}</span>
              </div>
            )}
            {commits.map((c) => (
              <div key={c.hash} className="flex min-h-12 items-center gap-3 px-3.5">
                <GitCommitHorizontal className="h-4 w-4 shrink-0 text-label2" />
                <CommitTag msg={c.msg} />
                <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-label2">{c.msg.split(': ')[1]}</span>
                <button type="button" onClick={() => s.copy(c.hash)} className="press font-mono text-[12px] text-accent">{c.hash}</button>
              </div>
            ))}
            {!t.pr && commits.length === 0 && <div className="px-3.5 py-3 text-[13px] text-label2">Nothing linked yet. Mention <Mono className="text-accent">({t.id})</Mono> in a commit message to link it.</div>}
          </div>
        </Section>
      </div>

      <Section title={`Comments & activity · ${t.comments.length}`} className="border-t border-white/8 pt-6">
        <div className="flex min-w-0 flex-col gap-5">
          {t.comments.map((c) => (
            <div key={c.id} data-focus-key={`comment-${c.id}`} className={cx('flex min-w-0 gap-3', flashCls(`comment-${c.id}`))}>
              <Avatar id={c.author} size={28} />
              <div className="min-w-0 flex-1">
                <div className="text-[13px]"><span className="font-medium"><MemberName id={c.author} /></span> <span className="text-label3">{c.when}</span></div>
                <p className="mt-0.5 text-[14px] leading-relaxed break-words whitespace-pre-wrap text-label/90">{c.text}</p>
              </div>
            </div>
          ))}
          <div className="flex min-w-0 items-end gap-2">
            <Avatar id={ME} size={28} />
            <div className="relative min-w-0 flex-1">
              <Textarea aria-label="Write a comment" aria-description="Ctrl+Enter to send" value={comment} onChange={(e) => setComment(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send() } }}
                placeholder="Write a comment… Ctrl+Enter to send" className="task-detail-input min-h-[76px] w-full !bg-white/[0.06] placeholder:text-transparent" rows={1} />
              {!comment && <span aria-hidden="true" className="pointer-events-none absolute top-3 right-3 left-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[14px] text-label3">Write a comment… <Shortcut keys={['Ctrl', 'Enter']} /> to send</span>}
            </div>
            <Button variant="primary" size="sm" className="!h-11" disabled={!comment.trim()} onClick={send} aria-label="Send comment"><ArrowUp className="h-4 w-4" /></Button>
          </div>
          <ol className="relative mt-1 space-y-4 border-t border-white/8 pt-6 pl-5 before:absolute before:top-[30px] before:bottom-1.5 before:left-[5px] before:w-px before:bg-sep">
            {[...t.activity].reverse().map((a) => (
              <li key={a.id} className="relative text-[13px] text-label2">
                <span className="absolute top-1.5 -left-[19px] h-[9px] w-[9px] rounded-full bg-fill ring-2 ring-card" />
                <span className="font-medium text-label"><MemberName id={a.who}>{memberById(a.who)?.first}</MemberName></span> {a.text} · <span className="text-label3">{a.when}</span>
              </li>
            ))}
          </ol>
        </div>
      </Section>
    </div>
  )

  return <Columns layout={layout} scroll={scroll} main={main} props={<PropPanel items={items} layout={layout} caption={createdCaption(t)} />} />
}

/* ================= ⋯ menu ================= */

function TaskMenu({ t, onDelete, extra }: { t: Task; onDelete: () => void; extra?: ReactNode }) {
  const s = useStore()
  const [open, setOpen] = useState(false)
  const [sub, setSub] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const pos = useAnchor(open, btn, 220, 220, 'end')
  const close = useCallback(() => { setOpen(false); setSub(false) }, [])
  useOutside(open, [btn, menu], close)
  const item = 'flex h-9 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-left text-[14px] text-label hover:bg-white/8 disabled:text-label3'
  return (
    <>
      <button ref={btn} type="button" aria-label="More actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); close() } }}
        className={cx('press inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/8 hover:text-label', open ? 'bg-white/8 text-label' : 'text-label2')}>
        <MoreHorizontal className="h-[18px] w-[18px]" />
      </button>
      <AnchoredMenu open={open} pos={pos} menuRef={menu} role="menu" className="!w-[220px]">
        {sub ? (
          <>
            <button type="button" className={cx(item, 'text-label2')} onClick={() => setSub(false)}><ChevronLeft className="h-4 w-4" /> Move to project</button>
            <div className="my-1 h-px bg-white/8" />
            {s.projects.map((p) => (
              <button type="button" key={p.id} className={item} disabled={p.id === t.project}
                onClick={() => { s.updateTask(t.id, { project: p.id }); s.toast(`${t.id} moved to ${p.name}`, 'info'); close() }}>
                <span className="flex w-4 justify-center"><span className="h-2 w-2 rounded-full" style={{ background: p.color }} /></span>{p.name}
              </button>
            ))}
          </>
        ) : (
          <>
            {extra && <div onClick={close}>{extra}<div className="my-1 h-px bg-white/8" /></div>}
            <button type="button" className={item} onClick={() => { const id = s.duplicateTask(t.id); close(); setTimeout(() => { if (id) { s.toast(`Duplicated as ${id}`); s.openTask(id) } }, 0) }}>
              <CopyPlus className="h-4 w-4 text-label2" /> Duplicate
            </button>
            <button type="button" className={item} onClick={() => setSub(true)}><FolderInput className="h-4 w-4 text-label2" /> Move to project</button>
            <div className="my-1 h-px bg-white/8" />
            <button type="button" className={cx(item, '!text-danger hover:!bg-danger/12')} onClick={() => { close(); onDelete() }}><Trash2 className="h-4 w-4" /> Delete</button>
          </>
        )}
      </AnchoredMenu>
    </>
  )
}

function DeleteConfirm({ t, open, onClose, onDeleted }: { t: Task | null; open: boolean; onClose: () => void; onDeleted: () => void }) {
  const s = useStore()
  return (
    <Modal open={open} onClose={onClose} title={`Delete ${t?.id}?`} width={400}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button className="!bg-danger !text-white" onClick={() => { if (t) { s.deleteTask(t.id); s.toast(`${t.id} deleted`, 'info') } onClose(); onDeleted() }}>Delete</Button></>}>
      <p className="text-[15px] text-label2">“{t?.title}” and its comments will be removed for everyone. Linked commits stay in Git.</p>
    </Modal>
  )
}

/* ================= Task modal ================= */

export function TaskDetailModal() {
  const s = useStore()
  const mobile = useIsMobile()
  const t = s.tasks.find((x) => x.id === s.openTaskId) ?? null
  const [confirm, setConfirm] = useState(false)
  const close = useCallback(() => s.setOpenTaskId(null), [s])
  const list = useMemo(() => {
    if (s.taskNav.length) return s.taskNav.filter((id) => s.tasks.some((x) => x.id === id))
    const pt = s.tasks.filter((x) => x.project === (t?.project ?? s.project))
    return STATUSES.flatMap((st) => pt.filter((x) => x.status === st)).map((x) => x.id)
  }, [s.taskNav, s.tasks, s.project, t?.project])
  const goTo = useCallback((id: string) => s.openTask(id, list), [s, list])
  useJK(!!t && !confirm, list, t?.id ?? null, goTo)
  const link = t ? taskLink(t.id) : ''

  return (
    <>
      <DetailShell open={!!t} onClose={close} blockEscape={confirm}
        header={t && <>
          <Mono className="pl-1 text-[13px] text-label2">{t.id}</Mono>
          <TypeTag type={t.type} />
          <div className="flex-1" />
          {!mobile && <CopyLinkButton url={link} />}
          {!mobile && <HeaderBtn label="Open as page" className="px-3" onClick={() => s.goTaskPage(t.id)}><SquareArrowOutUpRight className="h-4 w-4" /> Open as page</HeaderBtn>}
          {t.type === 'Bug' && t.status !== 'Done' && (
            <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={() => { s.toggleDone(t.id); s.toast(`${t.id} marked as fixed`) }}
              className="mr-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-done px-3.5 text-[13px] font-semibold text-black shadow-[0_6px_20px_-6px_rgba(48,209,88,0.6)] hover:bg-[#40dd68]">
              <Check className="h-4 w-4" strokeWidth={2.5} /> Mark as fixed
            </motion.button>
          )}
          <NavArrows list={list} current={t.id} onGo={goTo} />
          <TaskMenu t={t} onDelete={() => setConfirm(true)} extra={mobile ? <>
            <CopyLinkButton url={link} className="w-full !justify-start !rounded-[8px]" />
            <button type="button" className="flex h-9 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-[14px] hover:bg-white/8" onClick={() => s.goTaskPage(t.id)}><SquareArrowOutUpRight className="h-4 w-4 text-label2" /> Open as page</button>
          </> : undefined} />
          <HeaderBtn label="Close (Esc)" onClick={close}><X className="h-[18px] w-[18px]" /></HeaderBtn>
        </>}>
        {t && (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={t.id} className="flex min-h-0 flex-1 flex-col" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
              <TaskContent t={t} scroll />
            </motion.div>
          </AnimatePresence>
        )}
      </DetailShell>
      <DeleteConfirm t={t} open={confirm} onClose={() => setConfirm(false)} onDeleted={close} />
    </>
  )
}

/* ================= Task as a page ================= */

const BACK_LABEL: Partial<Record<string, string>> = { board: 'Board', bugs: 'Bugs', home: 'Home', changelog: 'Changelog', notifications: 'Notifications', checkins: 'Daily updates', vault: 'Prompt Vault', settings: 'Settings' }

export function TaskPage() {
  const s = useStore()
  const t = s.tasks.find((x) => x.id === s.pageTaskId)
  const [confirm, setConfirm] = useState(false)
  const back = s.backRoute in BACK_LABEL ? s.backRoute : 'board'
  const database = useDatabase()
  const [lookup, setLookup] = useState<{ id: string | null; status: string }>({ id: null, status: 'loading' })
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!t) return
    const query = new URLSearchParams(window.location.search)
    const comment = query.get('comment')
    if (comment || query.get('section') === 'prs') s.setTaskFocus({ id: t.id, key: comment ? `comment-${comment}` : 'prs' })
  }, [t?.id, s.setTaskFocus])
  useEffect(() => { if (t && s.project !== t.project) s.setProject(t.project) }, [t?.project, s.project, s.setProject])
  useEffect(() => {
    if (!database.live || t || !s.pageTaskId) return
    let active = true
    void teamRpc<{ status: string }>('resolve_devug_task', { p_task: s.pageTaskId }).then(result => {
      if (active) { setLookup({ id: s.pageTaskId, status: result.status === 'accessible' ? 'error' : result.status }); if (result.status === 'accessible') database.refreshWorkspace() }
    }).catch(() => { if (active) setLookup({ id: s.pageTaskId, status: 'error' }) })
    return () => { active = false }
  }, [database.live, s.pageTaskId, Boolean(t), retry])
  if (!t && (s.allTasks.some(x => x.id === s.pageTaskId) || (lookup.id === s.pageTaskId && lookup.status === 'forbidden'))) return <NoAccess />
  if (!t && database.live && (lookup.id !== s.pageTaskId || lookup.status !== 'not_found')) return <div className="rounded-[20px] bg-card p-8 text-label2" role="status">{lookup.id === s.pageTaskId && lookup.status === 'error' ? <>Could not check this task. <button className="text-accent" onClick={() => setRetry(value => value + 1)}>Try again</button></> : 'Checking task access…'}</div>
  return (
    <div>
      {!t ? (
        <>
          <PageHeader title="Task not found" sub={<button type="button" onClick={() => s.go('board')} className="inline-flex items-center gap-1 text-accent hover:underline"><ArrowLeft className="h-3.5 w-3.5" /> Back to Board</button>} />
          <div className="rounded-[20px] bg-card px-6 py-16 text-center text-[15px] text-label2">This task doesn't exist anymore.</div>
        </>
      ) : (
        <>
          <PageHeader title={<span className="font-mono">{t.id}</span>}
            sub={<span className="flex items-center gap-2"><TypeTag type={t.type} /><button type="button" onClick={() => s.go(back)} className="inline-flex items-center gap-1 text-accent hover:underline"><ArrowLeft className="h-3.5 w-3.5" /> Back to {BACK_LABEL[back]}</button></span>}
            actions={<>
              <CopyLinkButton url={taskLink(t.id)} />
              <TaskMenu t={t} onDelete={() => setConfirm(true)} />
            </>} />
          <div className="rounded-[20px] bg-card p-4 md:p-6"><TaskContent t={t} scroll={false} /></div>
          <DeleteConfirm t={t} open={confirm} onClose={() => setConfirm(false)} onDeleted={() => s.go(back)} />
        </>
      )}
    </div>
  )
}

/* ================= Prompt modal ================= */

const VAR_RE = /(\{\{\s*[\w.-]+\s*\}\})/g
const IS_VAR = /^\{\{\s*[\w.-]+\s*\}\}$/
const varName = (tok: string) => tok.replace(/[{}\s]/g, '')

function PromptContent({ p }: { p: Prompt }) {
  const s = useStore()
  const layout = useDetailLayout()
  const [ver, setVer] = useState(0)
  const [vals, setVals] = useState<Record<string, string>>({})
  const version = p.versions[ver] ?? p.versions[0]
  const vars = useMemo(() => [...new Set((version.body.match(VAR_RE) ?? []).map(varName))], [version])
  const filled = version.body.replace(VAR_RE, (tok) => vals[varName(tok)]?.trim() || tok)
  const author = memberById(p.author)
  const setVis = (v: string) => {
    const next = visFromValue(v)
    s.setPrompts((ps) => ps.map((x) => (x.id === p.id ? { ...x, ...next } : x)))
    s.toast(next.visibility === 'Project' ? `Shared with ${s.projects.find((x) => x.id === next.project)?.name}` : 'Now private to you', 'info')
  }
  const upvote = () => { if (s.throttle()) void s.votePrompt(p.id) }

  const items: PropItem[] = [
    { label: 'Author', node: <PropStatic><Avatar id={p.author} size={20} /><span className="truncate"><MemberName id={p.author}>{author?.name}</MemberName></span></PropStatic> },
    { label: 'Visibility', node: p.author === ME ? <VisibilitySelect variant="ghost" value={visValue(p)} onChange={setVis} /> : <PropStatic><VisibilityBadge p={p} /></PropStatic> },
    { label: 'Version', node: <Select variant="ghost" label="Version" value={String(ver)} onChange={(v) => setVer(Number(v))} options={p.versions.map((_, i) => String(i))}
        render={(i) => `v${p.versions[+i].v}`} icon={() => <History className="h-4 w-4 text-label2" />} detail={(i) => p.versions[+i].note} /> },
    { label: 'Tags', node: <PropStatic><span className="flex flex-wrap gap-1.5">{p.skill && <SkillBadge />}{p.tags.map((t) => <span key={t} className="rounded-md bg-white/6 px-2 py-0.5 font-mono text-[12px] text-label2">#{t}</span>)}</span></PropStatic> },
    { label: 'Upvotes', node: <div className="px-2 py-1"><UpvoteButton n={p.upvotes} on={!!p.upvoted} onClick={upvote} /></div> },
  ]

  const main = (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-[22px] leading-tight font-semibold tracking-[-0.3px]">{p.title}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-label2">{p.description}</p>
      </div>
      {vars.length > 0 && (
        <Section title="Fill in variables">
          <div className="grid gap-3 sm:grid-cols-2">
            {vars.map((v) => (
              <label key={v} className="block">
                <span className="mb-1.5 block font-mono text-[12px] text-feat">{`{{${v}}}`}</span>
                <Input value={vals[v] ?? ''} onChange={(e) => setVals((x) => ({ ...x, [v]: e.target.value }))} placeholder={v.replace(/_/g, ' ')} />
              </label>
            ))}
          </div>
        </Section>
      )}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[13px] font-semibold text-label2">Prompt · v{version.v}</h3>
          <Button variant="primary" size="sm" onClick={() => s.copy(filled)}><Copy className="h-4 w-4" /> Copy prompt</Button>
        </div>
        <pre className="overflow-x-auto rounded-[14px] bg-[#0c0c0e] p-4 font-mono text-[13px] leading-[1.7] whitespace-pre-wrap text-label/90 ring-1 ring-white/[0.06]">
          {version.body.split(VAR_RE).map((part, i) => {
            if (!IS_VAR.test(part)) return <span key={i}>{part}</span>
            const val = vals[varName(part)]?.trim()
            return val ? <span key={i} className="rounded bg-accent/20 px-1 text-[#64b5ff]">{val}</span> : <span key={i} className="rounded bg-feat/15 px-1 text-feat">{part}</span>
          })}
        </pre>
      </section>
      <Section title="Version history">
        <div className="overflow-hidden rounded-[14px] bg-white/[0.04] [&>*+*]:hairline-t">
          {p.versions.map((v, i) => (
            <button type="button" key={v.v} onClick={() => setVer(i)} className={cx('flex min-h-12 w-full items-center gap-3 px-4 text-left', i === ver ? 'bg-accent/10' : 'hover:bg-white/4')}>
              <Mono className={cx('w-7', i === ver ? 'text-accent' : 'text-label2')}>v{v.v}</Mono>
              <span className="flex-1 text-[14px]">{v.note}</span>
              <span className="text-[12px] text-label3">{v.date}</span>
              {i === 0 && <span className="rounded bg-done/15 px-1.5 py-0.5 text-[11px] text-done">Latest</span>}
            </button>
          ))}
        </div>
      </Section>
    </div>
  )
  const caption = `Created ${p.versions[p.versions.length - 1].date} by ${author?.first} · Updated ${p.versions[0].date}`
  return <Columns layout={layout} scroll main={main} props={<PropPanel items={items} layout={layout} caption={caption} />} />
}

export function PromptDetailModal() {
  const s = useStore()
  const mobile = useIsMobile()
  const p = s.prompts.find((x) => x.id === s.openPromptId) ?? null
  const close = useCallback(() => { s.setOpenPromptId(null); if (s.route === 'vault' && s.pageTaskId) s.go('vault') }, [s])
  const list = useMemo(() => (s.promptNav.length ? s.promptNav : s.prompts.map((x) => x.id)), [s.promptNav, s.prompts])
  const goTo = useCallback((id: string) => s.openPrompt(id, list), [s, list])
  useJK(!!p, list, p?.id ?? null, goTo)
  return (
    <DetailShell open={!!p} onClose={close}
      header={p && <>
        <BookMarked className="ml-1 h-4 w-4 shrink-0 text-label2" />
        <span className="min-w-0 truncate text-[14px] font-medium">{mobile ? 'Prompt' : p.title}</span>
        <VisibilityBadge p={p} />
        <div className="flex-1" />
        <CopyLinkButton url={promptLink(p.id)} iconOnly={mobile} />
        <NavArrows list={list} current={p.id} onGo={goTo} />
        <HeaderBtn label="Close (Esc)" onClick={close}><X className="h-[18px] w-[18px]" /></HeaderBtn>
      </>}>
      {p && (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={p.id} className="flex min-h-0 flex-1 flex-col" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
            <PromptContent p={p} />
          </motion.div>
        </AnimatePresence>
      )}
    </DetailShell>
  )
}
