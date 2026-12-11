import { parseJsonOr } from './parse-json'
import { supabase } from './supabase'
import type { BugScreenshot } from '../data'

export const SCREENSHOT_BUCKET = 'devug-bug-screenshots'
export const ATTACHMENT_BUCKET = 'task-attachments'
export const SCREENSHOT_LIMIT = 5
const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
export function clipboardScreenshots(data: Pick<DataTransfer, 'items' | 'files'>): File[] {
  const images = Array.from(data.items).filter(item => item.kind === 'file' && item.type.startsWith('image/'))
    .map(item => item.getAsFile()).filter((file): file is File => file !== null)
  return images.length ? images : Array.from(data.files).filter(file => file.type.startsWith('image/'))
}
export function validateScreenshots(files: readonly Pick<File, 'name' | 'type' | 'size'>[], existing = 0) {
  if (files.length + existing > SCREENSHOT_LIMIT) throw new Error('Max 5 attachments')
  for (const file of files) {
    const markdown = /\.md$/i.test(file.name)
    const image = /\.(png|jpe?g|webp)$/i.test(file.name) && TYPES[file.type] && (file.name.toLowerCase().endsWith('.jpeg') ? file.type === 'image/jpeg' : file.name.toLowerCase().endsWith(`.${TYPES[file.type]}`))
    if (!markdown && !image) throw new Error('Only PNG, JPG, WebP or .md files')
    if (file.size > (markdown ? 1 : 5) * 1024 * 1024) throw new Error(markdown ? '.md files max 1 MB' : 'Images max 5 MB')
  }
}
export function stageScreenshot(file: File): BugScreenshot {
  return { id: crypto.randomUUID(), name: file.name, path: '', size: file.size, kind: /\.md$/i.test(file.name) ? 'markdown' : 'image', bucket: ATTACHMENT_BUCKET, previewUrl: URL.createObjectURL(file) }
}
export async function uploadAttachment(file: File, shot: BugScreenshot, project: string, task: string, progress: (value: number) => void): Promise<void> {
  validateScreenshots([file])
  if (!supabase) throw new Error('Storage is not available.')
  const { data: { session }, error } = await supabase.auth.getSession()
  if (error || !session) throw new Error('Sign in to attach files.')
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/task-attachments-upload`)
    xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`)
    xhr.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '')
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress(Math.min(95, event.loaded / event.total * 100)) }
    xhr.timeout = 120000
    xhr.onerror = xhr.ontimeout = () => reject(new Error('Could not upload attachment. Please try again.'))
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { progress(100); resolve(); return }
      let message = 'Could not upload attachment. Please try again.'
      try {
        const result = parseJsonOr(xhr.responseText, null) as { message?: unknown } | null
        if (!result) throw new Error('No readable upload response.')
        const details = String(result.message)
        if (/Max 5 attachments/.test(details)) message = 'Max 5 attachments'
        else if (/\.md files max 1 MB/.test(details)) message = '.md files max 1 MB'
        else if (/Images max 5 MB/.test(details)) message = 'Images max 5 MB'
        else if (/file content|UTF-8/i.test(details)) message = 'The file content does not match its extension.'
        else if (/mime|PNG|\.md files/.test(details)) message = 'Only PNG, JPG, WebP or .md files'
        else if (/access|policy|permission/i.test(details)) message = 'You no longer have access to this project.'
      } catch { /* Keep a readable fallback. */ }
      reject(new Error(message))
    }
    const body = new FormData(); body.append('project', project); body.append('task', task); body.append('file', file)
    xhr.send(body)
  })
}
export async function listAttachments(project: string, task: string): Promise<BugScreenshot[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('task_attachments').select('id,path,size,name,kind').eq('project_id', project).eq('task_id', task).order('created_at')
  if (error) throw new Error('Could not load attachments. Please try again.')
  return (data ?? []).map(row => ({ ...row, name: row.name || `Attachment.${row.path.split('.').pop()}`, bucket: ATTACHMENT_BUCKET }))
}
export async function removeAttachment(shot: BugScreenshot) {
  if (!supabase) throw new Error('Storage is not available.')
  const { error } = await supabase.storage.from(shot.bucket ?? SCREENSHOT_BUCKET).remove([shot.path])
  if (error) throw new Error('Could not remove image. Please try again.')
}
