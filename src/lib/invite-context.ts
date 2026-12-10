export type InviteKind = 'workspace' | 'project'
export const PENDING_WORKSPACE_INVITE = 'devug.pending-workspace-invite'
export const PENDING_PROJECT_INVITE = 'devug.pending-project-invite'
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type Stores = { session: Store; local: Store }
const stores = (): Stores => ({ session: sessionStorage, local: localStorage })
const keyFor = (kind: InviteKind) => kind === 'workspace' ? PENDING_WORKSPACE_INVITE : PENDING_PROJECT_INVITE
const valid = (code: string) => /^[0-9]{6}$/.test(code)

export function rememberInvite(kind: InviteKind, code: string, storage = stores(), now = Date.now()) {
  if (!valid(code)) return
  const key = keyFor(kind)
  try { storage.session.setItem(key, code) } catch { /* Some browsers restrict session storage. */ }
  try { storage.local.setItem(key, JSON.stringify({ code, expires: now + 48 * 60 * 60 * 1000 })) } catch { /* The URL/session remain usable. */ }
}

export function pendingInvite(kind: InviteKind, storage = stores(), now = Date.now()): string {
  const key = keyFor(kind)
  try { const code = storage.session.getItem(key); if (code && valid(code)) return code } catch { /* Try persistent storage. */ }
  try {
    const saved = JSON.parse(storage.local.getItem(key) || 'null')
    if (saved && valid(saved.code) && saved.expires > now) return saved.code
    storage.local.removeItem(key)
  } catch { /* Missing or invalid invitation context. */ }
  return ''
}

export function forgetInvite(kind: InviteKind, storage = stores()) {
  for (const target of [storage.session, storage.local]) {
    try { target.removeItem(keyFor(kind)) } catch { /* Storage may be restricted. */ }
  }
}

/** Capture the ticket before OAuth replaces the hash; remove it from the visible URL. */
export function captureInviteLink(href: string, storage = stores()) {
  const url = new URL(href)
  const [route, parameters = ''] = url.hash.split('?')
  const fragment = new URLSearchParams(parameters)
  let captured = false
  for (const [parameter, kind] of [['code', 'workspace'], ['projectCode', 'project']] as const) {
    const code = fragment.get(parameter) || url.searchParams.get(parameter) || ''
    if (!valid(code)) continue
    rememberInvite(kind, code, storage)
    fragment.delete(parameter); url.searchParams.delete(parameter)
    captured = true
  }
  if (captured) url.hash = route + (fragment.size ? `?${fragment}` : '')
  return { captured, href: url.href }
}
