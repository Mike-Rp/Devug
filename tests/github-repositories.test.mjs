import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/github-repositories.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { normalizeGitHubRepository, loadGitHubRepositories } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

test('repository URLs normalize to saved owner/name references and reject other hosts', () => {
  assert.equal(normalizeGitHubRepository(' https://github.com/Mike-Rp/Devug.git '), 'Mike-Rp/Devug')
  assert.equal(normalizeGitHubRepository('Mike-Rp/Devug'), 'Mike-Rp/Devug')
  assert.equal(normalizeGitHubRepository('https://example.com/Mike-Rp/Devug'), null)
  assert.equal(normalizeGitHubRepository('https://github.com/Mike-Rp/Devug/tree/main'), null)
})

test('repository loading follows pages and uses only the existing GitHub token', async () => {
  const requests = []
  const result = await loadGitHubRepositories({ token: 'test-token', fetcher: async (url, options) => {
    requests.push([url, options])
    return new Response(JSON.stringify(requests.length === 1
      ? Array.from({ length: 100 }, (_, index) => ({ full_name: `team/repo-${index}` }))
      : [{ full_name: 'team/last' }, { full_name: 'team/repo-0' }]))
  } })
  assert.equal(requests.length, 2)
  assert.match(requests[1][0], /page=2/)
  assert.equal(requests[0][1].headers.Authorization, 'Bearer test-token')
  assert.equal(result.names.length, 101)
  assert.equal(result.publicOnly, false)
})

test('an expired provider token falls back to public repositories without forwarding credentials', async () => {
  const requests = []
  const result = await loadGitHubRepositories({ token: 'expired', username: 'Mike-Rp', fetcher: async (url, options) => {
    requests.push([url, options])
    return requests.length === 1 ? new Response('', { status: 401 }) : new Response(JSON.stringify([{ full_name: 'Mike-Rp/Devug' }]))
  } })
  assert.match(requests[1][0], /\/users\/Mike-Rp\/repos/)
  assert.equal(requests[1][1].headers.Authorization, undefined)
  assert.deepEqual(result.names, ['Mike-Rp/Devug'])
  assert.equal(result.publicOnly, true)
})
