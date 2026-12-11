import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { canonicalMetadata } from './canonical-meta.mjs';
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
assert.match(html, /<html lang="en">/);
assert.equal((html.match(/<title>/g) ?? []).length, 1);
for (const name of ['description', 'theme-color', 'twitter:card', 'twitter:title', 'twitter:description'])
  assert.equal((html.match(new RegExp(`name="${name}"`, 'g')) ?? []).length, 1, name);
for (const name of ['og:type', 'og:title', 'og:description', 'og:site_name'])
  assert.equal((html.match(new RegExp(`property="${name}"`, 'g')) ?? []).length, 1, name);
assert.deepEqual(canonicalMetadata(undefined), []);
for (const invalid of ['javascript:alert(1)', 'https://user:secret@example.com', 'not a URL'])
  assert.deepEqual(canonicalMetadata(invalid), []);
const tags = canonicalMetadata('https://example.com/path?query=1');
assert.equal(tags[0].attrs.href, 'https://example.com/');
assert.equal(tags[1].attrs.content, tags[0].attrs.href);
console.log('Page metadata and canonical-origin checks: OK');
