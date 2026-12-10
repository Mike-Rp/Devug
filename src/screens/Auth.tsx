import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion, type Variants } from 'motion/react'
import { ArrowLeft, ArrowRight, CircleCheck, Clock, Eye, EyeOff, Loader2, Lock, TriangleAlert } from 'lucide-react'
import { EXPIRED_CODE, MEMBERS, VALID_CODE } from '../data'
import { useStore } from '../store'
import { Avatar, Glyph, GithubIcon, cx } from '../ui'
import { HeroChip, usePointerParallax } from './landing/chip'
import { DrawnMark } from './landing/icons'
import { Brackets, GithubCTA, GlyphField, InviteCTA, MONO_LABEL, Serif, StatusCaption, Tag } from './landing/parts'
import type { InviteCheck } from '../lib/team'

export { GithubIcon }

const EASE = [0.16, 1, 0.3, 1] as const
const LINE = 'bg-white/[0.08]'

/* ================= Frame ================= */

const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.35 } } }
const rise: Variants = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } } }
/** One staggered row of the form. */
export const Item = ({ children, className = '' }: { children: ReactNode; className?: string }) => <motion.div variants={rise} className={className}>{children}</motion.div>

function DrawLine({ className, axis }: { className: string; axis: 'x' | 'y' }) {
  const rm = useReducedMotion()
  return (
    <motion.span aria-hidden className={cx('pointer-events-none absolute', LINE, className)} style={{ originX: 0, originY: 0 }}
      initial={rm ? false : axis === 'x' ? { scaleX: 0 } : { scaleY: 0 }} animate={axis === 'x' ? { scaleX: 1 } : { scaleY: 1 }}
      transition={{ duration: 0.7, ease: EASE }} />
  )
}

export function AuthFrame({ story, stepKey, children }: { story: ReactNode; stepKey: string; children: ReactNode }) {
  const { go } = useStore()
  return (
    <div className="grain relative min-h-dvh bg-black text-label">
      <div className="relative mx-auto flex min-h-dvh max-w-[1280px] flex-col">
        <DrawLine axis="y" className="top-0 bottom-0 left-0 hidden w-px md:block" />
        <DrawLine axis="y" className="top-0 right-0 bottom-0 hidden w-px md:block" />
        <header className="relative flex h-14 shrink-0 items-center px-5 md:px-6">
          <button onClick={() => go('landing')} className="flex items-center gap-2.5" aria-label="Devug home">
            <DrawnMark size={28} />
            <span className="text-[17px] font-semibold tracking-[-0.02em]">De<Glyph className="mx-[0.04em] inline-block h-[0.76em] w-auto" stroke={2.9} />ug</span>
          </button>
          <div className="flex-1" />
          <button onClick={() => go('landing')} className={cx('group inline-flex h-9 items-center gap-1.5 text-label2 hover:text-label', MONO_LABEL)}>
            <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" /> Back to site
          </button>
          <DrawLine axis="x" className="right-0 bottom-0 left-0 h-px" />
        </header>
        <div className="relative grid flex-1 md:grid-cols-[55fr_45fr]">
          {story}
          <DrawLine axis="y" className="top-0 bottom-0 left-[55%] hidden w-px md:block" />
          <main className="flex items-center justify-center px-5 py-10 md:px-10">
            <AnimatePresence mode="wait">
              <motion.div key={stepKey} className="w-full max-w-[380px]" variants={stagger} initial="hidden" animate="show" exit={{ opacity: 0, transition: { duration: 0.15 } }}>
                <Item className="mb-8 md:hidden">
                  <p className="font-display text-[22px] leading-tight font-semibold tracking-[-0.02em]">Your team's work, <Serif>without</Serif> the meetings.</p>
                </Item>
                {children}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </div>
  )
}

/* ================= Story panel ================= */

export function Story({ fig, card }: { fig: string; card: ReactNode }) {
  const rm = useReducedMotion()
  const { anchor, pointer } = usePointerParallax(!rm)
  return (
    <aside className="relative hidden flex-col overflow-hidden bg-[#050506] md:flex" data-glyph-host aria-hidden>
      <div className="pointer-events-none absolute inset-0" style={{
        backgroundImage: 'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
        backgroundSize: '32px 32px', maskImage: 'radial-gradient(70% 65% at 50% 45%, black 30%, transparent 100%)', WebkitMaskImage: 'radial-gradient(70% 65% at 50% 45%, black 30%, transparent 100%)',
      }} />
      <GlyphField className="inset-0 h-full w-full opacity-40 [mask-image:radial-gradient(60%_55%_at_50%_40%,black,transparent)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-[radial-gradient(70%_100%_at_50%_100%,rgba(10,70,170,0.32),transparent_70%)]" />
      <div className="relative p-8 lg:p-10"><Tag>{fig}</Tag></div>
      <div className="relative flex flex-1 flex-col items-center justify-center gap-2 px-8">
        <div ref={anchor}><HeroChip size={180} pointer={pointer} animated={!rm} /></div>
        {card}
      </div>
      <div className="relative p-8 lg:p-10">
        <h2 className="font-display text-[30px] leading-[1.04] font-semibold tracking-[-0.03em] lg:text-[36px]">Your team's work, <Serif>without</Serif> the meetings.</h2>
        <p className="mt-3 max-w-[420px] text-[15px] leading-relaxed text-label2">A quiet, private workspace for small dev teams. Commits become progress.</p>
        <div className="mt-5"><StatusCaption>All systems normal · v0.4</StatusCaption></div>
      </div>
    </aside>
  )
}

const EXAMPLES = [
  { cmd: 'feat: add prompt version history (DVG-14)', kind: 'Added', color: '#BF5AF2', text: 'Prompt version history', by: 'liacodes', hash: 'a3f91c2' },
  { cmd: 'fix: drag duplicate on safari (DVG-15)', kind: 'Fixed', color: '#FF9F0A', text: 'Drag duplicate on Safari', by: 'mcruz', hash: '7be20d1' },
  { cmd: 'refactor: split board components', kind: 'Changed', color: '#0A84FF', text: 'Split board components', by: 'jacer', hash: 'c41e8aa' },
]

/** "$ git commit …" types out, an arrow draws, the changelog line fades in. Loops every 5s. */
export function CommitCard() {
  const rm = useReducedMotion()
  const [i, setI] = useState(0)
  const [typed, setTyped] = useState(rm ? EXAMPLES[0].cmd.length : 0)
  const ex = EXAMPLES[i]
  const full = typed >= ex.cmd.length
  useEffect(() => {
    if (rm) return
    setTyped(0)
    const type = setInterval(() => setTyped((n) => { if (n >= ex.cmd.length) { clearInterval(type); return n } return n + 1 }), 32)
    const next = setTimeout(() => setI((x) => (x + 1) % EXAMPLES.length), 5000)
    return () => { clearInterval(type); clearTimeout(next) }
  }, [i, rm, ex.cmd.length])
  return (
    <div className="relative mt-4 w-full max-w-[460px] rounded-[8px] border border-white/[0.08] bg-[#0A0A0B] px-4 py-3.5 font-mono text-[12px] leading-relaxed">
      <Brackets inset={-7} />
      <div className="min-h-[38px] break-words text-label/90">
        <span className="text-label3">$ </span>git commit -m '<span className="text-label">{ex.cmd.slice(0, typed)}</span>'
        {!full && <span className="ml-px inline-block h-[13px] w-[7px] translate-y-[2px] animate-blink bg-accent" />}
      </div>
      <div className="my-1 flex h-9 items-center gap-3 pl-1">
        <svg width="12" height="34" viewBox="0 0 12 34" aria-hidden>
          <motion.path key={`a${i}`} d="M6 2V30M2 26l4 5 4-5" fill="none" stroke="rgba(255,255,255,0.45)" strokeDasharray="2 3" strokeLinecap="round"
            initial={rm ? false : { pathLength: 0, opacity: 0 }} animate={full ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }} transition={{ duration: 0.4, ease: EASE }} />
        </svg>
        <span className={cx('text-label3 transition-opacity duration-300', MONO_LABEL, 'text-[10px]', full ? 'opacity-100' : 'opacity-0')}>Becomes</span>
      </div>
      <motion.div key={`b${i}`} className="text-label/90" initial={rm ? false : { opacity: 0, y: 4 }} animate={full ? { opacity: 1, y: 0 } : { opacity: 0, y: 4 }} transition={{ duration: 0.4, ease: EASE, delay: rm ? 0 : 0.35 }}>
        <span style={{ color: ex.color }}>{ex.kind}</span> <span className="text-label3">·</span> {ex.text} <span className="text-label3">· by</span> @{ex.by} <span className="text-label3">·</span> <span className="text-accent">{ex.hash}</span>
      </motion.div>
    </div>
  )
}

/** Join page: code digits drop in, then a new member appears in the team row. */
export function InviteCard() {
  const rm = useReducedMotion()
  const [cycle, setCycle] = useState(0)
  useEffect(() => { if (rm) return; const t = setInterval(() => setCycle((c) => c + 1), 6000); return () => clearInterval(t) }, [rm])
  return (
    <div className="relative mt-4 w-full max-w-[420px] rounded-[8px] border border-white/[0.08] bg-[#0A0A0B] px-4 py-4">
      <Brackets inset={-7} />
      <div className={cx('mb-3 text-label3', MONO_LABEL, 'text-[10px]')}>Invite · Devug Team · Member</div>
      <div key={`c${cycle}`} className="flex gap-1.5">
        {VALID_CODE.split('').map((d, j) => (
          <div key={j} className="flex h-10 w-9 items-center justify-center overflow-hidden rounded-[6px] border border-white/[0.12] font-mono text-[18px]">
            <motion.span initial={rm ? false : { y: -22, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.35, ease: EASE, delay: 0.2 + j * 0.12 }}>{d}</motion.span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-3 border-t border-white/[0.06] pt-3">
        <div className="flex -space-x-1.5">
          {MEMBERS.map((m) => <span key={m.id} className="rounded-full ring-2 ring-[#0A0A0B]"><Avatar id={m.id} size={24} /></span>)}
          <motion.span key={`k${cycle}`} className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-[#0A0A0B]"
            style={{ background: 'linear-gradient(150deg,#FF9F0A,#FF9F0AAA)' }}
            initial={rm ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', bounce: 0.35, duration: 0.5, delay: rm ? 0 : 1.2 }}>K</motion.span>
        </div>
        <motion.span key={`t${cycle}`} className="font-mono text-[11px] text-label2" initial={rm ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: rm ? 0 : 1.5 }}>Ken joined as Member</motion.span>
      </div>
    </div>
  )
}

/* ================= Form pieces ================= */

const fieldCls = 'h-11 w-full rounded-[8px] border border-white/[0.08] bg-[#0E0E10] px-3.5 font-sans text-[16px] text-label outline-none transition-[border-color,box-shadow] duration-150 placeholder:font-sans placeholder:text-[15px] placeholder:text-label3 focus:border-accent focus:shadow-[0_0_0_3px_rgba(10,132,255,0.18)] aria-[invalid=true]:border-bug max-md:h-12 md:text-[15px]'

export function AuthField({ label, error, children, id, aside }: { label: string; error?: string; children: ReactNode; id: string; aside?: ReactNode }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label htmlFor={id} className={cx('text-label2', MONO_LABEL)}>{label}</label>
        {aside}
      </div>
      {children}
      {error && <p id={`${id}-err`} className="mt-2 flex items-center gap-1.5 text-[13px] text-bug"><TriangleAlert className="h-3.5 w-3.5 shrink-0" />{error}</p>}
    </div>
  )
}

export function TextInput({ id, error, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { id: string; error?: string }) {
  return <input id={id} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-err` : undefined} className={fieldCls} {...p} />
}

export function PasswordInput({ id, error, value, onChange, placeholder, autoComplete }: { id: string; error?: string; value: string; onChange: (v: string) => void; placeholder: string; autoComplete: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <TextInput id={id} error={error} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} style={{ paddingRight: 48 }} />
      <button type="button" onClick={() => setShow((x) => !x)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}
        className="absolute top-0 right-0 flex h-full w-12 items-center justify-center text-label3 hover:text-label">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}

export function OutlineButton({ children, disabled, onClick, type = 'button', variant = 'outline' }: { children: ReactNode; disabled?: boolean; onClick?: () => void; type?: 'button' | 'submit'; variant?: 'outline' | 'solid' }) {
  return (
    <button type={type} disabled={disabled} onClick={onClick}
      className={cx('inline-flex h-11 w-full items-center justify-center gap-2 rounded-[6px] font-mono text-[11px] font-medium tracking-[0.06em] uppercase transition-[background-color,border-color,opacity] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:cursor-not-allowed disabled:opacity-40 max-md:h-12',
        variant === 'solid' ? 'bg-white text-black enabled:hover:bg-[#e8e8ea]' : 'border border-white/[0.16] text-label enabled:hover:border-white/30 enabled:hover:bg-white/[0.03]')}>
      {children}
    </button>
  )
}

export function Divider({ label }: { label: string }) {
  return <div className={cx('flex items-center gap-3 py-6 text-label3', MONO_LABEL, 'text-[10px]')}><span className="h-px flex-1 bg-white/[0.08]" />{label}<span className="h-px flex-1 bg-white/[0.08]" /></div>
}

export function Heading({ tag, title, sub }: { tag: string; title: string; sub: ReactNode }) {
  return (
    <>
      <Item><Tag>{tag}</Tag></Item>
      <Item className="mt-5 mb-8">
        <h1 className="font-display text-[28px] leading-tight font-semibold tracking-[-0.02em]">{title}</h1>
        <p className="mt-1.5 text-[15px] text-label2">{sub}</p>
      </Item>
    </>
  )
}

const emailOk = (e: string) => /^\S+@\S+\.\S+$/.test(e)

/* ================= Sign in ================= */

export function Login() {
  const { go, toast } = useStore()
  const uid = useId()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState<'gh' | 'pw' | null>(null)
  const errors = submitted ? {
    email: !email.trim() ? 'Enter your email.' : !emailOk(email) ? "That doesn't look like an email address." : undefined,
    pw: pw.length < 6 ? 'Passwords are at least 6 characters.' : undefined,
  } : {}
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (!emailOk(email) || pw.length < 6) return
    setBusy('pw'); setTimeout(() => go('home'), 700)
  }
  return (
    <AuthFrame stepKey="login" story={<Story fig="Fig. 02 · Sign in" card={<CommitCard />} />}>
      <Heading tag="Sign in" title="Welcome back." sub="Your team is mid-sprint." />
      <Item><GithubCTA block disabled={!!busy} onClick={() => { setBusy('gh'); setTimeout(() => go('home'), 700) }} /></Item>
      <Item><Divider label="Or with email" /></Item>
      <form noValidate onSubmit={submit} className="space-y-5">
        <Item><AuthField id={`${uid}-email`} label="Email" error={errors.email}>
          <TextInput id={`${uid}-email`} error={errors.email} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@team.dev" />
        </AuthField></Item>
        <Item><AuthField id={`${uid}-pw`} label="Password" error={errors.pw}
          aside={<button type="button" onClick={() => toast('If that email has an account, a reset link is on its way.', 'info')} className="text-[13px] text-label2 hover:text-label">Forgot password?</button>}>
          <PasswordInput id={`${uid}-pw`} error={errors.pw} value={pw} onChange={setPw} placeholder="Enter your password" autoComplete="current-password" />
        </AuthField></Item>
        <Item><OutlineButton type="submit" disabled={!email || !pw || !!busy}>{busy === 'pw' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign in'}</OutlineButton></Item>
      </form>
      <Item className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-6">
        <span className="text-[13px] text-label2">Have an invite code?</span>
        <InviteCTA />
      </Item>
      <Item><p className="mt-6 text-[12px] leading-relaxed text-label3">By signing in you agree to the <button className="underline underline-offset-2 hover:text-label2">Terms</button> and <button className="underline underline-offset-2 hover:text-label2">Privacy Policy</button>.</p></Item>
    </AuthFrame>
  )
}

/* ================= Join ================= */

export function Join() {
  const { go } = useStore()
  const [step, setStep] = useState<'code' | 'account' | 'welcome'>('code')
  return (
    <AuthFrame stepKey={step} story={<Story fig="Fig. 03 · Join" card={<InviteCard />} />}>
      {step === 'code' && <CodeStep onValid={() => setStep('account')} />}
      {step === 'account' && <AccountStep onDone={() => setStep('welcome')} onBack={() => setStep('code')} />}
      {step === 'welcome' && <Welcome onGo={() => go('home')} />}
    </AuthFrame>
  )
}

type CodeState = 'default' | 'typing' | 'checking' | 'valid' | 'invalid' | 'expired' | 'locked'
const LOCK_SECONDS = 14 * 60 + 32

export function CodeStep({ onValid, verifyCode, initialCode = '' }: { onValid: (code: string) => void; verifyCode?: (code: string) => Promise<InviteCheck>; initialCode?: string }) {
  const { go } = useStore()
  const rm = useReducedMotion()
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const [state, setState] = useState<CodeState>('default')
  const [attempts, setAttempts] = useState(4)
  const [shake, setShake] = useState(0)
  const [lockLeft, setLockLeft] = useState(0)
  const [focus, setFocus] = useState(0)
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const request = useRef(0)
  const [serverError, setServerError] = useState('')
  const locked = state === 'locked'

  useEffect(() => { const t = setTimeout(() => refs.current[0]?.focus(), 450); return () => clearTimeout(t) }, [])
  useEffect(() => {
    if (!locked) return
    const t = setInterval(() => setLockLeft((s) => {
      if (s <= 1) { clearInterval(t); setState('default'); setAttempts(4); return 0 }
      return s - 1
    }), 1000)
    return () => clearInterval(t)
  }, [locked])

  const verify = async (code: string) => {
    const sequence = ++request.current
    setServerError('')
    setState('checking')
    if (verifyCode) {
      try {
        const result = await verifyCode(code)
        if (sequence !== request.current) return
        if (result.status === 'valid') { setState('valid'); return }
        if (result.status === 'expired') { setState('expired'); return }
        setAttempts(result.remaining ?? 0)
        setShake(value => value + 1)
        if (result.status === 'locked') { setState('locked'); setLockLeft(result.retryAfter ?? 900); setDigits(Array(6).fill('')) }
        else setState('invalid')
      } catch (error) {
        if (sequence !== request.current) return
        setState('typing'); setServerError(error instanceof Error ? error.message : 'Could not check this code.')
      }
      return
    }
    setTimeout(() => {
      if (code === VALID_CODE) { setState('valid'); navigator.vibrate?.(10); return }
      if (code === EXPIRED_CODE) { setState('expired'); return }
      const left = attempts - 1
      setAttempts(left)
      setShake((n) => n + 1)
      if (left <= 0) { setState('locked'); setLockLeft(LOCK_SECONDS); setDigits(Array(6).fill('')) } else setState('invalid')
    }, 450)
  }
  useEffect(() => {
    if (/^[0-9]{6}$/.test(initialCode)) { setDigits(initialCode.split('')); void verify(initialCode) }
    return () => { request.current++ }
  }, []) // The prefilled code is only consumed on entry.
  const fill = (start: number, chars: string) => {
    const next = [...digits]
    let i = start
    for (const ch of chars.replace(/\D/g, '')) { if (i > 5) break; next[i++] = ch }
    setDigits(next)
    const code = next.join('')
    if (code.length === 6) { refs.current[5]?.blur(); verify(code) } else { setState(code.length ? 'typing' : 'default'); refs.current[Math.min(i, 5)]?.focus() }
  }
  const onKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault()
      const next = [...digits]
      if (next[i]) next[i] = ''
      else if (i > 0) { next[i - 1] = ''; refs.current[i - 1]?.focus() }
      setDigits(next)
      setState(next.join('') ? 'typing' : 'default')
    }
    if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus()
    if (e.key === 'ArrowRight' && i < 5) refs.current[i + 1]?.focus()
  }
  const box = (i: number) => {
    if (state === 'valid') return 'border-done text-done bg-done/[0.08]'
    if (state === 'invalid') return 'border-bug text-bug bg-bug/[0.06]'
    if (state === 'expired') return 'border-[#FFD60A]/50 text-label2'
    if (locked) return 'border-white/[0.06] text-label3'
    return focus === i ? 'border-accent shadow-[0_0_0_3px_rgba(10,132,255,0.18)]' : 'border-white/[0.12]'
  }
  const mm = String(Math.floor(lockLeft / 60)).padStart(2, '0')
  const ss = String(lockLeft % 60).padStart(2, '0')

  return (
    <>
      <Heading tag="Join your team" title="Enter your invite code." sub="Ask your workspace owner for a 6-digit code." />
      <Item>
        <motion.div key={shake} className={cx('flex justify-between gap-2', locked && 'opacity-40')}
          animate={shake && !rm ? { x: [0, -10, 10, -8, 8, -4, 4, 0] } : {}} transition={{ duration: 0.45 }}
          onPaste={(e) => { e.preventDefault(); if (!locked) fill(0, e.clipboardData.getData('text')) }}>
          {digits.map((d, i) => (
            <input key={i} ref={(el) => { refs.current[i] = el }} value={d}
              disabled={locked || state === 'checking' || state === 'valid'}
              inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} aria-label={`Digit ${i + 1} of 6`} maxLength={6}
              onFocus={(e) => { setFocus(i); e.target.select() }} onBlur={() => setFocus(-1)}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '')
                if (!v) return
                if (state === 'invalid' || state === 'expired') { const fresh = Array(6).fill(''); fresh[i] = v.slice(-1); setDigits(fresh); setState('typing'); refs.current[i + 1]?.focus(); return }
                fill(i, v.length > 1 && d ? v.replace(d, '') : v)
              }}
              onKeyDown={(e) => onKey(i, e)}
              style={{ transitionDelay: state === 'valid' && !rm ? `${i * 70}ms` : '0ms' }}
              className={cx('aspect-square w-full max-w-14 min-w-0 rounded-[8px] border bg-[#0E0E10] text-center font-mono text-[24px] text-label caret-accent outline-none transition-[border-color,background-color,color,box-shadow] duration-200 disabled:cursor-not-allowed', box(i))} />
          ))}
        </motion.div>
      </Item>
      <Item className="mt-5 min-h-[104px]">
        <AnimatePresence mode="wait">
          <motion.div key={state} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, delay: state === 'valid' && !rm ? 0.45 : 0 }}>
            {(state === 'default' || state === 'typing') && <p className="text-[14px] text-label2">{state === 'typing' ? `${6 - digits.join('').length} more digit${6 - digits.join('').length === 1 ? '' : 's'}` : 'Paste the whole code or type it digit by digit.'}</p>}
            {state === 'checking' && <p className="flex items-center gap-2 text-[14px] text-label2"><Loader2 className="h-4 w-4 animate-spin" /> Checking code</p>}
            {state === 'invalid' && <p className="flex items-center gap-2 text-[14px] text-bug"><TriangleAlert className="h-4 w-4" /> Invalid code · {attempts} attempt{attempts === 1 ? '' : 's'} left</p>}
            {state === 'expired' && <p className="flex items-center gap-2 text-[14px] text-[#FFD60A]"><Clock className="h-4 w-4" /> This code expired. Ask for a new one.</p>}
            {locked && (
              <div className="flex items-start gap-3 rounded-[8px] border border-white/[0.08] bg-[#0E0E10] p-3.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-label2" />
                <div>
                  <div className={cx('text-label', MONO_LABEL)}>Locked · <span className="tabular-nums">{mm}:{ss}</span></div>
                  <p className="mt-1 text-[13px] text-label2">Too many attempts. Try again when the timer runs out.</p>
                </div>
              </div>
            )}
            {state === 'valid' && (
              <div>
                <p className="mb-4 flex items-center gap-2 text-[15px]"><CircleCheck className="h-[18px] w-[18px] text-done" /> You're invited to <span className="font-semibold">Devug Team</span> <span className="text-label2">as Member</span></p>
                <OutlineButton variant="solid" onClick={() => onValid(digits.join(''))}>Continue <ArrowRight className="h-3.5 w-3.5" /></OutlineButton>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </Item>
      {serverError && <Item><p role="alert" className="mb-4 text-[13px] text-danger">{serverError}</p><button type="button" className="text-[13px] text-accent" onClick={() => { void verify(digits.join('')) }}>Try checking again</button></Item>}
      {!verifyCode && <Item><p className="mt-2 rounded-[8px] border border-white/[0.06] px-3.5 py-3 font-mono text-[11px] leading-relaxed text-label3">Demo: <span className="text-label2">482913</span> valid · <span className="text-label2">250117</span> expired · anything else invalid (4 tries, then locked)</p></Item>}
      <Item className="mt-8 flex items-center justify-between gap-3 border-t border-white/[0.08] pt-6">
        <span className="text-[13px] text-label2">Already a member?</span>
        <button onClick={() => go('login')} className={cx('inline-flex h-9 items-center gap-1.5 rounded-[6px] border border-white/[0.16] px-3 text-label hover:border-white/30', MONO_LABEL)}>Sign in <ArrowRight className="h-3.5 w-3.5" /></button>
      </Item>
    </>
  )
}

function AccountStep({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const uid = useId()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const errors = submitted ? {
    name: !name.trim() ? 'Tell your team what to call you.' : undefined,
    email: !emailOk(email) ? 'Enter a valid email address.' : undefined,
    pw: pw.length < 8 ? 'Use at least 8 characters.' : undefined,
  } : {}
  const strength = Math.min(4, [pw.length >= 8, /[A-Z]/.test(pw), /\d/.test(pw), /[^\w]/.test(pw)].filter(Boolean).length)
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); setSubmitted(true)
    if (!name.trim() || !emailOk(email) || pw.length < 8) return
    setBusy(true); setTimeout(onDone, 600)
  }
  return (
    <>
      <Item><button onClick={onBack} className={cx('-ml-1 mb-5 inline-flex h-9 items-center gap-1.5 text-label2 hover:text-label', MONO_LABEL)}><ArrowLeft className="h-3.5 w-3.5" /> Code</button></Item>
      <Heading tag="Create account" title="Create your account." sub={<span className="inline-flex items-center gap-1.5"><CircleCheck className="h-4 w-4 text-done" /> Invite accepted · Member of Devug Team</span>} />
      <Item><GithubCTA label="Continue with GitHub" block disabled={busy} onClick={() => { setBusy(true); setTimeout(onDone, 600) }} /></Item>
      <Item><Divider label="Or with email" /></Item>
      <form noValidate onSubmit={submit} className="space-y-5">
        <Item><AuthField id={`${uid}-n`} label="Name" error={errors.name}><TextInput id={`${uid}-n`} error={errors.name} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" /></AuthField></Item>
        <Item><AuthField id={`${uid}-e`} label="Email" error={errors.email}><TextInput id={`${uid}-e`} error={errors.email} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@team.dev" /></AuthField></Item>
        <Item>
          <AuthField id={`${uid}-p`} label="Password" error={errors.pw}>
            <PasswordInput id={`${uid}-p`} error={errors.pw} value={pw} onChange={setPw} placeholder="At least 8 characters" autoComplete="new-password" />
            <div className="mt-2 flex gap-1" aria-hidden>{[0, 1, 2, 3].map((i) => <span key={i} className={cx('h-[3px] flex-1 rounded-full transition-colors', i < strength ? (strength > 2 ? 'bg-done' : 'bg-accent') : 'bg-white/[0.08]')} />)}</div>
          </AuthField>
        </Item>
        <Item><OutlineButton type="submit" disabled={!name || !email || !pw || busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create account'}</OutlineButton></Item>
      </form>
    </>
  )
}

function Welcome({ onGo }: { onGo: () => void }) {
  const rm = useReducedMotion()
  return (
    <>
      <Heading tag="Welcome" title="Welcome to Devug Team." sub="You're in. Here's who you'll be shipping with." />
      <Item className="mb-8 flex -space-x-2">
        {MEMBERS.map((m, i) => (
          <motion.span key={m.id} className="rounded-full ring-2 ring-black" initial={rm ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.06, duration: 0.35, ease: EASE }}><Avatar id={m.id} size={40} /></motion.span>
        ))}
      </Item>
      <Item className="mb-8 space-y-2.5 text-[14px] text-label2">
        {['Your board is ready: Devug Web', 'Lia, Marco and Jace already posted their daily update', '4 team prompts are waiting in the Vault'].map((t) => (
          <div key={t} className="flex items-center gap-2.5"><CircleCheck className="h-4 w-4 shrink-0 text-done" />{t}</div>
        ))}
      </Item>
      <Item><OutlineButton variant="solid" onClick={onGo}>Go to dashboard <ArrowRight className="h-3.5 w-3.5" /></OutlineButton></Item>
    </>
  )
}
