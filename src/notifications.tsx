import CopyLinkButton from './components/CopyLinkButton'
import { notificationLink } from './lib/app-url'
import { newestNotifications, notificationTime, ownsNotification, setNotificationRead } from './lib/notifications'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, BellOff, Check, CheckCheck, Circle, KeyRound, MoreHorizontal } from 'lucide-react'
import { ME, type Notification } from './data'
import { useStore } from './store'
import { PageHeader } from './shell'
import { AnchoredMenu, Avatar, Segmented, cx, useAnchor, useOutside } from './ui'

type Filter = 'All' | 'Mentions' | 'Unread'

export function useNotifications() {
  const s = useStore()
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 10000); return () => window.clearInterval(timer) }, [])
  const preferences = s.members.find(member => member.id === ME)?.notificationPreferences
  const visible = newestNotifications(s.notifications.filter(n => ownsNotification(n, ME, s.isOwner) && (!n.task || !s.mutedTasks.includes(n.task)) && (n.kind === 'project_deleted' || (n.kind === 'mention' ? preferences?.mentions !== false : preferences?.activity !== false))))
  const unread = visible.filter((n) => n.unread).length
  const setRead = (id: string, unread = false) => s.setNotifications(ns => setNotificationRead(ns, ME, s.isOwner, id, unread))
  const markAll = () => s.setNotifications(ns => setNotificationRead(ns, ME, s.isOwner, null))
  const mute = (n: Notification) => { if (n.task) { s.setMutedTasks((m) => [...m, n.task!]); s.toast(`Muted ${n.task}`, 'info') } }

  const open = (n: Notification) => {
    setRead(n.id)
    const t = n.target
    if (t.type === 'task') {
      const task = s.tasks.find((x) => x.id === t.id)
      if (task && !['board', 'bugs', 'home'].includes(s.route)) s.go(task.type === 'Bug' ? 'bugs' : 'board')
      s.setTaskFocus({ id: t.id, key: t.focus === 'comment' ? `comment-${t.commentId}` : 'prs' })
      s.openTask(t.id)
    } else if (t.type === 'checkin') {
      s.setHighlightCheckin(t.member)
      s.go('checkins')
    } else if (t.type === 'prompt') {
      s.go('vault')
      s.openPrompt(t.id)
    } else s.go(t.route)
  }
  return { visible, unread, setRead, markAll, mute, open, now }
}

const filterList = (list: Notification[], f: Filter) =>
  f === 'Mentions' ? list.filter((n) => n.kind === 'mention') : f === 'Unread' ? list.filter((n) => n.unread) : list

/* ---------------- Row ---------------- */

function RowMenu({ n, api }: { n: Notification; api: ReturnType<typeof useNotifications> }) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const pos = useAnchor(open, btn, 100, 200)
  const close = useCallback(() => setOpen(false), [])
  useOutside(open, [btn, menu], close)
  const item = 'flex h-9 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-left text-[14px] text-label hover:bg-white/8 disabled:text-label3 disabled:hover:bg-transparent'
  return (
    <>
      <button ref={btn} aria-label="Notification options" aria-haspopup="menu" aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o) }}
        className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-label2 transition-opacity hover:bg-white/10 hover:text-label',
          open ? 'opacity-100' : 'opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100')}>
        <MoreHorizontal className="h-4 w-4" />
      </button>
      <AnchoredMenu open={open} pos={pos} menuRef={menu} role="menu" className="!w-[200px]">
        <div data-keep-open onClick={(e) => e.stopPropagation()}>
          <CopyLinkButton url={notificationLink(n)} className="w-full !justify-start !rounded-[8px]" />
          <button className={item} onClick={() => { api.setRead(n.id, !n.unread); setOpen(false) }}>
            {n.unread ? <Check className="h-4 w-4 text-label2" /> : <Circle className="h-4 w-4 text-label2" />}
            {n.unread ? 'Mark as read' : 'Mark as unread'}
          </button>
          <button className={item} disabled={!n.task} onClick={() => { api.mute(n); setOpen(false) }}>
            <BellOff className="h-4 w-4 text-label2" /> {n.task ? `Mute ${n.task}` : 'Mute this task'}
          </button>
        </div>
      </AnchoredMenu>
    </>
  )
}

export function NotificationRow({ n, api, onOpen }: { n: Notification; api: ReturnType<typeof useNotifications>; onOpen?: () => void }) {
  const time = notificationTime(n, api.now)
  return (
    <div role="button" tabIndex={0} onClick={() => { onOpen?.(); api.open(n) }} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen?.(); api.open(n) } }}
      className="group relative flex cursor-pointer items-start gap-3 rounded-[10px] py-2.5 pr-1.5 pl-5 outline-none transition-colors hover:bg-white/6 focus-visible:bg-white/6">
      {n.unread && <span className="absolute top-[22px] left-1.5 h-2 w-2 rounded-full bg-accent" aria-label="Unread" />}
      {n.who === 'system'
        ? <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-elev text-label2"><KeyRound className="h-4 w-4" /></span>
        : <Avatar id={n.who} size={32} />}
      <div className="min-w-0 flex-1">
        <p className={cx('text-[14px] leading-snug', n.unread ? 'text-label' : 'text-label2')}>
          <span className="font-semibold">{n.lead}</span> {n.text}
        </p>
        {n.quote && <p className="mt-1 truncate rounded-[6px] bg-white/[0.05] px-2 py-1 text-[13px] text-label2">“{n.quote}”</p>}
        <p className="mt-0.5 text-[12px] text-label3"><time dateTime={n.created_at} title={time.exact}>{time.label}</time>{n.task && <> · <span className="font-mono">{n.task}</span></>}</p>
      </div>
      <RowMenu n={n} api={api} />
    </div>
  )
}

function Empty() {
  return (
    <div className="flex flex-col items-center py-12 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.06] text-label2"><Bell className="h-5 w-5" /></span>
      <p className="text-[14px] text-label2">You're all caught up</p>
    </div>
  )
}

/* ---------------- Bell + panel ---------------- */

export function NotificationsBell() {
  const s = useStore()
  const api = useNotifications()
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<Filter>('All')
  const bell = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)

  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const r = bell.current!.getBoundingClientRect()
      setPos({ top: r.bottom + 8, right: Math.max(8, document.documentElement.clientWidth - r.right) })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open])

  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      const t = e.target as Element
      if (bell.current?.contains(t) || panel.current?.contains(t) || t.closest?.('[data-keep-open]')) return
      setOpen(false)
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); bell.current?.focus() } }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key) }
  }, [open])

  const list = filterList(api.visible, filter)

  return (
    <>
      <button ref={bell} aria-label={`Notifications${api.unread ? `, ${api.unread} unread` : ''}`} aria-expanded={open} aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
        className={cx('press relative inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/8 hover:text-label md:h-9 md:w-9', open ? 'bg-white/8 text-label' : 'text-label2')}>
        <Bell className="h-[18px] w-[18px]" />
        <AnimatePresence>
          {api.unread > 0 && (
            <motion.span key="b" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', bounce: 0.3, duration: 0.3 }}
              className="absolute top-1 right-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-danger px-1 text-[10.5px] font-semibold text-white tabular-nums ring-2 ring-[#1c1c1e] md:top-0 md:-right-0.5">
              {api.unread}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              ref={panel}
              role="dialog"
              aria-label="Notifications"
              className="fixed z-[110] flex max-h-[min(560px,calc(100dvh-80px))] w-[min(360px,calc(100vw-16px))] flex-col rounded-[14px]"
              style={{
                top: pos.top, right: pos.right, transformOrigin: 'top right',
                background: 'rgba(28,28,30,0.94)', backdropFilter: 'blur(40px) saturate(180%)', WebkitBackdropFilter: 'blur(40px) saturate(180%)',
                border: '1px solid rgba(255,255,255,0.08)', boxShadow: '0 16px 40px rgba(0,0,0,0.6)',
              }}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.1 } }}
              transition={{ type: 'spring', bounce: 0, duration: 0.15 }}
            >
              <div className="px-4 pt-3.5 pb-3">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold">Notifications</h2>
                  <button onClick={api.markAll} disabled={!api.unread} className="inline-flex h-8 items-center gap-1 text-[13px] font-medium text-accent disabled:text-label3">
                    <CheckCheck className="h-3.5 w-3.5" /> Mark all as read
                  </button>
                </div>
                <Segmented id="notif-panel" options={['All', 'Mentions', 'Unread'] as const} value={filter} onChange={setFilter} className="w-full"
                  counts={{ Unread: api.unread || undefined }} />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-1.5">
                {list.length ? list.map((n) => <NotificationRow key={n.id} n={n} api={api} onOpen={() => setOpen(false)} />) : <Empty />}
              </div>
              <div className="border-t border-white/8 px-2 py-1.5">
                <button onClick={() => { setOpen(false); s.go('notifications') }} className="flex h-10 w-full items-center justify-center rounded-[10px] text-[14px] font-medium text-accent hover:bg-white/6">
                  View all notifications
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}

/* ---------------- Full page ---------------- */

export function NotificationsPage() {
  const api = useNotifications()
  const [filter, setFilter] = useState<Filter>('All')
  const list = filterList(api.visible, filter)
  const groups = (['Today', 'Yesterday', 'Earlier'] as const).map((g) => [g, list.filter((n) => notificationTime(n, api.now).group === g)] as const).filter(([, ns]) => ns.length)
  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader title="Notifications" sub={api.unread ? `${api.unread} unread` : 'Nothing new'}
        actions={<button onClick={api.markAll} disabled={!api.unread} className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium text-accent hover:bg-accent/10 disabled:text-label3 disabled:hover:bg-transparent md:h-9"><CheckCheck className="h-4 w-4" /> Mark all as read</button>} />
      <Segmented id="notif-page" options={['All', 'Mentions', 'Unread'] as const} value={filter} onChange={setFilter} counts={{ Unread: api.unread || undefined }} className="mb-6 w-full sm:w-auto" />
      {groups.length === 0 ? <div className="rounded-[20px] bg-card"><Empty /></div> : (
        <div className="space-y-8">
          {groups.map(([g, ns]) => (
            <section key={g}>
              <h2 className="mb-2 px-1 text-[13px] font-medium tracking-wide text-label2 uppercase">{g}</h2>
              <div className="rounded-[16px] bg-card p-1.5">{ns.map((n) => <NotificationRow key={n.id} n={n} api={api} />)}</div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
