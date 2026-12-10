import { useEffect, useState } from 'react'
import { useDatabase } from '../database'
import { loadGitHubRepositories, normalizeGitHubRepository } from '../lib/github-repositories'
import { Field, GithubIcon, Input, Select } from '../ui'

export default function GitHubRepoField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { session } = useDatabase()
  const [repos, setRepos] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [manual, setManual] = useState(false)
  const [publicOnly, setPublicOnly] = useState(false)
  const [retry, setRetry] = useState(0)
  const github = session?.user.identities?.find(identity => identity.provider === 'github')
  const username = github?.identity_data?.user_name || github?.identity_data?.preferred_username || session?.user.user_metadata?.user_name
  const token = session?.provider_token

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError('')
    void loadGitHubRepositories({ token, username, signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return
      setRepos(result.names); setPublicOnly(result.publicOnly)
    }).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load repositories.')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [token, username, retry])

  const invalid = value !== 'none' && value !== '' && !normalizeGitHubRepository(value)
  const options = [...new Set(['none', ...repos, ...(!invalid && value && value !== 'none' ? [value] : [])])]
  return (
    <Field label={<span className="flex items-center justify-between">GitHub repo <span className="font-normal text-label3">Optional</span></span>}>
      {manual ? <Input aria-label="GitHub repository URL" value={value === 'none' ? '' : value} onChange={event => onChange(event.target.value)} placeholder="https://github.com/owner/repository" autoCapitalize="none" spellCheck={false} />
        : <Select label="GitHub repo" value={value || 'none'} onChange={onChange} options={options} disabled={loading}
            render={repo => repo === 'none' ? loading ? 'Loading repositories…' : 'No repository selected' : repo}
            icon={() => <GithubIcon className="h-4 w-4 text-label2" />} />}
      <div className="mt-2 space-y-2 text-[12px]">
        {invalid && <p role="alert" className="text-danger">Enter a GitHub URL or owner/repository.</p>}
        {error && <p role="status" className="text-label2">{error} <button type="button" className="text-accent" onClick={() => setRetry(number => number + 1)}>Retry</button></p>}
        {!loading && !error && !manual && !repos.length && <p className="text-label2">No repositories are available to this session. Enter a repository URL below.</p>}
        {!loading && !error && publicOnly && repos.length > 0 && <p className="text-label2">Showing public repositories. You can also enter a repository URL.</p>}
        <button type="button" className="text-accent hover:underline" onClick={() => {
          if (manual && invalid) onChange('none')
          setManual(!manual)
        }}>{manual ? 'Choose from repositories' : 'Enter repository URL'}</button>
      </div>
    </Field>
  )
}
