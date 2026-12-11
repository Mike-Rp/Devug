import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-ts.mjs';
const { captureInviteLink, pendingInvite, forgetInvite } = await loadTs('src/lib/invite-context.ts');
const store = () => { const data = new Map(); return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }; };
test('validated URL tickets round-trip with leading zeros and leave unrelated query values intact', () => {
  for (const url of ['https://example.com/join?projectCode=000039&next=board', 'https://example.com/#/join?code=000039&next=board']) {
    const storage = { session: store(), local: store() };
    const result = captureInviteLink(url, storage);
    assert.equal(result.captured, true);
    assert.equal(pendingInvite('project', storage), '000039');
    assert.match(result.href, /next=board/);
    assert.doesNotMatch(result.href, /000039/);
    forgetInvite('project', storage);
    assert.equal(pendingInvite('project', storage), '');
  }
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  assert.doesNotThrow(() => captureInviteLink('https://example.com/join?projectCode=000039', { session: blocked, local: blocked }));
});
