import test from 'node:test';import assert from 'node:assert/strict';
import {loadTs,inlineModule} from './helpers/load-ts.mjs';
const {safeLiveUrl}=await loadTs('src/lib/flow-utils.ts');
test('live-site metadata rejects credentials and local network targets',()=>{for(const value of ['http://example.com','https://user:pass@example.com','https://127.0.0.1','https://192.168.1.1','https://10.0.0.1','javascript:alert(1)'])assert.equal(safeLiveUrl(value),null);assert.equal(safeLiveUrl('https://example.com/path'),'https://example.com/path')});
