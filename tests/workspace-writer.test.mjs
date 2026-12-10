import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/workspace-writer.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { WorkspaceWriter } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

test('unchanged data does not write', async () => {
  const writer = new WorkspaceWriter({ tasks: [] }, 3, async () => { assert.fail('Unexpected write') }, () => {})
  writer.update({ tasks: [] })
  await writer.flush()
  assert.equal(writer.revision, 3)
  assert.equal(writer.status, 'saved')
  writer.stop()
})

test('JSONB key ordering cannot create spurious drafts or block incoming data', async () => {
  const writer = new WorkspaceWriter({ members: [], projects: [{ name: 'Web', id: 'web' }] }, 1, async () => assert.fail('No data changed'), () => {})
  const current = { projects: [{ id: 'web', name: 'Web' }], members: [] }
  writer.update(current)
  assert.equal(writer.status, 'saved')
  assert.equal(writer.adoptRemote({ members: [{ id: 'newperson' }], projects: [{ name: 'Web', id: 'web' }] }, 2, current, writer.generation), true)
  writer.stop()
})

test('changes made during a save are serialized with the next revision', async () => {
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const calls = []
  const writer = new WorkspaceWriter({ value: 0 }, 7, async (value, revision) => {
    calls.push([value.value, revision])
    if (calls.length === 1) await gate
    return revision + 1
  }, () => {})
  writer.update({ value: 1 })
  const saving = writer.flush()
  writer.update({ value: 2 })
  release()
  await saving
  assert.deepEqual(calls, [[1, 7], [2, 8]])
  assert.equal(writer.revision, 9)
  assert.equal(writer.status, 'saved')
  writer.stop()
})

test('save failures retain the draft and pause automatic writes', async () => {
  let fail = true
  const calls = []
  const writer = new WorkspaceWriter(0, 2, async (value, revision) => {
    calls.push(value)
    if (fail) throw new Error('Connection lost')
    return revision + 1
  }, () => {})
  writer.update(1)
  await assert.rejects(writer.flush(), /Connection lost/)
  writer.update(2)
  assert.equal(writer.status, 'error')
  fail = false
  await writer.retry()
  assert.deepEqual(calls, [1, 2])
  assert.equal(writer.status, 'saved')
  writer.stop()
})

test('stopping an account writer cancels queued writes', async () => {
  let writes = 0
  const writer = new WorkspaceWriter(0, 0, async () => { writes++; return 1 }, () => {})
  writer.update(1)
  writer.stop()
  await writer.flush()
  assert.equal(writes, 0)
})

test('background snapshots update the save baseline without writing them back', async () => {
  const calls = []
  const writer = new WorkspaceWriter({ tasks: [] }, 3, async (value, revision) => {
    calls.push({ value, revision }); return revision + 1
  }, () => {})
  const remote = { tasks: ['Teammate task'] }
  assert.equal(writer.adoptRemote(remote, 4, { tasks: [] }, writer.generation), true)
  writer.update(remote)
  await writer.flush()
  assert.deepEqual(calls, [])
  writer.update({ tasks: [...remote.tasks, 'My task'] })
  await writer.flush()
  assert.deepEqual(calls, [{ value: { tasks: ['Teammate task', 'My task'] }, revision: 4 }])
  writer.stop()
})

test('background reads cannot replace queued, in-flight, failed, or just-rendered local edits', async () => {
  let release
  const gate = new Promise(resolve => { release = resolve })
  const writer = new WorkspaceWriter(0, 1, async () => { await gate; return 2 }, () => {})
  assert.equal(writer.adoptRemote(9, 2, 1, writer.generation), false, 'a React edit may not have reached the save effect yet')
  writer.update(1)
  assert.equal(writer.adoptRemote(9, 2, 1, writer.generation), false, 'queued draft stays intact')
  const saving = writer.flush()
  assert.equal(writer.adoptRemote(9, 2, 1, writer.generation), false, 'an in-flight save stays intact')
  release(); await saving
  writer.stop()
  assert.equal(writer.adoptRemote(9, 3, 1, writer.generation), false, 'closed sessions reject late data')
  const failed = new WorkspaceWriter(0, 1, async () => { throw new Error('Offline') }, () => {})
  failed.update(1)
  await assert.rejects(failed.flush(), /Offline/)
  assert.equal(failed.adoptRemote(9, 2, 1, failed.generation), false)
  failed.stop()
})

test('a read that started before a local save cannot roll back the completed edit', async () => {
  const writer = new WorkspaceWriter({ uses: 1 }, 3, async () => 3, () => {})
  const readGeneration = writer.generation
  writer.update({ uses: 2 })
  await writer.flush()
  assert.equal(writer.adoptRemote({ uses: 1 }, 3, { uses: 2 }, readGeneration), false, 'invite metadata may change without a document revision')
  assert.equal(writer.adoptRemote({ uses: 3 }, 2, { uses: 2 }, writer.generation), false, 'older revisions are rejected')
  assert.equal(writer.adoptRemote({ uses: 3 }, 3, { uses: 2 }, writer.generation), true)
  writer.stop()
})
