import { supabase } from './supabase'
import type { BugScreenshot } from '../data'

export const SCREENSHOT_BUCKET = 'devug-bug-screenshots'
export const ATTACHMENT_BUCKET = 'task-attachments'
export const SCREENSHOT_LIMIT = 3
const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
export function clipboardScreenshots(data: Pick<DataTransfer, 'items' | 'files'>): File[] {
  const images = Array.from(data.items).filter(item => item.kind === 'file' && item.type.startsWith('image/'))
    .map(item => item.getAsFile()).filter((file): file is File => file !== null)
  return images.length ? images : Array.from(data.files).filter(file => file.type.startsWith('image/'))
}
export function validateScreenshots(files: readonly Pick<File, 'type' | 'size'>[], existing = 0) {
  if (files.length + existing > SCREENSHOT_LIMIT) throw new Error('Max 3 images')
  for (const file of files) {
    if (!TYPES[file.type]) throw new Error('Only PNG, JPG or WebP')
    if (file.size > 5 * 1024 * 1024) throw new Error('File too large (max 5 MB)')
  }
}
export function stageScreenshot(file: File): BugScreenshot {
  return { id: crypto.randomUUID(), name: file.name, path: '', size: file.size, bucket: ATTACHMENT_BUCKET, previewUrl: URL.createObjectURL(file) }
}
export async function uploadAttachment(file: File, shot: BugScreenshot, project: string, task: string, progress: (value: number) => void): Promise<void> {
  validateScreenshots([file])
  if (!supabase) throw new Error('Storage is not available.')
  const { data: { session }, error } = await supabase.auth.getSession()
  if (error || !session) throw new Error('Sign in to attach images.')
  const path = `${project}/${task}/${shot.id}.${TYPES[file.type]}`
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/${ATTACHMENT_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`)
    xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`)
    xhr.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '')
    xhr.setRequestHeader('Content-Type', file.type)
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress(Math.min(95, event.loaded / event.total * 100)) }
    xhr.timeout = 120000
    xhr.onerror = xhr.ontimeout = () => reject(new Error('Could not upload image. Please try again.'))
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { progress(100); resolve(); return }
      let message = 'Could not upload image. Please try again.'
      try {
        const result = JSON.parse(xhr.responseText)
        if (/Max 3 images/.test(result.message)) message = 'Max 3 images'
        else if (/size|large/i.test(result.message)) message = 'File too large (max 5 MB)'
        else if (/mime|PNG/.test(result.message)) message = 'Only PNG, JPG or WebP'
        else if (/access|policy|permission/i.test(result.message)) message = 'You no longer have access to this project.'
      } catch { /* Keep a readable fallback. */ }
      reject(new Error(message))
    }
    xhr.send(file)
  })
}
export async function listAttachments(project: string, task: string): Promise<BugScreenshot[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('task_attachments').select('id,path,size').eq('project_id', project).eq('task_id', task).order('created_at')
  if (error) throw new Error('Could not load attachments. Please try again.')
  return (data ?? []).map(row => ({ ...row, name: `Attachment.${row.path.split('.').pop()}`, bucket: ATTACHMENT_BUCKET }))
}
export async function removeAttachment(shot: BugScreenshot) {
  if (!supabase) throw new Error('Storage is not available.')
  const { error } = await supabase.storage.from(shot.bucket ?? SCREENSHOT_BUCKET).remove([shot.path])
  if (error) throw new Error('Could not remove image. Please try again.')
}
