import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Link2 } from 'lucide-react'
import { useStore } from '../store'
import { AnchoredMenu, Input, Shortcut, cx, useAnchor, useOutside } from '../ui'
import { copyToClipboard } from '../lib/clipboard'

/** All share buttons confirm actual copy success and expose a manual fallback. */
export default function CopyLinkButton({ url, className = '', iconOnly = false, label = 'Copy link', copyText = copyToClipboard }: {
  url: string; className?: string; iconOnly?: boolean; label?: string; copyText?: (text: string) => Promise<boolean>
}) {
  const { toast } = useStore()
  const [copied, setCopied] = useState(false)
  const [fallback, setFallback] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const active = useRef(true)
  const pos = useAnchor(fallback, trigger, 130, 320)
  const close = useCallback(() => setFallback(false), [])
  useOutside(fallback, [trigger, menu], close)
  useEffect(() => { active.current = true; return () => { active.current = false; clearTimeout(timer.current) } }, [])
  useEffect(() => { setCopied(false); setFallback(false) }, [url])
  useEffect(() => {
    if (!fallback) return
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); close(); trigger.current?.focus() } }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [fallback, close])
  const copy = async () => {
    const success = await copyText(url)
    if (!active.current) return
    if (!success) { setFallback(true); return }
    setCopied(true); setFallback(false); toast('Link copied')
    clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(false), 1800)
  }
  return <>
    <button ref={trigger} type="button" aria-label={copied ? 'Copied' : label} title={copied ? 'Copied' : label} aria-expanded={fallback} aria-haspopup="dialog"
      onClick={event => { event.stopPropagation(); void copy() }}
      className={cx('press inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] text-label2 hover:bg-white/8 hover:text-label', className)}>
      {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}{!iconOnly && (copied ? 'Copied' : label)}
    </button>
    <AnchoredMenu open={fallback} pos={pos} menuRef={menu} role="dialog" className="w-80 max-w-[calc(100vw-24px)] !p-3">
      <p className="mb-2 text-[13px] font-medium">Copy this link</p>
      <Input aria-label="Share link" value={url} readOnly autoFocus onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()} className="!text-[12px]" />
      <p className="mt-2 flex items-center gap-1.5 text-xs text-label2">Press <Shortcut keys={['Ctrl', 'C']} /> to copy</p>
    </AnchoredMenu>
  </>
}
