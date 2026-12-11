import type { Notification } from '../data'

/** Set VITE_SITE_URL for production only; previews/local development use their own origin. */
export function getAppUrl(configured = import.meta.env.VITE_SITE_URL, origin = window.location.origin) {
  if (configured?.trim()) {
    try {
      const url = new URL(configured.trim())
      if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.origin
    } catch { /* A malformed optional setting must not break sharing. */ }
  }
  return origin.replace(/\/+$/, '')
}

export function appLink(path = '/') { return `${getAppUrl()}/${path.replace(/^\/+/, '')}` }
export const taskLink = (id: string) => appLink(`/task/${encodeURIComponent(id)}`)
export const promptLink = (id: string) => appLink(`/vault/${encodeURIComponent(id)}`)
export const workspaceInviteLink = (code: string) => appLink(`/join?code=${encodeURIComponent(code)}`)
export const projectInviteLink = (code: string) => appLink(`/join?projectCode=${encodeURIComponent(code)}`)
export function notificationLink(notification: Notification) {
  const target = notification.target
  if (target.type === 'task') return taskLink(target.id) + (target.focus === 'comment' && target.commentId ? `?comment=${encodeURIComponent(target.commentId)}` : target.focus === 'prs' ? '?section=prs' : '')
  if (target.type === 'prompt') return promptLink(target.id)
  if (target.type === 'checkin') return appLink(`/checkins?member=${encodeURIComponent(target.member)}`)
  return appLink(`/${target.route}`)
}
