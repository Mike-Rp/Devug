import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
const loadModule = async name => {
  const source = await readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)
}
const { adoptJoinedWorkspace, projectJoinError } = await loadModule('join-project')
const { WorkspaceWriter } = await loadModule('workspace-writer')

test('a joined project appears without replaying the server membership grant as a client write', async () => {
  let current = { projects: [{ id: 'first' }], tasks: [] }, writes = 0
  const writer = new WorkspaceWriter(current, 1, async () => { writes++; return 3 }, () => {})
  const joined = { projects: [...current.projects, { id: 'joined' }], tasks: [{ id: 'JOIN-1' }] }
  const next = await adoptJoinedWorkspace({ writer, current: () => current, load: async () => ({ document: joined, revision: 2 }), adopt: (snapshot, rendered) => writer.adoptRemote(snapshot.document, snapshot.revision, rendered, snapshot.generation) })
  current = next
  writer.update(current); await writer.flush()
  assert.equal(writes, 0)
  assert.equal(writer.revision, 2)
  assert.equal(current.projects.at(-1).id, 'joined')
  assert.equal(current.tasks[0].id, 'JOIN-1')
  writer.stop()
})

test('a competing local edit is saved before retrying the post-join read', async () => {
  let current = { value: 'old' }, reads = 0
  const writer = new WorkspaceWriter(current, 1, async () => 3, () => {})
  const next = await adoptJoinedWorkspace({ writer, current: () => current,
    load: async () => { reads++; if (reads === 1) { current = { value: 'local edit' }; writer.update(current) }; return { document: reads === 1 ? { value: 'stale' } : current, revision: 3 } },
    adopt: (snapshot, rendered) => writer.adoptRemote(snapshot.document, snapshot.revision, rendered, snapshot.generation) })
  assert.equal(reads, 2); assert.deepEqual(next, { value: 'local edit' }); writer.stop()
})

test('join errors remain actionable inside the code form', () => {
  assert.match(projectJoinError('already_member'), /already in this project/)
  assert.match(projectJoinError('locked'), /15 minutes/)
  assert.match(projectJoinError('expired'), /expired/)
  assert.match(projectJoinError('invalid'), /invalid/)
})
