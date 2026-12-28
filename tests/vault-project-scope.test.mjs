import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-ts.mjs';

const { projectVault, changePrompt } = await loadTs('src/lib/vault-prompts.ts');

test('only the author can change shares and private history stays private', () => {
  const draft = { title: 'Plan', description: '', body: 'v1', skill: true, tags: [], projects: ['a', 'b'] };
  const pair = changePrompt([], 'me', undefined, draft, 'Today');
  assert.equal(changePrompt(pair, 'other', pair[0], null, 'Today'), pair);
  const privateItems = changePrompt(pair, 'me', pair[0], { ...draft, projects: [], body: 'internal' }, 'Today');
  assert.equal(privateItems.length, 1);
  assert.equal(projectVault(privateItems, 'a', 'other').counts.All, 0);
  const shared = changePrompt(privateItems, 'me', privateItems[0], { ...draft, projects: ['b'], body: 'published' }, 'Today');
  assert.equal(projectVault(shared, 'a', 'me').counts.All, 0);
  assert.deepEqual(shared[0].versions.map(v => v.body), ['published']);
});
const prompts = Object.freeze([
  Object.freeze({ id: 'portfolio-skill', project: 'portfolio', visibility: 'Project', author: 'owner', skill: true }),
  Object.freeze({ id: 'roblox-prompt', project: 'roblox', visibility: 'Project', author: 'teammate', skill: false }),
  Object.freeze({ id: 'personal', visibility: 'Private', author: 'owner', skill: true }),
  Object.freeze({ id: 'someone-elses-private', visibility: 'Private', author: 'teammate', skill: false }),
  Object.freeze({ id: 'unassigned-shared', visibility: 'Project', author: 'owner', skill: true }),
]);

test('Roblox Vault cards and every tab count exclude Portfolio Skills prompts, including the owner\'s', () => {
  const result = projectVault(prompts, 'roblox', 'owner');
  assert.deepEqual(result.prompts.map(prompt => prompt.id), ['roblox-prompt', 'personal']);
  assert.deepEqual(result.counts, { All: 2, Mine: 1, Shared: 1, Skills: 1 });
});

test('switching projects recomputes the same source of truth for cards and tab counts', () => {
  const result = projectVault(prompts, 'portfolio', 'owner');
  assert.deepEqual(result.prompts.map(prompt => prompt.id), ['portfolio-skill', 'personal']);
  assert.deepEqual(result.counts, { All: 2, Mine: 2, Shared: 1, Skills: 2 });
  assert.equal(prompts.length, 5);
  assert.deepEqual(projectVault(prompts, 'empty-project', 'new-member').counts, { All: 0, Mine: 0, Shared: 0, Skills: 0 });
});

test('no selected project exposes no shared prompts and private prompts stay personal', () => {
  const result = projectVault(prompts, '', 'owner');
  assert.deepEqual(result.prompts.map(prompt => prompt.id), ['personal']);
  assert.deepEqual(result.counts, { All: 1, Mine: 1, Shared: 0, Skills: 1 });
});
