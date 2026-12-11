import { useEffect, useState } from 'react'
import { ME } from '../data'
import { supabase } from './supabase'

export function validateAvatar(file: Pick<File, 'type' | 'size'>) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return 'Only PNG, JPG or WebP'
  if (file.size > 2 * 1024 * 1024) return 'File too large (max 2 MB)'
  return ''
}
export function cropGeometry(width: number, height: number, zoom: number, x: number, y: number, frame = 240) {
  const scale = Math.max(frame / width, frame / height) * zoom
  const maxX = Math.max(0, (width * scale - frame) / 2), maxY = Math.max(0, (height * scale - frame) / 2)
  return { scale, x: Math.max(-maxX, Math.min(maxX, x)) || 0, y: Math.max(-maxY, Math.min(maxY, y)) || 0 }
}
export async function cropAvatar(file: Blob, zoom: number, x: number, y: number) {
  const bitmap = await createImageBitmap(file)
  try {
    const geometry = cropGeometry(bitmap.width, bitmap.height, zoom, x, y)
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image processing is unavailable in this browser.')
    const side = 240 / geometry.scale
    context.drawImage(bitmap, (bitmap.width - side) / 2 - geometry.x / geometry.scale, (bitmap.height - side) / 2 - geometry.y / geometry.scale, side, side, 0, 0, 256, 256)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not prepare this photo.')), 'image/webp', .9))
  } finally { bitmap.close() }
}

const signed = new Map<string, Promise<string>>()
export function useAvatarUrl(id?: string, version?: string | null) {
  const key = `${ME}:${id}:${version}`
  const [result, setResult] = useState({ key: '', url: '' })
  useEffect(() => {
    if (!id || !version || !supabase) return
    let active = true
    const load = () => {
      const cached = signed.get(key) ?? supabase!.storage.from('avatars').createSignedUrl(`${id}/avatar.webp`, 300).then(({ data, error }) => {
        if (error) throw error
        return data.signedUrl + `&v=${encodeURIComponent(version)}`
      })
      signed.set(key, cached)
      void cached.then(url => { if (active) setResult({ key, url }) }).catch(() => signed.delete(key))
    }
    load()
    const timer = setInterval(() => { signed.delete(key); load() }, 240000)
    return () => { active = false; clearInterval(timer) }
  }, [key, id, version])
  return result.key === key ? result.url : ''
}
