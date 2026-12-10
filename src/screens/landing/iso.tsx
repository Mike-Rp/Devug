import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'

/* Isometric helpers: P() projects 3D → 2D; face transforms let us draw flat rects on iso planes. */
const K = 0.866
function iso(ox: number, oy: number) {
  const P = (x: number, y: number, z: number): [number, number] => [ox + (x - y) * K, oy + (x + y) * 0.5 - z]
  /** Plane y = const (faces front-left). Local u → +x, v → down (−z). */
  const fy = (y: number, z = 0, x = 0) => { const [a, b] = P(x, y, z); return `matrix(${K} 0.5 0 1 ${a} ${b})` }
  /** Plane x = const (faces front-right). Local u → +y, v → down. */
  const fx = (x: number, z = 0, y = 0) => { const [a, b] = P(x, y, z); return `matrix(${-K} 0.5 0 1 ${a} ${b})` }
  /** Plane z = const (top). Local u → +x, w → +y. */
  const ft = (z: number, x = 0, y = 0) => { const [a, b] = P(x, y, z); return `matrix(${K} 0.5 ${-K} 0.5 ${a} ${b})` }
  return { P, fy, fx, ft }
}

const BG = '#0A0A0B'
const S = { stroke: 'rgba(255,255,255,0.78)', strokeWidth: 1, fill: BG, vectorEffect: 'non-scaling-stroke' as const }
const L = { stroke: 'rgba(255,255,255,0.45)', strokeWidth: 1, fill: 'none', vectorEffect: 'non-scaling-stroke' as const, strokeLinecap: 'round' as const }
const DASH = { ...L, strokeDasharray: '2 3' }
const MONO = { fontFamily: '"JetBrains Mono", ui-monospace, monospace', fill: 'rgba(255,255,255,0.75)' }
const ease = [0.16, 1, 0.3, 1] as const

function Svg({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 420 380" className="h-full w-full" role="img" aria-label={label}>
      <defs>
        <pattern id="iso-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
        </pattern>
      </defs>
      {children}
    </svg>
  )
}

/** Open-top box: floor + far walls, then children (contents), then near walls on top. */
function Box({ I, W, D, H, label, children, notch = true }: { I: ReturnType<typeof iso>; W: number; D: number; H: number; label: string; children?: ReactNode; notch?: boolean }) {
  return (
    <g>
      <rect transform={I.ft(0)} width={W} height={D} {...S} />
      <rect transform={I.fy(0)} y={-H} width={W} height={H} {...S} />
      <rect transform={I.fx(0)} y={-H} width={D} height={H} {...S} />
      {children}
      <path transform={I.fy(D)} d={notch ? `M0 0V${-H}H${W * 0.34}l9 10H${W}V0Z` : `M0 0V${-H}H${W}V0Z`} {...S} />
      <rect transform={I.fx(W)} y={-H} width={D} height={H} {...S} />
      <rect transform={I.fx(W)} y={-H} width={D} height={H} fill="url(#iso-hatch)" stroke="none" />
      <text transform={I.fy(D)} x={14} y={-12} fontSize={9.5} letterSpacing={1.8} {...MONO}>{label}</text>
    </g>
  )
}

const drop = (rm: boolean | null, i: number, from = -36) => ({
  initial: rm ? false : { y: from, opacity: 0 },
  animate: { y: 0, opacity: 1 },
  transition: { duration: 0.5, ease, delay: 0.1 + i * 0.09 },
})

/* 1 — Invite: six code boxes floating, digits dropping in */
export function IsoInvite() {
  const rm = useReducedMotion()
  const I = iso(92, 170)
  const code = '482913'
  return (
    <Svg label="Six invite code boxes with digits dropping in">
      <rect transform={I.ft(0, -18, -26)} width={6 * 38 + 22} height={82} {...DASH} />
      {code.split('').map((_, i) => <rect key={`s${i}`} transform={I.ft(0, i * 38, 0)} width={28} height={28} {...DASH} />)}
      {code.split('').map((d, i) => {
        const x = i * 38
        const [tx, ty] = I.P(x + 14, 14, 44)
        return (
          <motion.g key={i} initial={rm ? false : { y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.45, ease, delay: i * 0.05 }}>
            <line x1={I.P(x + 14, 14, 0)[0]} y1={I.P(x + 14, 14, 0)[1]} x2={I.P(x + 14, 14, 34)[0]} y2={I.P(x + 14, 14, 34)[1]} {...DASH} />
            <rect transform={I.fy(28, 34, x)} y={-10} width={28} height={10} {...S} />
            <rect transform={I.fx(x + 28, 34, 0)} y={-10} width={28} height={10} {...S} />
            <rect transform={I.ft(44, x, 0)} width={28} height={28} {...S} />
            <motion.text x={tx} y={ty + 5} textAnchor="middle" fontSize={17} {...MONO} fill="#fff" {...drop(rm, i, -40)}>{d}</motion.text>
          </motion.g>
        )
      })}
      <text x={210} y={348} textAnchor="middle" fontSize={10} letterSpacing={1.6} {...MONO} fill="rgba(255,255,255,0.45)">6 DIGITS · SINGLE USE · 48H</text>
    </Svg>
  )
}

/* 2 — Board: task cards sliding into a tray labeled DONE */
export function IsoBoard() {
  const rm = useReducedMotion()
  const I = iso(170, 150)
  const W = 150, D = 104, H = 26
  return (
    <Svg label="Task cards sliding into a tray labeled Done">
      {/* slide path: cards travel along the x axis into the tray */}
      <line x1={I.P(-150, 52, 24)[0]} y1={I.P(-150, 52, 24)[1]} x2={I.P(0, 52, 24)[0]} y2={I.P(0, 52, 24)[1]} {...DASH} />
      <g transform={I.fy(52, 30, -150)}><text fontSize={8.5} letterSpacing={1.6} {...MONO} fill="rgba(255,255,255,0.45)">IN PROGRESS</text><path d="M78 -3H90M86 -6l4 3-4 3" {...L} /></g>
      <Box I={I} W={W} D={D} H={H} label="DONE" notch={false}>
        {[0, 1, 2].map((i) => (
          <motion.g key={i} initial={rm ? false : { x: -130 * K, y: -130 * 0.5, opacity: 0 }} animate={{ x: 0, y: 0, opacity: 1 }} transition={{ duration: 0.55, ease, delay: 0.15 + (2 - i) * 0.14 }}>
            <g transform={I.ft(5 + i * 6, 14, 14)}>
              <rect width={W - 28} height={D - 28} rx={4} {...S} />
              <circle cx={14} cy={14} r={5} {...L} />
              <path d="M11.5 14.2l1.8 1.8 3.4-3.6" {...L} stroke="rgba(255,255,255,0.8)" />
              <path d={`M26 14H${W - 50}M14 30H${W - 60}M14 42H${W - 80}`} {...L} />
              <text x={14} y={D - 40} fontSize={8} letterSpacing={1} {...MONO} fill="rgba(255,255,255,0.5)">{['DVG-18', 'DVG-21', 'DVG-12'][i]}</text>
            </g>
          </motion.g>
        ))}
      </Box>
    </Svg>
  )
}

/* 3 — Daily update: three note cards fanning out */
export function IsoUpdate() {
  const rm = useReducedMotion()
  const I = iso(120, 220)
  const labels = ['FINISHED', 'WORKING ON', 'BLOCKED']
  return (
    <Svg label="Three daily update note cards fanning out">
      <rect transform={I.ft(0, -10, -20)} width={220} height={70} {...DASH} />
      {[2, 1, 0].map((i) => (
        <motion.g key={i} initial={rm ? false : { x: 0, y: 0, opacity: 0 }} animate={{ x: i * 44 * K, y: i * 44 * 0.5 - i * 22, opacity: 1 }} transition={{ duration: 0.55, ease, delay: 0.1 + (2 - i) * 0.1 }}>
          <g transform={I.fy(10 + i * 4, 0, 0)}>
            <rect y={-150} width={110} height={140} rx={4} {...S} />
            <text x={12} y={-130} fontSize={8} letterSpacing={1.4} {...MONO}>{labels[2 - i]}</text>
            <path d="M12 -112H92M12 -98H84M12 -84H60" {...L} />
            {i === 2 && <motion.path d="M14 -52l8 8 16-18" {...L} stroke="#fff" strokeWidth={1.5} initial={rm ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, ease, delay: 0.6 }} />}
          </g>
        </motion.g>
      ))}
      <text x={210} y={356} textAnchor="middle" fontSize={10} letterSpacing={1.6} {...MONO} fill="rgba(255,255,255,0.45)">≈ 30 SECONDS A DAY</text>
    </Svg>
  )
}

function FolderCard({ I, y, W, H, children, lift = 0 }: { I: ReturnType<typeof iso>; y: number; W: number; H: number; children?: ReactNode; lift?: number }) {
  return (
    <g transform={I.fy(y)}>
      <rect x={12} y={-(H + 70 + lift)} width={W - 24} height={H + 60} rx={3} {...S} />
      <g transform={`translate(24 ${-(H + 56 + lift)})`}>{children}</g>
    </g>
  )
}

/* 4 — Ship: a commit card dropping into the CHANGELOG folder */
export function IsoShip() {
  const rm = useReducedMotion()
  const I = iso(150, 190)
  const W = 170, D = 64, H = 72
  return (
    <Svg label="A commit card dropping into a folder labeled Changelog">
      <Box I={I} W={W} D={D} H={H} label="CHANGELOG">
        <FolderCard I={I} y={14} W={W} H={H}><path d="M0 4H70M0 16H90M0 28H50" {...L} /></FolderCard>
        <FolderCard I={I} y={28} W={W} H={H}><path d="M0 4H80M0 16H60M0 28H96" {...L} /></FolderCard>
        <motion.g initial={rm ? false : { y: -110, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, ease, delay: 0.2 }}>
          <FolderCard I={I} y={44} W={W} H={H}>
            <text y={6} fontSize={9} {...MONO} fill="#fff">feat: version history</text>
            <text y={22} fontSize={8} {...MONO} fill="#0A84FF">a3f91c2 · DVG-14</text>
            <path d="M0 36H70M0 48H50" {...L} />
          </FolderCard>
        </motion.g>
      </Box>
    </Svg>
  )
}

/* 5 — Prompt Vault: prompt cards in a folder, one lifting out */
export function IsoVault() {
  const rm = useReducedMotion()
  const I = iso(150, 196)
  const W = 170, D = 64, H = 72
  return (
    <Svg label="Prompt cards in a folder labeled Prompt Vault, one lifting out">
      <Box I={I} W={W} D={D} H={H} label="PROMPT VAULT">
        <FolderCard I={I} y={14} W={W} H={H}><text y={6} fontSize={9} {...MONO}>{'{{diff}}'}</text><path d="M0 20H80M0 32H60" {...L} /></FolderCard>
        <motion.g initial={rm ? false : { y: 0 }} animate={{ y: -48 }} transition={{ duration: 0.6, ease, delay: 0.25 }}>
          <FolderCard I={I} y={30} W={W} H={H}>
            <text y={6} fontSize={9} {...MONO} fill="#fff">React refactor</text>
            <text y={22} fontSize={8} {...MONO} fill="#0A84FF">{'{{component_name}}'}</text>
            <path d="M0 36H90M0 48H64" {...L} />
          </FolderCard>
        </motion.g>
        <FolderCard I={I} y={46} W={W} H={H}><text y={6} fontSize={9} {...MONO}>{'{{table}}'}</text><path d="M0 20H70M0 32H96" {...L} /></FolderCard>
      </Box>
    </Svg>
  )
}

export const ISO_STEPS = [IsoInvite, IsoBoard, IsoUpdate, IsoShip, IsoVault]
