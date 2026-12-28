import { useAvatarUrl } from './lib/avatars'
import { AnimatePresence, motion, useReducedMotion, type Transition } from 'motion/react'
import { createPortal } from 'react-dom'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes } from 'react'
import { AlertTriangle, Bug, Calendar as CalendarIcon, Check, ChevronDown, ChevronLeft, ChevronRight, GitPullRequest, Info, Shuffle, Sparkles, TrendingUp, X } from 'lucide-react'
import { memberById, type Priority, type Severity, type Status, type Task, type TaskType } from './data'
import { completionActor } from './lib/task-completion'
import { useIsMobile, useOptionalStore, useStore } from './store'

export const SPRING: Transition = { type: 'spring', bounce: 0.2, duration: 0.35 }
export const SMOOTH: Transition = { type: 'spring', bounce: 0, duration: 0.35 }

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/* ---------- Brand ---------- */

export function Glyph({ className = '', stroke = 2.8 }: { className?: string; stroke?: number }) {
  return (
    <svg viewBox="0 0 14 20" className={className} fill="none" aria-hidden>
      <path d="M2.2 1.4V9.2L7 18.6L11.8 6.2" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function LogoMark({ size = 32, blink = true }: { size?: number; blink?: boolean }) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center text-white"
      style={{
        width: size, height: size, borderRadius: size * 0.28,
        background: 'linear-gradient(160deg, #2E95FF 0%, #0A6CE0 100%)',
        boxShadow: 'inset 0 0.5px 0 rgba(255,255,255,0.35), 0 4px 14px -4px rgba(10,132,255,0.6)',
      }}
      aria-label="Devug"
    >
      <Glyph className="h-[56%]" stroke={3} />
      <span
        className={cx('absolute rounded-[1px] bg-white/85', blink && 'animate-blink')}
        style={{ width: 2, height: size * 0.3, left: size * 0.7, top: size * 0.44 }}
      />
    </span>
  )
}

export function Wordmark({ className = 'text-[19px]' }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-baseline font-semibold tracking-[-0.02em] text-label', className)} aria-label="Devug">
      De
      <Glyph className="mx-[0.04em] inline-block h-[0.76em] w-auto translate-y-[0.02em]" stroke={2.9} />
      ug
    </span>
  )
}

/* ---------- People ---------- */

export function Avatar({ id, size = 28, ring = false, presence = false, interactive = true, showTooltip = true }: { id?: string; size?: number; ring?: boolean; presence?: boolean; interactive?: boolean; showTooltip?: boolean }) {
  const store = useOptionalStore()
  const m = store?.members.find(member => member.id === id) ?? memberById(id)
  const photo = useAvatarUrl(id, m?.avatarVersion)
  const [failed, setFailed] = useState('')
  const clickable = Boolean(interactive && store && !store.preview && m)
  const initials = m ? m.name.split(' ').map((p) => p[0]).join('').slice(0, 2) : '?'
  return (
    <span className={cx('relative inline-flex shrink-0 rounded-full', clickable && 'cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-accent')} title={showTooltip?m?.name:undefined}
      data-member-profile={clickable ? id : undefined} role={clickable ? 'button' : undefined} tabIndex={clickable ? 0 : undefined} aria-label={clickable ? 'View profile: ' + m?.name : m?.name}
      onClick={clickable ? event => { event.stopPropagation(); store?.showProfile(id!, event.currentTarget) } : undefined}
      onKeyDown={clickable ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); store?.showProfile(id!, event.currentTarget) } } : undefined}>
      <span
        className={cx('inline-flex items-center justify-center rounded-full font-semibold text-white', ring && 'ring-2 ring-bg')}
        style={{ width: size, height: size, fontSize: size * 0.38, background: m ? `linear-gradient(150deg, ${m.color}, ${m.color}AA)` : '#3a3a3c' }}
      >
        {photo && failed !== photo ? <img src={photo} width={size} height={size} decoding="async" alt="" className="h-full w-full rounded-full object-cover" onError={() => setFailed(photo)} /> : initials}
      </span>
      {presence && m && (
        <span className={cx('absolute -right-0.5 -bottom-0.5 rounded-full ring-2 ring-card', m.online ? 'bg-done' : 'bg-fill')} style={{ width: size * 0.32, height: size * 0.32 }} />
      )}
    </span>
  )
}

export function MemberName({ id, children, className = '' }: { id?: string; children?: ReactNode; className?: string }) {
  const store = useOptionalStore()
  const member = store?.members.find(item => item.id === id) ?? memberById(id)
  return <span data-member-profile={id} role="button" tabIndex={0} className={cx('cursor-pointer rounded outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-accent', className)}
    onClick={event => { event.stopPropagation(); if (id) store?.showProfile(id, event.currentTarget) }}
    onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); if (id) store?.showProfile(id, event.currentTarget) } }}>{children ?? member?.name}</span>
}

/* ---------- Tags ---------- */

const TYPE_STYLE: Record<TaskType, string> = {
  Feature: 'text-feat bg-feat/15',
  Bug: 'text-bug bg-bug/15',
  Change: 'text-accent bg-accent/15',
  Improvement: 'text-done bg-done/12',
}

export function TypeTag({ type }: { type: TaskType }) {
  return <span className={cx('inline-flex h-[22px] items-center rounded-md px-2 text-[12px] font-medium', TYPE_STYLE[type])}>{type}</span>
}

export function SeverityBadge({ s, size = 'sm' }: { s: Severity; size?: 'sm' | 'md' }) {
  const c = SEVERITY_COLOR[s]
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full font-medium', size === 'md' ? 'h-6 px-2.5 text-[13px]' : 'h-[22px] px-2 text-[12px]')}
      style={{ color: s === 'Low' ? 'rgba(235,235,245,0.7)' : c, background: s === 'Low' ? 'rgba(255,255,255,0.08)' : `${c}26` }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
      {s}
    </span>
  )
}

export const STATUS_COLOR: Record<Status, string> = { 'To Do': '#8E8E93', 'In Progress': '#0A84FF', Review: '#BF5AF2', Done: '#30D158' }

export function StatusPill({ s }: { s: Status }) {
  return (
    <span className="inline-flex h-[22px] items-center gap-1.5 rounded-md bg-white/6 px-2 text-[12px] font-medium text-label2">
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />
      {s}
    </span>
  )
}

export function Mono({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={cx('font-mono text-[12px] tracking-tight', className)}>{children}</span>
}

export function CommitTag({ msg }: { msg: string }) {
  const kind = msg.split(':')[0]
  const style = kind === 'feat' ? 'text-feat bg-feat/12' : kind === 'fix' ? 'text-bug bg-bug/12' : 'text-label2 bg-white/8'
  return <span className={cx('inline-flex h-5 items-center rounded px-1.5 font-mono text-[11px]', style)}>{kind}</span>
}

export function PrIcon({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-label2" title={`PR #${n}`}>
      <GitPullRequest className="h-3.5 w-3.5" />
      <Mono className="text-[11px]">#{n}</Mono>
    </span>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[4px] border border-white/15 bg-white/[0.03] px-1 font-mono text-[11px] text-label2">{children}</kbd>
}

/** Windows labels everywhere; shortcut handlers still accept either modifier. */
export function Shortcut({ keys, className = '' }: { keys: string[]; className?: string }) {
  return <span aria-label={keys.join(keys[0] === 'G' ? ' then ' : ' plus ')} className={cx('inline-flex shrink-0 items-center gap-1 whitespace-nowrap', className)}>{keys.map(key => <Kbd key={key}>{key}</Kbd>)}</span>
}

/* ---------- Controls ---------- */

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'plain'
export function Button({
  variant = 'secondary', size = 'md', className = '', children, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg' }) {
  const v = {
    primary: 'bg-accent text-white hover:bg-[#2b95ff] glow disabled:bg-elev disabled:text-label3 disabled:shadow-none',
    secondary: 'bg-elev text-label hover:bg-fill disabled:text-label3',
    ghost: 'text-label2 hover:bg-white/6 hover:text-label',
    danger: 'bg-danger/15 text-danger hover:bg-danger/25',
    plain: 'text-accent hover:text-[#4aa3ff]',
  }[variant]
  const s = { sm: 'h-9 md:h-8 px-3 text-[13px] gap-1.5', md: 'h-11 md:h-9 px-4 text-[14px] gap-2', lg: 'h-12 px-6 text-[15px] gap-2' }[size]
  return (
    <button className={cx('press inline-flex shrink-0 items-center justify-center rounded-full font-medium whitespace-nowrap', v, s, className)} {...rest}>
      {children}
    </button>
  )
}

export function IconButton({ label, className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx('press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-label2 hover:bg-white/8 hover:text-label md:h-9 md:w-9', className)}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Segmented<T extends string>({ options, value, onChange, id, className = '', counts }: {
  options: readonly T[]; value: T; onChange: (v: T) => void; id: string; className?: string; counts?: Partial<Record<T, number>>
}) {
  return (
    <div className={cx('inline-flex rounded-[10px] bg-white/[0.07] p-[3px]', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o}
          role="tab"
          aria-selected={value === o}
          onClick={() => onChange(o)}
          className={cx('relative h-10 flex-1 rounded-[8px] px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors md:h-8', value === o ? 'text-label' : 'text-label2 hover:text-label')}
        >
          {value === o && <motion.span layoutId={`seg-${id}`} transition={SMOOTH} className="absolute inset-0 rounded-[8px] bg-[#636366]/60 shadow-[0_2px_6px_rgba(0,0,0,0.3)]" />}
          <span className="relative">
            {o}
            {counts?.[o] !== undefined && <span className="ml-1.5 text-label3">{counts[o]}</span>}
          </span>
        </button>
      ))}
    </div>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); onChange(!on) }}
      className={cx('relative inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200', on ? 'bg-done' : 'bg-fill')}
    >
      <motion.span
        layout
        transition={SPRING}
        className="h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.25)]"
        style={{ marginLeft: on ? 20 : 0 }}
      />
    </button>
  )
}

export function Card({ className = '', children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cx('rounded-[16px] bg-card', onClick && 'press cursor-pointer hover:bg-[#232325]', className)}>
      {children}
    </div>
  )
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-label2">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[12px] text-label3">{hint}</span>}
    </label>
  )
}

const inputCls = 'w-full rounded-[10px] bg-elev px-3.5 text-[16px] md:text-[15px] text-label placeholder:text-label3 outline-none transition-shadow duration-150 focus-ring disabled:opacity-50'
export function Input({ className = '', ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(inputCls, 'h-11', className)} {...p} />
}
export function Textarea({ className = '', ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & {ref?: Ref<HTMLTextAreaElement>}) {
  return <textarea className={cx(inputCls, 'min-h-[84px] resize-none py-2.5', className)} {...p} />
}

/* ---------- Anchored menus (portal, flip, follow scroll) ---------- */

type Anchor = { left: number; width: number; top?: number; bottom?: number; up: boolean; maxH: number }

export function useAnchor(open: boolean, ref: React.RefObject<HTMLElement | null>, estHeight: number, minWidth = 0, align: 'start' | 'end' = 'start') {
  const [pos, setPos] = useState<Anchor | null>(null)
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const el = ref.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight, vw = window.innerWidth
      const below = vh - r.bottom - 12, above = r.top - 12
      const up = below < Math.min(estHeight, 240) && above > below
      const maxH = Math.max(140, Math.min(estHeight, up ? above : below) - 6)
      const width = Math.max(r.width, minWidth)
      const left = Math.max(8, Math.min(align === 'end' ? r.right - width : r.left, vw - width - 8))
      setPos(up ? { left, width, bottom: vh - r.top + 6, up, maxH } : { left, width, top: r.bottom + 6, up, maxH })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [open, ref, estHeight, minWidth, align])
  return pos
}

export function useOutside(open: boolean, refs: React.RefObject<HTMLElement | null>[], onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const on = (e: PointerEvent) => { if (!refs.some((r) => r.current?.contains(e.target as Node))) onClose() }
    window.addEventListener('pointerdown', on, true)
    return () => window.removeEventListener('pointerdown', on, true)
  }, [open, onClose])
}

export function AnchoredMenu({ open, pos, children, menuRef, className = '', role = 'listbox', id, label }: {
  open: boolean; pos: Anchor | null; children: ReactNode; menuRef: React.RefObject<HTMLDivElement | null>; className?: string; role?: string; id?: string; label?: string
}) {
  return createPortal(
    <AnimatePresence>
      {open && pos && (
        <motion.div
          ref={menuRef}
          id={id}
          role={role}
          aria-label={label}
          data-anchored-menu
          className={cx('menu-material thin-scroll fixed z-[120] overflow-y-auto', className)}
          style={{ left: pos.left, top: pos.top, bottom: pos.bottom, minWidth: pos.width, maxHeight: pos.maxH, transformOrigin: pos.up ? 'bottom left' : 'top left' }}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
          transition={{ duration: 0.15, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/* ---------- Select ---------- */

export interface SelectProps<T extends string> {
  value: T
  onChange: (v: T) => void
  options: readonly T[]
  className?: string
  /** Text label for an option (defaults to the value). */
  render?: (o: T) => string
  /** Leading visual for an option (icon, dot, avatar). */
  icon?: (o: T) => ReactNode
  size?: 'md' | 'sm'
  label?: string
  disabled?: boolean
  /** "ghost" = quiet inspector value: no fill until hover, chevron fades in. */
  variant?: 'field' | 'ghost'
  /** Custom content for the trigger (e.g. a pill); replaces icon + label. */
  valueRender?: (o: T) => ReactNode
  /** Secondary text shown after the option label (e.g. @username). */
  detail?: (o: T) => ReactNode
}

export function Select<T extends string>({ value, onChange, options, className = '', render = (o) => o, icon, size = 'md', label, disabled, variant = 'field', valueRender, detail }: SelectProps<T>) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActive] = useState(0)
  const active = Math.max(0, Math.min(activeIndex, options.length - 1))
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const listId = useId()
  const pos = useAnchor(open, trigger, options.length * 36 + 12, 180)
  const close = useCallback(() => setOpen(false), [])
  useOutside(open, [trigger, menu], close)

  const show = () => { setActive(Math.max(0, options.indexOf(value))); setOpen(true) }
  const pick = (o: T) => { onChange(o); setOpen(false); trigger.current?.focus() }
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show() }
      return
    }
    if (e.key === 'Escape' || e.key === 'Tab') { e.stopPropagation(); if (e.key === 'Escape') e.preventDefault(); setOpen(false) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(options.length - 1) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (options[active] !== undefined) pick(options[active]) }
    else if (e.key.length === 1) {
      const i = options.findIndex((o) => render(o).toLowerCase().startsWith(e.key.toLowerCase()))
      if (i >= 0) setActive(i)
    }
  }
  useEffect(() => { if (open) menu.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }) }, [active, open])

  return (
    <>
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-label={label}
        data-open={open || undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
        className={cx(
          'group flex w-full min-w-0 items-center gap-2.5 text-left text-label outline-none transition-[background-color,box-shadow] duration-150 focus-ring disabled:opacity-50',
          variant === 'ghost'
            ? 'h-10 rounded-[8px] px-2 text-[14px] hover:bg-white/6 data-[open]:bg-white/6'
            : cx('rounded-[10px] bg-elev pr-2.5 pl-3 data-[open]:ring-open', size === 'md' ? 'h-11 text-[15px]' : 'h-9 text-[14px]'),
          className,
        )}
      >
        {valueRender ? <span className="flex min-w-0 flex-1 items-center">{valueRender(value)}</span> : <>
          {icon && <span className="flex w-5 shrink-0 items-center justify-center">{icon(value)}</span>}
          <span className="min-w-0 flex-1 truncate">{render(value)}</span>
        </>}
        <ChevronDown className={cx('h-4 w-4 shrink-0 text-label2 transition-[transform,opacity] duration-150', open && 'rotate-180',
          variant === 'ghost' && 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-data-[open]:opacity-100')} />
      </button>
      <AnchoredMenu open={open} pos={pos} menuRef={menu} id={listId}>
        {options.map((o, i) => {
          const sel = o === value
          return (
            <div
              key={o}
              id={`${listId}-${i}`}
              data-i={i}
              role="option"
              aria-selected={sel}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(o)}
              className={cx('flex h-9 cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 text-[14px] text-label select-none', i === active && 'bg-white/8')}
            >
              {icon && <span className="flex w-5 shrink-0 items-center justify-center">{icon(o)}</span>}
              <span className="min-w-0 flex-1 truncate">{render(o)}{detail && <span className="ml-2 text-[13px] text-label3">{detail(o)}</span>}</span>
              {sel && <Check className="h-4 w-4 shrink-0 text-accent" />}
            </div>
          )
        })}
      </AnchoredMenu>
    </>
  )
}

/* Option visuals */
export const TYPE_ICON: Record<TaskType, { icon: typeof Bug; color: string }> = {
  Feature: { icon: Sparkles, color: '#BF5AF2' },
  Bug: { icon: Bug, color: '#FF9F0A' },
  Change: { icon: Shuffle, color: '#0A84FF' },
  Improvement: { icon: TrendingUp, color: '#30D158' },
}
export const typeIcon = (t: TaskType) => {
  const { icon: I, color } = TYPE_ICON[t]
  return <I className="h-4 w-4" style={{ color }} />
}
export const PRIORITY_COLOR: Record<Priority, string> = { Urgent: '#FF453A', High: '#FF9F0A', Medium: '#FFD60A', Low: '#8E8E93' }
export const SEVERITY_COLOR: Record<Severity, string> = { Critical: '#FF453A', High: '#FF9F0A', Medium: '#FFD60A', Low: '#8E8E93' }
export const Dot = ({ color }: { color: string }) => <span className="h-2 w-2 rounded-full" style={{ background: color }} />
export const priorityIcon = (p: Priority) => <Dot color={PRIORITY_COLOR[p]} />
export const severityIcon = (s: Severity) => <Dot color={SEVERITY_COLOR[s]} />
export const statusIcon = (s: Status) => <Dot color={STATUS_COLOR[s]} />
export const memberIcon = (id: string) => <Avatar id={id} size={20} />
export const memberName = (id: string) => memberById(id)?.name ?? id

/* ---------- Checkbox ---------- */

export function Checkbox({ checked, onChange, label, className = '' }: { checked: boolean; onChange?: (v: boolean) => void; label?: ReactNode; className?: string }) {
  const box = (
    <span aria-hidden className={cx('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] transition-colors duration-150', checked ? 'bg-accent' : 'bg-fill')}>
      <motion.svg viewBox="0 0 12 12" className="h-3 w-3" initial={false} animate={{ opacity: checked ? 1 : 0, scale: checked ? 1 : 0.6 }} transition={{ duration: 0.12 }}>
        <path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </motion.svg>
    </span>
  )
  if (!onChange) return box
  return (
    <button type="button" role="checkbox" aria-checked={checked} onClick={() => onChange(!checked)} className={cx('press inline-flex min-h-11 items-center gap-2.5 rounded-[8px] text-[15px] outline-none focus-visible:ring-open md:min-h-9', className)}>
      {box}{label}
    </button>
  )
}

/* ---------- Date picker ---------- */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** Local calendar date for task scheduling and overdue calculations. */
export const TODAY = new Date()
TODAY.setHours(0, 0, 0, 0)
export function parseDue(s?: string) {
  if (typeof s !== 'string') return null
  const match = /^([A-Za-z]{3})\s+(\d{1,2})(?:,?\s+(\d{4}))?$/.exec(s.trim())
  if (!match) return null
  const month = MONTHS.indexOf(match[1])
  const day = Number(match[2])
  const year = match[3] ? Number(match[3]) : TODAY.getFullYear()
  const date = new Date(year, month, day)
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? date : null
}
export const formatDue = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getDate()} ${d.getFullYear()}`
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

export function DatePicker({ value, onChange, size = 'md', className = '', label = 'Due date', variant = 'field' }: { value?: string; onChange: (v: string) => void; size?: 'md' | 'sm'; className?: string; label?: string; variant?: 'field' | 'ghost' }) {
  const sel = parseDue(value)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(() => new Date((sel ?? TODAY).getFullYear(), (sel ?? TODAY).getMonth(), 1))
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const pos = useAnchor(open, trigger, 340, 288)
  const close = useCallback(() => setOpen(false), [])
  useOutside(open, [trigger, menu], close)
  const start = new Date(view)
  start.setDate(1 - ((view.getDay() + 6) % 7)) // weeks start Monday
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
  const pick = (d: Date) => { onChange(formatDue(d)); setOpen(false); trigger.current?.focus() }
  const overdue = !!sel && sel < TODAY && !sameDay(sel, TODAY)
  const isToday = !!sel && sameDay(sel, TODAY)
  const tone = overdue ? 'text-danger' : isToday ? 'text-bug' : ''

  return (
    <>
      <button ref={trigger} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={label} data-open={open || undefined}
        onClick={() => { if (!open) setView(new Date((sel ?? TODAY).getFullYear(), (sel ?? TODAY).getMonth(), 1)); setOpen((o) => !o) }}
        onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) } }}
        className={cx('group flex w-full items-center gap-2.5 text-left outline-none transition-[background-color,box-shadow] duration-150 focus-ring',
          variant === 'ghost' ? 'h-10 rounded-[8px] px-2 text-[14px] hover:bg-white/6 data-[open]:bg-white/6'
            : cx('rounded-[10px] bg-elev pr-2.5 pl-3 data-[open]:ring-open', size === 'md' ? 'h-11 text-[15px]' : 'h-9 text-[14px]'), className)}>
        <span className="flex w-5 shrink-0 items-center justify-center"><CalendarIcon className={cx('h-4 w-4', tone || 'text-label2')} /></span>
        <span className={cx('flex-1 truncate', !sel && 'text-label3', tone)}>{sel ? formatDue(sel) : 'No date'}{overdue && <span className="ml-2 text-[12px]">Overdue</span>}{isToday && <span className="ml-2 text-[12px]">Today</span>}</span>
        <ChevronDown className={cx('h-4 w-4 shrink-0 text-label2 transition-[transform,opacity]', open && 'rotate-180', variant === 'ghost' && 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-data-[open]:opacity-100')} />
      </button>
      <AnchoredMenu open={open} pos={pos} menuRef={menu} role="dialog" className="!w-[288px] !p-3">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-[15px] font-semibold">{['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][view.getMonth()]} {view.getFullYear()}</span>
          <span className="flex">
            <button type="button" aria-label="Previous month" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))} className="press inline-flex h-8 w-8 items-center justify-center rounded-full text-accent hover:bg-white/8"><ChevronLeft className="h-4 w-4" /></button>
            <button type="button" aria-label="Next month" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))} className="press inline-flex h-8 w-8 items-center justify-center rounded-full text-accent hover:bg-white/8"><ChevronRight className="h-4 w-4" /></button>
          </span>
        </div>
        <div className="grid grid-cols-7 text-center text-[11px] font-medium text-label3">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="py-1">{d}</span>)}</div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {days.map((d) => {
            const inMonth = d.getMonth() === view.getMonth()
            const isSel = sel && sameDay(d, sel)
            const isToday = sameDay(d, TODAY)
            return (
              <button type="button" key={d.toISOString()} onClick={() => pick(d)} aria-pressed={!!isSel} aria-label={d.toDateString()}
                className={cx('mx-auto flex h-9 w-9 items-center justify-center rounded-full text-[14px] tabular-nums transition-colors',
                  isSel ? 'bg-accent font-semibold text-white' : isToday ? 'font-semibold text-accent ring-1 ring-accent ring-inset hover:bg-white/8' : inMonth ? 'text-label hover:bg-white/8' : 'text-label3 hover:bg-white/5')}>
                {d.getDate()}
              </button>
            )
          })}
        </div>
        <div className="mt-2 flex justify-between border-t border-white/8 px-1 pt-2">
          <button type="button" onClick={() => pick(TODAY)} className="h-8 text-[14px] text-accent">Today</button>
          <button type="button" onClick={() => { const d = new Date(TODAY); d.setDate(d.getDate() + 7); pick(d) }} className="h-8 text-[14px] text-label2 hover:text-label">Next week</button>
        </div>
      </AnchoredMenu>
    </>
  )
}

/* ---------- Overlays ---------- */

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [open, onClose])
}

function useLockScroll(open: boolean) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [open])
}

/** Solid modal on desktop, bottom sheet on mobile. */
export function Modal({ open, onClose, title, children, footer, width = 480, maxHeight = '92dvh', closeOnOutside = true, height, onFilesDrop }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; width?: number; maxHeight?: string; closeOnOutside?: boolean; height?:string; onFilesDrop?:(files:FileList)=>void
}) {
  const mobile = useIsMobile()
  useEscape(open, onClose)
  useLockScroll(open)
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-6">
          <motion.div className="absolute inset-0 bg-black/55" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => { if (closeOnOutside) onClose() }} />
          <motion.div
            role="dialog"
            aria-modal
            aria-label={title}
            className="float-shadow relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[20px] bg-card md:rounded-[20px]"
            style={{ maxWidth: mobile ? undefined : width, maxHeight, height }}
            onDragOver={event=>{if(onFilesDrop&&event.dataTransfer.types.includes('Files'))event.preventDefault()}}
            onDrop={event=>{if(onFilesDrop&&event.dataTransfer.files.length){event.preventDefault();event.stopPropagation();onFilesDrop(event.dataTransfer.files)}}}
            initial={mobile ? { y: '100%' } : { opacity: 0, scale: 0.96, filter: 'blur(6px)' }}
            animate={mobile ? { y: 0 } : { opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={mobile ? { y: '100%' } : { opacity: 0, scale: 0.97, filter: 'blur(4px)' }}
            transition={SPRING}
            drag={mobile && closeOnOutside ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 120 || i.velocity.y > 600) onClose() }}
          >
            {mobile && <div className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-white/25" />}
            <div className="flex shrink-0 items-center justify-between bg-card px-5 pt-4 pb-2 md:px-6 md:pt-5">
              <h2 className="text-[17px] font-semibold">{title}</h2>
              <IconButton label="Close" onClick={onClose} className="-mr-2 bg-white/8 !h-8 !w-8"><X className="h-4 w-4" /></IconButton>
            </div>
            <div className={cx("thin-scroll min-h-0 overflow-y-auto px-5 pt-2 pb-5 md:px-6",height&&'flex-1')}>{children}</div>
            {footer && <div className="hairline-t flex shrink-0 justify-end gap-2 bg-card px-5 py-4 pb-[max(16px,env(safe-area-inset-bottom))] md:px-6">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/** Small popover anchored to its trigger; scales from the trigger corner. */
type PopAlign = 'left' | 'right' | 'up' | 'side-start' | 'side-end'
const POP_POS: Record<PopAlign, [string, string]> = {
  left: ['top-full left-0 mt-2', 'top left'],
  right: ['top-full right-0 mt-2', 'top right'],
  up: ['bottom-full left-0 mb-2', 'bottom left'],
  'side-start': ['left-[calc(100%+12px)] top-0', 'top left'],
  'side-end': ['left-[calc(100%+12px)] bottom-0', 'bottom left'],
}
export function Popover({ open, onClose, children, align = 'right', className = '' }: {
  open: boolean; onClose: () => void; children: ReactNode; align?: PopAlign; className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEscape(open, onClose)
  useEffect(() => {
    if (!open) return
    const on = (e: PointerEvent) => { if (ref.current && !ref.current.parentElement?.contains(e.target as Node)) onClose() }
    window.addEventListener('pointerdown', on)
    return () => window.removeEventListener('pointerdown', on)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          className={cx('menu-material absolute z-50', POP_POS[align][0], className)}
          style={{ transformOrigin: POP_POS[align][1] }}
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={SMOOTH}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function MenuItem({ children, onClick, active, danger }: { children: ReactNode; onClick: () => void; active?: boolean; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={cx('flex min-h-11 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-left text-[14px] outline-none md:min-h-9', danger ? 'text-danger hover:bg-danger/12 focus-visible:bg-danger/12' : 'text-label hover:bg-white/8 focus-visible:bg-white/8')}
    >
      {children}
      {active && <Check className="ml-auto h-4 w-4 text-accent" />}
    </button>
  )
}

export function Toasts() {
  const { toasts } = useStore()
  return (
    <div className="pointer-events-none fixed right-4 bottom-[calc(84px+env(safe-area-inset-bottom))] left-4 z-[80] flex flex-col items-center gap-2 md:right-6 md:bottom-6 md:left-auto md:items-end">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={SPRING}
            className="material-thick float-shadow pointer-events-auto flex items-center gap-2.5 rounded-full py-2.5 pr-4 pl-3 text-[14px] font-medium"
            role="status"
          >
            {t.tone === 'success' && <span className="flex h-5 w-5 items-center justify-center rounded-full bg-done/20 text-done"><Check className="h-3.5 w-3.5" /></span>}
            {t.tone === 'warn' && <AlertTriangle className="h-[18px] w-[18px] text-[#FFD60A]" />}
            {t.tone === 'info' && <Info className="h-[18px] w-[18px] text-accent" />}
            {t.text}
            {t.action && <ToastAction action={t.action} id={t.id} />}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

function ToastAction({action,id}:{action:NonNullable<import('./store').Toast['action']>;id:number}) {
  const [busy,setBusy]=useState(false),{dismissToast,toast}=useStore()
  return <button type="button" disabled={busy} className="ml-2 rounded px-2 py-1 text-accent hover:bg-white/8 disabled:opacity-50" onClick={()=>{if(busy)return;setBusy(true);void Promise.resolve().then(action.run).then(()=>dismissToast(id)).catch(error=>toast(error instanceof Error?error.message:'Could not undo.','warn')).finally(()=>setBusy(false))}}>{busy?'Undoing…':action.label}</button>
}

export function EmptyState({ icon, title, line, action }: { icon: ReactNode; title: string; line: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[16px] bg-elev text-label2">{icon}</div>
      <div className="text-[17px] font-semibold">{title}</div>
      <p className="mt-1 max-w-[320px] text-[14px] text-label2">{line}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return n
}

/** Inset grouped list section (iOS Settings style). */
export function Group({ title, footer, children, className = '' }: { title?: string; footer?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      {title && <h3 className="mb-2 px-4 text-[13px] font-medium tracking-wide text-label2 uppercase">{title}</h3>}
      <div className="overflow-hidden rounded-[14px] bg-card [&>*+*]:hairline-t">{children}</div>
      {footer && <p className="mt-2 px-4 text-[13px] text-label3">{footer}</p>}
    </section>
  )
}

export function Row({ icon, iconBg, title, detail, right, onClick }: { icon?: ReactNode; iconBg?: string; title: ReactNode; detail?: ReactNode; right?: ReactNode; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className={cx('flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left', onClick && 'hover:bg-white/4')}>
      {icon && <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] text-white" style={{ background: iconBg }}>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px]">{title}</span>
        {detail && <span className="block truncate text-[13px] text-label2">{detail}</span>}
      </span>
      {right}
    </Tag>
  )
}

/* ---------- Inspector property rows ---------- */

export function PropList({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2">{children}</div>
}

export function PropRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-h-10 grid-cols-[96px_minmax(0,1fr)] items-center">
      <span className="text-[14px] text-label2">{label}</span>
      <div className="-ml-2 min-w-0">{children}</div>
    </div>
  )
}

export const UNASSIGNED = 'none'
export const assigneeIcon = (id: string) => id === UNASSIGNED
  ? <span className="h-5 w-5 rounded-full border border-dashed border-white/30" />
  : <Avatar id={id} size={20} />
export const assigneeName = (id: string) => (id === UNASSIGNED ? 'Unassigned' : memberById(id)?.name ?? id)
export const assigneeHandle = (id: string) => {
  const member = memberById(id)
  return id === UNASSIGNED || !member ? '' : `@${member.handle}${member.specialty ? ` · ${member.specialty}` : ''}`
}

/* ---------- Due dates, done circles, bug statuses ---------- */

export const daysFromToday = (due?: string) => {
  const d = parseDue(due)
  return d ? Math.round((d.getTime() - TODAY.getTime()) / 86400000) : null
}
export const isDueToday = (due?: string) => daysFromToday(due) === 0
export const isOverdue = (due: string | undefined, done: boolean) => !done && (daysFromToday(due) ?? 0) < 0

export function DueChip({ due, done = false, className = '' }: { due?: string; done?: boolean; className?: string }) {
  const n = daysFromToday(due)
  if (n === null) return null
  const tone = done ? 'text-label3' : n < 0 ? 'text-danger' : n === 0 ? 'text-bug' : 'text-label2'
  const label = done ? due : n < 0 ? `Overdue ${-n}d` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : due
  return (
    <span className={cx('inline-flex items-center gap-1 text-[12px] font-medium', tone, className)}>
      <CalendarIcon className="h-3.5 w-3.5" />{label}
    </span>
  )
}

/** Round check: click to mark done, click again to undo. */
export function CompletionMark({ done, size = 20 }: { done: boolean; size?: number }) {
  const reduced = useReducedMotion()
  return <motion.span aria-hidden="true" className="relative inline-flex shrink-0 items-center justify-center rounded-full border-[1.5px]" style={{ width: size, height: size }}
    initial="open" animate={done ? 'done' : 'open'} variants={{
      done: { backgroundColor: '#30D158', borderColor: '#30D158', scale: reduced ? 1 : [0.8, 1.1, 1] },
      open: { backgroundColor: 'rgba(48,209,88,0)', borderColor: 'rgba(235,235,245,0.3)', scale: reduced ? 1 : [1, 0.8, 1] },
    }} transition={{ duration: reduced ? 0 : 0.24, ease: 'easeOut' }}>
    <svg viewBox="0 0 12 12" className="h-[65%] w-[65%]">
      <motion.path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }} transition={{ duration: reduced ? 0 : 0.18, delay: done && !reduced ? 0.04 : 0 }} />
    </svg>
  </motion.span>
}

export function TaskTitle({ task, className = '' }: { task: Task; className?: string }) {
  return <span data-complete={task.status === 'Done'} className={cx('task-title', className)}>{task.title}</span>
}

export function CompletionCaption({ task, className = '' }: { task: Task; className?: string }) {
  if (task.status !== 'Done') return null
  const id = completionActor(task), who = memberById(id)?.first
  return <span className={cx('mt-1 block text-[12px] leading-normal text-label2', className)}>{task.type === 'Bug' ? 'Fixed' : 'Done'}{task.doneAt && ` · ${task.doneAt}`}{who && <> by <MemberName id={id}>{who}</MemberName></>}</span>
}

export function CheckCircle({ done, onToggle, label, size = 20 }: { done: boolean; onToggle: () => void; label: string; size?: number }) {
  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      title={done ? 'Mark as not done' : 'Mark as done'}
      whileTap={{ scale: 0.85 }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); onToggle() }}
      className="group/check relative -m-2.5 inline-flex shrink-0 items-center justify-center p-2.5"
    >
      <CompletionMark done={done} size={size} />
    </motion.button>
  )
}

export type BugStatus = 'Open' | 'Fixing' | 'Fixed'
export const BUG_STATUSES: BugStatus[] = ['Open', 'Fixing', 'Fixed']
export const bugStatusOf = (s: Status): BugStatus => (s === 'Done' ? 'Fixed' : s === 'To Do' ? 'Open' : 'Fixing')
export const statusForBug = (b: BugStatus): Status => (b === 'Fixed' ? 'Done' : b === 'Open' ? 'To Do' : 'In Progress')
export const BUG_STATUS_COLOR: Record<BugStatus, string> = { Open: '#FF9F0A', Fixing: '#0A84FF', Fixed: '#30D158' }
export const bugStatusIcon = (b: BugStatus) => <Dot color={BUG_STATUS_COLOR[b]} />
export function BugStatusPill({ s }: { s: Status }) {
  const b = bugStatusOf(s)
  return (
    <span className="inline-flex h-[22px] items-center gap-1.5 rounded-md bg-white/6 px-2 text-[12px] font-medium text-label2">
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: BUG_STATUS_COLOR[b] }} />{b}
    </span>
  )
}

/* ---------- Brand icons ---------- */

export function GithubIcon({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  )
}

