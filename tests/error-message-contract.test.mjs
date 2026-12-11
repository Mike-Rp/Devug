import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-ts.mjs';
const { errorMessage } = await loadTs('src/lib/error-message.ts');
test('API error extraction preserves established messages and never stringifies arbitrary payloads', () => {
  assert.equal(errorMessage(new Error('Existing message'), 'Fallback'), 'Existing message');
  assert.equal(errorMessage(new Error(''), 'Fallback'), '');
  for (const cause of [null, undefined, 'private payload', { message: 'private payload' }])
    assert.equal(errorMessage(cause, 'Fallback'), 'Fallback');
});
