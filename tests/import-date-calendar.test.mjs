import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-ts.mjs';
import { inlineModule } from './helpers/load-ts.mjs';
const parser = await loadTs('src/lib/importer/parse.ts');
const { normalizeDate } = await loadTs('src/lib/importer/normalize.ts', { './parse': inlineModule('export const keyOf = value => value;') });
test('import dates preserve leap days and reject calendar overflow instead of rolling into another month', () => {
  assert.equal(normalizeDate('02/29/2024'), '2024-02-29');
  assert.equal(normalizeDate('2026/1/2'), '2026-01-02');
  for (const date of ['02/29/2025', '04/31/2026', '2026-13-01', '2026-00-01']) assert.equal(normalizeDate(date), null);
  assert.equal(normalizeDate('  '), '');
});
