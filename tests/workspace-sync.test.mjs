import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/workspace-sync.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { WorkspaceSync, lostProjectAccess } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

test('simultaneous timer, focus, and reconnect checks share a single read', async () => {
  let release, reads = 0
  const received = []
  const sync = new WorkspaceSync(() => { reads++; return new Promise(resolve => { release = resolve }) }, value => received.push(value))
  const check = sync.refresh()
  assert.equal(sync.refresh(), check)
  assert.equal(sync.refresh(), check)
  assert.equal(reads, 1)
  release({ members: ['Mike', 'New member'], uses: 2 })
  await check
  assert.deepEqual(received, [{ members: ['Mike', 'New member'], uses: 2 }])
  sync.stop()
})

test('a temporary connection failure leaves existing data in place and the next check retries', async () => {
  let fail = true
  const received = [], errors = []
  const sync = new WorkspaceSync(async () => {
    if (fail) throw new Error('Offline')
    return { tasks: ['New task'] }
  }, value => received.push(value), error => errors.push(error.message))
  await sync.refresh()
  assert.deepEqual(received, [])
  assert.deepEqual(errors, ['Offline'])
  fail = false
  await sync.refresh()
  assert.deepEqual(received, [{ tasks: ['New task'] }])
  sync.stop()
})

test('signing out discards late responses and prevents further reads', async () => {
  let release, reads = 0
  const sync = new WorkspaceSync(() => { reads++; return new Promise(resolve => { release = resolve }) }, () => assert.fail('Closed account received a snapshot'))
  const check = sync.refresh()
  sync.stop()
  release({ privateData: true })
  await check
  await sync.refresh()
  assert.equal(reads, 1)
})

test('project removal is detected even when other projects are still available', () => {
  assert.equal(lostProjectAccess(['web', 'game'], [{ id: 'web' }]), true)
  assert.equal(lostProjectAccess(['web'], []), true)
  assert.equal(lostProjectAccess(['web'], [{ id: 'web' }, { id: 'game' }]), false)
  assert.equal(lostProjectAccess(['web', 'game'], [{ id: 'game' }, { id: 'web' }]), false)
})

test('an event arriving during a snapshot read schedules a fresh read after it', async () => {
  let release, reads = 0
  const received = []
  const sync = new WorkspaceSync(() => {
    reads++
    return reads === 1 ? new Promise(resolve => { release = resolve }) : Promise.resolve('after join')
  }, value => received.push(value))
  const first = sync.refresh()
  sync.invalidate()
  release('before join')
  await first
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(received, ['before join', 'after join'])
  assert.equal(reads, 2)
  sync.stop()
})
