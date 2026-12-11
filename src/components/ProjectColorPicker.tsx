import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { AnchoredMenu, Button, Input, cx, useAnchor, useOutside } from '../ui'
import { normalizeProjectHex, PROJECT_COLOR_PRESETS } from '../lib/project-colors'

const isPreset = (hex: string) => PROJECT_COLOR_PRESETS.some(color => color.hex === hex)

export default function ProjectColorPicker({ value, onChange, projectName, disabled = false }: {
  value: string; onChange: (color: string) => void; projectName: string; disabled?: boolean
}) {
  const selected = normalizeProjectHex(value) ?? PROJECT_COLOR_PRESETS[0].hex
  const [custom, setCustom] = useState<string | null>(() => isPreset(selected) ? null : selected)
  const colors = [...PROJECT_COLOR_PRESETS, ...(custom ? [{ name: `Custom ${custom}`, hex: custom }] : [])]
  const [focusIndex, setFocusIndex] = useState(() => Math.max(0, colors.findIndex(color => color.hex === selected)))
  const [open, setOpen] = useState(false), [draft, setDraft] = useState(''), [edited, setEdited] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null)
  const swatches = useRef<(HTMLButtonElement | null)[]>([])
  const input = useRef<HTMLInputElement | null>(null)
  const labelId = useId(), errorId = useId()
  const position = useAnchor(open, trigger, 210, 240)
  const close = useCallback(() => setOpen(false), [])
  useOutside(open, [trigger, menu], close)
  useEffect(() => {
    if (!isPreset(selected)) setCustom(selected)
    const index = PROJECT_COLOR_PRESETS.findIndex(color => color.hex === selected)
    setFocusIndex(index < 0 ? PROJECT_COLOR_PRESETS.length : index)
  }, [selected])
  useEffect(() => {
    if (!open) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); trigger.current?.focus() }
    }
    document.addEventListener('keydown', escape, true)
    return () => document.removeEventListener('keydown', escape, true)
  }, [open, close])
  const parsed = normalizeProjectHex(draft)
  const invalid = edited && !parsed
  const choose = (hex: string, index: number) => { setFocusIndex(index); onChange(hex) }
  const apply = () => {
    setEdited(true)
    if (!parsed) return
    if (!isPreset(parsed)) setCustom(parsed)
    onChange(parsed); close()
    const index = PROJECT_COLOR_PRESETS.findIndex(color => color.hex === parsed)
    requestAnimationFrame(() => swatches.current[index < 0 ? PROJECT_COLOR_PRESETS.length : index]?.focus())
  }
  return <div className="min-w-0 space-y-3" data-project-color-picker>
    <p id={labelId} className="font-mono text-[11px] leading-none tracking-[.08em] text-label2 uppercase">Color</p>
    <div className="flex flex-wrap items-center gap-2 p-1">
      <div role="radiogroup" aria-labelledby={labelId} className="flex flex-wrap items-center gap-2">
        {colors.map((color, index) => <button key={color.hex} ref={element => { swatches.current[index] = element }} type="button" role="radio" aria-label={color.name} aria-checked={selected === color.hex}
          disabled={disabled} tabIndex={index === focusIndex ? 0 : -1} onClick={() => choose(color.hex, index)}
          onKeyDown={event => {
            const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
            if (!delta && event.key !== 'Home' && event.key !== 'End') return
            event.preventDefault(); event.stopPropagation()
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? colors.length - 1 : (index + delta + colors.length) % colors.length
            setFocusIndex(next); swatches.current[next]?.focus()
          }}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full outline-none transition-transform duration-150 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-[6px] focus-visible:outline-white disabled:pointer-events-none disabled:opacity-50 motion-reduce:transform-none"
          style={{ background: color.hex, boxShadow: selected === color.hex ? `0 0 0 2px #1C1C1E, 0 0 0 4px ${color.hex}` : undefined }}>
          {selected === color.hex && <Check aria-hidden className="h-3 w-3 text-white" strokeWidth={3} />}
        </button>)}
      </div>
      <button ref={trigger} type="button" aria-label="Custom color" aria-expanded={open} aria-haspopup="dialog" disabled={disabled}
        onClick={() => { if (open) { close(); return }; setDraft((custom ?? selected).slice(1)); setEdited(false); setOpen(true) }}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed border-white/30 text-label2 outline-none transition-transform duration-150 hover:scale-110 hover:border-white/60 hover:text-white focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40 motion-reduce:transform-none"><Plus aria-hidden className="h-3.5 w-3.5" /></button>
    </div>
    <div className="max-w-[280px]" aria-label="Sidebar preview">
      <p className="mb-1.5 text-[10px] text-label3">Sidebar preview</p>
      <div className="flex h-9 min-w-0 items-center gap-3 rounded-[10px] bg-white/[.04] px-3 text-sm">
        <span aria-label={`${selected} project color`} className="h-2 w-2 shrink-0 rounded-full" style={{ background: selected }} /><span className="min-w-0 truncate font-medium">{projectName.trim() || 'New project'}</span>
      </div>
    </div>
    <AnchoredMenu open={open} pos={position} menuRef={menu} role="dialog" label="Custom project color" className="w-60 !rounded-[12px] !p-3">
      <div className="space-y-3" onKeyDown={event => {
        if (event.key !== 'Tab') return
        const last = menu.current?.querySelector<HTMLButtonElement>('button')
        if (!parsed || (event.shiftKey && document.activeElement === input.current) || (!event.shiftKey && document.activeElement === last)) { event.preventDefault(); if (event.shiftKey && parsed) last?.focus(); else input.current?.focus() }
      }}>
        <label className="block font-mono text-[11px] tracking-wide text-label2 uppercase" htmlFor={`${labelId}-hex`}>Hex color</label>
        <div className="flex items-center gap-2">
          <span className={cx('flex min-w-0 flex-1 items-center rounded-[10px] bg-elev pl-3 font-mono text-sm', invalid && 'ring-1 ring-danger')}>
            <span aria-hidden className="text-label3">#</span><Input id={`${labelId}-hex`} autoFocus aria-label="Hex color" aria-invalid={invalid} aria-describedby={invalid ? errorId : undefined}
              value={draft} maxLength={7} spellCheck={false} autoComplete="off" placeholder="FF375F" className="!h-10 !bg-transparent !px-2 font-mono uppercase"
              onFocus={event => { input.current = event.currentTarget; event.currentTarget.select() }}
              onChange={event => { setDraft(event.target.value.replace(/^#/, '')); setEdited(true) }}
              onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); apply() } }} />
          </span>
          <span aria-label={parsed ? `Preview ${parsed}` : 'Invalid color preview'} className="h-5 w-5 shrink-0 rounded-full border border-white/10" style={{ background: parsed ?? '#3A3A3C' }} />
        </div>
        {invalid && <p id={errorId} role="alert" className="text-xs text-danger">Enter a valid hex color</p>}
        <div className="flex justify-end"><Button type="button" size="sm" disabled={!parsed} onClick={apply}>Apply</Button></div>
      </div>
    </AnchoredMenu>
  </div>
}
