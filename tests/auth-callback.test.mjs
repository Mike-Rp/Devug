import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/auth-callback.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } })
const { authCallbackError } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

test('token-exchange failures in either callback format produce a safe sign-in error', () => {
  const params = new URLSearchParams({ error: 'server_error', error_description: 'Unable to exchange external code: private-test-value' })
  for (const [search, hash] of [[`?auth=callback&${params}`, ''], ['', `#${params}`]]) {
    const message = authCallbackError(search, hash)
    assert.match(message, /sign in with email/)
    assert.doesNotMatch(message, /private-test-value|Supabase|Client ID|Client Secret|Mike-Rp/)
  }
})

test('successful callbacks and ordinary URLs do not become errors; denied consent is explained', () => {
  assert.equal(authCallbackError('?auth=callback', '#access_token=test'), '')
  assert.equal(authCallbackError('', '#/home'), '')
  assert.match(authCallbackError('?error=access_denied', ''), /cancelled or not approved/)
})
