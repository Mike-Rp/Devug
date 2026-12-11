import { useCallback, useEffect, useRef, useState } from 'react'
import { LogOut, Settings, UserRound } from 'lucide-react'
import { ME } from '../data'
import { useIsMobile, useStore } from '../store'
import { AnchoredMenu, Avatar, MenuItem, Modal, cx, useAnchor, useOutside } from '../ui'

export default function AccountMenu({ expanded = false, mobile = false, onNavigate }: { expanded?: boolean; mobile?: boolean; onNavigate?: () => void }) {
  const s = useStore(), isMobile = useIsMobile(), me = s.members.find(item => item.id === ME)
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null)
  const anchored = useAnchor(open && !isMobile, trigger, 260, expanded ? 0 : 240)
  const close = useCallback(() => setOpen(false), [])
  useOutside(open && !isMobile, [trigger, menu], close)
  useEffect(() => { if (!open) return; const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { close(); trigger.current?.focus() } }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key) }, [open, close])
  if (!me) return null
  const pos = anchored && !expanded ? { ...anchored, left: (trigger.current?.getBoundingClientRect().right ?? 64) + 12, width: 240 } : anchored
  const choose = (section: 'Profile' | 'Account') => { close(); onNavigate?.(); s.openSettings(section) }
  const contents = <>
    <button onClick={event => { close(); s.showProfile(ME, trigger.current ?? event.currentTarget) }} className="mb-1 flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-white/6"><Avatar id={ME} size={40} interactive={false} /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{me.name}</span><span className="block truncate font-mono text-[10px] text-label2">@{me.handle} · {me.role}</span></span></button>
    <div className="mb-1 h-px bg-white/8" /><MenuItem onClick={() => choose('Profile')}><UserRound className="h-4 w-4 text-label2" /> Profile</MenuItem><MenuItem onClick={() => { close(); onNavigate?.(); s.openSettings() }}><Settings className="h-4 w-4 text-label2" /> Settings</MenuItem><MenuItem danger onClick={() => { close(); onNavigate?.(); void s.signOut() }}><LogOut className="h-4 w-4" /> Sign out</MenuItem>
  </>
  return <>
    <button ref={trigger} type="button" aria-label="Account menu" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(value => !value)} className={cx('press flex shrink-0 items-center rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-accent', expanded && !mobile ? 'w-full gap-3 bg-white/[.04] p-2 text-left hover:bg-white/[.08]' : 'h-10 w-10 justify-center hover:bg-white/6')}>
      <Avatar id={ME} size={32} interactive={false} />{expanded && !mobile && <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{me.name}</span><span className="block text-xs text-label3">{me.role}</span></span>}
    </button>
    {isMobile ? <Modal open={open} onClose={close} title="Account">{contents}</Modal> : <AnchoredMenu open={open} pos={pos} menuRef={menu} role="menu" className="!rounded-[12px]">{contents}</AnchoredMenu>}
  </>
}
