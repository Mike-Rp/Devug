import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { inlineModule } from './helpers/load-ts.mjs';

// Exercise the actual modal submit handler without mounting unrelated UI/providers.
const source = await readFile(new URL('../src/overlays.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('overlays.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const modal = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'NewPromptModal');
const create = modal.body.statements.filter(ts.isVariableStatement)
  .flatMap(node => [...node.declarationList.declarations]).find(node => node.name.getText(ast) === 'create');
assert.ok(create?.initializer);
const { makeCreate } = await import(inlineModule(`export const makeCreate = ({title,body,tags,skill,vis,ME,throttle,setPrompts,setNewPromptOpen,toast,visFromValue}) => (${create.initializer.getText(ast)});`));

test('prompt creation permits more than thirty saves without an artificial hourly counter', () => {
  let prompts = [], closed = 0, messages = 0;
  const createPrompt = makeCreate({
    title: '  Reusable skill  ', body: 'Preserve my complete draft.', tags: 'skills, web',
    skill: true, vis: 'Private', ME: 'member', throttle: () => true,
    setPrompts: update => { prompts = update(prompts); },
    setNewPromptOpen: open => { assert.equal(open, false); closed++; },
    toast: () => messages++, visFromValue: () => ({ visibility: 'Private' }),
  });
  for (let i = 0; i < 35; i++) createPrompt();
  assert.equal(prompts.length, 35);
  assert.equal(closed, 35);
  assert.equal(messages, 35);
  assert.equal(prompts[0].title, 'Reusable skill');
  assert.equal(prompts[0].versions[0].body, 'Preserve my complete draft.');
  assert.equal(prompts[0].skill, true);
});

test('removing the prototype quota preserves title validation and action throttling', () => {
  for (const options of [{ title: ' ', throttle: () => true }, { title: 'Skill', throttle: () => false }]) {
    const createPrompt = makeCreate({ ...options, setPrompts: () => assert.fail('Must not create a prompt') });
    assert.doesNotThrow(() => createPrompt());
  }
});
