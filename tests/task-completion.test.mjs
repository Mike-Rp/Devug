import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
const source = await readFile(new URL('../src/lib/task-completion.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { completionActor, completionFields } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

test('completion records the acting teammate, including an unassigned bug, and undo clears attribution', () => {
  const bug = { type: 'Bug', assignee: 'jace' }
  assert.deepEqual(completionFields(bug, true, 'mike', 'Dec 11'), { doneAt: 'Dec 11', completedBy: 'mike', fixedBy: 'mike' })
  assert.equal(completionFields({ type: 'Bug' }, true, 'mike', 'Dec 11').fixedBy, 'mike')
  assert.deepEqual(completionFields(bug, false, 'jace', 'Dec 12'), { doneAt: undefined, completedBy: undefined, fixedBy: undefined })
  assert.equal(completionFields({ type: 'Feature' }, true, 'jace', 'Dec 11').fixedBy, undefined)
})

test('existing completion captions use saved attribution or completion history without inventing a date/person', () => {
  const task = { activity: [{ who: 'mike', text: 'created this task' }, { who: 'lia', text: 'moved to Done' }], assignee: 'jace' }
  assert.equal(completionActor(task), 'lia')
  assert.equal(completionActor({ ...task, fixedBy: 'marco' }), 'lia', 'the recorded completion action beats historical assignee-based fixedBy values')
  assert.equal(completionActor({ ...task, fixedBy: 'marco', completedBy: 'mike' }), 'mike')
  assert.equal(completionActor({ activity: [] }), undefined)
})
