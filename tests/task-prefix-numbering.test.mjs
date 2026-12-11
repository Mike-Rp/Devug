import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs, inlineModule } from './helpers/load-ts.mjs';
const completion = inlineModule('export const completionFields = () => ({});');
const { buildTasks } = await loadTs('src/lib/task-creation.ts', { './task-completion': completion });
test('task numbering isolates exact prefixes preserves input order and leaves existing records unchanged', () => {
  const existing = [{ id: 'ABC-9' }, { id: 'ABCD-999' }, { id: 'ABC-not-a-number' }];
  const inputs = [{ title: ' First ', project: 'p', status: 'To Do', type: 'Feature' }, { title: 'Second', project: 'p', status: 'To Do', type: 'Bug' }];
  const created = buildTasks(inputs, existing, [{ id: 'p', prefix: 'ABC' }], 'actor', '2026-12-12');
  assert.deepEqual(created.map(task => task.id), ['ABC-10', 'ABC-11']);
  assert.deepEqual(created.map(task => task.title), ['First', 'Second']);
  assert.equal(existing.length, 3);
  assert.equal(inputs[0].title, ' First ');
  assert.equal(buildTasks([{ ...inputs[0], project: 'unknown' }], [], [], 'actor', '2026-12-12')[0].id, 'DVG-1');
});
