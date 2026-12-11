import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
const source = await readFile(new URL('../src/lib/project-channel.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { connectProjectChannel } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

test('one private project channel invalidates on events/reconnect and cleans up on project switch', () => {
  const handlers = [], tracked = [], removed = [], online = [], statuses = []
  let subscribe, reads = 0, attachments = 0, config
  const channel = {
    on(type, filter, handler) { handlers.push({ type, filter, handler }); return this },
    subscribe(callback) { subscribe = callback; return this },
    track(payload) { tracked.push(payload) },
    presenceState() { return { a: [{ user_id: 'mike' }, { user_id: 'mike' }], b: [{ user_id: 'newperson' }] } },
  }
  const client = { channel(name, options) { config = { name, options }; return channel }, removeChannel(item) { removed.push(item) } }
  const stop = connectProjectChannel(client, 'game', 'mike', { invalidate: () => reads++, attachments: () => attachments++, presence: ids => online.push([...ids]), connection: status => statuses.push(status) })
  assert.equal(config.name, 'devug:project:game')
  assert.equal(config.options.config.private, true)
  const changes = handlers.find(item => item.type === 'postgres_changes')
  assert.equal(changes.filter.filter, 'project_id=eq.game')
  assert.equal(changes.filter.table, 'devug_project_events')
  subscribe('SUBSCRIBED'); changes.handler(); subscribe('CHANNEL_ERROR'); subscribe('SUBSCRIBED')
  assert.equal(reads, 3)
  const imageChanges = handlers.find(item => item.filter.table === 'task_attachments')
  assert.equal(imageChanges.filter.filter, 'project_id=eq.game')
  imageChanges.handler()
  assert.equal(attachments, 4, 'images refetch on reconnect, safe project invalidations, and direct metadata changes')
  assert.deepEqual(tracked, [{ user_id: 'mike' }, { user_id: 'mike' }])
  handlers.find(item => item.type === 'presence' && item.filter.event === 'sync').handler()
  assert.deepEqual(online.at(-1), ['mike', 'newperson'])
  stop()
  assert.deepEqual(removed, [channel])
  changes.handler(); subscribe('SUBSCRIBED')
  imageChanges.handler()
  assert.equal(attachments, 4, 'closed channels cannot update attachment listeners')
  assert.equal(reads, 3, 'closed channels cannot invalidate a new project')
})
