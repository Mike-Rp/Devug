import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
const source = await readFile(new URL('../src/lib/notifications.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } })
const { newestNotifications, setNotificationRead, notificationTime } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)
const a = { id: 'A', recipient: 'owner', unread: true, created_at: '2026-12-11T04:00:00Z', sequence: 1 }
const b = { ...a, id: 'B', created_at: '2026-12-11T04:01:00Z', sequence: 2 }
test('initial and realtime snapshots sort newest first; reading B after C arrives only reads B', () => {
  assert.deepEqual(newestNotifications([a,b]).map(n=>n.id), ['B','A'])
  const c = { ...b, id: 'C', created_at: '2026-12-11T04:02:00Z', sequence: 3 }
  const next = newestNotifications(setNotificationRead([a,b,c], 'owner', true, 'B'))
  assert.deepEqual(next.map(n=>[n.id,n.unread]), [['C',true],['B',false],['A',true]])
  assert.equal(setNotificationRead([a,b], 'owner', true, 'B').filter(n=>n.unread).length,1)
})
test('mark all and individual read actions cannot touch another recipient', () => {
  const other = { ...a, id:'other', recipient:'member' }
  assert.deepEqual(setNotificationRead([a,other], 'owner', true, null).map(n=>n.unread),[false,true])
  assert.equal(setNotificationRead([a], 'member', false, 'A')[0].unread,true)
  assert.equal(a.unread,true)
})
test('timestamps age past a minute and expose exact creation time without inventing missing dates', () => {
  const start = Date.parse(a.created_at)
  assert.equal(notificationTime(a,start+59999).label,'just now')
  assert.equal(notificationTime(a,start+120000).label,'2m ago')
  assert.equal(notificationTime(a,start+3600000).label,'1h ago')
  assert.equal(notificationTime(a,start+86400000).label,'Yesterday')
  assert.equal(notificationTime(a,start+3*86400000).label,'Dec 11')
  assert.match(notificationTime(a,start).exact,/2026/)
  assert.equal(notificationTime({when:'just now',group:'Today'}).label,'Time unavailable')
})
