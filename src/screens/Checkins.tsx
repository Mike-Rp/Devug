import { useEffect, useRef } from 'react'
import { CircleCheck, CircleDot, MessageSquareText, OctagonAlert, Plus } from 'lucide-react'
import { ME, memberById, type CheckIn } from '../data'
import { useStore } from '../store'
import { PageHeader } from '../shell'
import { MemberName, Avatar, Button, EmptyState, cx } from '../ui'

/** "DVG-17 GitHub webhook → changelog" renders the ID as a link to the task. */
function WithTaskLink({ text }: { text: string }) {
  const s = useStore()
  const m = text.match(/^(\S+-\d+)\s+(.*)$/s)
  if (!m || !s.tasks.some(task => task.id === m[1] && task.project === s.project)) return <>{text}</>
  return <><button onClick={() => s.openTask(m[1])} className="mr-1 font-mono text-[13px] text-accent hover:underline">{m[1]}</button>{m[2]}</>
}

const UPDATE_KINDS = {
  done: { icon: CircleCheck, label: 'Finished', tone: 'text-done' },
  doing: { icon: CircleDot, label: 'Working on', tone: 'text-accent' },
  blocked: { icon: OctagonAlert, label: 'Blocked', tone: 'text-bug' },
} as const

/** Icon + label used for daily-update fields (modal labels, entries). */
export function UpdateLabel({ kind }: { kind: keyof typeof UPDATE_KINDS }) {
  const k = UPDATE_KINDS[kind]
  return <span className="inline-flex items-center gap-2"><k.icon className={cx('h-3.5 w-3.5 shrink-0', k.tone)} />{k.label}</span>
}

/** Finished / Working on / Blocked rows. Values share one column so they line up. */
export function UpdateLines({ c, compact = false }: { c: CheckIn; compact?: boolean }) {
  const rows = [
    ...(c.done ? [{ kind: 'done' as const, value: <>{c.done}</> }] : []),
    ...(c.doing ? [{ kind: 'doing' as const, value: <WithTaskLink text={c.doing} /> }] : []),
    ...(c.blocked ? [{ kind: 'blocked' as const, value: <>{c.blocked}</> }] : []),
  ]
  return (
    <dl className={cx('grid grid-cols-[14px_auto_minmax(0,1fr)] items-start gap-x-2', compact ? 'gap-y-1.5 text-[14px] leading-5' : 'gap-y-2.5 text-[15px] leading-[22px]')}>
      {rows.map(({ kind, value }) => {
        const k = UPDATE_KINDS[kind]
        const blocked = kind === 'blocked'
        return (
          <div key={kind} className="contents">
            <k.icon className={cx('h-3.5 w-3.5', k.tone, compact ? 'mt-[3px]' : 'mt-1')} aria-hidden />
            <dt className={cx('pr-1', blocked ? 'text-bug' : 'text-label2')}>{k.label}</dt>
            <dd className={cx('min-w-0', blocked ? 'text-bug' : 'text-label')}>{value}</dd>
          </div>
        )
      })}
      {!!c.githubCommits?.length && <><dt className="col-span-3 mt-1 font-medium text-label2">GitHub · {c.githubCommits.length} {c.githubCommits.length === 1 ? 'commit' : 'commits'}</dt>
        <dd className="col-span-3 min-w-0"><ul className="space-y-1">{c.githubCommits.map(item => <li className="wrap-anywhere" key={item.hash}><span className="mr-2 font-mono text-xs text-accent">{item.hash.slice(0,7)}</span>{item.msg}</li>)}</ul></dd></>}
    </dl>
  )
}

export function UpdateCard({ c, highlight = false }: { c: CheckIn; highlight?: boolean }) {
  const m = memberById(c.member)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { if (highlight) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [highlight])
  return (
    <article ref={ref} className={cx('rounded-[20px] bg-card p-5 transition-[box-shadow,background-color] duration-500', highlight && 'bg-[#1f2430] shadow-[0_0_0_1px_rgba(10,132,255,0.6),0_0_0_5px_rgba(10,132,255,0.15)]')}>
      <header className="mb-4 flex items-center gap-3">
        <Avatar id={c.member} size={36} presence />
        <div className="flex-1">
          <div className="text-[15px] font-semibold"><MemberName id={c.member}>{m?.name ?? 'Former member'}</MemberName></div>
          <div className="text-[12px] text-label3">{c.when}</div>
        </div>
      </header>
      <UpdateLines c={c} />
    </article>
  )
}

export function MissingUpdate({ member, mine, onPost, compact = false }: { member: string; mine: boolean; onPost: () => void; compact?: boolean }) {
  const m = memberById(member)
  return (
    <div className={cx('flex items-center gap-3 rounded-[20px] border border-dashed border-white/10', compact ? 'p-3' : 'p-5')}>
      <span className="opacity-40"><Avatar id={member} size={compact ? 28 : 36} /></span>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium text-label2"><MemberName id={member}>{m?.first ?? 'Former member'}</MemberName>{mine && ' (you)'}</div>
        <div className="text-[13px] text-label3">No update yet</div>
      </div>
      {mine && <Button size="sm" variant="primary" onClick={onPost}>Post your update</Button>}
    </div>
  )
}

export const UPDATES_HELP = "A 30-second daily status so the team knows what's happening."

export default function Checkins() {
  const s = useStore()
  const { highlightCheckin, setHighlightCheckin } = s
  useEffect(() => {
    if (!highlightCheckin) return
    const t = setTimeout(() => setHighlightCheckin(null), 2600)
    return () => clearTimeout(t)
  }, [highlightCheckin, setHighlightCheckin])
  const today = s.checkins.filter((c) => c.day === 'Today')
  const yesterday = s.checkins.filter((c) => c.day === 'Yesterday')
  const missing = s.team.filter((m) => !today.some((c) => c.member === m.id))
  const post = () => s.setCheckinOpen(true)

  return (
    <>
      <PageHeader title="Daily updates" sub={UPDATES_HELP}
        actions={<Button variant="primary" onClick={post}><Plus className="h-4 w-4" /> Post your update</Button>} />

      <h2 className="mb-3 text-[13px] font-medium tracking-wide text-label2 uppercase">Today · {today.length} of {s.team.length} posted</h2>
      {today.length === 0 && missing.length === 0 ? (
        <div className="rounded-[20px] bg-card"><EmptyState icon={<MessageSquareText className="h-6 w-6" />} title="No updates yet" line="Each teammate posts what they finished, what they're on, and what's blocking them." action={<Button variant="primary" onClick={post}>Post your update</Button>} /></div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 md:gap-4">
          {today.map((c) => <UpdateCard key={c.id} c={c} highlight={highlightCheckin === c.member} />)}
          {missing.map((m) => <MissingUpdate key={m.id} member={m.id} mine={m.id === ME} onPost={post} />)}
        </div>
      )}
      {yesterday.length > 0 && (
        <>
          <h2 className="mt-10 mb-3 text-[13px] font-medium tracking-wide text-label2 uppercase">Yesterday</h2>
          <div className="grid gap-3 opacity-80 md:grid-cols-2 md:gap-4">{yesterday.map((c) => <UpdateCard key={c.id} c={c} />)}</div>
        </>
      )}
    </>
  )
}
