import { appLink } from './app-url'
import { navigateApp, readAppRoute, routePath, safeReturnPath } from './app-route'

const KEY = 'devug.auth.return-to'
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
let memory = ''
export function captureAuthDestination(href: string, storage: Store = sessionStorage) {
  const url = new URL(href)
  const route = readAppRoute(url)
  const path = safeReturnPath(url.searchParams.get('next')) || safeReturnPath(routePath(route.route, route.param) + url.search)
  if (path) {
    memory = path
    try { storage.setItem(KEY, path) } catch { /* OAuth's next parameter also carries the destination. */ }
  }
  return path
}
export function pendingAuthDestination(storage: Store = sessionStorage) {
  try { return safeReturnPath(storage.getItem(KEY)) || memory } catch { return memory }
}
export function clearAuthDestination(storage: Store = sessionStorage) {
  memory = ''
  try { storage.removeItem(KEY) } catch { /* Storage may be restricted. */ }
}
export function authRedirectUrl() {
  const next = pendingAuthDestination()
  return appLink(`/?auth=callback${next ? `&next=${encodeURIComponent(next)}` : ''}`)
}
export function resumeAuthDestination(fallback?: string) {
  const path = pendingAuthDestination() || (fallback && safeReturnPath(fallback))
  clearAuthDestination()
  if (path) navigateApp(path, true)
  return Boolean(path)
}
