import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { animate, motion, useInView, useReducedMotion } from 'motion/react'
import { useStore } from '../../store'
import { ArrowRight } from 'lucide-react'
import { GithubIcon, cx } from '../../ui'

export const RAIL = 'border-white/[0.08]'
export const MONO_LABEL = 'font-mono text-[11px] uppercase tracking-[0.08em]'
export const EASE_OUT = [0.16, 1, 0.3, 1] as const

/** Full-bleed band with the 1280px framed column (rails) inside. */
export function Band({ id, alt = false, children, className = '', frameClass = '' }: { id?: string; alt?: boolean; children: ReactNode; className?: string; frameClass?: string }) {
  return (
    <section id={id} className={cx('scroll-mt-14 border-t', RAIL, alt ? 'bg-[#0A0A0B]' : 'bg-black', className)}>
      <div className={cx('relative mx-auto max-w-[1280px] md:border-x', RAIL, frameClass)}>{children}</div>
    </section>
  )
}

/** Square + LABEL — the square blinks once, like a cursor, when the section enters. */
export function Tag({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '-60px' })
  const rm = useReducedMotion()
  return (
    <span ref={ref} className={cx('inline-flex h-6 items-center gap-2 rounded-[4px] border px-2 text-label2', RAIL, MONO_LABEL, className)}>
      <motion.span aria-hidden className="h-[6px] w-[6px] shrink-0 bg-label"
        animate={inView && !rm ? { opacity: [1, 0, 1, 0, 1] } : undefined} transition={{ duration: 0.6, ease: 'linear' }} />
      {children}
    </span>
  )
}

export function Serif({ children }: { children: ReactNode }) {
  return <em className="font-serif font-normal tracking-[-0.01em] italic">{children}</em>
}

/** ⌐ ¬ corner brackets around a framed block. */
export function Brackets({ inset = -6, color = 'rgba(255,255,255,0.35)' }: { inset?: number; color?: string }) {
  const s = { position: 'absolute' as const, width: 10, height: 10, borderColor: color }
  return (
    <span aria-hidden className="pointer-events-none">
      <span style={{ ...s, top: inset, left: inset, borderTopWidth: 1, borderLeftWidth: 1 }} />
      <span style={{ ...s, top: inset, right: inset, borderTopWidth: 1, borderRightWidth: 1 }} />
      <span style={{ ...s, bottom: inset, left: inset, borderBottomWidth: 1, borderLeftWidth: 1 }} />
      <span style={{ ...s, bottom: inset, right: inset, borderBottomWidth: 1, borderRightWidth: 1 }} />
    </span>
  )
}

/* ---------------- Hooks ---------------- */

/** Bumps `play` when the element first scrolls into view and on every hover, so icons can replay. */
export function usePlay<T extends Element = HTMLDivElement>() {
  const ref = useRef<T>(null)
  const inView = useInView(ref, { once: true, margin: '-80px' })
  const [play, setPlay] = useState(0)
  useEffect(() => { if (inView) setPlay((n) => n + 1) }, [inView])
  return { ref, play, replay: () => setPlay((n) => n + 1) }
}

export function useCountUp(to: number, duration = 0.6) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '-60px' })
  const rm = useReducedMotion()
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!inView) return
    if (rm) { setN(to); return }
    const c = animate(0, to, { duration, ease: EASE_OUT, onUpdate: (v) => setN(Math.round(v)) })
    return () => c.stop()
  }, [inView, rm, to, duration])
  return { ref, n }
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth) // untransformed layout width (the hero frame is tilted in 3D)
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, w }
}

/** Renders fixed-size content scaled to the container's width (for product "screenshots"). */
export function Scaled({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const { ref, w } = useWidth<HTMLDivElement>()
  const scale = w ? w / width : 0
  return (
    <div ref={ref} className="relative w-full overflow-hidden" style={{ height: scale ? height * scale : undefined, aspectRatio: scale ? undefined : `${width} / ${height}` }}>
      {scale > 0 && <div className="absolute top-0 left-0 origin-top-left" style={{ width, height, transform: `scale(${scale})` }}>{children}</div>}
    </div>
  )
}

/* ---------------- Buttons ---------------- */

const btnBase = 'group relative inline-flex h-9 w-full shrink-0 items-center justify-center gap-2 rounded-[6px] px-4 font-mono text-[11px] font-medium uppercase tracking-[0.06em] transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:w-auto'
const SCRAMBLE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/<>{}'

/** Primary CTA: on hover the label decodes (300ms) and an arrow slides in. */
export function GithubCTA({ label = 'Sign in with GitHub', onClick, block = false, disabled = false, github = false }: { label?: string; onClick?: () => void; block?: boolean; disabled?: boolean; github?: boolean }) {
  const { go, live } = useStore()
  if (live && !github) label = 'Sign in'
  const rm = useReducedMotion()
  const target = label.toUpperCase()
  const [text, setText] = useState(target)
  const timer = useRef<number | undefined>(undefined)
  const scramble = () => {
    if (rm) return
    clearInterval(timer.current)
    const start = performance.now()
    timer.current = window.setInterval(() => {
      const p = (performance.now() - start) / 300
      if (p >= 1) { clearInterval(timer.current); setText(target); return }
      const reveal = Math.floor(p * target.length)
      setText(target.split('').map((ch, i) => (ch === ' ' || i < reveal ? ch : SCRAMBLE[Math.floor(Math.random() * SCRAMBLE.length)])).join(''))
    }, 30)
  }
  useEffect(() => () => clearInterval(timer.current), [])
  return (
    <button type="button" onClick={onClick ?? (() => go('login'))} onMouseEnter={scramble} onFocus={scramble} aria-label={label} disabled={disabled}
      className={cx(btnBase, 'bg-white text-black hover:bg-[#e8e8ea] disabled:opacity-60', block && 'h-11 !w-full max-md:h-12')}>
      {(!live || github) && <GithubIcon className="h-3.5 w-3.5" />}
      <span aria-hidden>{text}</span>
      <span aria-hidden className="-ml-2 inline-flex max-w-0 -translate-x-1 overflow-hidden opacity-0 transition-[max-width,opacity,transform,margin] duration-200 ease-out group-hover:ml-0 group-hover:max-w-4 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:ml-0 group-focus-visible:max-w-4 group-focus-visible:opacity-100"><ArrowRight className="h-3.5 w-3.5 shrink-0" /></span>
    </button>
  )
}

/** Secondary CTA: six boxes fill with digits on hover, like a code being typed. */
export function InviteCTA({ invite = false, onClick }: { invite?: boolean; onClick?: () => void } = {}) {
  const { go, live } = useStore()
  const rm = useReducedMotion()
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const timers = useRef<number[]>([])
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  const type = () => {
    clear()
    const code = Array.from({ length: 6 }, () => String(Math.floor(Math.random() * 10)))
    if (rm) { setDigits(code); return }
    code.forEach((d, i) => timers.current.push(window.setTimeout(() => setDigits((x) => x.map((v, j) => (j === i ? d : v))), 60 + i * 65)))
  }
  const reset = () => { clear(); setDigits(Array(6).fill('')) }
  useEffect(() => clear, [])
  return (
    <button type="button" onClick={onClick ?? (() => go('join'))} onMouseEnter={type} onMouseLeave={reset} onFocus={type} onBlur={reset} aria-label={live && !invite ? 'Create your workspace' : 'Have an invite code? Join your team'}
      className={cx(btnBase, 'border border-white/[0.16] text-label hover:border-white/30 hover:bg-white/[0.03]')}>
      <span aria-hidden>{live && !invite ? 'Create workspace' : 'Invite code'}</span>
      <span aria-hidden className={live && !invite ? 'hidden' : 'flex gap-[3px]'}>
        {digits.map((d, i) => (
          <span key={i} className={cx('flex h-[15px] w-[11px] items-center justify-center rounded-[2px] border text-[10px] leading-none transition-colors duration-100', d ? 'border-white/40 text-label' : 'border-white/25')}>
            {d && <motion.span initial={rm ? false : { y: -4, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.14, ease: 'easeOut' }}>{d}</motion.span>}
          </span>
        ))}
      </span>
    </button>
  )
}

export function StatusCaption({ children }: { children: ReactNode }) {
  return (
    <p className={cx('flex items-center gap-2 text-label3', MONO_LABEL, 'text-[10.5px]')}>
      <span className="h-1.5 w-1.5 animate-soft-blink rounded-full bg-done" aria-hidden />{children}
    </p>
  )
}

/* ---------------- Hero glyph field ---------------- */

const TOKENS = ['{', '}', ';', '/', '>', '#', '<', '=', '(', ')', '*', '|', '~', '0', '1', ':']
const IDS = ['DVG-14', 'DVG-15', 'DVG-17', 'DVG-19', 'fix:', 'feat:', 'a3f91c2']

/** Dim code glyphs that brighten in a soft radius around the pointer. Redraws only on pointer move. */
export function GlyphField({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    const host = (c?.closest('[data-glyph-host]') as HTMLElement | null) ?? c?.parentElement
    if (!c || !host) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    let w = 0, h = 0, raf = 0, mx = -9999, my = -9999
    let cells: { x: number; y: number; t: string }[] = []
    let seed = 7
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const setup = () => {
      const r = c.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      w = r.width; h = r.height
      c.width = w * dpr; c.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const step = w < 520 ? 28 : 21
      seed = 7; cells = []
      for (let y = step; y < h; y += step) {
        for (let x = 8; x < w; x += step) {
          const r1 = rand()
          if (r1 < (w < 520 ? 0.3 : 0.55)) cells.push({ x, y, t: r1 < 0.025 ? IDS[Math.floor(rand() * IDS.length)] : TOKENS[Math.floor(rand() * TOKENS.length)] })
        }
      }
      draw()
    }
    const draw = () => {
      ctx.clearRect(0, 0, w, h)
      ctx.font = '11px "JetBrains Mono", ui-monospace, monospace'
      ctx.textBaseline = 'middle'
      for (const cell of cells) {
        const d = Math.hypot(cell.x - mx, cell.y - my)
        const k = Math.max(0, 1 - d / 180)
        const a = 0.07 + k * k * 0.6
        ctx.fillStyle = `rgba(${Math.round(200 - k * 60)}, ${Math.round(205 - k * 20)}, 255, ${a})`
        ctx.fillText(cell.t, cell.x, cell.y)
      }
    }
    const queue = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw() }) }
    const move = (e: PointerEvent) => { const r = c.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; queue() }
    const leave = () => { mx = my = -9999; queue() }
    setup()
    const ro = new ResizeObserver(setup)
    ro.observe(c)
    host.addEventListener('pointermove', move)
    host.addEventListener('pointerleave', leave)
    document.fonts?.ready.then(setup)
    return () => { ro.disconnect(); host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', leave); cancelAnimationFrame(raf) }
  }, [])
  return <canvas ref={ref} aria-hidden className={cx('pointer-events-none absolute', className)} />
}
