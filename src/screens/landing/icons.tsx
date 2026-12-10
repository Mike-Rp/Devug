import { motion, useReducedMotion, type Transition } from 'motion/react'
import type { ReactNode } from 'react'
import { cx } from '../../ui'

const T: Transition = { duration: 0.5, ease: [0.16, 1, 0.3, 1] }
const sv = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

/** `play` > 0 replays the micro-animation; 0 renders the resting state. */
type P = { play: number; className?: string }
const useOn = (play: number) => { const rm = useReducedMotion(); return play > 0 && !rm }

export function BugIcon({ play, className = 'h-6 w-6' }: P) {
  const on = useOn(play)
  return (
    <svg viewBox="0 0 24 24" className={className} {...sv} aria-hidden>
      <path d="M9 8.6a3 3 0 0 1 6 0" />
      <rect x="7" y="8.5" width="10" height="12" rx="5" />
      <path d="M12 12v8" />
      <motion.g key={`l${play}`} style={{ originX: '50%', originY: '60%' }} animate={on ? { rotate: [0, -7, 7, -4, 0] } : undefined} transition={{ duration: 0.45, ease: 'easeOut' }}>
        <path d="M7 12.5H4M7 16.5l-3 1.5M7.4 10 5 8" /><path d="M17 12.5h3M17 16.5l3 1.5M16.6 10 19 8" />
      </motion.g>
      <motion.g key={`a${play}`} style={{ originX: '50%', originY: '100%' }} animate={on ? { rotate: [0, -12, 6, 0] } : undefined} transition={{ duration: 0.4, ease: 'easeOut', delay: 0.1 }}>
        <path d="M10.4 6 9 3.8M13.6 6 15 3.8" />
      </motion.g>
    </svg>
  )
}

export function BoardIcon({ play, className = 'h-6 w-6' }: P) {
  const on = useOn(play)
  return (
    <svg viewBox="0 0 24 24" className={className} {...sv} aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16M15 4v16" />
      <rect x="4.6" y="6.5" width="2.8" height="2.4" rx=".6" /><rect x="10.6" y="6.5" width="2.8" height="2.4" rx=".6" /><rect x="16.6" y="6.5" width="2.8" height="2.4" rx=".6" />
      <motion.rect key={`c${play}`} x="4.6" y="11" width="2.8" height="2.4" rx=".6" initial={false} animate={on ? { x: [0, 6, 6, 12] } : { x: 0 }} transition={{ duration: 0.6, times: [0, 0.4, 0.55, 1], ease: 'easeOut' }} />
      <rect x="16.6" y="11" width="2.8" height="2.4" rx=".6" />
    </svg>
  )
}

export function ChangelogIcon({ play, className = 'h-6 w-6' }: P) {
  const on = useOn(play)
  const line = (d: string, i: number) => (
    <motion.path key={`${d}${play}`} d={d} initial={on ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ ...T, duration: 0.35, delay: i * 0.12 }} />
  )
  return (
    <svg viewBox="0 0 24 24" className={className} {...sv} aria-hidden>
      <path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4" />
      {line('M9 11h7', 0)}{line('M9 14.5h7', 1)}{line('M9 18h4', 2)}
    </svg>
  )
}

export function VaultIcon({ play, className = 'h-6 w-6' }: P) {
  const on = useOn(play)
  return (
    <svg viewBox="0 0 24 24" className={className} {...sv} aria-hidden>
      <path d="M12 6.5C10 5 7 4.6 4 5v13c3-.4 6 0 8 1.5" />
      <path d="M12 6.5C14 5 17 4.6 20 5v13c-3-.4-6 0-8 1.5" />
      <path d="M12 6.5v13" />
      <motion.path key={`p${play}`} d="M12 6.5C13.6 5.6 15.8 5.3 18 5.5v12" style={{ originX: '0%', originY: '50%' }}
        initial={false} animate={on ? { scaleX: [1, -1], opacity: [1, 1, 0] } : { scaleX: 1, opacity: 0 }} transition={{ duration: 0.55, ease: 'easeOut' }} />
    </svg>
  )
}

export function UpdateIcon({ play, className = 'h-6 w-6' }: P) {
  const on = useOn(play)
  return (
    <svg viewBox="0 0 24 24" className={className} {...sv} aria-hidden>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <motion.path key={`k${play}`} d="M8.5 12.2l2.4 2.4 4.6-5" initial={on ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ ...T, duration: 0.4 }} />
    </svg>
  )
}

/* Integration glyphs (static line icons) */
export const GitIcon = () => <svg viewBox="0 0 24 24" className="h-6 w-6" {...sv} aria-hidden><circle cx="6" cy="6" r="2" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="9" r="2" /><path d="M6 8v8M18 11c0 3-3 4-6 4H8" /></svg>
export const TerminalIcon = () => <svg viewBox="0 0 24 24" className="h-6 w-6" {...sv} aria-hidden><rect x="3" y="4.5" width="18" height="15" rx="2" /><path d="m7 10 3 2.5L7 15M12.5 15H17" /></svg>
export const DiscordIcon = () => <svg viewBox="0 0 24 24" className="h-6 w-6" {...sv} aria-hidden><path d="M8.5 6.5a13 13 0 0 1 7 0l1.2-1.5c1.6.4 3 1 4.3 2 1 3.7 1.3 7.2.6 10.8a14 14 0 0 1-4.3 2.2l-1-1.7M8.5 6.5 7.3 5C5.7 5.4 4.3 6 3 7c-1 3.7-1.3 7.2-.6 10.8 1.3 1 2.8 1.7 4.3 2.2l1-1.7" /><path d="M7.4 16.6c3 1.5 6.2 1.5 9.2 0" /><circle cx="9" cy="12.6" r="1.2" /><circle cx="15" cy="12.6" r="1.2" /></svg>
export const TelegramIcon = () => <svg viewBox="0 0 24 24" className="h-6 w-6" {...sv} aria-hidden><path d="M21 4.5 3 11.6l5.6 2 2.1 6.4 3.2-3.8 4.6 3.4z" /><path d="m8.6 13.6 8.6-6.1-6.5 7.4" /></svg>
export const VSCodeIcon = () => <svg viewBox="0 0 24 24" className="h-6 w-6" {...sv} aria-hidden><path d="M17 3.5 21 5.5v13l-4 2-10-9z" /><path d="M17 3.5 7 12.5 3.5 9.7 2.5 10.5v3l1 .8L7 11.5" /><path d="M17 20.5 7 12.5 3.5 15.3" /></svg>
export const GithubLineIcon = () => <svg viewBox="0 0 24 24" className="h-6 w-6" {...sv} aria-hidden><path d="M9 19c-4 1.3-4-2-6-2.5M15 21v-3.4a3 3 0 0 0-.8-2.2c2.7-.3 5.5-1.3 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.3 4.3 0 0 0-.1-3.2s-1-.3-3.4 1.3a11.6 11.6 0 0 0-6 0C6.5 2.7 5.5 3 5.5 3a4.3 4.3 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.4c0 4.6 2.8 5.7 5.5 6A3 3 0 0 0 8.7 17.6V21" /></svg>

/** Bordered square "chip" with an inner bevel, used to hold icons. */
export function Chip({ children, size = 56, className = '', active = false }: { children: ReactNode; size?: number; className?: string; active?: boolean }) {
  return (
    <span className={cx('relative inline-flex shrink-0 items-center justify-center rounded-[12px] border bg-[#0d0d0f] text-label transition-colors duration-200', active ? 'border-white/30' : 'border-white/[0.12]', className)}
      style={{ width: size, height: size, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -1px 0 rgba(0,0,0,0.6), 0 1px 0 rgba(255,255,255,0.03)' }}>
      <span className="absolute inset-[4px] rounded-[8px] border border-white/[0.05]" aria-hidden />
      <span className="relative">{children}</span>
    </span>
  )
}

/** Logo mark whose "v" stem draws upward into the "b" once on load. */
export function DrawnMark({ size = 28 }: { size?: number }) {
  const rm = useReducedMotion()
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center rounded-[8px] border border-white/[0.14] bg-[#0d0d0f] text-white" style={{ width: size, height: size }} aria-label="Devug">
      <svg viewBox="0 0 14 20" className="h-[58%]" fill="none" aria-hidden>
        <motion.path d="M11.8 6.2L7 18.6L2.2 9.2V1.4" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"
          initial={rm ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.15 }} />
      </svg>
      <span className="absolute h-[30%] w-[2px] rounded-[1px] bg-accent" style={{ left: '70%', top: '44%' }} />
    </span>
  )
}
