import test from 'node:test';import assert from 'node:assert/strict';
import {loadTs,inlineModule} from './helpers/load-ts.mjs';
const {validUsername,suggestedUsername}=await loadTs('src/lib/member-profile.ts');
test('usernames use the documented ASCII alphabet and length boundaries',()=>{assert.equal(validUsername('ab'),false);assert.equal(validUsername('abc'),true);assert.equal(validUsername('a'.repeat(24)),true);assert.equal(validUsername('a'.repeat(25)),false);assert.equal(validUsername('ｍike'),false);assert.equal(validUsername('_mike'),false);assert.equal(suggestedUsername('@@Mike RP!'),'MikeRP')});
