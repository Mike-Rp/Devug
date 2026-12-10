import { Bell, Bug, CalendarClock, CircleAlert, Command, MessageSquareText, Plus, Search } from 'lucide-react'
import { CHECKINS, COMMITS, MEMBERS, NOW_WORKING, TASKS, type Status, type Task } from '../../data'
import { NAV } from '../../sidebar'
import { Avatar, CommitTag, DueChip, LogoMark, Mono, STATUS_COLOR, StatusPill, TypeTag, cx } from '../../ui'

function Chrome({ active, title, children }: { active: string; title: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full bg-black text-label" style={{ fontFamily: 'var(--font-sans)' }}>
      <aside className="flex w-[60px] shrink-0 flex-col items-center gap-1.5 border-r border-white/[0.07] bg-[#121214] py-3">
        <span className="mb-3"><LogoMark size={30} blink={false} /></span>
        {NAV.slice(0, 6).map((n) => (
          <span key={n.route} className={cx('flex h-10 w-10 items-center justify-center rounded-[10px]', n.route === active ? 'bg-accent/15 text-accent' : 'text-label2')}>
            <n.icon className="h-[19px] w-[19px]" />
          </span>
        ))}
        <span className="mt-auto"><Avatar id="mike" size={30} /></span>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center gap-3 border-b border-white/[0.07] bg-[#121214] px-5">
          <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-elev font-mono text-[11px] text-label2">D</span>
          <span className="text-[13px] font-medium">Devug Web</span>
          <span className="text-label3">/</span><span className="text-[13px] font-semibold">{title}</span>
          <span className="flex-1" />
          <span className="flex h-8 w-52 items-center gap-2 rounded-[9px] bg-white/[0.07] px-3 text-[12px] text-label3"><Search className="h-3.5 w-3.5" />Search… <span className="ml-auto inline-flex items-center gap-0.5"><Command className="h-3 w-3" />K</span></span>
          <span className="flex h-8 items-center gap-1.5 rounded-full bg-white/[0.07] px-3 text-[12px]"><Plus className="h-3.5 w-3.5" />Post update</span>
          <span className="relative text-label2"><Bell className="h-4 w-4" /><span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-semibold text-white">3</span></span>
          <Avatar id="mike" size={26} />
        </div>
        <div className="min-h-0 flex-1 overflow-hidden px-6 pt-5">{children}</div>
      </div>
    </div>
  )
}

const card = 'rounded-[16px] bg-[#1c1c1e] p-4'

export function MockHome() {
  const web = TASKS.filter((t) => t.project === 'web')
  const done = web.filter((t) => t.status === 'Done').length
  const today = CHECKINS.filter((c) => c.day === 'Today')
  return (
    <Chrome active="home" title="Home">
      <div className="mb-4 flex items-end justify-between">
        <div><div className="font-display text-[28px] font-bold tracking-[-0.4px]">Home</div><div className="text-[13px] text-label2">Good morning, Mike · Tuesday, Dec 9</div></div>
        <span className="rounded-full bg-accent px-3.5 py-1.5 text-[12px] font-medium">+ New task</span>
      </div>
      <div className="grid grid-cols-4 gap-3">
        <div className={cx(card, 'col-span-2')}>
          <div className="text-[13px] font-semibold">Progress <span className="font-normal text-label2">· Devug Web</span></div>
          <div className="mt-3 font-display text-[30px] leading-none font-semibold tracking-[-0.6px]">{done} <span className="text-label2">of {web.length} tasks done</span></div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/8"><div className="h-full rounded-full bg-done" style={{ width: `${(done / web.length) * 100}%` }} /></div>
          <div className="mt-2 text-[12px] text-label2"><span className="text-done">2 finished this week</span> · {web.length - done} still open</div>
          <div className="mt-3 flex gap-1.5 text-[11px] font-medium">
            <span className="flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-1"><CalendarClock className="h-3 w-3" />2 due today</span>
            <span className="flex items-center gap-1 rounded-full bg-danger/12 px-2.5 py-1 text-danger"><CircleAlert className="h-3 w-3" />1 overdue</span>
            <span className="flex items-center gap-1 rounded-full bg-bug/12 px-2.5 py-1 text-bug"><Bug className="h-3 w-3" />2 open bugs</span>
          </div>
        </div>
        <div className={card}>
          <div className="flex items-center gap-1.5 text-[13px] font-semibold"><Bug className="h-3.5 w-3.5 text-bug" />Open bugs</div>
          <div className="mt-3 font-display text-[40px] leading-none font-semibold text-bug">2</div>
          <div className="mt-1 text-[12px] text-label2">1 critical · 1 high</div>
          <div className="mt-3 space-y-1.5 text-[12px]"><div className="truncate"><Mono className="text-label3">DVG-19</Mono> Invite code accepts…</div><div className="truncate"><Mono className="text-label3">DVG-15</Mono> Kanban drag dupl…</div></div>
        </div>
        <div className={card}>
          <div className="text-[13px] font-semibold">Your tasks</div>
          <div className="mt-3 space-y-2.5 text-[12px]">
            <div><Mono className="text-label3">DVG-17</Mono> GitHub webhook → changelog<div className="mt-0.5"><DueChip due="Dec 14" /></div></div>
          </div>
        </div>
        <div className={cx(card, 'col-span-2')}>
          <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><span className="h-1.5 w-1.5 rounded-full bg-done" />Now working on</div>
          {MEMBERS.map((m) => {
            const t = TASKS.find((x) => x.id === NOW_WORKING[m.id])
            return (
              <div key={m.id} className="flex h-9 items-center gap-2.5 text-[12px]">
                <Avatar id={m.id} size={22} presence /><span className="w-12 font-medium">{m.first}</span>
                {t ? <><Mono className="text-label3">{t.id}</Mono><span className="min-w-0 flex-1 truncate text-label2">{t.title}</span><StatusPill s={t.status} /></> : <span className="text-label3">Offline</span>}
              </div>
            )
          })}
        </div>
        <div className={cx(card, 'col-span-2')}>
          <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><MessageSquareText className="h-3.5 w-3.5 text-label2" />Daily updates · 3 of 5 posted today</div>
          <div className="space-y-2">
            {today.map((c) => (
              <div key={c.id} className="rounded-[10px] bg-white/[0.04] p-2.5 text-[11.5px] leading-relaxed">
                <div className="mb-1 flex items-center gap-1.5 font-medium"><Avatar id={c.member} size={16} />{MEMBERS.find((m) => m.id === c.member)?.first}</div>
                <div><span className="text-label2">Finished:</span> {c.done} · <span className="text-label2">Working on:</span> {c.doing}{c.blocked && <span className="text-bug"> · Blocked: {c.blocked}</span>}</div>
              </div>
            ))}
          </div>
        </div>
        <div className={cx(card, 'col-span-4')}>
          <div className="mb-1.5 text-[13px] font-semibold">Recent commits</div>
          <div className="grid grid-cols-3 gap-3">
            {COMMITS.slice(0, 3).map((c) => (
              <div key={c.hash} className="flex items-center gap-2 text-[11.5px]"><Avatar id={c.author} size={18} /><CommitTag msg={c.msg} /><span className="min-w-0 flex-1 truncate font-mono text-label2">{c.msg.split(': ')[1]}</span><Mono className="text-accent">{c.hash}</Mono></div>
            ))}
          </div>
        </div>
      </div>
    </Chrome>
  )
}

function MiniCard({ t, lifted = false }: { t: Task; lifted?: boolean }) {
  const done = t.status === 'Done'
  return (
    <div className={cx('rounded-[12px] bg-[#1c1c1e] p-3', done && 'opacity-60', lifted && 'bg-[#2c2c2e] shadow-[0_24px_40px_-12px_rgba(0,0,0,0.8)]')} style={lifted ? { transform: 'rotate(2deg) translate(12px,-6px)' } : undefined}>
      <div className="flex items-center gap-1.5"><Mono className="text-[11px] text-label3">{t.id}</Mono><TypeTag type={t.type} /></div>
      <div className="mt-2 flex items-start gap-2">
        <span className={cx('mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full', done ? 'bg-done' : 'border-[1.5px] border-label3')}>{done && <svg viewBox="0 0 12 12" className="h-2.5 w-2.5"><path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="#000" strokeWidth="2" /></svg>}</span>
        <span className={cx('text-[13px] leading-snug font-medium', done && 'text-label2 line-through')}>{t.title}</span>
      </div>
      <div className="mt-2.5 flex items-center gap-2"><Avatar id={t.assignee} size={18} /><DueChip due={t.due} done={done} /></div>
    </div>
  )
}

export function MockBoard() {
  const web = TASKS.filter((t) => t.project === 'web')
  const cols: Status[] = ['To Do', 'In Progress', 'Review', 'Done']
  return (
    <Chrome active="board" title="Board">
      <div className="mb-3 flex items-center gap-3">
        <div className="font-display text-[28px] font-bold tracking-[-0.4px]">Board</div>
        <span className="flex-1" />
        <span className="flex rounded-[9px] bg-white/[0.07] p-[3px] text-[12px]">
          {['All 11', 'Today 3', 'Overdue 1', 'My tasks 1'].map((x, i) => <span key={x} className={cx('rounded-[7px] px-3 py-1', i === 0 ? 'bg-[#636366]/60' : 'text-label2')}>{x}</span>)}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-3">
        {cols.map((c) => {
          const list = web.filter((t) => t.status === c).slice(0, 4)
          return (
            <div key={c} className={cx('rounded-[16px] p-2', c === 'Review' ? 'bg-accent/[0.06] ring-1 ring-accent/40' : 'bg-white/[0.025]')}>
              <div className="flex h-8 items-center gap-2 px-1.5 text-[13px] font-semibold"><span className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_COLOR[c] }} />{c}<Mono className="rounded-full bg-white/8 px-1.5 text-[11px] text-label2">{list.length}</Mono></div>
              <div className="space-y-2">{list.map((t) => <MiniCard key={t.id} t={t} lifted={t.id === 'DVG-17'} />)}</div>
            </div>
          )
        })}
      </div>
    </Chrome>
  )
}
