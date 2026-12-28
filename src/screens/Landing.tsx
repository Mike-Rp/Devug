import { useRef, useState } from 'react'
import { CreatorCredit, legalLinks } from '../components/LegalLinks'
import { ReactLenis } from 'lenis/react'
import 'lenis/dist/lenis.css'
import { AnimatePresence, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { useMedia, useStore } from '../store'
import { Glyph, cx } from '../ui'
import {
  BoardIcon, BugIcon, ChangelogIcon, Chip, DiscordIcon, DrawnMark, GitIcon, GithubLineIcon, TelegramIcon, TerminalIcon, UpdateIcon, VSCodeIcon, VaultIcon,
} from './landing/icons'
import { ISO_STEPS } from './landing/iso'
import { MockBoard } from './landing/mocks'
import { HeroChip, usePointerParallax } from './landing/chip'
import DecryptedText from '../components/DecryptedText'
import TargetCursor from '../components/TargetCursor'
import { useLandingScroll } from './landing/scroll'
import { Band, Brackets, EASE_OUT, GithubCTA, GlyphField, InviteCTA, MONO_LABEL, RAIL, Scaled, Serif, Tag, useCountUp, usePlay, useWidth } from './landing/parts'

const H2 = 'font-display text-[32px] leading-[1.04] font-semibold tracking-[-0.03em] text-balance md:text-[44px]'

/* ================= Nav ================= */

function Nav() {
  const { go } = useStore()
  const scrollTo = useLandingScroll()
  return (
    <header className={cx('sticky top-0 z-30 border-b bg-black/80 backdrop-blur-md', RAIL)}>
      <div className={cx('mx-auto flex h-14 max-w-[1280px] items-center gap-8 px-5 md:border-x md:px-6', RAIL)}>
        <button onClick={() => scrollTo(0)} className="flex items-center gap-2.5" aria-label="Devug, back to top">
          <DrawnMark size={28} />
          <span className="text-[17px] font-semibold tracking-[-0.02em]">De<Glyph className="mx-[0.04em] inline-block h-[0.76em] w-auto" stroke={2.9} />ug</span>
        </button>
        <nav className={cx('hidden items-center gap-6 text-label2 md:flex', MONO_LABEL)}>
          <a href="#product" onClick={event => { event.preventDefault(); scrollTo(document.getElementById('product'), -56) }} className="hover:text-label">Product</a>
          <a href="#how" onClick={event => { event.preventDefault(); scrollTo(document.getElementById('how'), -56) }} className="hover:text-label">How it works</a>
          <a href="#faq" onClick={event => { event.preventDefault(); scrollTo(document.getElementById('faq'), -56) }} className="hover:text-label">FAQ</a>
        </nav>
        <div className="flex-1" />
        <button onClick={() => go('join')} className={cx('hidden h-9 items-center text-label2 hover:text-label sm:flex', MONO_LABEL)}>Invite code</button>
        <button onClick={() => go('login')} className={cx('group inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-white/[0.16] px-3 text-label hover:border-white/30', MONO_LABEL)}>
          Sign in <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
        </button>
      </div>
    </header>
  )
}

/* ================= 1. Hero ================= */

function FigCaption({ n, label }: { n: string; label: string }) {
  return (
    <div className={cx('mb-3 flex items-center gap-3 text-label3', MONO_LABEL, 'text-[10px]')}>
      <span>FIG. {n}</span><span className="h-px flex-1 bg-white/[0.08]" /><span>{label}</span>
    </div>
  )
}

function HeroShot() {
  const ref = useRef<HTMLDivElement>(null)
  const rm = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'start 30%'] })
  const rotateX = useTransform(scrollYProgress, [0, 1], [20, 0])
  const y = useTransform(scrollYProgress, [0, 1], [48, 0])
  const opacity = useTransform(scrollYProgress, [0, 0.6], [0.55, 1])
  return (
    <div ref={ref} style={{ perspective: 1800 }}>
      <FigCaption n="01" label="Home · Sample workspace" />
      <motion.div style={rm ? undefined : { rotateX, y, opacity, transformOrigin: '50% 0%' }} className="relative">
        <Brackets />
        <div className={cx('overflow-hidden rounded-[8px] border', RAIL)}>
          <Scaled width={1440} height={1680}>
            <iframe
              src="/?preview=dashboard&previewVersion=2"
              title="Current Devug dashboard with sample data"
              width={1440}
              height={1680}
              loading="lazy"
              tabIndex={-1}
              inert
              scrolling="no"
              className="pointer-events-none h-full w-full border-0"
            />
          </Scaled>
        </div>
      </motion.div>
    </div>
  )
}

function Hero() {
  const xl = useMedia('(min-width: 1280px)')
  const md = useMedia('(min-width: 768px)')
  const rm = useReducedMotion()
  const live = md && !rm
  const { anchor, pointer } = usePointerParallax(live)
  // Glyph field drifts opposite to the cursor for depth.
  const gx = useTransform(pointer.x, (v) => -v * 10)
  const gy = useTransform(pointer.y, (v) => -v * 7)
  return (
    <Band className="!border-t-0">
      <div className="relative overflow-hidden xl:flex xl:min-h-[clamp(640px,calc(100svh-56px),820px)] xl:items-center" data-glyph-host>
        <motion.div className="pointer-events-none absolute inset-y-0 right-0 w-full md:w-[60%]" style={{ x: gx, y: gy }}>
          <GlyphField className="inset-0 h-full w-full opacity-60 md:opacity-100 [mask-image:linear-gradient(90deg,transparent,black_35%)]" />
        </motion.div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-[radial-gradient(70%_100%_at_50%_100%,rgba(10,70,170,0.30),transparent_70%)]" aria-hidden />
        {xl && (
          <div ref={anchor} className="pointer-events-none absolute top-1/2 right-[3%] -translate-y-1/2">
            <HeroChip size={280} pointer={pointer} />
          </div>
        )}
        <div className="relative max-w-[760px] px-5 pt-12 pb-24 md:px-10 md:pt-16 md:pb-32 xl:py-24">
          {!xl && (
            <div ref={anchor} className="-mt-4 mb-2 -ml-8 md:-ml-10">
              <HeroChip size={md ? 200 : 150} mobile={!md} pointer={pointer} />
            </div>
          )}
          <h1 className="font-display text-[44px] leading-[0.98] font-semibold tracking-[-0.04em] text-balance sm:text-[56px] md:text-[64px]">
            <DecryptedText
              text="Your team's work, without the meetings."
              animateOn="inViewHover"
              effect="scramble"
              sequential
              revealDirection="start"
              speed={35}
              maxIterations={10}
              hoverRadius={100}
              scrambleColor="#0A84FF"
              loop={false}
              style={{ display: 'inline', whiteSpace: 'normal' }}
              wordClassName={(word) => word === 'without' ? 'font-serif font-normal tracking-[-0.01em] italic' : ''}
            />
          </h1>
          <p className="mt-6 max-w-[580px] text-[17px] leading-relaxed text-label2 md:text-[18px]">
            Devug is a quiet, private workspace for small dev teams. See who's working on what, track bugs, ship features, and share prompts. Connect GitHub and it mostly updates itself.
          </p>
          <div className="mt-9 flex flex-col gap-2.5 sm:flex-row"><GithubCTA /><InviteCTA /></div>
        </div>
      </div>
      <div className={cx('border-t px-5 pt-16 pb-14 md:px-10 md:pt-24 md:pb-20', RAIL)}><HeroShot /></div>
    </Band>
  )
}

/* ================= 2. What it does ================= */

const TRACES = ['M152 80H232V176H300', 'M152 200H300', 'M152 320H232V224H300']
const DECOR = ['M420 176H470V120H540', 'M420 224H470V280H540', 'M340 140V60H300V20', 'M380 260V340H420V380']

function Pulses({ paths, dur = 3.6, stagger = 1.2 }: { paths: string[]; dur?: number; stagger?: number }) {
  const rm = useReducedMotion()
  if (rm) return null
  return (
    <>
      {paths.map((d, i) => (
        <circle key={d} r="2.5" fill="#0A84FF" opacity="0">
          <animateMotion dur={`${dur}s`} begin={`${i * stagger}s`} repeatCount="indefinite" path={d} keyPoints="0;1;1" keyTimes="0;0.45;1" calcMode="linear" />
          <animate attributeName="opacity" dur={`${dur}s`} begin={`${i * stagger}s`} repeatCount="indefinite" values="0;1;1;0;0" keyTimes="0;0.04;0.42;0.46;1" />
        </circle>
      ))}
    </>
  )
}

function ChipDiagram() {
  const chips = [
    { y: 80, label: 'Board', Icon: BoardIcon },
    { y: 200, label: 'Bugs', Icon: BugIcon },
    { y: 320, label: 'Changelog', Icon: ChangelogIcon },
  ]
  const { ref, play, replay } = usePlay<HTMLDivElement>()
  return (
    <div ref={ref} onMouseEnter={replay} className="mx-auto w-full max-w-[560px]">
      <Scaled width={560} height={400}>
        <svg viewBox="0 0 560 400" className="absolute inset-0 h-full w-full" aria-hidden>
          {[...TRACES, ...DECOR].map((d) => <path key={d} d={d} fill="none" stroke="rgba(255,255,255,0.22)" strokeDasharray="2 4" />)}
          {[[540, 120], [540, 280], [300, 20], [420, 380]].map(([x, y]) => <rect key={`${x}${y}`} x={x - 3} y={y - 3} width={6} height={6} fill="#000" stroke="rgba(255,255,255,0.3)" />)}
          {[0, 1, 2, 3, 4, 5].map((i) => <g key={i} stroke="rgba(255,255,255,0.25)"><path d={`M${316 + i * 18} 140v-8M${316 + i * 18} 260v8`} /><path d={`M420 ${156 + i * 18}h8M300 ${156 + i * 18}h-8`} /></g>)}
          <Pulses paths={TRACES} />
        </svg>
        {chips.map(({ y, label, Icon }) => (
          <div key={label} className="absolute flex flex-col items-center gap-2" style={{ left: 120, top: y, transform: 'translate(-50%, -32px)' }}>
            <Chip size={64}><Icon play={play} /></Chip>
            <span className={cx('text-label3', MONO_LABEL, 'text-[10px]')}>{label}</span>
          </div>
        ))}
        <div className="absolute" style={{ left: 300, top: 140 }}>
          <Chip size={120} active>
            <span className="flex h-14 w-14 items-center justify-center rounded-[14px] bg-white text-black shadow-[inset_0_-2px_0_rgba(0,0,0,0.25)]">
              <Glyph className="h-7" stroke={3} />
            </span>
          </Chip>
        </div>
      </Scaled>
    </div>
  )
}

function Feature({ Icon, title, line }: { Icon: typeof BugIcon; title: string; line: string }) {
  const { ref, play, replay } = usePlay<HTMLDivElement>()
  return (
    <div ref={ref} onMouseEnter={replay} className="group p-6 md:p-8">
      <Chip size={52} className="group-hover:border-white/25"><Icon play={play} /></Chip>
      <h3 className="mt-6 text-[17px] font-semibold tracking-[-0.01em]">{title}</h3>
      <p className="mt-1.5 max-w-[320px] text-[14px] leading-relaxed text-label2">{line}</p>
    </div>
  )
}

function WhatItDoes() {
  return (
    <Band id="product" alt>
      <div className={cx('grid divide-y lg:grid-cols-2 lg:divide-x lg:divide-y-0', 'divide-white/[0.08]')}>
        <div className="flex flex-col justify-between gap-10 p-6 md:p-10">
          <div>
            <Tag>What it does</Tag>
            <h2 className={cx(H2, 'mt-6')}>Everything your team is doing. <Serif>One</Serif> quiet place.</h2>
            <p className="mt-5 max-w-[440px] text-[16px] leading-relaxed text-label2">Tasks, bugs, daily updates and shared prompts live side by side. Commits from GitHub fill in the rest, so nobody has to ask for a status.</p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row"><GithubCTA label="Sign in" /><InviteCTA /></div>
        </div>
        <div className="dot-grid flex items-center justify-center px-4 py-10 md:px-8"><ChipDiagram /></div>
      </div>
      <div className={cx('grid divide-y border-t md:grid-cols-3 md:divide-x md:divide-y-0', RAIL, 'divide-white/[0.08]')}>
        <Feature Icon={BoardIcon} title="A board that moves itself" line="Drag cards or tick them done. A commit that mentions DVG-14 moves DVG-14 for you." />
        <Feature Icon={BugIcon} title="Bugs with steps, screenshots, and one-click fixed" line="Every bug carries how to reproduce it. Mark it fixed and everyone sees who fixed it." />
        <Feature Icon={ChangelogIcon} title="Commits become a changelog, with credit" line="feat:, fix: and finished tasks are grouped by week, each with @who and the commit hash." />
      </div>
    </Band>
  )
}

/* ================= 3. Connects to ================= */

const TOOLS = [
  { name: 'GitHub', Icon: GithubLineIcon }, { name: 'Git', Icon: GitIcon }, { name: 'Discord', Icon: DiscordIcon },
  { name: 'Telegram', Icon: TelegramIcon }, { name: 'Terminal', Icon: TerminalIcon }, { name: 'VS Code', Icon: VSCodeIcon },
]

function Integrations() {
  const { ref, w } = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const rm = useReducedMotion()
  const wide = w >= 600
  const gap = 12
  const cell = (w - gap * 5) / 6
  const cx6 = (i: number) => i * (cell + gap) + cell / 2
  const H = 110
  const mid = w / 2
  const path = (i: number) => `M${cx6(i)} 0V44H${mid}V${H}`
  return (
    <div ref={ref} className="mt-12">
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {TOOLS.map(({ name, Icon }, i) => (
          <button key={name} type="button" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
            className={cx('group relative flex aspect-square max-h-[120px] w-full flex-col items-center justify-center gap-3 rounded-[10px] border bg-black text-label2 transition-[transform,border-color,color] duration-200 ease-out hover:-translate-y-0.5 hover:border-white/30 hover:text-label', RAIL)}
            aria-label={`${name} integration`}>
            <Icon />
            <span className={cx(MONO_LABEL, 'text-[10px]')}>{name}</span>
          </button>
        ))}
      </div>
      {wide ? (
        <svg width={w} height={H} className="block" aria-hidden>
          {TOOLS.map((t, i) => <path key={t.name} d={path(i)} fill="none" stroke={hover === i ? '#0A84FF' : 'rgba(255,255,255,0.2)'} strokeDasharray="2 4" style={{ transition: 'stroke 200ms' }} />)}
          <path d={`M${mid} 44V${H}`} fill="none" stroke={hover !== null ? '#0A84FF' : 'rgba(255,255,255,0.2)'} strokeDasharray="2 4" style={{ transition: 'stroke 200ms' }} />
          {!rm && [0, hover].filter((x, k, a) => x !== null && a.indexOf(x) === k).map((i) => (
            <circle key={`p${i}`} r="2.5" fill="#0A84FF" opacity="0">
              <animateMotion dur="2.8s" repeatCount="indefinite" path={path(i as number)} keyPoints="0;1;1" keyTimes="0;0.55;1" calcMode="linear" />
              <animate attributeName="opacity" dur="2.8s" repeatCount="indefinite" values="0;1;1;0;0" keyTimes="0;0.04;0.52;0.56;1" />
            </circle>
          ))}
        </svg>
      ) : (
        <div className="mx-auto h-14 w-px border-l border-dashed border-white/20" aria-hidden />
      )}
      <div className="flex flex-col items-center gap-2.5">
        <Chip size={72} active><span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-white text-black"><Glyph className="h-[18px]" stroke={3} /></span></Chip>
        <span className={cx('text-label3', MONO_LABEL, 'text-[10px]')}>Devug · webhooks + API</span>
      </div>
    </div>
  )
}

function ConnectsTo() {
  return (
    <Band id="integrations">
      <div className="px-6 py-14 md:px-10 md:py-20">
        <Tag>Connects to</Tag>
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_1fr] lg:items-end">
          <h2 className={H2}>Plugs into the tools <Serif>you already</Serif> use.</h2>
          <p className="max-w-[420px] text-[15px] leading-relaxed text-label2">Push to GitHub, get pinged in Discord or Telegram, and keep working in your terminal and editor. Devug listens and keeps the board honest.</p>
        </div>
        <Integrations />
      </div>
    </Band>
  )
}

/* ================= 4. How it works ================= */

const STEPS = [
  { k: 'Invite your team', Icon: UpdateIcon, d: ['The workspace owner creates a 6-digit code.', 'It works once and expires after 48 hours.', 'There is no public sign-up, ever.'] },
  { k: 'Plan on the board', Icon: BoardIcon, d: ['Add tasks and bugs, then move them across.', 'Tick the circle when something is done.', 'Commits with (DVG-14) move cards for you.'] },
  { k: 'Post a daily update', Icon: UpdateIcon, d: ['Finished, working on, blocked.', 'Thirty seconds instead of a standup.', 'Blockers are visible to everyone right away.'] },
  { k: 'Ship it', Icon: ChangelogIcon, d: ['feat:, fix: and refactor: commits are read.', 'Finished tasks are added as well.', 'The changelog writes itself, with credit.'] },
  { k: 'Share prompts', Icon: VaultIcon, d: ['Keep the prompts your team actually reuses.', 'Fill in {{variables}}, then copy.', 'Private to you, or shared with the team.'] },
]

function HowTitle() {
  return (
    <div>
      <Tag>How it works</Tag>
      <h2 className={cx(H2, 'mt-6')}>From commit to <Serif>done</Serif>.</h2>
      <p className="mt-5 max-w-[360px] text-[15px] leading-relaxed text-label2">Five steps, most of which happen on their own once GitHub is connected.</p>
    </div>
  )
}

function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null)
  const scrollTo = useLandingScroll()
  const md = useMedia('(min-width: 768px)')
  const rm = useReducedMotion()
  const [step, setStep] = useState(0)
  const local = useMotionValue(0)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    const f = Math.min(STEPS.length - 0.001, Math.max(0, p * STEPS.length))
    setStep(Math.floor(f))
    local.set(f - Math.floor(f))
  })
  const jump = (i: number) => {
    const el = ref.current
    if (!el) return
    const top = el.getBoundingClientRect().top + window.scrollY
    const span = el.offsetHeight - window.innerHeight
    scrollTo(top + (span * (i + 0.15)) / STEPS.length)
  }
  const Illo = ISO_STEPS[step]

  return (
    <Band id="how" alt>
      {md && <div className={cx('border-b p-6 md:p-10 lg:hidden', RAIL)}><HowTitle /></div>}
      <div ref={ref} className="relative" style={md ? { height: `${STEPS.length * 85}vh` } : undefined}>
        {md ? (
          <div className="sticky top-14 grid h-[calc(100vh-56px)] min-h-[560px] grid-cols-[1.25fr_1fr] divide-x divide-white/[0.08] lg:grid-cols-[0.9fr_1.3fr_1fr]">
            <div className="hidden flex-col justify-between p-10 lg:flex">
              <HowTitle />
              <div className={cx('text-label3', MONO_LABEL)}><span className="text-label">0{step + 1}</span> / 0{STEPS.length}</div>
            </div>
            <div className="dot-grid relative flex items-center justify-center overflow-hidden p-6">
              <AnimatePresence mode="wait">
                <motion.div key={step} className="aspect-[420/380] w-full max-w-[480px]" initial={rm ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <Illo />
                </motion.div>
              </AnimatePresence>
              <AnimatePresence>
                {step < STEPS.length - 1 && (
                  <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    className={cx('absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full border bg-black px-3 py-1.5 text-label2', RAIL, MONO_LABEL, 'text-[10px]')}>
                    <span className="inline-flex items-center gap-1.5">Keep scrolling <ArrowDown className="h-3 w-3" /></span>
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <ol className="flex flex-col justify-center">
              {STEPS.map((s, i) => {
                const on = i === step
                return (
                  <li key={s.k} className={cx('border-b first:border-t', RAIL)}>
                    <button type="button" onClick={() => jump(i)} aria-current={on ? 'step' : undefined}
                      className={cx('relative w-full border-l-2 px-6 py-4 text-left transition-colors duration-200', on ? 'border-l-white bg-white/[0.02]' : 'border-l-transparent hover:bg-white/[0.02]')}>
                      <span className={cx(MONO_LABEL, on ? 'text-label' : 'text-label3')}>0{i + 1} · {s.k}</span>
                      <AnimatePresence initial={false}>
                        {on && (
                          <motion.div initial={rm ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE_OUT }} className="overflow-hidden">
                            <p className="pt-3 font-mono text-[12px] leading-[1.7] text-label2">{s.d.map((l) => <span key={l} className="block">{l}</span>)}</p>
                            <div className="mt-4 h-px w-full bg-white/[0.08]"><motion.div className="h-px origin-left bg-accent" style={{ scaleX: local }} /></div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </button>
                  </li>
                )
              })}
            </ol>
          </div>
        ) : (
          <div>
            <div className={cx('border-b p-6', RAIL)}><HowTitle /></div>
            {STEPS.map((s, i) => {
              const Step = ISO_STEPS[i]
              return (
                <div key={s.k} className={cx('border-b last:border-b-0', RAIL)}>
                  <div className="dot-grid px-6 py-6"><div className="mx-auto aspect-[420/380] max-w-[340px]"><Step /></div></div>
                  <div className="p-6 pt-4">
                    <span className={cx('text-label', MONO_LABEL)}>0{i + 1} · {s.k}</span>
                    <p className="mt-2 font-mono text-[12px] leading-[1.7] text-label2">{s.d.join(' ')}</p>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </Band>
  )
}

/* ================= 5. In numbers ================= */

function Stat({ to, suffix = '', label, big = false }: { to: number; suffix?: string; label: string; big?: boolean }) {
  const { ref, n } = useCountUp(to)
  return (
    <div>
      <div className={cx('font-display font-semibold tabular-nums', big ? 'text-[96px] leading-[0.85] tracking-[-0.06em] md:text-[132px]' : 'text-[32px] leading-none tracking-[-0.03em]')}>
        <span ref={ref}>{n}</span><span className={big ? 'text-label2' : 'text-label3'}>{suffix}</span>
      </div>
      <div className={cx('mt-3 text-label3', MONO_LABEL, big ? '' : 'text-[10px]')}>{label}</div>
    </div>
  )
}

function InNumbers() {
  return (
    <Band>
      <div className="grid divide-y divide-white/[0.08] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="p-6 md:p-10">
          <Tag>In numbers</Tag>
          <h2 className={cx(H2, 'mt-6')}>Less talking. <Serif>More</Serif> shipping.</h2>
        </div>
        <div className="flex flex-col justify-between gap-10 p-6 md:p-10">
          <Stat to={30} suffix="s" label="to post a daily update" big />
          <div className={cx('grid grid-cols-3 divide-x border-t pt-6', RAIL, 'divide-white/[0.08]')}>
            <div className="pr-4"><Stat to={6} label="digit invite codes" /></div>
            <div className="px-4"><Stat to={48} suffix="h" label="code lifetime" /></div>
            <div className="pl-4"><Stat to={10} label="max active invites" /></div>
          </div>
        </div>
      </div>
      <div className={cx('border-t px-5 pt-8 pb-14 md:px-10 md:pb-20', RAIL)}>
        <FigCaption n="02" label="Board · drag, or tick the circle" />
        <div className="relative">
          <Brackets />
          <div className={cx('overflow-hidden rounded-[8px] border', RAIL)}><Scaled width={1240} height={640}><MockBoard /></Scaled></div>
        </div>
      </div>
    </Band>
  )
}

/* ================= 6. Problem → Fix ================= */

const FIXES = [
  ['A 30-minute standup to say what you did yesterday', 'A 30-second daily update everyone reads when it suits them'],
  ['"Is that bug fixed?" asked three times in chat', 'Bugs with steps, screenshots, and one-click fixed'],
  ['Release notes written from memory on Friday', 'A changelog built from commits, with credit'],
]

function ProblemFix() {
  const rm = useReducedMotion()
  return (
    <Band alt>
      <div className={cx('flex items-center justify-between border-b px-6 py-5 md:px-10', RAIL)}>
        <Tag>The problem → the fix</Tag>
        <span className={cx('hidden text-label3 sm:block', MONO_LABEL, 'text-[10px]')}>03 rows</span>
      </div>
      <div className="divide-y divide-white/[0.08]">
        {FIXES.map(([a, b], i) => (
          <div key={a} className="grid items-center gap-3 px-6 py-7 md:grid-cols-[1fr_120px_1fr] md:gap-0 md:px-10 md:py-9">
            <div>
              <span className={cx('text-label3', MONO_LABEL, 'text-[10px]')}>Before · 0{i + 1}</span>
              <p className="mt-2 text-[18px] leading-snug text-label3 line-through decoration-white/25 md:text-[20px]">{a}</p>
            </div>
            <svg viewBox="0 0 120 24" className="h-6 w-20 rotate-90 justify-self-start md:w-full md:rotate-0 md:justify-self-center" aria-hidden>
              <motion.path d="M8 12H108M100 5l8 7-8 7" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round"
                initial={rm ? false : { pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.1 }} />
            </svg>
            <div>
              <span className={cx('text-accent', MONO_LABEL, 'text-[10px]')}>With Devug</span>
              <p className="mt-2 text-[18px] leading-snug md:text-[20px]">{b}</p>
            </div>
          </div>
        ))}
      </div>
    </Band>
  )
}

/* ================= 7. FAQ ================= */

const FAQ = [
  ['Do I need GitHub?', "No. Tasks, bugs, daily updates and the changelog all work without it. Connecting GitHub adds commits to the changelog and moves cards when a commit mentions a task ID."],
  ['Who can join?', 'Devug is open to people invited by Mikhail Respicio. To ask for an invitation, choose Request access on the sign-in page and email Mikhail a short description of your project.'],
  ['How do invite codes work?', 'Each 6-digit code is for one project. Mikhail sets its expiration and use limit and can revoke it at any time. Choose Invite code to enter yours, then follow the steps to join.'],
  ['Is my data private?', 'Yes. Workspaces are invite-only and private by default. Prompts can be kept private to you or shared with the team, and we never use your data to train models.'],
  ['Is it free?', "Devug is free during the private beta for teams of up to 10. We'll tell you well before anything changes."],
  ['Does it work on mobile?', 'Yes. You get a bottom tab bar, a "Move to…" action instead of drag and drop, and full-screen sheets for details.'],
]

function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  const rm = useReducedMotion()
  return (
    <Band id="faq">
      <div className="grid divide-y divide-white/[0.08] lg:grid-cols-[1fr_1.5fr] lg:divide-x lg:divide-y-0">
        <div className="p-6 md:p-10">
          <Tag>FAQ</Tag>
          <h2 className={cx(H2, 'mt-6')}>Everything you need to <Serif>know</Serif>.</h2>
        </div>
        <div className="divide-y divide-white/[0.08]">
          {FAQ.map(([q, a], i) => {
            const on = open === i
            return (
              <div key={q}>
                <button type="button" onClick={() => setOpen(on ? null : i)} aria-expanded={on}
                  className="grid w-full grid-cols-[24px_88px_1fr] items-center gap-2 px-6 py-5 text-left hover:bg-white/[0.02] md:grid-cols-[24px_104px_1fr] md:px-10">
                  <motion.span animate={{ rotate: on ? 45 : 0 }} transition={{ duration: rm ? 0 : 0.25, ease: EASE_OUT }} className="font-mono text-[16px] leading-none text-label2" aria-hidden>+</motion.span>
                  <span className={cx('text-label3', MONO_LABEL)}>[ Q.0{i + 1} ]</span>
                  <span className={cx('text-[16px] md:text-[17px]', on ? 'text-label' : 'text-label/85')}>{q}</span>
                </button>
                <AnimatePresence initial={false}>
                  {on && (
                    <motion.div initial={rm ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE_OUT }} className="overflow-hidden">
                      <p className="max-w-[620px] px-6 pb-6 pl-[calc(24px+24px+88px+16px)] text-[15px] leading-relaxed text-label2 md:px-10 md:pl-[calc(40px+24px+104px+16px)]">{a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      </div>
    </Band>
  )
}

/* ================= 8. CTA + Footer ================= */

function Footer() {
  const { go } = useStore()
  const scrollTo = useLandingScroll()
  const cols: [string, [string, string | (() => void)][]][] = [
    ['Product', [['Board', () => go('login')], ['Bugs', () => go('login')], ['Changelog', () => go('login')], ['Prompt Vault', () => go('login')]]],
    ['Resources', [['How it works', () => scrollTo(document.getElementById('how'), -56)], ['Integrations', () => scrollTo(document.getElementById('integrations'), -56)], ['FAQ', () => scrollTo(document.getElementById('faq'), -56)], ['Join with code', () => go('join')]]],
    ['Legal', legalLinks.map(({ label, path }) => [label, path])],
  ]
  return (
    <>
      <Band alt>
        <div className="grid divide-y divide-white/[0.08] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <div className="p-6 md:p-10"><h2 className={H2}>Bring your team in. Leave the <Serif>standup</Serif> out.</h2></div>
          <div className="flex flex-col justify-center gap-5 p-6 md:p-10">
            <p className="max-w-[420px] text-[15px] leading-relaxed text-label2">Got a code from your workspace owner? You're one step away.</p>
            <div className="flex flex-col gap-2.5 sm:flex-row"><GithubCTA /><InviteCTA /></div>
          </div>
        </div>
      </Band>
      <Band frameClass="overflow-hidden">
        <div className="grid gap-10 px-6 pt-12 md:grid-cols-[1.4fr_repeat(3,1fr)] md:px-10">
          <div>
            <div className="flex items-center gap-2.5"><DrawnMark size={26} /><span className="text-[16px] font-semibold">Devug</span></div>
            <p className="mt-4 max-w-[280px] text-[13px] leading-relaxed text-label2">A private workspace for small dev teams.</p>
            <div className="mt-2"><CreatorCredit /></div>
          </div>
          {cols.map(([h, links]) => (
            <div key={h}>
              <div className={cx('mb-4 text-label3', MONO_LABEL, 'text-[10px]')}>{h}</div>
              <ul className="space-y-2.5">
                {links.map(([label, action]) => (
                  <li key={label} className="text-[14px] text-label2 hover:text-label">
                    {typeof action === 'string' ? <a href={action}>{label}</a> : <button onClick={action}>{label}</button>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className={cx('mt-12 flex items-center justify-between border-t px-6 py-4 text-label3 md:px-10', RAIL, MONO_LABEL, 'text-[10px]')}>
          <span>© {new Date().getFullYear()} Devug</span><span className="hidden sm:inline">Designed for teams of 2–10</span>
        </div>
        <div className="relative h-[17vw] max-h-[230px] min-h-[80px] overflow-hidden" aria-hidden>
          <div className="absolute -bottom-[0.22em] left-1/2 -translate-x-1/2 font-display text-[min(27vw,370px)] leading-none font-semibold tracking-[-0.06em] whitespace-nowrap text-[#17171a]">
            De<Glyph className="mx-[0.03em] inline-block h-[0.74em] w-auto" stroke={2.9} />ug
          </div>
        </div>
      </Band>
    </>
  )
}

export default function Landing() {
  const landingRef = useRef<HTMLDivElement>(null)
  const reducedMotion = useReducedMotion()
  return (
    <div ref={landingRef} data-landing-page className="min-h-dvh bg-black text-label">
      {!reducedMotion && <ReactLenis root options={{ autoRaf: true, stopInertiaOnNavigate: true }} />}
      <TargetCursor
        container={landingRef}
        targetSelector="button:not(:disabled), a[href]"
        cursorColorOnTarget="#0A84FF"
        blendMode="normal"
        spinDuration={2}
        size={28}
        cornerSize={10}
        thickness={2}
        padding={5}
        showLabel={false}
        hideDefaultCursor
        parallaxOn
      />
      <Nav />
      <main>
        <Hero />
        <WhatItDoes />
        <ConnectsTo />
        <HowItWorks />
        <InNumbers />
        <ProblemFix />
        <Faq />
      </main>
      <Footer />
    </div>
  )
}
