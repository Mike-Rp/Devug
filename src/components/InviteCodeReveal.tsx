import { useEffect, useState } from 'react'
import { Copy, Eye, EyeOff, Link2, Loader2 } from 'lucide-react'
import { inviteLink, teamRpc } from '../lib/team'
import { useStore } from '../store'
import { Mono } from '../ui'

export default function InviteCodeReveal({ id, code, kind, active = true }: { id: string; code: string; kind: 'workspace' | 'project'; active?: boolean }) {
  const { live, isOwner, copy } = useStore()
  const [revealed, setRevealed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!revealed) return
    const hide = () => setRevealed(null)
    const timer = setTimeout(hide, 30000)
    window.addEventListener('blur', hide)
    return () => { clearTimeout(timer); window.removeEventListener('blur', hide) }
  }, [revealed])
  useEffect(() => { if (!active) setRevealed(null) }, [active])
  const toggle = async () => {
    if (revealed) { setRevealed(null); return }
    if (busy || !active) return
    setBusy(true); setError('')
    try {
      const value = live ? await teamRpc<string>('reveal_devug_invite', { p_id: id }) : code
      if (!/^[0-9]{6}$/.test(value)) throw new Error('The code could not be revealed.')
      setRevealed(value)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not reveal this code.') }
    finally { setBusy(false) }
  }
  const label = revealed ? 'Hide invitation code' : `Reveal invitation code ending in ${code.slice(-3)}`
  return <span className="inline-flex max-w-full flex-col gap-1">
    <span className="inline-flex items-center gap-1">
      <Mono className="text-[13px] tracking-[0.06em] tabular-nums">{revealed ?? `•••${code.slice(-3)}`}</Mono>
      {isOwner && active && <button type="button" aria-label={label} aria-pressed={Boolean(revealed)} title={label} disabled={busy} onClick={() => { void toggle() }} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-label2 hover:bg-white/8 hover:text-label disabled:opacity-40">
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>}
      {revealed && <>
        <button type="button" aria-label="Copy invitation code" title="Copy code" className="inline-flex h-8 w-8 items-center justify-center rounded-full text-label2 hover:bg-white/8" onClick={() => { void copy(revealed) }}><Copy className="h-3.5 w-3.5" /></button>
        <button type="button" aria-label="Copy invitation link" title="Copy link" className="inline-flex h-8 w-8 items-center justify-center rounded-full text-label2 hover:bg-white/8" onClick={() => { void copy(kind === 'workspace' ? inviteLink(revealed) : `${window.location.origin}/#/home?projectCode=${revealed}`, 'Link copied') }}><Link2 className="h-3.5 w-3.5" /></button>
      </>}
    </span>
    {error && <span role="alert" className="max-w-[280px] text-[12px] text-danger">{error}</span>}
  </span>
}
