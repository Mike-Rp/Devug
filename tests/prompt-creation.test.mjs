import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-ts.mjs';

const { submitPrompt } = await loadTs('src/lib/vault-prompts.ts');
const draft = {
  title: '  Reusable skill  ', body: 'Preserve my complete draft.', tags: ['skills', 'web'],
  description: '', skill: true, projects: [],
};

test('prompt creation permits more than thirty saves without an artificial hourly counter', () => {
  let prompts = [], closed = 0, messages = 0;
  const actions = {
    throttle: () => true,
    setPrompts: items => { prompts = items; },
    setNewPromptOpen: open => { assert.equal(open, false); closed++; },
    toast: () => messages++,
  };
  for (let i = 0; i < 35; i++) submitPrompt(actions, prompts, 'member', undefined, draft);
  assert.equal(prompts.length, 35);
  assert.equal(new Set(prompts.map(item => item.id)).size, 35);
  assert.equal(closed, 35);
  assert.equal(messages, 35);
  assert.equal(prompts[0].title, 'Reusable skill');
  assert.equal(prompts[0].versions[0].body, 'Preserve my complete draft.');
  assert.equal(prompts[0].skill, true);
});

test('removing the prototype quota preserves title validation and action throttling', () => {
  for (const [title, allowed] of [[' ', true], ['Skill', false]]) {
    const actions = { throttle: () => allowed, setPrompts: () => assert.fail('Must not create a prompt') };
    submitPrompt(actions, [], 'member', undefined, { ...draft, title });
  }
});
