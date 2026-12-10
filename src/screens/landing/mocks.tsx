import { Bell, Command, Plus, Search } from 'lucide-react'
import { TASKS, type Status, type Task } from '../../data'
import { NAV } from '../../navigation'
import { Avatar, DueChip, LogoMark, Mono, STATUS_COLOR, StatusPill, TypeTag, cx } from '../../ui'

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
