import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, ChevronDown, CircleCheck, Copy, Eye, KeyRound, Link2, ListTodo, Lock, Plus, Search, Trash2, UserPlus } from 'lucide-react'
import { LAST_ACTIVE, ME, OWNER, PROJECT_COLORS, memberById, type Project, type ProjectCode } from './data'
import { useStore, VIEWERS } from './store'
import { PageHeader } from './shell'
import { Avatar, Button, Checkbox, Field, GithubIcon, Input, MenuItem, Modal, Mono, Popover, SPRING, Segmented, Select, cx } from './ui'

/* ================= Helpers ================= */

/** "Landing Revamp" → LRV, "Mobile App" → MAP, "Devug" → DVG. */
export function suggestPrefix(name: string) {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
  if (!words.length) return ''
  let out = words.slice(0, 4).map((w) => w[0]).join('')
  const rest = [...words[words.length - 1].slice(1)]
  // Top up to three letters with consonants from the last word, then any letters.
  for (const c of rest.filter((c) => !'AEIOU'.includes(c))) { if (out.length >= 3) break; out += c }
  for (const c of rest) { if (out.length >= 3) break; if (!out.includes(c)) out += c }
  return out.slice(0, 4)
}

const hoursLabel = (h: number) => (h <= 48 ? `${h}h` : `${Math.round(h / 24)} days`)
export const maskCode = (c: string) => `•••${c.slice(-3)}`
const newCode = () => String(Math.floor(100000 + Math.random() * 900000))

const USES = ['1 person', 'Up to 5', 'Up to 10'] as const
const EXPIRES = ['24h', '48h', '7 days'] as const
type Uses = (typeof USES)[number]
type Expires = (typeof EXPIRES)[number]
const USES_N: Record<Uses, number> = { '1 person': 1, 'Up to 5': 5, 'Up to 10': 10 }
const EXPIRES_H: Record<Expires, number> = { '24h': 24, '48h': 48, '7 days': 168 }

/* ================= Code boxes ================= */

type Tone = 'idle' | 'error' | 'ok'

/** Six single-digit boxes: auto-advance, backspace to previous, paste fills all. */
export function CodeInput({ value, onChange, onComplete, tone = 'idle', size = 'md', autoFocus = false, label = 'Project code' }: {
  value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; tone?: Tone; size?: 'md' | 'lg'; autoFocus?: boolean; label?: string
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  useEffect(() => { if (autoFocus) setTimeout(() => refs.current[0]?.focus(), 60) }, [autoFocus])
  const set = (v: string) => {
    const clean = v.replace(/\D/g, '').slice(0, 6)
    onChange(clean)
    if (clean.length === 6) onComplete?.(clean)
    return clean
  }
  const type = (i: number, raw: string) => {
    const d = raw.replace(/\D/g, '')
    if (!d) return
    if (d.length > 1) { const v = set(value.slice(0, i) + d); refs.current[Math.min(v.length, 5)]?.focus(); return }
    set((value.slice(0, i) + d + value.slice(i + 1)).slice(0, 6))
    refs.current[Math.min(i + 1, 5)]?.focus()
  }
  const key = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault()
      if (value[i]) set(value.slice(0, i) + value.slice(i + 1))
      else if (i > 0) { set(value.slice(0, i - 1) + value.slice(i)); refs.current[i - 1]?.focus() }
    } else if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus()
    else if (e.key === 'ArrowRight' && i < 5) refs.current[i + 1]?.focus()
  }
  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const v = set(e.clipboardData.getData('text'))
    refs.current[Math.min(v.length, 5)]?.focus()
  }
  const big = size === 'lg'
  return (
    <div role="group" aria-label={label} className="flex items-center gap-2">
      {Array.from({ length: 6 }, (_, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el }} value={value[i] ?? ''} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1} of 6`} maxLength={6}
          onChange={(e) => type(i, e.target.value)} onKeyDown={(e) => key(i, e)} onPaste={paste} onFocus={(e) => e.target.select()}
          className={cx(
            'rounded-[12px] bg-elev text-center font-mono font-semibold caret-accent outline-none transition-[box-shadow,background-color] duration-150 focus:shadow-[0_0_0_2px_rgba(10,132,255,0.8)]',
            big ? 'h-14 w-12 text-[24px]' : 'h-12 w-10 text-[20px]',
            i === 2 && 'mr-2',
            tone === 'error' && 'shadow-[0_0_0_1.5px_rgba(255,69,58,0.7)]',
            tone === 'ok' && 'bg-done/15 text-done shadow-[0_0_0_1.5px_rgba(48,209,88,0.6)]',
          )} />
      ))}
    </div>
  )
}

/** Read-only code in mono boxes. */
export function CodeDisplay({ code }: { code: string }) {
  return (
    <motion.div key={code} className="flex justify-center gap-2" initial="h" animate="v" variants={{ v: { transition: { staggerChildren: 0.035 } } }} aria-label={`Code ${code.split('').join(' ')}`}>
      {code.split('').map((d, i) => (
        <motion.span key={i} variants={{ h: { opacity: 0, y: 6 }, v: { opacity: 1, y: 0 } }} transition={SPRING}
          className={cx('flex h-14 w-11 items-center justify-center rounded-[12px] bg-elev font-mono text-[26px] font-semibold ring-1 ring-white/[0.06]', i === 2 && 'mr-2')}>{d}</motion.span>
      ))}
    </motion.div>
  )
}

/* ================= Member picker ================= */

/** Search + checklist of workspace members, with the projects each is already in. */
export function MemberPicker({ selected, onChange, already = [] }: { selected: string[]; onChange: (ids: string[]) => void; already?: string[] }) {
  const s = useStore()
  const [q, setQ] = useState('')
  const shown = s.members.filter((m) => m.id !== OWNER && `${m.name} ${m.handle}`.toLowerCase().includes(q.trim().toLowerCase()))
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
  return (
    <div>
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-label3" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members" className="!h-10 pl-9 !text-[14px]" aria-label="Search members" />
      </div>
      <div className="thin-scroll max-h-[264px] overflow-y-auto rounded-[12px] bg-white/[0.03] p-1">
        {shown.length === 0 && <div className="px-3 py-6 text-center text-[13px] text-label2">No one matches “{q}”.</div>}
        {shown.map((m) => {
          const inIt = already.includes(m.id)
          const on = inIt || selected.includes(m.id)
          const projs = s.projects.filter((p) => p.members.includes(m.id))
          return (
            <button key={m.id} type="button" role="checkbox" aria-checked={on} disabled={inIt} onClick={() => toggle(m.id)}
              className="flex min-h-[52px] w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-left transition-colors enabled:hover:bg-white/[0.05] disabled:opacity-55">
              <Checkbox checked={on} />
              <Avatar id={m.id} size={28} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2"><span className="truncate text-[14px] font-medium">{m.name}</span><Mono className="truncate text-[12px] text-label3">@{m.handle}</Mono></span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {inIt ? <span className="text-[12px] text-label3">Already in this project</span>
                    : projs.length ? projs.map((p) => <span key={p.id} className="rounded-[5px] bg-white/[0.07] px-1.5 py-px text-[11px] text-label2">{p.name}</span>)
                    : <span className="text-[12px] text-label3">No projects yet</span>}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ================= Share-a-code panel ================= */

function SharePanel({ code, onRegenerate, uses, setUses, expires, setExpires }: {
  code: string; onRegenerate?: () => void; uses: Uses; setUses: (u: Uses) => void; expires: Expires; setExpires: (e: Expires) => void
}) {
  const s = useStore()
  return (
    <div>
      <div className="rounded-[16px] bg-white/[0.03] px-4 py-5 ring-1 ring-white/[0.05]">
        <CodeDisplay code={code} />
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button size="sm" variant="primary" onClick={() => s.copy(code, 'Code copied')}><Copy className="h-3.5 w-3.5" /> Copy code</Button>
          <Button size="sm" onClick={() => s.copy(`${window.location.origin}/#/home?projectCode=${code}`, 'Link copied')}><Link2 className="h-3.5 w-3.5" /> Copy link</Button>
          {onRegenerate && <Button size="sm" variant="ghost" onClick={onRegenerate}>New code</Button>}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Uses"><Segmented id="code-uses" options={USES} value={uses} onChange={setUses} className="flex w-full" /></Field>
        <Field label="Expires"><Segmented id="code-exp" options={EXPIRES} value={expires} onChange={setExpires} className="flex w-full" /></Field>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-[13px] text-label2"><Lock className="h-3.5 w-3.5 shrink-0 text-label3" />Anyone with this code can join only this project.</p>
    </div>
  )
}

/* ================= Create project ================= */

type Access = 'Add members' | 'Share a code'

export function CreateProjectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore()
  const [step, setStep] = useState<1 | 2>(1)
  const [name, setName] = useState('')
  const [prefix, setPrefix] = useState('')
  const [prefixTouched, setPrefixTouched] = useState(false)
  const [color, setColor] = useState(PROJECT_COLORS[2])
  const [repo, setRepo] = useState('none')
  const [access, setAccess] = useState<Access>('Add members')
  const [picked, setPicked] = useState<string[]>([])
  const [code, setCode] = useState(newCode)
  const [shareOn, setShareOn] = useState(false)
  const [uses, setUses] = useState<Uses>('Up to 5')
  const [expires, setExpires] = useState<Expires>('48h')
  const [busy, setBusy] = useState(false)
  const [createError, setCreateError] = useState('')

  useEffect(() => {
    if (!open) return
    setStep(1); setName(''); setPrefix(''); setPrefixTouched(false); setColor(PROJECT_COLORS[(s.projects.length + 2) % PROJECT_COLORS.length]); setRepo('none')
    setAccess('Add members'); setPicked([]); setCode(newCode()); setShareOn(false); setUses('Up to 5'); setExpires('48h'); setCreateError(''); setBusy(false)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const repos = ['none', ...(slug ? [`devug-team/${slug}`] : []), 'devug-team/devug-web', 'devug-team/landing', 'devug-team/mobile', 'devug-team/cli']
  const prefixTaken = s.projects.some((p) => p.prefix === prefix)
  const detailsOk = name.trim().length >= 2 && /^[A-Z][A-Z0-9]{1,4}$/.test(prefix) && !prefixTaken
  const onName = (v: string) => { setName(v); if (!prefixTouched) setPrefix(suggestPrefix(v)) }
  const pickAccess = (a: Access) => { setAccess(a); if (a === 'Share a code') setShareOn(true) }

  const create = async () => {
    if (!detailsOk || busy || !s.throttle()) return
    setBusy(true); setCreateError('')
    try {
    const id = await s.createProject({
      name: name.trim(), prefix, color, repo: repo === 'none' ? '' : repo, members: picked,
      code: shareOn && !s.live ? { code, max: USES_N[uses], expiresIn: EXPIRES_H[expires] } : undefined,
    })
    if (s.live && shareOn) {
      await s.createInvite({ kind: 'project', project: id, maxUses: USES_N[uses], hours: EXPIRES_H[expires] })
    }
    s.toast(`${name.trim()} created${picked.length ? ` with ${picked.length} member${picked.length > 1 ? 's' : ''}` : ''}`)
    onClose()
    s.go('home')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not create this project.'
      setCreateError(message)
      s.toast(message, 'warn')
    }
    finally { setBusy(false) }
  }
  const n = picked.length
  const createLabel = n ? `Create with ${n} member${n > 1 ? 's' : ''}` : 'Create project'

  return (
    <Modal open={open} onClose={onClose} title="New project" width={560}
      footer={
        <div className="flex w-full items-center gap-2">
          {step === 2 && shareOn && !s.live && <span className="hidden items-center gap-1.5 text-[12px] text-label2 sm:flex"><KeyRound className="h-3.5 w-3.5" />Code <Mono>{maskCode(code)}</Mono> will be active</span>}
          <div className="ml-auto flex gap-2">
            {step === 1 ? <Button variant="ghost" onClick={onClose}>Cancel</Button> : <Button variant="ghost" onClick={() => setStep(1)}><ArrowLeft className="h-4 w-4" /> Back</Button>}
            {step === 1
              ? <Button variant="primary" disabled={!detailsOk} onClick={() => setStep(2)}>Next <ArrowRight className="h-4 w-4" /></Button>
              : <Button variant="primary" disabled={busy} onClick={() => { void create() }}>{busy ? 'Creating…' : createLabel}</Button>}
          </div>
        </div>
      }>
      {/* Step indicator */}
      {createError && <p role="alert" className="mb-4 text-sm text-danger">{createError}</p>}
      <ol className="mb-5 flex items-center gap-2 text-[13px]" aria-label="Steps">
        {(['Details', 'Access'] as const).map((label, i) => {
          const k = (i + 1) as 1 | 2
          const done = step > k
          const on = step === k
          return (
            <li key={label} className="flex items-center gap-2" aria-current={on ? 'step' : undefined}>
              {i > 0 && <ArrowRight className="h-3.5 w-3.5 text-label3" aria-hidden />}
              <button type="button" disabled={k === 2 && !detailsOk} onClick={() => setStep(k)}
                className={cx('flex items-center gap-2 rounded-full py-1 pr-2.5 pl-1 transition-colors disabled:cursor-not-allowed', on ? 'bg-accent/12 text-label' : 'text-label2 enabled:hover:text-label')}>
                <span className={cx('flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] font-semibold', done ? 'bg-done text-black' : on ? 'bg-accent text-white' : 'bg-white/10 text-label2')}>{done ? <Check className="h-3 w-3" /> : k}</span>
                {label}
              </button>
            </li>
          )
        })}
      </ol>

      <AnimatePresence mode="wait" initial={false}>
        {step === 1 ? (
          <motion.div key="s1" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.16 }} className="space-y-4">
            <Field label="Project name"><Input autoFocus value={name} onChange={(e) => onName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && detailsOk) setStep(2) }} placeholder="e.g. Landing Revamp" /></Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[160px_1fr]">
              <Field label="Task prefix" hint={prefixTaken ? <span className="text-bug">{prefix} is already used.</span> : prefix ? <>Tasks look like <Mono className="text-label">{prefix}-1</Mono></> : '2 to 5 letters'}>
                <Input value={prefix} maxLength={5} onChange={(e) => { setPrefixTouched(true); setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')) }}
                  placeholder="LRV" className="font-mono tracking-[0.12em] uppercase" aria-label="Task prefix" />
              </Field>
              <Field label="Color">
                <div className="flex h-11 items-center gap-1.5 md:h-10" role="radiogroup" aria-label="Project color">
                  {PROJECT_COLORS.map((c) => (
                    <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={`Color ${c}`} onClick={() => setColor(c)}
                      className={cx('press flex h-8 w-8 items-center justify-center rounded-full transition-shadow', color === c && 'shadow-[0_0_0_2px_#1c1c1e,0_0_0_4px_rgba(255,255,255,0.7)]')}>
                      <span className="h-5 w-5 rounded-full" style={{ background: c }} />
                    </button>
                  ))}
                </div>
              </Field>
            </div>
            <Field label={<span className="flex items-center justify-between">GitHub repo <span className="font-normal text-label3">Optional</span></span>}
              hint={<button type="button" onClick={() => setRepo('none')} className="text-accent hover:underline">Connect later</button>}>
              <Select label="GitHub repo" value={repo} onChange={setRepo} options={repos} disabled={!s.githubConnected}
                render={(r) => (r === 'none' ? 'No repo yet' : r)} icon={() => <GithubIcon className="h-4 w-4 text-label2" />} />
            </Field>
          </motion.div>
        ) : (
          <motion.div key="s2" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} transition={{ duration: 0.16 }}>
            <h3 className="text-[15px] font-semibold">Who can access it</h3>
            <p className="mt-0.5 mb-3 text-[13px] text-label2">Add people now, share a code for others, or both. You're always in it.</p>
            <Segmented id="np-access" options={['Add members', 'Share a code'] as const} value={access} onChange={pickAccess}
              counts={{ 'Add members': n || undefined }} className="mb-4 flex w-full" />
            {access === 'Add members' ? (
              <MemberPicker selected={picked} onChange={setPicked} />
            ) : (
              <>
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[14px]">Join code</span>
                  <Checkbox checked={shareOn} onChange={setShareOn} label={<span className="text-[13px] text-label2">{shareOn ? 'Active on create' : 'Off'}</span>} />
                </div>
                <div className={cx('transition-opacity', !shareOn && 'pointer-events-none opacity-40')}>
                  {s.live ? <div className="space-y-4"><p className="text-sm text-label2">The server generates a secure code after you create this project.</p><Field label="Uses"><Segmented id="np-live-uses" options={USES} value={uses} onChange={setUses} /></Field><Field label="Expires"><Segmented id="np-live-expires" options={EXPIRES} value={expires} onChange={setExpires} /></Field></div> : <SharePanel code={code} onRegenerate={() => setCode(newCode())} uses={uses} setUses={setUses} expires={expires} setExpires={setExpires} />}
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  )
}

/* ================= Join with code ================= */

function useJoin(onJoined?: (p: Project) => void) {
  const s = useStore()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [joined, setJoined] = useState<Project | null>(null)
  const submit = async (c = code) => {
    if (c.length < 6) return
    const r = await s.joinProject(c)
    if (!r.ok) { setError(r.error); return }
    setError(''); setJoined(r.project); onJoined?.(r.project)
  }
  const change = (v: string) => { setCode(v); setError('') }
  const reset = () => { setCode(''); setError(''); setJoined(null) }
  return { code, change, error, joined, submit, reset }
}

/** Prototype aid: which codes work for whoever is being previewed. */
function CodeHint() {
  const s = useStore()
  const open = s.codes.filter((c) => !c.revoked && c.used < c.max && !s.canAccess(c.project) && !s.projects.find((p) => p.id === c.project)?.fresh)
  if (!open.length) return null
  return (
    <p className="text-center text-[12px] text-label3">
      Prototype codes: {open.map((c, i) => <span key={c.id}>{i > 0 && ' · '}<Mono className="text-label2">{c.code}</Mono> {s.projects.find((p) => p.id === c.project)?.name}</span>)}
    </p>
  )
}

export function JoinProjectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore()
  const j = useJoin()
  useEffect(() => { if (open) j.reset() }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const done = () => { onClose(); s.go('home') }
  return (
    <Modal open={open} onClose={onClose} title={j.joined ? 'Welcome aboard' : 'Join with code'} width={440}
      footer={j.joined
        ? <Button variant="primary" onClick={done}>Open {j.joined.name} <ArrowRight className="h-4 w-4" /></Button>
        : <><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={j.code.length < 6} onClick={() => j.submit()}>Join</Button></>}>
      <AnimatePresence mode="wait" initial={false}>
        {j.joined ? (
          <motion.div key="ok" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={SPRING} className="flex flex-col items-center py-4 text-center">
            <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-done/15 text-done"><CircleCheck className="h-7 w-7" /></span>
            <div className="text-[19px] font-semibold">You joined {j.joined.name}</div>
            <p className="mt-1 flex items-center gap-1.5 text-[14px] text-label2"><span className="h-2 w-2 rounded-full" style={{ background: j.joined.color }} />It's in your sidebar now.</p>
          </motion.div>
        ) : (
          <motion.div key="form" exit={{ opacity: 0 }} className="space-y-4">
            <p className="text-[14px] text-label2">Enter the 6-digit code the project owner shared with you.</p>
            <div className="flex justify-center"><CodeInput value={j.code} onChange={j.change} onComplete={j.submit} tone={j.error ? 'error' : 'idle'} size="lg" autoFocus /></div>
            <p className={cx('min-h-5 text-center text-[13px]', j.error ? 'text-danger' : 'text-label3')}>{j.error || 'A code gives access to one project only.'}</p>
            <CodeHint />
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  )
}

/* ================= Empty states ================= */

/** Dim isometric line drawing of an empty three-column board. */
function EmptyBoardIso() {
  const u = 13, ox = 150, oy = 40
  const pt = (x: number, y: number, z = 0): [number, number] => [ox + (x - y) * 0.866 * u, oy + (x + y) * 0.5 * u - z * u]
  const pts = (...ps: [number, number][]) => ps.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')
  const quad = (x: number, y: number, w: number, d: number, z = 0) => pts(pt(x, y, z), pt(x + w, y, z), pt(x + w, y + d, z), pt(x, y + d, z))
  const line = (a: [number, number], b: [number, number]) => ({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] })
  return (
    <svg width="300" height="196" viewBox="0 0 300 196" fill="none" aria-hidden className="text-white">
      <polygon points={quad(0, 0, 12, 9, 0.6)} stroke="currentColor" strokeOpacity=".22" />
      <polyline points={pts(pt(0, 9, 0.6), pt(0, 9, 0), pt(12, 9, 0), pt(12, 0, 0), pt(12, 0, 0.6))} stroke="currentColor" strokeOpacity=".14" />
      <line {...line(pt(12, 9, 0), pt(12, 9, 0.6))} stroke="currentColor" strokeOpacity=".14" />
      {[0.8, 4.6, 8.4].map((x, i) => (
        <g key={x}>
          <polygon points={quad(x, 0.8, 2.8, 7.4, 0.6)} stroke="currentColor" strokeOpacity=".16" strokeDasharray="3 3" />
          <line {...line(pt(x + 0.4, 1.5, 0.6), pt(x + 1.7, 1.5, 0.6))} stroke={i === 0 ? '#0A84FF' : 'currentColor'} strokeOpacity={i === 0 ? 0.7 : 0.25} strokeWidth="1.5" strokeLinecap="round" />
        </g>
      ))}
      <motion.g animate={{ y: [0, -3, 0] }} transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}>
        <polygon points={quad(1.2, 2.6, 2, 1.4, 2.2)} stroke="#0A84FF" strokeOpacity=".55" />
        <line {...line(pt(1.5, 3.0, 2.2), pt(2.8, 3.0, 2.2))} stroke="#0A84FF" strokeOpacity=".5" strokeLinecap="round" />
        <line {...line(pt(1.2, 4, 2.2), pt(1.2, 4, 0.6))} stroke="#0A84FF" strokeOpacity=".25" strokeDasharray="2 3" />
      </motion.g>
    </svg>
  )
}

const STEPS = [
  { icon: Plus, label: 'Create a project' },
  { icon: UserPlus, label: 'Invite your team' },
  { icon: ListTodo, label: 'Add tasks' },
]

/** Shown in place of project pages when the viewer has no projects. */
export function NoProjects() {
  const s = useStore()
  const [creating, setCreating] = useState(false)
  const j = useJoin((p) => s.toast(`You joined ${p.name}`))
  return (
    <div className="flex min-h-[calc(100dvh-180px)] flex-col items-center justify-center px-4 py-10 text-center">
      {s.isOwner ? (
        <>
          <EmptyBoardIso />
          <h1 className="mt-6 font-display text-[28px] leading-tight font-semibold tracking-[-0.4px]">Create your first project</h1>
          <p className="mt-2 max-w-[440px] text-[15px] text-label2">Projects hold your tasks, bugs, changelog and prompts. Add your team or share a code.</p>
          <Button variant="primary" size="lg" className="mt-6" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New project</Button>
          <ol className="mt-10 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[13px] text-label2">
            {STEPS.map((st, i) => (
              <li key={st.label} className="flex items-center gap-3">
                {i > 0 && <ArrowRight className="h-3.5 w-3.5 text-label3" aria-hidden />}
                <span className="flex items-center gap-2 rounded-full bg-white/[0.04] py-1.5 pr-3 pl-1.5 ring-1 ring-white/[0.06]">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/[0.08] font-mono text-[11px] text-label">{i + 1}</span>
                  <st.icon className="h-3.5 w-3.5 text-label3" />{st.label}
                </span>
              </li>
            ))}
          </ol>
          <CreateProjectModal open={creating} onClose={() => setCreating(false)} />
        </>
      ) : (
        <>
          <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-[16px] bg-white/[0.05] text-label2 ring-1 ring-white/[0.06]"><KeyRound className="h-6 w-6" /></span>
          <h1 className="font-display text-[28px] leading-tight font-semibold tracking-[-0.4px]">You're not in any project yet</h1>
          <p className="mt-2 max-w-[420px] text-[15px] text-label2">Ask your owner for a project code, or enter one below.</p>
          <form className="mt-7 flex flex-wrap items-center justify-center gap-3" onSubmit={(e) => { e.preventDefault(); j.submit() }}>
            <CodeInput value={j.code} onChange={j.change} tone={j.error ? 'error' : 'idle'} />
            <Button type="submit" variant="primary" size="lg" disabled={j.code.length < 6}>Join</Button>
          </form>
          <p className={cx('mt-3 min-h-5 text-[13px]', j.error ? 'text-danger' : 'text-label3')}>{j.error || 'A code gives access to one project only.'}</p>
          <div className="mt-2"><CodeHint /></div>
        </>
      )}
    </div>
  )
}

/** Full-page state for links to a project the viewer isn't in. */
export function NoAccess() {
  const s = useStore()
  return (
    <div className="flex min-h-[calc(100dvh-180px)] flex-col items-center justify-center px-4 py-10 text-center">
      <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-white/[0.05] text-label2 ring-1 ring-white/[0.08]"><Lock className="h-7 w-7" /></span>
      <h1 className="font-display text-[28px] leading-tight font-semibold tracking-[-0.4px]">You don't have access to this project</h1>
      <p className="mt-2 max-w-[400px] text-[15px] text-label2">Ask the owner to add you.</p>
      <Button variant="primary" className="mt-6" onClick={() => s.go('home')}><ArrowLeft className="h-4 w-4" /> Back to Home</Button>
    </div>
  )
}

/** #/open/:id switches to the project if the viewer is in it, otherwise shows the locked page. */
export function OpenProject() {
  const s = useStore()
  const id = s.pageTaskId ?? ''
  const ok = s.canAccess(id)
  useEffect(() => { if (ok) { s.setProject(id); s.go('home') } }, [ok, id]) // eslint-disable-line react-hooks/exhaustive-deps
  return ok ? null : <NoAccess />
}

/* ================= Project settings ================= */

type PTab = 'Members' | 'General'

export function ProjectSettings() {
  const s = useStore()
  const id = s.pageTaskId ?? ''
  const p = s.projects.find((x) => x.id === id)
  const [tab, setTab] = useState<PTab>('Members')
  if (!p || !s.canAccess(id)) return <NoAccess />
  const tabs: PTab[] = s.isOwner ? ['Members', 'General'] : ['General']
  const t = tabs.includes(tab) ? tab : tabs[0]
  return (
    <>
      <PageHeader title={<span className="flex items-center gap-3"><span className="h-3 w-3 rounded-full" style={{ background: p.color }} />{p.name}</span>}
        sub={<>Project settings · <Mono className="text-label2">{p.prefix}</Mono>{p.repo && <> · <Mono className="text-label2">{p.repo}</Mono></>}</>} />
      {tabs.length > 1 && <Segmented id="proj-tab" options={tabs} value={t} onChange={setTab} className="mb-6 w-full sm:w-auto" />}
      <motion.div key={t} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', bounce: 0, duration: 0.3 }}>
        {t === 'Members' ? <ProjectMembers p={p} /> : <ProjectGeneral p={p} />}
      </motion.div>
    </>
  )
}

function ProjectMembers({ p }: { p: Project }) {
  const s = useStore()
  const [adding, setAdding] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)
  const people = p.members.map((id) => memberById(id)).filter((m): m is NonNullable<typeof m> => !!m)
  const codes = s.codes.filter((c) => c.project === p.id && !c.revoked && c.used < c.max)
  const rm = removing ? memberById(removing) : null
  return (
    <div className="space-y-10">
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[22px] font-semibold tracking-[-0.3px]">Members</h2>
            <p className="mt-0.5 text-[14px] text-label2"><span className="text-label">{people.length} member{people.length === 1 ? '' : 's'}</span> · {codes.length} active code{codes.length === 1 ? '' : 's'}</p>
          </div>
          <Button variant="primary" onClick={() => setAdding(true)}><UserPlus className="h-4 w-4" /> Add member</Button>
        </div>
        <div className="overflow-x-auto rounded-[20px] bg-card">
          <table className="w-full min-w-[600px] text-left text-[14px]">
            <thead><tr className="hairline-b text-[12px] text-label3"><th className="py-3 pl-5 font-medium">Name</th><th className="font-medium">Joined</th><th className="font-medium">Last active</th><th className="pr-5" /></tr></thead>
            <tbody className="[&>tr+tr]:hairline-t">
              {people.map((m) => (
                <tr key={m.id}>
                  <td className="h-16 pl-5"><span className="flex items-center gap-3"><Avatar id={m.id} size={32} presence /><span className="min-w-0"><span className="block font-medium">{m.name}{m.id === ME && <span className="font-normal text-label3"> (you)</span>}</span><Mono className="text-[12px] text-label3">@{m.handle}</Mono></span></span></td>
                  <td className="text-label2">{p.joined[m.id] ?? '—'}</td>
                  <td className="text-label2">{LAST_ACTIVE[m.id] ?? '—'}</td>
                  <td className="pr-5 text-right">
                    {m.id === OWNER ? <span className="text-[13px] text-label3">Owner</span>
                      : <Button size="sm" variant="ghost" className="hover:!bg-danger/12 hover:!text-danger" onClick={() => setRemoving(m.id)}><Trash2 className="h-3.5 w-3.5" /> Remove from project</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[22px] font-semibold tracking-[-0.3px]">Invite codes</h2>
            <p className="mt-0.5 text-[14px] text-label2">Anyone with an active code joins only {p.name}.</p>
          </div>
          <Button onClick={() => setGenerating(true)}><KeyRound className="h-4 w-4" /> Generate code</Button>
        </div>
        <div className="overflow-hidden rounded-[20px] bg-card [&>*+*]:hairline-t">
          {codes.length === 0 && <div className="px-5 py-8 text-center text-[14px] text-label2">No active codes. Generate one to let people join on their own.</div>}
          {codes.map((c) => <CodeRow key={c.id} c={c} />)}
        </div>
      </section>

      <AddMembersModal p={p} open={adding} onClose={() => setAdding(false)} />
      <GenerateCodeModal p={p} open={generating} onClose={() => setGenerating(false)} />
      <Modal open={!!rm} onClose={() => setRemoving(null)} title={`Remove ${rm?.first ?? ''} from ${p.name}?`} width={420}
        footer={<><Button variant="ghost" onClick={() => setRemoving(null)}>Cancel</Button><Button className="!bg-danger !text-white" onClick={() => { s.removeProjectMember(p.id, removing!); s.toast(`${rm!.first} removed from ${p.name}`, 'info'); setRemoving(null) }}>Remove</Button></>}>
        <p className="text-[15px] text-label2">{rm?.first} loses access to {p.name}'s tasks, bugs, changelog and shared prompts. They stay in the workspace and keep their other projects.</p>
      </Modal>
    </div>
  )
}

function CodeRow({ c }: { c: ProjectCode }) {
  const s = useStore()
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
      <span className="flex items-center gap-2.5"><KeyRound className="h-4 w-4 text-label3" /><Mono className="text-[15px] tracking-[0.08em]">{maskCode(c.code)}</Mono></span>
      <span className="flex items-center gap-2 text-[13px] text-label2">
        <span className="tabular-nums"><span className="text-label">{c.used}</span> of {c.max} uses</span>
        <span className="h-1 w-16 overflow-hidden rounded-full bg-white/8"><span className="block h-full rounded-full bg-accent" style={{ width: `${(c.used / c.max) * 100}%` }} /></span>
      </span>
      <span className="text-[13px] text-label2">Expires in {hoursLabel(c.expiresIn)}</span>
      <span className="ml-auto flex gap-2">
        {!s.live && <Button size="sm" variant="ghost" onClick={() => s.copy(c.code, 'Code copied')}><Copy className="h-3.5 w-3.5" /> Copy</Button>}
        <Button size="sm" variant="danger" onClick={() => { void s.revokeCode(c.id).then(() => s.toast(`Code ${maskCode(c.code)} revoked`, 'info')).catch(error => s.toast(error instanceof Error ? error.message : 'Could not revoke code.', 'warn')) }}>Revoke</Button>
      </span>
    </div>
  )
}

function AddMembersModal({ p, open, onClose }: { p: Project; open: boolean; onClose: () => void }) {
  const s = useStore()
  const [picked, setPicked] = useState<string[]>([])
  useEffect(() => { if (open) setPicked([]) }, [open])
  const n = picked.length
  return (
    <Modal open={open} onClose={onClose} title={`Add to ${p.name}`} width={520}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!n} onClick={() => { s.addProjectMembers(p.id, picked); s.toast(`Added ${n} member${n > 1 ? 's' : ''} to ${p.name}`); onClose() }}>{n ? `Add ${n} member${n > 1 ? 's' : ''}` : 'Add members'}</Button></>}>
      <MemberPicker selected={picked} onChange={setPicked} already={p.members} />
    </Modal>
  )
}

function GenerateCodeModal({ p, open, onClose }: { p: Project; open: boolean; onClose: () => void }) {
  const s = useStore()
  const [code, setCode] = useState(newCode)
  const [uses, setUses] = useState<Uses>('Up to 5')
  const [expires, setExpires] = useState<Expires>('48h')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (open) { setCode(newCode()); setUses('Up to 5'); setExpires('48h') } }, [open])
  const save = async () => {
    if (busy) return
    if (s.live) {
      setBusy(true); setError('')
      try { await s.createInvite({ kind: 'project', project: p.id, maxUses: USES_N[uses], hours: EXPIRES_H[expires] }); onClose() }
      catch (error) { setError(error instanceof Error ? error.message : 'Could not generate code.') }
      finally { setBusy(false) }
      return
    }
    s.setCodes((cs) => [...cs, { id: `pc${Date.now()}`, project: p.id, code, used: 0, max: USES_N[uses], expiresIn: EXPIRES_H[expires] }])
    s.toast(`Code ${maskCode(code)} is active`)
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title={`New code for ${p.name}`} width={500}
      footer={<><Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={() => { void save() }}>{busy ? 'Generating…' : s.live ? 'Generate code' : 'Activate code'}</Button></>}>
      {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
      {s.live ? <div className="space-y-4"><Field label="Uses"><Segmented id="live-code-uses" options={USES} value={uses} onChange={setUses} /></Field><Field label="Expires"><Segmented id="live-code-expires" options={EXPIRES} value={expires} onChange={setExpires} /></Field><p className="text-sm text-label2">The code will be shown after it is generated.</p></div> : <SharePanel code={code} onRegenerate={() => setCode(newCode())} uses={uses} setUses={setUses} expires={expires} setExpires={setExpires} />}
    </Modal>
  )
}

export function FreshProjectInvite() {
  const s = useStore()
  const fresh = s.freshProjectInvite
  const close = () => s.setFreshProjectInvite(null)
  return <Modal open={!!fresh} onClose={close} title="Project invite code" width={480} footer={<Button variant="primary" onClick={close}>Done</Button>}>
    {fresh && <div className="space-y-5 text-center"><p className="text-sm text-label2">Share this with workspace members who should join {s.projects.find(project => project.id === fresh.invite.project)?.name ?? 'this project'}. Copy the code before closing.</p>
      <CodeDisplay code={fresh.code} /><div className="flex justify-center gap-3"><Button onClick={() => s.copy(fresh.code)}><Copy className="h-4 w-4" /> Copy code</Button><Button onClick={() => s.copy(`${window.location.origin}/#/home?projectCode=${fresh.code}`, 'Link copied')}><Link2 className="h-4 w-4" /> Copy link</Button></div>
      <p className="text-[13px] text-label3">Up to {fresh.invite.max} uses · {fresh.invite.expiresIn}h</p></div>}
  </Modal>
}

function ProjectGeneral({ p }: { p: Project }) {
  const s = useStore()
  const [name, setName] = useState(p.name)
  const [color, setColor] = useState(p.color)
  const owner = s.isOwner
  const dirty = name.trim() !== p.name || color !== p.color
  const save = () => {
    if (name.trim().length < 2) return
    s.setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, name: name.trim(), color } : x)))
    s.toast('Project saved')
  }
  return (
    <div className="max-w-[560px] space-y-5 rounded-[20px] bg-card p-5">
      <Field label="Project name"><Input value={name} disabled={!owner} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Task prefix" hint="The prefix can't change once tasks exist."><Input value={p.prefix} disabled className="font-mono tracking-[0.12em]" /></Field>
      <Field label="Color">
        <div className="flex items-center gap-1.5">
          {PROJECT_COLORS.map((c) => (
            <button key={c} type="button" disabled={!owner} aria-label={`Color ${c}`} aria-pressed={color === c} onClick={() => setColor(c)}
              className={cx('flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-50', color === c && 'shadow-[0_0_0_2px_#1c1c1e,0_0_0_4px_rgba(255,255,255,0.7)]')}>
              <span className="h-5 w-5 rounded-full" style={{ background: c }} />
            </button>
          ))}
        </div>
      </Field>
      <Field label="GitHub repo"><Input value={p.repo || 'Not connected'} disabled className="font-mono !text-[13px]" /></Field>
      {owner ? <div className="flex justify-end"><Button variant="primary" disabled={!dirty} onClick={save}>Save</Button></div>
        : <p className="text-[13px] text-label3">Only the Owner can change project settings.</p>}
    </div>
  )
}

/* ================= Prototype: View as ================= */

export function ViewAsSwitcher() {
  const s = useStore()
  const [open, setOpen] = useState(false)
  if (s.live || s.preview) return null
  const cur = VIEWERS.find((v) => v.id === s.viewer)!
  const pick = (v: (typeof VIEWERS)[number]) => { s.setViewer(v.id); setOpen(false); s.go('home'); s.toast(`Viewing as ${v.label}`, 'info') }
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} title="Prototype: preview as another user"
        className="press flex h-9 items-center gap-2 rounded-full border border-dashed border-white/15 pr-2.5 pl-1.5 text-[13px] text-label2 hover:border-white/25 hover:text-label">
        <Avatar id={cur.member} size={22} />
        <span className="hidden sm:inline">View as <span className="font-medium text-label">{cur.label}</span></span>
        <ChevronDown className="h-3.5 w-3.5 text-label3" />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} className="w-72">
        <div className="flex items-center gap-1.5 px-2.5 pt-1.5 pb-1 text-[12px] text-label3"><Eye className="h-3.5 w-3.5" />Prototype · preview access as</div>
        {VIEWERS.map((v) => (
          <MenuItem key={v.id} active={v.id === s.viewer} onClick={() => pick(v)}>
            <Avatar id={v.member} size={24} />
            <span className="min-w-0 flex-1"><span className="block text-[14px]">{v.label}</span><span className="block truncate text-[12px] text-label3">{v.detail}</span></span>
          </MenuItem>
        ))}
        <div className="mx-2.5 my-1 h-px bg-sep" />
        <MenuItem onClick={() => { setOpen(false); s.goWith('open', 'mobile') }}><Link2 className="h-4 w-4 text-label2" /> Open a link to Mobile App</MenuItem>
      </Popover>
    </div>
  )
}

/** Small overlapping avatars for a project's members. */
export function MemberStack({ ids, size = 18, max = 4 }: { ids: string[]; size?: number; max?: number }) {
  return (
    <span className="flex -space-x-1.5" aria-label={`${ids.length} members`}>
      {ids.slice(0, max).map((id) => <span key={id} className="rounded-full ring-2 ring-[#0C0C0E]"><Avatar id={id} size={size} /></span>)}
      {ids.length > max && <span className="flex items-center justify-center rounded-full bg-elev font-mono text-[9px] text-label2 ring-2 ring-[#0C0C0E]" style={{ width: size, height: size }}>+{ids.length - max}</span>}
    </span>
  )
}
