import type { Notification } from '../data'

export const ownsNotification = (item: Notification, userId: string, isOwner: boolean): boolean =>
  item.recipient ? item.recipient === userId : isOwner

const timestamp = (item: Notification) => {
  const value = Date.parse(item.created_at ?? '')
  return Number.isFinite(value) ? value : 0
}
export const newestNotifications = (items: Notification[]): Notification[] => [...items].sort((a, b) =>
  timestamp(b) - timestamp(a) || (b.sequence ?? 0) - (a.sequence ?? 0) || a.id.localeCompare(b.id))

export function setNotificationRead(items: Notification[], userId: string, isOwner: boolean, id: string | null, unread = false): Notification[] {
  return items.map(item => ownsNotification(item, userId, isOwner) && (id === null || item.id === id) ? { ...item, unread } : item)
}

export function notificationTime(item: Notification, now = Date.now()) {
  const value = timestamp(item)
  if (!value) return { label: item.when === 'just now' ? 'Time unavailable' : item.when.replace(/^(\d+[mh])$/, '$1 ago'), exact: 'Exact creation time was not recorded', group: item.group }
  const date = new Date(value), today = new Date(now), yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  const group = date.toDateString() === today.toDateString() ? 'Today' : date.toDateString() === yesterday.toDateString() ? 'Yesterday' : 'Earlier'
  const minutes = Math.max(0, Math.floor((now - value) / 60000))
  const label = minutes < 1 ? 'just now' : minutes < 60 ? `${minutes}m ago` : minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : group === 'Yesterday' ? 'Yesterday' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return { label, exact: date.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }), group }
}
