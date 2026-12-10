/** Turn OAuth callback failures into useful messages without exposing returned codes. */
export function authCallbackError(search: string, hash: string): string {
  const query = new URLSearchParams(search)
  const fragment = new URLSearchParams(hash.replace(/^#/, ''))
  const error = query.get('error') || fragment.get('error')
  if (!error) return ''
  const description = query.get('error_description') || fragment.get('error_description') || ''
  if (description.includes('Unable to exchange external code')) {
    return 'GitHub authorization returned, but Supabase could not complete sign-in. Ask Mike-Rp to check the GitHub Client ID and Client Secret in Supabase, then start a new sign-in.'
  }
  if (error === 'access_denied') return 'GitHub sign-in was cancelled or denied. You can try again.'
  return 'GitHub sign-in failed before a session was created. Please try again. If it continues, ask Mike-Rp to check the Supabase Auth logs.'
}
