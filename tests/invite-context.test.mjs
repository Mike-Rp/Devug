import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/invite-context.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { captureInviteLink, pendingInvite, rememberInvite, forgetInvite } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)
const memory = () => {
  const values = new Map()
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
}

test('a project link survives the OAuth return in another tab without re-entering digits', () => {
  const local = memory()
  const original = { session: memory(), local }
  const captured = captureInviteLink('https://devug.vercel.app/#/home?projectCode=123456', original)
  assert.equal(captured.captured, true)
  assert.equal(captured.href, 'https://devug.vercel.app/#/home')
  const callbackTab = { session: memory(), local }
  assert.equal(pendingInvite('project', callbackTab), '123456')
  assert.equal(pendingInvite('workspace', callbackTab), '')
  forgetInvite('project', callbackTab)
  assert.equal(pendingInvite('project', { session: memory(), local }), '')
})

test('workspace links remain compatible and expired stored tickets are not restored', () => {
  const storage = { session: memory(), local: memory() }
  captureInviteLink('https://devug.vercel.app/#/join?code=482913', storage)
  assert.equal(pendingInvite('workspace', storage), '482913')
  rememberInvite('project', '615204', storage, 1000)
  assert.equal(pendingInvite('project', { session: memory(), local: storage.local }, 1000 + 49 * 60 * 60 * 1000), '')
  assert.equal(captureInviteLink('https://devug.vercel.app/?code=not-an-invite', storage).captured, false)
})
