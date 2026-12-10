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
