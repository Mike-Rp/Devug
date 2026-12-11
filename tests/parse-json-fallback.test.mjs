import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-ts.mjs';
const { parseJsonOr } = await loadTs('src/lib/parse-json.ts');
test('untrusted JSON falls back only on syntax errors without mutating caller state', () => {
  const fallback = { message: 'fallback' };
  for (const value of ['', '{', '<html>unavailable</html>']) assert.equal(parseJsonOr(value, fallback), fallback);
  assert.deepEqual(parseJsonOr('{"message":"readable"}', fallback), { message: 'readable' });
  assert.equal(parseJsonOr('null', fallback), null);
  assert.equal(parseJsonOr('false', fallback), false);
  assert.equal(fallback.message, 'fallback');
});
