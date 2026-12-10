/** Turn OAuth callback failures into useful messages without exposing returned codes. */
export function authCallbackError(search: string, hash: string): string {
  const query = new URLSearchParams(search)
  const fragment = new URLSearchParams(hash.replace(/^#/, ''))
  const error = query.get('error') || fragment.get('error')
  if (!error) return ''
  const description = query.get('error_description') || fragment.get('error_description') || ''
  if (description.includes('Unable to exchange external code')) {
    return 'We couldn’t sign you in with GitHub. Try again, or sign in with email instead.'
  }
  if (error === 'access_denied') return 'GitHub sign-in was cancelled or not approved. Try again, or sign in with email instead.'
  return 'We couldn’t complete your GitHub sign-in. Try again, or sign in with email instead.'
}
