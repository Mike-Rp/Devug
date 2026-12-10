import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, useTransform, type MotionValue } from 'motion/react'
import { cx } from '../../ui'

const W = 280             // chip face size (design px)
const D = 28              // thickness
const R = 44              // corner radius
const SCENE = 460
const C = SCENE / 2
const CORE = 12           // rounded slices between the faces keep the corners solid while spinning
const BASE_X = 10
const BASE_Y = -20
const SPIN_EASE = [0.65, 0, 0.35, 1] as const
const ease = [0.16, 1, 0.3, 1] as const

const FACE_TRACES = [
  'M140 84V54H104V0', 'M162 84V64H196V0',
  'M196 128H226V96H280', 'M196 156H240V190H280',
  'M140 196V230H178V280', 'M118 196V244H84V280',
  'M84 150H50V184H0', 'M84 122H36V90H0',
]
const PADS = [[104, 0], [196, 0], [280, 96], [280, 190], [178, 280], [84, 280], [0, 184], [0, 90]]

const LEFT_A = { y: C - 22, from: -70, to: C - W / 2 + 6 }
const LEFT_B = { y: C + 34, from: -40, to: C - W / 2 + 6 }
const INPUT = [
  { t: '{', line: LEFT_A, delay: 0.6 }, { t: 'DVG-14', line: LEFT_B, delay: 2.2 }, { t: ';', line: LEFT_A, delay: 3.9 },
  { t: 'feat:', line: LEFT_B, delay: 5.1 }, { t: 'a3f91c2', line: LEFT_A, delay: 6.6 }, { t: '}', line: LEFT_B, delay: 7.4 },
]

export interface Pointer { x: MotionValue<number>; y: MotionValue<number> }

const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180

/**
 * Floating obsidian Devug chip that turns a full 360° on Y after each hold.
 * `animated=false` renders it static. `mobile` lengthens the hold and disables drag.
 */
export function HeroChip({ size = 280, animated = true, mobile = false, pointer, className = '' }: { size?: number; animated?: boolean; mobile?: boolean; pointer?: Pointer; className?: string }) {
  const rm = useReducedMotion()
  const live = animated && !rm
  const scale = size / W
  const box = SCENE * scale

  // Rotation state: spin (loop), parallax tilt (hold only), drag (hover).
  const spin = useMotionValue(0)
  const parX = useSpring(0, { stiffness: 70, damping: 18 })
  const parY = useSpring(0, { stiffness: 70, damping: 18 })
  const dragX = useSpring(0, { stiffness: 140, damping: 20 })
  const dragY = useSpring(0, { stiffness: 140, damping: 20 })
  const rotY = useTransform(() => BASE_Y + spin.get() + parY.get() + dragY.get())
  const rotX = useTransform(() => BASE_X + parX.get() + dragX.get())

  const spinning = useRef(false)
  const hovering = useRef(false)
  const [phase, setPhase] = useState<'hold' | 'spin'>('hold')
  const [pulse, setPulse] = useState(0)

  // Parallax follows the cursor only while holding.
  const zero = useMotionValue(0)
  const px = pointer?.x ?? zero, py = pointer?.y ?? zero
  const applyParallax = () => { if (!live || spinning.current || hovering.current) return; parY.set(px.get() * 8); parX.set(-py.get() * 8) }
  useMotionValueEvent(px, 'change', applyParallax)
  useMotionValueEvent(py, 'change', applyParallax)

  // Hold → spin (1.2s) → +4° overshoot springs back (300ms) → pulse → hold.
  useEffect(() => {
    if (!live) return
    let cancelled = false
    let timer: number | undefined
    const hold = mobile ? 5000 : 3000
    const schedule = () => { timer = window.setTimeout(run, hold) }
    const run = async () => {
      if (cancelled) return
      if (hovering.current) { schedule(); return }
      spinning.current = true
      setPhase('spin')
      parX.set(0); parY.set(0)
      const start = spin.get()
      await animate(spin, start + 364, { duration: 1.2, ease: SPIN_EASE })
      if (cancelled) return
      await animate(spin, start + 360, { type: 'spring', bounce: 0, duration: 0.3 })
      if (cancelled) return
      spin.set(start) // same visual angle; keeps numbers small
      spinning.current = false
      setPhase('hold')
      setPulse((n) => n + 1)
      applyParallax()
      schedule()
    }
    schedule()
    return () => { cancelled = true; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, mobile])

  // Hover: pause the loop and allow a small drag-rotate; ease back on leave.
  const dragStart = useRef<{ x: number; y: number; rx: number; ry: number } | null>(null)
  const canDrag = live && !mobile
  const handlers = canDrag ? {
    onPointerEnter: () => { hovering.current = true; parX.set(0); parY.set(0) },
    onPointerLeave: () => { hovering.current = false; dragStart.current = null; dragX.set(0); dragY.set(0); applyParallax() },
    onPointerDown: (e: React.PointerEvent) => {
      if (spinning.current) return
      e.currentTarget.setPointerCapture(e.pointerId)
      dragStart.current = { x: e.clientX, y: e.clientY, rx: dragX.get(), ry: dragY.get() }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = dragStart.current
      if (!s || spinning.current) return
      dragY.set(Math.max(-35, Math.min(35, s.ry + (e.clientX - s.x) * 0.35)))
      dragX.set(Math.max(-20, Math.min(20, s.rx - (e.clientY - s.y) * 0.25)))
    },
    onPointerUp: () => { dragStart.current = null },
  } : {}

  // Reflection sweeps with the rotation angle.
  const sheenFront = useTransform(rotY, (v) => `${50 - (wrap(v) / 180) * 90}% 0%`)
  const sheenBack = useTransform(rotY, (v) => `${50 + (wrap(v + 180) / 180) * 90}% 0%`)
  const sideLight = useTransform(rotY, (v) => 0.5 + 0.5 * Math.cos(((v + 60) * Math.PI) / 180))

  return (
    <div className={cx('relative select-none', className)} style={{ width: box, height: box }} aria-hidden>
      <div className="pointer-events-none absolute top-0 left-0 origin-top-left" style={{ width: SCENE, height: SCENE, transform: `scale(${scale})` }}>
        {/* Floor glow, stretched while spinning */}
        <motion.div className="absolute left-1/2 rounded-[50%]" style={{ top: C + W / 2 + 22, width: W * 1.2, height: 64, x: '-50%', background: 'radial-gradient(closest-side, rgba(10,132,255,0.24), rgba(10,132,255,0.06) 60%, transparent)', filter: 'blur(6px)' }}
          animate={{ scaleX: phase === 'spin' ? 1.25 : 1, opacity: phase === 'spin' ? 0.8 : 1 }} transition={{ duration: phase === 'spin' ? 0.6 : 0.5, ease: 'easeInOut' }} />

        <svg className="absolute inset-0 overflow-visible" width={SCENE} height={SCENE}>
          <g fill="none" stroke="rgba(255,255,255,0.22)" strokeDasharray="2 5">
            <path d={`M${LEFT_A.from} ${LEFT_A.y}H${LEFT_A.to}`} /><path d={`M${LEFT_B.from} ${LEFT_B.y}H${LEFT_B.to}`} />
            <path d={`M${C + W / 2 - 6} ${C + 6}H${SCENE + 260}`} /><path d={`M${C - 18} ${C - W / 2 + 6}V${-120}`} /><path d={`M${C + 24} ${C + W / 2 - 6}V${SCENE + 60}`} />
          </g>
        </svg>

        {live && !mobile && INPUT.map(({ t, line, delay }) => (
          <motion.span key={t} className="absolute font-mono text-[12px] leading-none whitespace-nowrap" style={{ top: line.y - 7, left: 0 }}
            initial={{ x: line.from, opacity: 0 }}
            animate={{ x: [line.from, line.to - 60, line.to - 10], opacity: [0, 1, 0], color: ['rgba(235,235,245,0.3)', 'rgba(150,200,255,1)', 'rgba(10,132,255,1)'] }}
            transition={{ duration: 2.4, delay, repeat: Infinity, repeatDelay: 8 - 2.4, ease: 'easeIn', times: [0, 0.75, 1] }}>{t}</motion.span>
        ))}

        <AnimatePresence>
          {live && pulse > 0 && (
            <motion.div key={pulse} className="absolute flex items-center gap-2 rounded-[8px] border border-white/[0.12] bg-[#121214] px-2.5 py-1.5 font-mono text-[11px] whitespace-nowrap text-label shadow-[0_10px_24px_rgba(0,0,0,0.5)]"
              style={{ top: C - 10, left: C + W / 2 - 30 }}
              initial={{ x: 0, y: 0, opacity: 0 }} animate={{ x: [0, 70, 96], y: [0, 0, -70], opacity: [0, 1, 0] }} transition={{ duration: 2.6, times: [0, 0.35, 1], ease }}>
              <span className="text-label2">DVG-19</span>
              <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-done"><svg viewBox="0 0 12 12" className="h-2.5 w-2.5"><path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="#000" strokeWidth="2" strokeLinecap="round" /></svg></span>
              Done
            </motion.div>
          )}
        </AnimatePresence>

        {/* The chip */}
        <div className="absolute inset-0" style={{ perspective: 1200 }}>
          <motion.div className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }}
            animate={live ? { y: [-6, 6, -6] } : undefined} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}>
            <motion.div {...handlers} className={cx('absolute', canDrag && 'pointer-events-auto cursor-grab active:cursor-grabbing')}
              style={{ left: C - W / 2, top: C - W / 2, width: W, height: W, transformStyle: 'preserve-3d', rotateX: rotX, rotateY: rotY, touchAction: 'none' }}
              initial={live ? { opacity: 0, y: 40 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease }}>
              {/* rounded core */}
              {Array.from({ length: CORE }, (_, i) => {
                const z = -D / 2 + ((i + 1) * D) / (CORE + 1)
                return <div key={i} className="absolute inset-0" style={{ borderRadius: R, transform: `translateZ(${z}px)`, background: '#0b0b0d', boxShadow: 'inset 1.5px 1.5px 0 rgba(255,255,255,0.09), inset -1px -1px 0 rgba(0,0,0,0.6)' }} />
              })}
              {/* four flat side faces with a lighter bevel */}
              <Side style={{ width: W - 2 * R, height: D, left: R, top: -D / 2, transform: 'translateY(-0.5px) rotateX(90deg)' }} light={sideLight} />
              <Side style={{ width: W - 2 * R, height: D, left: R, bottom: -D / 2, transform: 'translateY(0.5px) rotateX(-90deg)' }} light={sideLight} dim />
              <Side style={{ width: D, height: W - 2 * R, top: R, left: -D / 2, transform: 'translateX(-0.5px) rotateY(-90deg)' }} light={sideLight} />
              <Side style={{ width: D, height: W - 2 * R, top: R, right: -D / 2, transform: 'translateX(0.5px) rotateY(90deg)' }} light={sideLight} dim />
              {/* front + back */}
              <div className="absolute inset-0" style={{ transform: `translateZ(${D / 2}px)`, backfaceVisibility: 'hidden', borderRadius: R }}>
                <Front live={live} pulse={pulse} sheen={sheenFront} />
              </div>
              <div className="absolute inset-0" style={{ transform: `rotateY(180deg) translateZ(${D / 2}px)`, backfaceVisibility: 'hidden', borderRadius: R }}>
                <Back sheen={sheenBack} />
              </div>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </div>
  )
}

function Side({ style, light, dim = false }: { style: React.CSSProperties; light: MotionValue<number>; dim?: boolean }) {
  const bg = useTransform(light, (l) => {
    const a = (dim ? 0.05 : 0.09) + l * (dim ? 0.06 : 0.12)
    return `linear-gradient(180deg, rgba(255,255,255,${a}), rgba(255,255,255,${a * 0.35})), #0e0e11`
  })
  return <motion.div className="absolute" style={{ ...style, background: bg, boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.06)' }} />
}

const faceBase: React.CSSProperties = {
  borderRadius: R,
  background: 'radial-gradient(120% 90% at 18% 10%, #1b1b20 0%, #0E0E10 45%, #0a0a0c 100%)',
  boxShadow: 'inset 1.5px 1.5px 0 rgba(255,255,255,0.38), inset 0 0 0 1px rgba(255,255,255,0.06), inset -2px -2px 0 rgba(0,0,0,0.7), inset 0 -18px 30px rgba(0,0,0,0.45)',
}

function Sheen({ pos }: { pos: MotionValue<string> }) {
  return <motion.div className="absolute inset-0" style={{ backgroundImage: 'linear-gradient(115deg, transparent 34%, rgba(255,255,255,0.09) 47%, transparent 58%)', backgroundSize: '280% 100%', backgroundPosition: pos }} />
}

function Front({ live, pulse, sheen }: { live: boolean; pulse: number; sheen: MotionValue<string> }) {
  return (
    <div className="absolute inset-0 overflow-hidden" style={faceBase}>
      <Sheen pos={sheen} />
      <div className="absolute inset-[10px] border border-white/[0.05]" style={{ borderRadius: R - 10 }} />
      <svg viewBox="0 0 280 280" className="absolute inset-0 h-full w-full">
        <g fill="none" stroke="rgba(255,255,255,0.13)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">{FACE_TRACES.map((d) => <path key={d} d={d} />)}</g>
        <g fill="none" stroke="rgba(0,0,0,0.7)" strokeWidth="1.2" transform="translate(0.8 0.8)">{FACE_TRACES.map((d) => <path key={d} d={d} />)}</g>
        {/* traces light up from the centre outward on landing */}
        {live && pulse > 0 && (
          <g key={pulse} fill="none" stroke="#0A84FF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 2px rgba(10,132,255,0.9))' }}>
            {FACE_TRACES.map((d) => (
              <motion.path key={d} d={d} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: [0, 1, 1], opacity: [0, 1, 0] }} transition={{ duration: 0.6, times: [0, 0.6, 1], ease: 'easeOut' }} />
            ))}
          </g>
        )}
        {PADS.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3" fill="#0b0b0d" stroke="rgba(255,255,255,0.22)" />)}
      </svg>
      <div className="absolute rounded-[28px]" style={{ left: 84, top: 84, width: 112, height: 112, background: 'linear-gradient(160deg, #060607, #0c0c0e)', boxShadow: 'inset 2px 3px 6px rgba(0,0,0,0.9), inset -1px -1px 0 rgba(255,255,255,0.08), 0 1px 0 rgba(255,255,255,0.05)' }}>
        <motion.div key={pulse} className="absolute inset-0 rounded-[28px]" style={{ background: 'radial-gradient(closest-side, rgba(10,132,255,0.4), transparent 75%)' }}
          initial={false} animate={live && pulse ? { opacity: [0.45, 1, 0.45] } : { opacity: 0.45 }} transition={{ duration: 0.4, ease: 'easeOut' }} />
        <svg viewBox="0 0 14 20" className="absolute top-1/2 left-1/2 h-[56px] -translate-x-1/2 -translate-y-1/2 overflow-visible" fill="none">
          <path d="M11.8 6.2L7 18.6L2.2 9.2V1.4" stroke="rgba(255,255,255,0.08)" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" transform="translate(0.5 0.7)" />
          <motion.path d="M11.8 6.2L7 18.6L2.2 9.2V1.4" stroke="#0A84FF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 3px rgba(10,132,255,0.8))' }}
            initial={live ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ duration: 0.7, ease, delay: 0.6 }} />
        </svg>
      </div>
    </div>
  )
}

function Back({ sheen }: { sheen: MotionValue<string> }) {
  return (
    <div className="absolute inset-0 overflow-hidden" style={faceBase}>
      <Sheen pos={sheen} />
      <div className="absolute inset-[10px] border border-white/[0.05]" style={{ borderRadius: R - 10 }} />
      <svg viewBox="0 0 280 280" className="absolute inset-0 h-full w-full opacity-60">
        <g fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="1.2" strokeLinecap="round">{FACE_TRACES.slice(0, 4).map((d) => <path key={d} d={d} />)}</g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
        <span className="font-mono text-[15px] font-medium tracking-[0.24em] text-[#141418]" style={{ textShadow: '0 1px 0 rgba(255,255,255,0.12), 0 -1px 0 rgba(0,0,0,0.9)' }}>DEVUG · v0.4</span>
        <span className="font-mono text-[9px] tracking-[0.3em] text-[#121216]" style={{ textShadow: '0 1px 0 rgba(255,255,255,0.08)' }}>DEVUG-TEAM / DVG</span>
      </div>
    </div>
  )
}

/** Tracks the cursor (normalized −1…1 relative to `anchor`) into springs. Disabled when not live. */
export function usePointerParallax(live: boolean) {
  const x = useSpring(0, { stiffness: 60, damping: 18 })
  const y = useSpring(0, { stiffness: 60, damping: 18 })
  const anchor = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!live) { x.set(0); y.set(0); return }
    const on = (e: PointerEvent) => {
      const el = anchor.current
      if (!el) return
      const r = el.getBoundingClientRect()
      x.set(Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 520)))
      y.set(Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / 420)))
    }
    window.addEventListener('pointermove', on)
    return () => window.removeEventListener('pointermove', on)
  }, [live, x, y])
  return { anchor, pointer: { x, y } }
}
