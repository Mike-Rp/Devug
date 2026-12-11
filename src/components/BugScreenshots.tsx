import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import type { BugScreenshot } from '../data'
import { ME } from '../data'
import { supabase } from '../lib/supabase'
import { SCREENSHOT_BUCKET, uploadScreenshots, validateScreenshots } from '../lib/bug-screenshots'

export function ScreenshotImage({ screenshot }: { screenshot: BugScreenshot }) {
  const [url, setUrl] = useState(screenshot.previewUrl ?? '')
  useEffect(() => {
    if (screenshot.previewUrl || !supabase) return
    let active = true
    const refresh = async () => {
      const { data } = await supabase!.storage.from(SCREENSHOT_BUCKET).createSignedUrl(screenshot.path, 120)
      if (active) setUrl(data?.signedUrl ?? '')
    }
    void refresh()
    const timer = setInterval(() => { void refresh() }, 90000)
    return () => { active = false; clearInterval(timer) }
  }, [screenshot.path, screenshot.previewUrl])
  return url ? <a href={url} target="_blank" rel="noreferrer" className="block"><img src={url} alt={screenshot.name} className="aspect-[16/10] w-full rounded-lg bg-white/5 object-cover" /></a>
    : <div className="flex aspect-[16/10] items-center justify-center rounded-lg bg-white/5 px-2 text-center text-xs text-label2">Image unavailable</div>
}

export default function BugScreenshots({ project, screenshots, onChange, live, onBusyChange }: { project: string; screenshots: BugScreenshot[]; onChange: (shots: BugScreenshot[]) => void; live: boolean; onBusyChange?: (busy: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const current = useRef(screenshots)
  current.current = screenshots
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const add = async (files: File[]) => {
    if (!files.length || busy) return
    setError('')
    try {
      validateScreenshots(files, screenshots.length)
      setBusy(true); onBusyChange?.(true)
      const uploaded = await uploadScreenshots(files, project, ME, live)
      validateScreenshots([], current.current.length + uploaded.length)
      onChange([...current.current, ...uploaded])
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not attach images.') }
    finally { setBusy(false); onBusyChange?.(false) }
  }
  return <div className="space-y-3">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {screenshots.map(shot => <div key={shot.id} className="relative min-w-0"><ScreenshotImage screenshot={shot} />
        <button type="button" disabled={busy} aria-label={`Remove ${shot.name}`} onClick={() => onChange(screenshots.filter(item => item.id !== shot.id))} className="absolute top-1 right-1 rounded-full bg-black/80 p-1 text-white"><X className="h-3.5 w-3.5" /></button>
        <p className="mt-1 truncate text-xs text-label2">{shot.name}</p>
      </div>)}
      {screenshots.length < 3 && <button type="button" disabled={busy} onClick={() => input.current?.click()} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void add(Array.from(event.dataTransfer.files)) }} className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-white/[0.03] px-3 py-4 text-center text-xs text-label2 hover:border-accent/50 disabled:opacity-50"><ImagePlus className="h-5 w-5 text-accent" />{busy ? 'Uploading…' : 'Add or drop screenshots'}</button>}
    </div>
    <input ref={input} type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label="Attach bug screenshots" className="sr-only" onChange={event => { void add(Array.from(event.target.files ?? [])); event.target.value = '' }} />
    <p className="text-xs text-label3">Optional · up to 3 images · PNG, JPG, WebP · 5 MB each</p>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
  </div>
}
