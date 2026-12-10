export function normalizeGitHubRepository(input: string): string | null {
  const value = input.trim().replace(/^https:\/\/(?:www\.)?github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/, '')
  return /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})\/[a-zA-Z0-9_.-]+$/.test(value) ? value : null
}

interface Options { token?: string | null; username?: string; signal?: AbortSignal; fetcher?: typeof fetch }

/** Read repositories with existing permissions; never request broader OAuth scopes. */
export async function loadGitHubRepositories({ token, username, signal, fetcher = fetch }: Options) {
  if (!token && !username) return { names: [] as string[], publicOnly: true }
  let authenticated = Boolean(token)
  let names: string[] = []
  for (let page = 1; page <= 10; page++) {
    const path = authenticated ? '/user/repos' : `/users/${encodeURIComponent(username!)}/repos`
    const response = await fetcher(`https://api.github.com${path}?per_page=100&sort=updated&page=${page}`, {
      signal,
      headers: { Accept: 'application/vnd.github+json', ...(authenticated ? { Authorization: `Bearer ${token}` } : {}) },
    })
    if (authenticated && (response.status === 401 || response.status === 403) && username) {
      authenticated = false; names = []; page = 0; continue
    }
    if (!response.ok) throw new Error(response.status === 403 || response.status === 429
      ? 'GitHub temporarily limited repository requests. You can paste a repository URL instead.'
      : 'Could not load GitHub repositories. You can paste a repository URL instead.')
    const repos: unknown = await response.json()
    if (!Array.isArray(repos)) throw new Error('GitHub returned an invalid repository list.')
    for (const repo of repos) {
      if (typeof repo?.full_name === 'string' && normalizeGitHubRepository(repo.full_name)) names.push(repo.full_name)
    }
    if (repos.length < 100) break
  }
  return { names: [...new Set(names)], publicOnly: !authenticated }
}
