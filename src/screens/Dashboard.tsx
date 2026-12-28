import CopyLinkButton from '../components/CopyLinkButton'
import { appLink } from '../lib/app-url'
import { PageHeader } from '../shell'
import { Children, useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useMotionTemplate, useReducedMotion, useSpring } from 'motion/react'
import {
  ArrowRight, Bug, CalendarClock, CalendarDays, ChevronRight, CircleAlert, GitCommitHorizontal, Link2, ListTodo, MessageSquareText,
  MoreHorizontal, Plus, Rocket, Sparkles, SquareKanban, Target, Users, X, Activity as ActivityIcon,
} from 'lucide-react'
import { COMMITS, COMMIT_ENTRIES, ME, NOW_WORKING, type CheckIn, type Task } from '../data'
import { TODAY_LABEL, useProjectTasks, useStore } from '../store'
import { MemberName, Avatar, Button, CompletionCaption, CompletionMark, TaskTitle, DueChip, Mono, Popover, Segmented, Select, TODAY, TypeTag, cx, daysFromToday, isDueToday, isOverdue, parseDue } from '../ui'
import { completionActor } from '../lib/task-completion'
import { useCountUp, useWidth } from './landing/parts'
import { UpdateLines } from './Checkins'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayLabel = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getDate()}`
const daysBack = (n: number) => Array.from({ length: n }, (_, i) => { const d = new Date(TODAY); d.setDate(TODAY.getDate() - (n - 1 - i)); return d })
/** Commits per day for the last 14 days (oldest → today). */
const COMMIT_SERIES = [2, 4, 3, 5, 1, 0, 3, 3, 5, 4, 6, 2, 7, 5]
type Range = 'Last 7 days' | 'Last 14 days'

/* ---------------- Building blocks ---------------- */

function Card({ title, icon, actions, children, className = '', pad = true }: { title?: string; icon?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx('surface grain flex flex-col', pad && 'p-5', className)}>
      {title && (
        <header className={cx('relative z-[2] mb-4 flex items-center gap-2', !pad && 'px-5 pt-5')}>
          <span className="text-label2 [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <div className="flex-1" />
          {actions}
        </header>
      )}
      <div className="relative z-[2] flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  )
}

const PILL: Record<string, string> = { 'To Do': '#8E8E93', 'In Progress': '#0A84FF', Review: '#BF5AF2', Done: '#30D158', Fixed: '#30D158', Open: '#FF9F0A' }
function Pill({ label }: { label: string }) {
  const c = PILL[label] ?? '#8E8E93'
  return (
    <span className="inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-full px-2 text-[12px] font-medium" style={{ color: c, background: `${c}1F` }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />{label}
    </span>
  )
}

function Num({ to, className = '' }: { to: number; className?: string }) {
  const { ref, n } = useCountUp(to, 0.8)
  return <span ref={ref} className={cx('font-display font-semibold tabular-nums', className)}>{n}</span>
}

function MoreMenu({ items }: { items: { label: string; icon: ReactNode; run?: () => void; url?: string }[] }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label="More" aria-expanded={open}
        className="press inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-label2 hover:bg-white/6 hover:text-label">
        <MoreHorizontal className="h-4 w-4" />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} className="w-56">
        {items.map((it) => it.url ? <CopyLinkButton key={it.label} label={it.label} url={it.url} className="w-full !justify-start !rounded-[8px]" /> : (
          <button key={it.label} onClick={() => { setOpen(false); it.run?.() }} className="flex h-9 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-left text-[14px] hover:bg-white/8">
            <span className="text-label2 [&_svg]:h-4 [&_svg]:w-4">{it.icon}</span>{it.label}
          </button>
        ))}
      </Popover>
    </div>
  )
}

/* ---------------- Guide (first visit) ---------------- */

function Guide() {
  const s = useStore()
  const steps = [
    { icon: ListTodo, title: 'Add tasks & bugs', line: 'Anything the team needs to do or fix.', cta: 'New task', run: () => { s.go('board'); s.setNewTask({ status: 'To Do' }) } },
    { icon: SquareKanban, title: 'Move them across the board', line: <>Drag cards, or commit with the ID like <Mono className="text-accent">(DVG-14)</Mono>.</>, cta: 'Open board', run: () => s.go('board') },
    { icon: MessageSquareText, title: 'Post a daily update', line: 'Finished, working on, blocked. 30 seconds.', cta: 'Post update', run: () => s.setCheckinOpen(true) },
    { icon: Sparkles, title: 'Finished work appears in the Changelog', line: 'Automatically, from Done tasks and commits.', cta: 'See changelog', run: () => s.go('changelog') },
  ]
  return (
    <AnimatePresence initial={false}>
      {!s.guideDismissed && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ type: 'spring', bounce: 0, duration: 0.35 }} className="mb-4 overflow-hidden">
          <Card title="How Devug works" icon={<Sparkles />} actions={<button onClick={() => s.setGuideDismissed(true)} aria-label="Dismiss guide" className="press inline-flex h-8 w-8 items-center justify-center rounded-full text-label2 hover:bg-white/8"><X className="h-4 w-4" /></button>}>
            <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((st, i) => (
                <li key={st.title} className="flex flex-col rounded-[12px] bg-[#17171B] p-4">
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/15 font-mono text-[12px] font-semibold text-accent">{i + 1}</span>
                    <st.icon className="h-4 w-4 text-label2" />
                  </div>
                  <h3 className="text-[14px] leading-snug font-semibold">{st.title}</h3>
                  <p className="mt-1 flex-1 text-[13px] leading-relaxed text-label2">{st.line}</p>
                  <button onClick={st.run} className="mt-3 inline-flex h-8 items-center gap-1 self-start text-[13px] font-medium text-accent">{st.cta} <ArrowRight className="h-3.5 w-3.5" /></button>
                </li>
              ))}
            </ol>
          </Card>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ---------------- Stat cards ---------------- */

/** The page's one glowing card: blue glow from the bottom-right that leans toward the cursor. */
function FeaturedStat({ done, total, week, dueToday, overdue, onToday, onOverdue }: { done: number; total: number; week: number; dueToday: number; overdue: number; onToday: () => void; onOverdue: () => void }) {
  const rm = useReducedMotion()
  const gx = useSpring(100, { stiffness: 80, damping: 20 })
  const gy = useSpring(100, { stiffness: 80, damping: 20 })
  const bg = useMotionTemplate`radial-gradient(120% 120% at ${gx}% ${gy}%, rgba(10,132,255,0.45), rgba(10,132,255,0.10) 45%, transparent 70%), linear-gradient(180deg, #121215, #0d0d10)`
  const move = (e: React.PointerEvent) => {
    if (rm) return
    const r = e.currentTarget.getBoundingClientRect()
    gx.set(100 - (1 - (e.clientX - r.left) / r.width) * 18)
    gy.set(100 - (1 - (e.clientY - r.top) / r.height) * 18)
  }
  const reset = () => { gx.set(100); gy.set(100) }
  return (
    <div className="rounded-[16px] p-px" style={{ background: 'linear-gradient(315deg, rgba(10,132,255,0.7), rgba(10,132,255,0.15) 45%, rgba(255,255,255,0.06) 75%)' }}>
      <motion.section onPointerMove={move} onPointerLeave={reset} className="grain relative flex h-full flex-col rounded-[15px] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" style={{ background: bg }}>
        <div className="relative z-[2] flex items-center gap-2 text-label2"><Target className="h-4 w-4" /><span className="text-[14px] font-medium text-label">Tasks done</span></div>
        <div className="relative z-[2] mt-4 text-[40px] leading-none tracking-[-0.02em]">
          <Num to={done} /><span className="font-display text-label2"> / {total}</span>
        </div>
        <div className="relative z-[2] mt-2 text-[13px]"><span className="font-medium text-done">+{week} this week</span></div>
        <div className="relative z-[2] mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-4 text-[13px]">
          <button onClick={onToday} disabled={!dueToday} className="inline-flex items-center gap-1 text-label/85 hover:text-label disabled:text-label3"><CalendarClock className="h-3.5 w-3.5" />{dueToday} due today</button>
          <button onClick={onOverdue} disabled={!overdue} className="inline-flex items-center gap-1 text-danger hover:brightness-125 disabled:text-label3"><CircleAlert className="h-3.5 w-3.5" />{overdue} overdue</button>
        </div>
      </motion.section>
    </div>
  )
}

function Sparkline({ data, color }: { data: number[]; color: string }) {
  const w = 96, h = 32, max = Math.max(...data, 1)
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 3 - (v / max) * (h - 6)])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('')
  return (
    <svg width={w} height={h} className="overflow-visible" aria-hidden>
      <defs><linearGradient id="spk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".3" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d}L${w} ${h}L0 ${h}Z`} fill="url(#spk)" />
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.5" fill={color} />
    </svg>
  )
}

function MiniBars({ data, labels }: { data: number[]; labels: string[] }) {
  const max = Math.max(...data, 1)
  return (
    <div className="flex h-9 items-end gap-1" aria-hidden>
      {data.map((v, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-1" title={`${labels[i]}: ${v}`}>
          <motion.div className={cx('w-full rounded-[3px]', i === data.length - 1 ? 'bg-accent' : 'bg-white/[0.16]')}
            initial={{ height: 3 }} animate={{ height: 3 + (v / max) * 24 }} transition={{ type: 'spring', bounce: 0, duration: 0.8, delay: 0.1 + i * 0.04 }} />
        </div>
      ))}
    </div>
  )
}

function StatCard({ icon, title, children, onClick }: { icon: ReactNode; title: string; children: ReactNode; onClick?: () => void }) {
  return (
    <section onClick={onClick} className={cx('surface grain flex flex-col p-5', onClick && 'cursor-pointer')}>
      <div className="relative z-[2] flex items-center gap-2 text-label2 [&_svg]:h-4 [&_svg]:w-4">{icon}<span className="text-[14px] font-medium text-label">{title}</span>
        {onClick && <ChevronRight className="ml-auto text-label3" />}
      </div>
      <div className="relative z-[2] mt-4 flex flex-1 flex-col">{children}</div>
    </section>
  )
}

/* ---------------- Team activity chart ---------------- */

type Point = { label: string; commits: number; tasks: number; bugs: number }

function smooth(pts: [number, number][]) {
  if (pts.length < 2) return ''
  let d = `M${pts[0][0]} ${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
  }
  return d
}

function ActivityChart({ data }: { data: Point[] }) {
  const { ref, w } = useWidth<HTMLDivElement>()
  const rm = useReducedMotion()
  const [hover, setHover] = useState<number | null>(null)
  // Fill whatever height the card gives us (it matches the Recent activity column).
  const [H, setH] = useState(240)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setH(Math.max(220, el.clientHeight))
    const ro = new ResizeObserver(([e]) => setH(Math.max(220, Math.round(e.contentRect.height))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  const pl = 28, pr = 12, pt = 14, pb = 28
  const max = Math.max(2, Math.ceil(Math.max(...data.map((d) => d.commits)) / 2) * 2)
  const x = useCallback((i: number) => pl + (i * (w - pl - pr)) / Math.max(1, data.length - 1), [w, data.length])
  const y = (v: number) => pt + (1 - v / max) * (H - pt - pb)
  const commits = data.map((d, i) => [x(i), y(d.commits)] as [number, number])
  const tasks = data.map((d, i) => [x(i), y(d.tasks)] as [number, number])
  const line = smooth(commits)
  const area = `${line}L${x(data.length - 1)} ${H - pb}L${x(0)} ${H - pb}Z`
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.round(((e.clientX - r.left - pl) / Math.max(1, w - pl - pr)) * (data.length - 1))
    setHover(Math.max(0, Math.min(data.length - 1, i)))
  }
  const h = hover !== null ? data[hover] : null
  const every = data.length > 7 ? 2 : 1

  return (
    <div ref={ref} className="relative min-h-[240px] w-full flex-1">
      {w > 0 && (
        <svg width={w} height={H} className="absolute inset-0 block touch-none" onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={`Commits and tasks done per day, ${data[0].label} to ${data[data.length - 1].label}`}>
          <defs>
            <linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0A84FF" stopOpacity="0.32" /><stop offset="1" stopColor="#0A84FF" stopOpacity="0" /></linearGradient>
            <clipPath id="reveal"><motion.rect key={`${w}-${data.length}`} x={0} y={0} height={H} initial={{ width: rm ? w : 0 }} animate={{ width: w }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }} /></clipPath>
          </defs>
          {Array.from({ length: 5 }, (_, i) => {
            const v = (max / 4) * i
            return (
              <g key={i}>
                <line x1={pl} x2={w - pr} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.05)" strokeDasharray={i ? '3 4' : undefined} />
                <text x={pl - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="rgba(235,235,245,0.3)" className="tabular-nums">{v}</text>
              </g>
            )
          })}
          {data.map((d, i) => i % every === (data.length - 1) % every && (
            <text key={d.label} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill={i === hover ? 'rgba(255,255,255,0.9)' : 'rgba(235,235,245,0.35)'}>{i === data.length - 1 ? 'Today' : d.label}</text>
          ))}
          <g clipPath="url(#reveal)">
            <path d={area} fill="url(#area)" />
            <path d={line} fill="none" stroke="#0A84FF" strokeWidth="2" strokeLinecap="round" />
            <path d={smooth(tasks)} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" strokeDasharray="4 4" />
          </g>
          {h && hover !== null && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={pt} y2={H - pb} stroke="rgba(255,255,255,0.18)" />
              <circle cx={x(hover)} cy={y(h.commits)} r="4.5" fill="#050506" stroke="#0A84FF" strokeWidth="2" />
              <circle cx={x(hover)} cy={y(h.tasks)} r="3.5" fill="#050506" stroke="rgba(255,255,255,0.8)" strokeWidth="1.5" />
            </g>
          )}
        </svg>
      )}
      <AnimatePresence>
        {h && hover !== null && (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}
            className="menu-material pointer-events-none absolute top-2 z-10 w-[168px] !p-3"
            style={{ left: Math.min(Math.max(8, x(hover) + 12), w - 176) }}>
            <div className="mb-2 text-[12px] font-medium text-label2">{hover === data.length - 1 ? `Today · ${h.label}` : h.label}</div>
            {[['Commits', h.commits, '#0A84FF'], ['Tasks done', h.tasks, 'rgba(255,255,255,0.8)'], ['Bugs fixed', h.bugs, '#FF9F0A']].map(([k, v, c]) => (
              <div key={k as string} className="flex items-center gap-2 py-0.5 text-[13px]">
                <span className="h-2 w-2 rounded-full" style={{ background: c as string }} /><span className="flex-1 text-label2">{k}</span><span className="font-semibold tabular-nums">{v}</span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ---------------- Recent activity ---------------- */

type Feed = { id: string; kind: 'Commits' | 'Tasks' | 'Bugs'; who?: string; icon?: ReactNode; title: ReactNode; when: string; age: number; right: ReactNode; open?: () => void; task?: Task }
const hoursAgo = (w: string) => (w.endsWith('h ago') ? parseInt(w, 10) : w === 'yesterday' ? 24 : w.endsWith('d ago') ? parseInt(w, 10) * 24 : 1)

/* ---------------- Fit list ---------------- */

/**
 * Fills whatever height its column leaves it and shows only the rows that fit completely.
 * Its own intrinsic height is the first `min` rows, so it never forces the grid row taller.
 */
function FitList({ min, children, className = '' }: { min: number; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const items = Children.toArray(children)
  const [fit, setFit] = useState({ minH: 0, count: Math.min(min, items.length) })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const kids = [...el.children] as HTMLElement[]
      const bottom = (k: HTMLElement) => k.offsetTop + k.offsetHeight
      const minH = min > 0 && kids.length ? bottom(kids[Math.min(min, kids.length) - 1]) : 0
      const room = Math.max(el.clientHeight, minH)
      const count = Math.max(Math.min(min, kids.length), kids.filter((k) => bottom(k) <= room + 0.5).length)
      setFit((f) => (f.minH === minH && f.count === count ? f : { minH, count }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [min, items.length])
  return (
    <div ref={ref} className={cx('relative h-0 flex-1 overflow-hidden', className)} style={{ minHeight: fit.minH }}>
      {items.map((it, i) => (
        <div key={i} className={i >= fit.count ? 'invisible' : undefined} aria-hidden={i >= fit.count || undefined}>{it}</div>
      ))}
    </div>
  )
}

/* ---------------- Page ---------------- */

const DUE_GRID = 'grid grid-cols-[minmax(0,1fr)_104px_120px_112px] items-center'

function UpdateEntry({ c, name }: { c: CheckIn; name?: string }) {
  return (
    <div className="mb-2 rounded-[10px] bg-[#17171B] p-3">
      <div className="mb-2 flex items-center gap-2"><Avatar id={c.member} size={22} /><MemberName id={c.member} className="text-[14px] font-medium">{name}</MemberName><span className="text-[12px] text-label3">{c.when}</span></div>
      <UpdateLines c={c} compact />
    </div>
  )
}

const UPDATED: Record<string, string> = { lia: '2h ago', marco: '5h ago', jace: '1h ago', mike: '3h ago', rafa: '—' }

export default function Dashboard() {
  const s = useStore()
  const tasks = useProjectTasks()
  const [range, setRange] = useState<Range>('Last 7 days')
  const [tab, setTab] = useState<'All' | Feed['kind']>('All')
  const n = range === 'Last 7 days' ? 7 : 14

  const done = tasks.filter((t) => t.status === 'Done')
  const monday = new Date(TODAY); monday.setDate(TODAY.getDate() - ((TODAY.getDay() + 6) % 7))
  const doneWeek = done.filter((t) => { const d = parseDue(t.doneAt); return !!d && d >= monday }).length
  const dueToday = tasks.filter((t) => t.status !== 'Done' && isDueToday(t.due)).length
  const overdue = tasks.filter((t) => isOverdue(t.due, t.status === 'Done')).length
  const openBugs = tasks.filter((t) => t.type === 'Bug' && t.status !== 'Done')
  const today = s.checkins.filter((c) => c.day === 'Today')
  const toBoard = (p: 'today' | 'overdue' | 'bugs') => { s.setBoardPreset(p); s.go('board') }

  // Per-day series (commits are mock history; tasks/bugs come from real completion dates).
  const days = daysBack(n)
  const series: Point[] = days.map((d, i) => {
    const label = dayLabel(d)
    const finished = done.filter((t) => t.doneAt === label)
    return { label, commits: s.project === 'web' && s.githubConnected ? COMMIT_SERIES[COMMIT_SERIES.length - n + i] : 0, tasks: finished.length, bugs: finished.filter((t) => t.type === 'Bug').length }
  })
  // "Shipped" = changelog entries (commit entries + finished tasks not already linked to one).
  const linked = new Set(COMMIT_ENTRIES.map((c) => c.task))
  const shippedOn = (label: string) => (s.project === 'web' && s.githubConnected ? COMMIT_ENTRIES.filter((c) => c.date === label).length : 0) + done.filter((t) => t.doneAt === label && !(s.githubConnected && linked.has(t.id))).length
  const week7 = daysBack(7).map((d) => shippedOn(dayLabel(d)))
  const prev7 = daysBack(14).slice(0, 7).map((d) => shippedOn(dayLabel(d)))
  const shipped = week7.reduce((a, b) => a + b, 0)
  const shippedDelta = shipped - prev7.reduce((a, b) => a + b, 0)

  const feed = useMemo<Feed[]>(() => {
    const items: Feed[] = []
    if (s.githubConnected && s.project === 'web') {
      for (const c of COMMITS) {
        const m = s.members.find((x) => x.id === c.author)
        items.push({ id: c.hash, kind: 'Commits', who: c.author, title: <><span className="font-medium">{m?.first}</span> <span className="text-label2">·</span> {c.msg.replace(/ \(DVG-\d+\)$/, '')}</>, when: c.when, age: hoursAgo(c.when), right: <Mono className="text-accent">{c.hash}</Mono> })
      }
    }
    const age = (t: Task) => { const d = parseDue(t.doneAt); return d ? Math.round((TODAY.getTime() - d.getTime()) / 3600000) + 6 : 200 }
    for (const t of tasks) {
      const who = t.status === 'Done' ? completionActor(t) : t.assignee
      const name = s.members.find((x) => x.id === who)?.first
      if (t.status === 'Done') {
        const bug = t.type === 'Bug'
        items.push({ id: `${t.id}-d`, kind: bug ? 'Bugs' : 'Tasks', who, task: t, icon: <CompletionMark done size={22} />, title: <><Mono className="text-label2">{t.id}</Mono> <TaskTitle task={t} /></>, when: t.doneAt === TODAY_LABEL ? 'Today' : t.doneAt ?? '', age: age(t), right: <Pill label={bug ? 'Fixed' : 'Done'} />, open: () => s.openTask(t.id) })
      } else if (t.status === 'Review') {
        items.push({ id: `${t.id}-r`, kind: t.type === 'Bug' ? 'Bugs' : 'Tasks', who: t.assignee, title: <><span className="font-medium">{name}</span> <span className="text-label2">·</span> <Mono className="text-label2">{t.id}</Mono> {t.title}</>, when: 'yesterday', age: 23, right: <Pill label="Review" />, open: () => s.openTask(t.id) })
      } else if (t.type === 'Bug') {
        items.push({ id: `${t.id}-o`, kind: 'Bugs', icon: <span className="flex h-7 w-7 items-center justify-center rounded-full bg-bug/15 text-bug"><Bug className="h-3.5 w-3.5" /></span>, title: <><Mono className="text-label2">{t.id}</Mono> {t.title}</>, when: `reported by ${s.members.find((x) => x.id === t.reporter)?.first}`, age: 30, right: <Pill label="Open" />, open: () => s.openTask(t.id) })
      }
    }
    return items.sort((a, b) => a.age - b.age)
  }, [s, tasks])
  // Open tasks with a due date: today/overdue first (most urgent priority first), then by date.
  const PRIO = { Urgent: 0, High: 1, Medium: 2, Low: 3 } as const
  const dueSoon = tasks
    .filter((t) => t.status !== 'Done' && daysFromToday(t.due) !== null)
    .map((t) => ({ t, n: daysFromToday(t.due)! }))
    .sort((a, b) => (Number(a.n > 0) - Number(b.n > 0)) || (a.n <= 0 && b.n <= 0 ? PRIO[a.t.priority] - PRIO[b.t.priority] || a.n - b.n : a.n - b.n))
    .map((x) => x.t)
  const notPosted = s.team.filter((m) => !today.some((c) => c.member === m.id))
  const earlier = s.checkins.filter((c) => c.day === 'Yesterday')
  const shownFeed = feed.filter((f) => tab === 'All' || f.kind === tab).slice(0, 7)

  return (
    <div>
      <PageHeader title="Home" sub="A live snapshot of your team's work." actions={<>
        <div className="w-[150px]"><Select size="sm" label="Date range" value={range} onChange={setRange} options={['Last 7 days', 'Last 14 days'] as const} /></div>
        <Button onClick={() => s.setCheckinOpen(true)}><MessageSquareText className="h-4 w-4" /> Post update</Button>
        <Button variant="primary" onClick={() => { s.go('board'); s.setNewTask({ status: 'To Do' }) }}><Plus className="h-4 w-4" /> New task</Button>
        <MoreMenu items={[
          { label: 'Show getting-started guide', icon: <Sparkles />, run: () => s.setGuideDismissed(false) },
          { label: 'Copy link to Home', icon: <Link2 />, url: appLink('/home') },
        ]} />
      </>} />

      <Guide />

      {/* Stat row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FeaturedStat done={done.length} total={tasks.length} week={doneWeek} dueToday={dueToday} overdue={overdue} onToday={() => toBoard('today')} onOverdue={() => toBoard('overdue')} />
        <StatCard icon={<Bug className="text-bug" />} title="Open bugs" onClick={() => toBoard('bugs')}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <Num to={openBugs.length} className="text-[40px] leading-none text-bug" />
              <div className="mt-2 text-[13px] text-label2">{openBugs.filter((b) => b.severity === 'Critical').length} critical · {openBugs.filter((b) => b.severity === 'High').length} high</div>
            </div>
            <Sparkline data={[3, 4, 3, 3, 2, 3, openBugs.length]} color="#FF9F0A" />
          </div>
        </StatCard>
        <StatCard icon={<Rocket />} title="Shipped this week" onClick={() => s.go('changelog')}>
          <div className="flex items-end justify-between gap-4">
            <div>
              <Num to={shipped} className="text-[40px] leading-none" />
              <div className="mt-2 text-[13px]"><span className={shippedDelta >= 0 ? 'text-done' : 'text-label2'}>{shippedDelta >= 0 ? '+' : ''}{shippedDelta} vs last week</span></div>
            </div>
            <div className="w-24"><MiniBars data={week7} labels={daysBack(7).map(dayLabel)} /></div>
          </div>
        </StatCard>
        <StatCard icon={<Users />} title="Daily updates" onClick={() => s.go('checkins')}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[40px] leading-none"><Num to={today.length} /><span className="font-display text-label2"> / {s.team.length}</span></div>
              <div className="mt-2 text-[13px] text-label2">posted today</div>
            </div>
            <div className="flex -space-x-1.5">
              {s.team.map((m) => {
                const posted = today.some((c) => c.member === m.id)
                return <span key={m.id} className={cx('rounded-full ring-2 ring-[#0f0f12]', !posted && 'opacity-30 grayscale')} title={`${m.first}${posted ? '' : ' · no update yet'}`}><Avatar id={m.id} size={24} /></span>
              })}
            </div>
          </div>
        </StatCard>
      </div>

      {/* Main */}
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Team activity" icon={<ActivityIcon />}
          actions={<>
            <span className="mr-2 hidden items-center gap-3 text-[12px] text-label2 sm:flex">
              <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded bg-accent" />Commits</span>
              <span className="flex items-center gap-1.5"><span className="h-0 w-3 border-t border-dashed border-white/60" />Tasks done</span>
            </span>
            <div className="w-[140px]"><Select size="sm" label="Chart range" value={range} onChange={setRange} options={['Last 7 days', 'Last 14 days'] as const} /></div>
            <MoreMenu items={[{ label: 'Open changelog', icon: <GitCommitHorizontal />, run: () => s.go('changelog') }, { label: 'Open board', icon: <SquareKanban />, run: () => s.go('board') }]} />
          </>}>
          <div className="mb-2 flex items-baseline gap-4">
            <div><Num to={series.reduce((a, b) => a + b.commits, 0)} className="text-[24px]" /> <span className="text-[13px] text-label2">commits</span></div>
            <div><Num to={series.reduce((a, b) => a + b.tasks, 0)} className="text-[24px]" /> <span className="text-[13px] text-label2">tasks done</span></div>
          </div>
          <ActivityChart data={series} />
        </Card>

        <Card title="Recent activity" icon={<GitCommitHorizontal />}>
          <Segmented id="feed-tab" options={['All', 'Commits', 'Tasks', 'Bugs'] as const} value={tab} onChange={setTab} className="mb-3 flex w-full" />
          <ul className="flex flex-col gap-1.5">
            <AnimatePresence initial={false} mode="popLayout">
              {shownFeed.map((f) => (
                <motion.li key={f.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                  <button data-task-item onClick={f.open} aria-disabled={!f.open} className="flex min-h-[52px] w-full items-center gap-3 rounded-[10px] bg-[#17171B] px-3 py-2 text-left transition-colors enabled:hover:bg-[#1d1d22]">
                    {f.icon ?? <Avatar id={f.who} size={28} />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px]">{f.title}</span>
                      {f.task ? <CompletionCaption task={f.task} /> : <span className="block text-[12px] text-label3">{f.when}</span>}
                    </span>
                    {f.right}
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
            {shownFeed.length === 0 && <li className="rounded-[10px] bg-[#17171B] px-3 py-6 text-center text-[13px] text-label2">Nothing here yet.</li>}
          </ul>
        </Card>
      </div>

      {/* Bottom: both columns stretch to the same height; each column's last card absorbs the slack. */}
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-3">
          <Card title="Now working on" icon={<span className="relative flex h-2 w-2"><span className="absolute inset-0 animate-ping rounded-full bg-done/60" /><span className="relative h-2 w-2 rounded-full bg-done" /></span>} pad={false}>
            <div className="overflow-x-auto px-2 pb-2">
              <table className="w-full min-w-[540px] text-left text-[14px]">
                <thead><tr className="text-[12px] text-label3"><th className="px-3 py-2 font-medium">Member</th><th className="py-2 font-medium">Task</th><th className="py-2 font-medium">Status</th><th className="px-3 py-2 text-right font-medium">Updated</th></tr></thead>
                <tbody>
                  {s.team.map((m) => {
                    const t = s.tasks.find((x) => (s.live ? x.assignee === m.id && (x.status === 'In Progress' || x.status === 'Review') : x.id === NOW_WORKING[m.id]) && x.project === s.project)
                    return (
                      <tr key={m.id} data-task-item onClick={() => t && s.openTask(t.id, s.team.map((x) => NOW_WORKING[x.id]).filter((x): x is string => !!x))}
                        className={cx('group', t && 'cursor-pointer')}>
                        <td className="rounded-l-[10px] px-3 py-2.5 transition-colors group-hover:bg-[#17171B]"><span className="flex items-center gap-2.5"><Avatar id={m.id} size={28} presence /><span className="font-medium"><MemberName id={m.id}>{m.first}</MemberName></span></span></td>
                        <td className="py-2.5 pr-3 transition-colors group-hover:bg-[#17171B]">{t ? <span className="flex min-w-0 items-center gap-2"><Mono className="shrink-0 text-label3">{t.id}</Mono><span className="min-w-0"><TaskTitle task={t} className="block truncate" /><CompletionCaption task={t} /></span></span> : <span className="text-label3">{m.online ? 'Available' : 'Offline'}</span>}</td>
                        <td className="py-2.5 transition-colors group-hover:bg-[#17171B]">{t ? <Pill label={t.status} /> : <span className="text-label3">—</span>}</td>
                        <td className="rounded-r-[10px] px-3 py-2.5 text-right text-[13px] text-label2 tabular-nums transition-colors group-hover:bg-[#17171B]">{s.live ? t?.activity.at(-1)?.when ?? '—' : UPDATED[m.id]}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Due soon" icon={<CalendarDays />} pad={false} className="flex-1"
            actions={<button onClick={() => s.go('board')} className="inline-flex items-center gap-1 text-[13px] text-accent hover:underline">View board <ArrowRight className="h-3.5 w-3.5" /></button>}>
            <div className="flex min-h-0 flex-1 flex-col overflow-x-auto px-2 pb-2">
              <div className="flex min-h-0 min-w-[540px] flex-1 flex-col text-[14px]">
                <div className={cx(DUE_GRID, 'text-[12px] font-medium text-label3')}><span className="px-3 py-2">Task</span><span className="py-2">Type</span><span className="py-2">Assignee</span><span className="px-3 py-2 text-right">Due</span></div>
                {dueSoon.length === 0 ? <div className="px-3 py-6 text-center text-[13px] text-label2">Nothing due. Nice.</div> : (
                  <FitList min={Math.min(5, dueSoon.length)}>
                    {dueSoon.map((t) => (
                      <button key={t.id} data-task-item onClick={() => s.openTask(t.id, dueSoon.map((x) => x.id))}
                        className={cx(DUE_GRID, 'w-full rounded-[10px] text-left transition-colors hover:bg-[#17171B]')}>
                        <span className="flex min-w-0 items-center gap-2 px-3 py-2.5"><Mono className="shrink-0 text-label3">{t.id}</Mono><span className="min-w-0"><TaskTitle task={t} className="block truncate" /><CompletionCaption task={t} /></span></span>
                        <span className="py-2.5"><TypeTag type={t.type} /></span>
                        <span className="flex items-center gap-2 py-2.5"><Avatar id={t.assignee} size={22} /><span className="text-[13px] text-label2">{s.members.find((m) => m.id === t.assignee)?.first ?? 'Unassigned'}</span></span>
                        <span className="px-3 py-2.5 text-right"><DueChip due={t.due} /></span>
                      </button>
                    ))}
                  </FitList>
                )}
              </div>
            </div>
          </Card>
        </div>

        <Card title={`Daily updates · ${today.length} of ${s.team.length}`} icon={<MessageSquareText />}
          actions={<button onClick={() => s.go('checkins')} className="text-[13px] text-accent hover:underline">All</button>}>
          <FitList min={today.length}>
            {[
              ...today.map((c) => <UpdateEntry key={c.id} c={c} name={s.members.find((m) => m.id === c.member)?.first} />),
              ...earlier.map((c, i) => (
                <div key={c.id}>
                  {i === 0 && <div className="mb-2 pt-1 text-[12px] font-medium text-label3">Yesterday</div>}
                  <UpdateEntry c={c} name={s.members.find((m) => m.id === c.member)?.first} />
                </div>
              )),
            ]}
          </FitList>
          {notPosted.length > 0 && (
            <div className="mt-3 flex items-center gap-2.5 border-t border-white/[0.06] pt-3">
              <span className="text-[13px] text-label2">Not posted yet:</span>
              <span className="flex -space-x-1.5">
                {notPosted.map((m) => <span key={m.id} title={m.first} className="rounded-full ring-2 ring-[#0f0f12]"><Avatar id={m.id} size={22} /></span>)}
              </span>
              <div className="flex-1" />
              {notPosted.some((m) => m.id === ME) && (
                <button onClick={() => s.setCheckinOpen(true)} className="press inline-flex h-7 items-center rounded-full bg-white/[0.08] px-3 text-[12px] font-medium hover:bg-white/12">Post your update</button>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
