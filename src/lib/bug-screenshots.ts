import { supabase } from './supabase'
import type { BugScreenshot } from '../data'

export const SCREENSHOT_BUCKET = 'devug-bug-screenshots'
export const SCREENSHOT_LIMIT = 3
const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
export function clipboardScreenshots(data: Pick<DataTransfer, 'items' | 'files'>): File[] {
  const images = Array.from(data.items).filter(item => item.kind === 'file' && item.type.startsWith('image/'))
    .map(item => item.getAsFile()).filter((file): file is File => file !== null)
  return images.length ? images : Array.from(data.files).filter(file => file.type.startsWith('image/'))
}
export function validateScreenshots(files: readonly Pick<File, 'type' | 'size'>[], existing = 0) {
  if (files.length + existing > SCREENSHOT_LIMIT) throw new Error('Attach up to 3 screenshots.')
  for (const file of files) {
    if (!TYPES[file.type]) throw new Error('Choose PNG, JPG, or WebP images.')
    if (file.size > 5 * 1024 * 1024) throw new Error('Each screenshot must be 5 MB or smaller.')
  }
}
export async function uploadScreenshots(files: File[], project: string, userId: string, live: boolean): Promise<BugScreenshot[]> {
  validateScreenshots(files)
  const uploaded: BugScreenshot[] = []
  try {
    for (const file of files) {
      const id = crypto.randomUUID()
      const path = `${project}/${userId}/${id}.${TYPES[file.type]}`
      if (live) {
        if (!supabase) throw new Error('Storage is not available.')
        const { error } = await supabase.storage.from(SCREENSHOT_BUCKET).upload(path, file, { contentType: file.type, upsert: false })
        if (error) throw new Error('Could not upload the screenshot. Please try again.')
      }
      uploaded.push({ id, name: file.name, path, ...(!live ? { previewUrl: URL.createObjectURL(file) } : {}) })
    }
    return uploaded
  } catch (error) {
    if (live && uploaded.length) await supabase?.storage.from(SCREENSHOT_BUCKET).remove(uploaded.map(item => item.path))
    throw error
  }
}
