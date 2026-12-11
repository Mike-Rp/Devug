import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const modules = new Map()
async function moduleUrl(name) {
  if (modules.has(name)) return modules.get(name)
  let source = await readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8')
  source = source.replace('import.meta.env.VITE_SITE_URL', 'undefined')
  for (const dependency of ['app-url', 'app-route']) {
    if (source.includes(`from './${dependency}'`)) source = source.replace(`from './${dependency}'`, `from '${await moduleUrl(dependency)}'`)
  }
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
  const url = `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
  modules.set(name, url)
  return url
}
const urls = await import(await moduleUrl('app-url'))
const routes = await import(await moduleUrl('app-route'))
const auth = await import(await moduleUrl('auth-return'))
const clipboard = await import(await moduleUrl('clipboard'))
const storage = () => { const values = new Map(); return { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) } }

test('sharing uses the configured origin or the actual preview/local origin', () => {
  assert.equal(urls.getAppUrl('https://production.example/path/', 'http://localhost:8443'), 'https://production.example')
  assert.equal(urls.getAppUrl('', 'https://preview.example/'), 'https://preview.example')
  assert.equal(urls.getAppUrl('invalid', 'http://localhost:8443'), 'http://localhost:8443')
  assert.equal(urls.getAppUrl('javascript:alert(1)', 'https://preview.example'), 'https://preview.example')
  globalThis.window = { location: { origin: 'https://preview.example' } }
  assert.equal(urls.taskLink('RGM-1'), 'https://preview.example/task/RGM-1')
  assert.equal(urls.projectInviteLink('000039'), 'https://preview.example/join?projectCode=000039')
  assert.equal(urls.promptLink('P 1'), 'https://preview.example/vault/P%201')
  delete globalThis.window
})

test('clean and legacy task routes resolve identically and return destinations reject redirects', () => {
  assert.deepEqual(routes.readAppRoute({ pathname: '/task/RGM-1', hash: '' }), { route: 'task', param: 'RGM-1' })
  assert.deepEqual(routes.readAppRoute({ pathname: '/', hash: '#/task/RGM-1' }), { route: 'task', param: 'RGM-1' })
  for (const value of ['https://evil.example', '//evil.example', '/\\evil.example', '/login', '/task']) assert.equal(routes.safeReturnPath(value), '')
  assert.equal(routes.safeReturnPath('/task/RGM-1?comment=c1&redirect=https://evil.example'), '/task/RGM-1?comment=c1')
})

test('a task destination survives the OAuth callback, including a new browser storage context', () => {
  const first = storage(), returned = storage()
  auth.clearAuthDestination(first)
  auth.captureAuthDestination('https://preview.example/task/RGM-1?comment=c1', first)
  assert.equal(auth.pendingAuthDestination(first), '/task/RGM-1?comment=c1')
  auth.clearAuthDestination(first)
  auth.captureAuthDestination('https://preview.example/?auth=callback&next=%2Ftask%2FRGM-1%3Fcomment%3Dc1', returned)
  assert.equal(auth.pendingAuthDestination(returned), '/task/RGM-1?comment=c1')
  auth.clearAuthDestination(returned)
  assert.equal(auth.pendingAuthDestination(returned), '')
})

test('clipboard feedback follows actual success, and denial requests a manual fallback', async () => {
  let value
  assert.equal(await clipboard.copyToClipboard('https://preview.example/task/RGM-1', { writeText: async text => { value = text } }), true)
  assert.equal(value, 'https://preview.example/task/RGM-1')
  assert.equal(await clipboard.copyToClipboard('link', { writeText: async () => { throw new Error('denied') } }), false)
})
