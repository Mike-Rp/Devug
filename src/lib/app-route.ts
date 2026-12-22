const ROUTES = new Set(['landing', 'login', 'join', 'home', 'board', 'flow', 'planning', 'bugs', 'changelog', 'vault', 'checkins', 'settings', 'notifications', 'task', 'project', 'open'])
const PROTECTED = new Set([...ROUTES].filter(route => !['landing', 'login', 'join'].includes(route)))
export function readAppRoute(location: Pick<Location, 'pathname' | 'hash'>) {
  // Existing invite bookmarks and prototype links continue to work.
  const source = location.hash.startsWith('#/') ? location.hash.slice(1) : location.pathname
  const [name = '', encoded] = source.replace(/^\//, '').split('?')[0].split('/')
  const route = ROUTES.has(name) ? name : 'landing'
  let param: string | null = null
  if (encoded && ['task', 'project', 'open', 'vault'].includes(route)) {
    try { param = decodeURIComponent(encoded) } catch { param = encoded }
  }
  return { route, param }
}
export function routePath(route: string, id?: string | null) {
  return route === 'landing' ? '/' : `/${route}${id ? `/${encodeURIComponent(id)}` : ''}`
}
export function navigateApp(path: string, replace = false) {
  window.history[replace ? 'replaceState' : 'pushState'](null, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}
/** Only local, known application routes are accepted as post-auth destinations. */
export function safeReturnPath(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return ''
  const [pathname, query = ''] = value.split('#')[0].split('?')
  const route = readAppRoute({ pathname, hash: '' })
  if (!PROTECTED.has(route.route) || (['task', 'project', 'open'].includes(route.route) && !route.param)) return ''
  const parameters = new URLSearchParams(query)
  const allowed = new URLSearchParams()
  for (const key of ['comment', 'section', 'member']) if (parameters.has(key)) allowed.set(key, parameters.get(key)!)
  return routePath(route.route, route.param) + (allowed.size ? `?${allowed}` : '')
}
