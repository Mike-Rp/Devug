import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { FileText, ImagePlus, X } from 'lucide-react'
import MarkdownFilePreview from './MarkdownFilePreview'
import type { BugScreenshot } from '../data'
import { supabase } from '../lib/supabase'
import { clipboardScreenshots, SCREENSHOT_BUCKET, listAttachments, removeAttachment, stageScreenshot, uploadAttachment, validateScreenshots } from '../lib/bug-screenshots'
import { notifyAttachments, watchAttachments } from '../lib/attachment-events'
import { Shortcut } from '../ui'

function ScreenshotImage({ screenshot, full = false }: { screenshot: BugScreenshot; full?: boolean }) {
  const [url, setUrl] = useState(screenshot.previewUrl ?? '')
  useEffect(() => {
    setUrl(screenshot.previewUrl ?? '')
    if (screenshot.previewUrl || !supabase) return
    let active = true
    const refresh = async () => {
      const { data } = await supabase!.storage.from(screenshot.bucket ?? SCREENSHOT_BUCKET).createSignedUrl(screenshot.path, 120)
      if (active) setUrl(data?.signedUrl ?? '')
    }
    void refresh()
    const timer = setInterval(() => { void refresh() }, 90000)
    return () => { active = false; clearInterval(timer) }
  }, [screenshot.path, screenshot.previewUrl, screenshot.bucket])
  return url ? <img src={url} loading={full ? "eager" : "lazy"} alt={screenshot.name} className={full ? 'max-h-[85vh] max-w-[92vw] object-contain' : 'h-[88px] w-[88px] rounded-lg bg-white/5 object-cover'} />
    : <span className="flex h-[88px] w-[88px] items-center justify-center rounded-lg bg-white/5 text-xs text-label2">Unavailable</span>
}

export interface ScreenshotUploaderHandle { upload: (taskId: string) => Promise<void> }
export default function ScreenshotUploader({ project, task, screenshots, onChange, live, onBusyChange, onInsertRemarks, compact = false, ref }: {
  project: string; task?: string; screenshots: BugScreenshot[]; onChange: (shots: BugScreenshot[]) => void; live: boolean
  onBusyChange?: (busy: boolean) => void; onInsertRemarks: (text: string) => void; compact?: boolean; ref?: Ref<ScreenshotUploaderHandle>
}) {
  const input = useRef<HTMLInputElement>(null)
  const zone = useRef<HTMLDivElement>(null)
  const pending = useRef(new Map<string, File>())
  const previews = useRef(new Set<string>())
  const uploading = useRef(false)
  const adding = useRef(false)
  const [busy, setBusy] = useState(false)
  const [remote, setRemote] = useState<BugScreenshot[]>([])
  const [staged, setStaged] = useState<BugScreenshot[]>([])
  const [progress, setProgress] = useState<Record<string, number>>({})
  const [error, setError] = useState('')
  useEffect(() => { if (!error) return; const timer = window.setTimeout(() => setError(''), 5000); return () => window.clearTimeout(timer) }, [error])
  const [preview, setPreview] = useState<BugScreenshot | null>(null)
  const closePreview = useCallback(() => setPreview(null), [])
  const legacy = screenshots.filter(shot => !shot.bucket || !live)
  const shots = [...new Map([...legacy, ...remote, ...staged].map(shot => [shot.id, shot])).values()]
  const shotsRef = useRef(shots); shotsRef.current = shots
  const refresh = useCallback(async () => {
    if (live && task) setRemote(await listAttachments(project, task))
  }, [live, task, project])
  useEffect(() => {
    if (!live || !task) return
    let active = true
    const load = () => { void listAttachments(project, task).then(items => { if (active) setRemote(items) }).catch(cause => { if (active) setError(cause.message) }) }
    load()
    const stop = watchAttachments(project, load)
    const focus = () => load()
    const visible = () => { if (document.visibilityState === 'visible') load() }
    window.addEventListener('focus', focus); window.addEventListener('online', focus); document.addEventListener('visibilitychange', visible)
    return () => { active = false; stop(); window.removeEventListener('focus', focus); window.removeEventListener('online', focus); document.removeEventListener('visibilitychange', visible) }
  }, [live, task, project])
  useEffect(() => () => { if (live) previews.current.forEach(url => URL.revokeObjectURL(url)) }, [live])
  useEffect(() => {
    if (!preview || preview.kind === 'markdown') return
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); setPreview(null) } }
    document.addEventListener('keydown', escape, true)
    return () => document.removeEventListener('keydown', escape, true)
  }, [preview])
  const setUploading = (value: boolean) => { uploading.current = value; setBusy(value); onBusyChange?.(value) }
  const upload = async (id: string) => {
    const queue = [...pending.current.entries()]
    setUploading(true); setError('')
    try {
      for (const [fileId, file] of queue) {
        const shot = shotsRef.current.find(item => item.id === fileId)!
        setProgress(previous => ({ ...previous, [fileId]: 0 }))
        if (live) await uploadAttachment(file, shot, project, id, value => setProgress(previous => ({ ...previous, [fileId]: value })))
        pending.current.delete(fileId)
        if (live) setStaged(items => items.filter(item => item.id !== fileId))
      }
      if (live) { await refresh(); notifyAttachments(project) }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not attach images.'); throw cause }
    finally { setUploading(false); setProgress({}) }
  }
  useImperativeHandle(ref, () => ({ upload }))
  const add = async (files: File[]) => {
    if (!files.length || uploading.current || adding.current) return
    adding.current = true
    try {
      validateScreenshots(files, shotsRef.current.length)
      for (const file of files) if (/\.md$/i.test(file.name)) {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
        if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) throw new Error('The .md file must contain valid UTF-8 text.')
      }
      const next = files.map(file => {
        const shot = stageScreenshot(file)
        pending.current.set(shot.id, file); previews.current.add(shot.previewUrl!)
        return shot
      })
      shotsRef.current = [...shotsRef.current, ...next]
      setError('')
      if (!live) onChange([...screenshots, ...next])
      else setStaged(items => [...items, ...next])
      if (task) await upload(task)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not attach files.') }
    finally { adding.current = false }
  }
  const addRef = useRef(add); addRef.current = add
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      if (!zone.current || !event.clipboardData || !(event.target instanceof Element)) return
      const dialog = zone.current.closest('[role="dialog"]')
      const scope = dialog ?? zone.current.closest('main') ?? zone.current
      if (!scope.contains(event.target) || event.target.closest('[role="dialog"]') !== dialog) return
      const images = clipboardScreenshots(event.clipboardData)
      if (!images.length) return
      event.preventDefault(); void addRef.current(images)
    }
    document.addEventListener('paste', paste)
    return () => document.removeEventListener('paste', paste)
  }, [])
  const remove = async (shot: BugScreenshot) => {
    if (uploading.current) return
    setError(''); setUploading(true)
    try {
      if (live && shot.path) await removeAttachment(shot)
      pending.current.delete(shot.id)
      setStaged(items => items.filter(item => item.id !== shot.id))
      setRemote(items => items.filter(item => item.id !== shot.id))
      onChange(screenshots.filter(item => item.id !== shot.id))
      if (shot.previewUrl) { URL.revokeObjectURL(shot.previewUrl); previews.current.delete(shot.previewUrl) }
      notifyAttachments(project)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not remove image.') }
    finally { setUploading(false) }
  }
  return <div ref={zone} tabIndex={0} role="group" aria-busy={busy} aria-label="Task attachments. Paste images with Ctrl V." className="space-y-3 rounded-lg outline-none focus-visible:ring-1 focus-visible:ring-accent/60" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void add(Array.from(event.dataTransfer.files)) }}>
    <div className="flex flex-wrap gap-3">
      {shots.map(shot => <div key={shot.id} className={`group relative h-[88px] shrink-0 ${shot.kind === 'markdown' ? 'w-[190px]' : 'w-[88px]'}`}>
        <button type="button" aria-label={`Preview ${shot.name}`} onClick={() => setPreview(shot)} className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent">{shot.kind === 'markdown' ? <span className="flex h-[88px] w-[190px] items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 text-left"><FileText className="h-6 w-6 shrink-0 text-accent" /><span className="min-w-0"><span className="block truncate text-xs font-medium" title={shot.name}>{shot.name}</span><span className="mt-1 block text-[11px] text-label2">{Math.max(1, Math.ceil((shot.size ?? 0) / 1024))} KB · Markdown</span></span></span> : <ScreenshotImage screenshot={shot} />}</button>
        <button type="button" disabled={busy} aria-label={`Remove ${shot.name}`} onClick={() => void remove(shot)} className="absolute -top-1.5 -right-1.5 rounded-full bg-[#3a3a3c] p-1 text-white opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"><X className="h-3.5 w-3.5" /></button>
        {progress[shot.id] !== undefined && <div role="progressbar" aria-label={`Uploading ${shot.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress[shot.id])} className="absolute right-1 bottom-1 left-1 h-1 overflow-hidden rounded-full bg-black/50"><div className="h-full bg-accent transition-[width]" style={{ width: `${progress[shot.id]}%` }} /></div>}
      </div>)}
      {shots.length < 5 && <button type="button" disabled={busy} onClick={() => input.current?.click()} className={compact && !shots.length ? 'flex w-full items-center gap-2 rounded-lg border border-dashed border-white/15 px-3 py-3 text-xs text-label2 hover:bg-white/5' : 'flex h-[88px] w-[88px] shrink-0 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-white/15 text-xs text-label2 hover:bg-white/5'}><ImagePlus className="h-5 w-5 text-accent" />{compact && !shots.length ? 'Add screenshot or file' : 'Add'}</button>}
    </div>
    <input ref={input} type="file" multiple accept=".png,.jpg,.jpeg,.webp,.md,image/png,image/jpeg,image/webp,text/markdown" aria-label="Attach task files" className="sr-only" onChange={event => { void add(Array.from(event.target.files ?? [])); event.target.value = '' }} />
    <p className="flex flex-wrap items-center gap-1.5 text-xs text-label2">Click, drag and drop, or paste images with <Shortcut keys={['Ctrl', 'V']} /></p>
    <p className="text-xs text-label3">PNG, JPG, WebP up to 5 MB · .md up to 1 MB · max 5 files</p>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {preview?.kind === 'markdown' && <MarkdownFilePreview file={preview} onClose={closePreview} onInsert={onInsertRemarks} />}
    {preview && preview.kind !== 'markdown' && createPortal(<div role="dialog" aria-modal="true" aria-label="Image preview" className="fixed inset-0 z-[160] flex items-center justify-center bg-black/95 p-6" onClick={() => setPreview(null)}><button type="button" autoFocus aria-label="Close image preview" onClick={() => setPreview(null)} className="absolute top-4 right-4 rounded-lg bg-white/10 p-2 text-white focus-visible:ring-2 focus-visible:ring-accent"><X className="h-5 w-5" /></button><div onClick={event => event.stopPropagation()}><ScreenshotImage screenshot={preview} full /></div></div>, document.body)}
  </div>
}
