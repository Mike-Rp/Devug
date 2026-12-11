import test from 'node:test';import assert from 'node:assert/strict';
import {loadTs,inlineModule} from './helpers/load-ts.mjs';
const {safeReturnPath}=await loadTs('src/lib/app-route.ts');
test('post-auth destinations cannot escape the supported local route set',()=>{for(const value of ['//evil.example','https://evil.example','/task\\evil','/home\nInjected','/unknown'])assert.equal(safeReturnPath(value),'');assert.equal(safeReturnPath('/task/ALP-1?token=hidden&section=prs'),'/task/ALP-1?section=prs')});
