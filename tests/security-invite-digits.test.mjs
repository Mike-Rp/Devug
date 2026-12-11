import test from 'node:test';import assert from 'node:assert/strict';
import {loadTs,inlineModule} from './helpers/load-ts.mjs';
const {rememberInvite,pendingInvite}=await loadTs('src/lib/invite-context.ts');
test('invitation tickets accept exactly six ASCII digits including leading zeros',()=>{const map=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};for(const code of ['12345','1234567','１２３４５６','12a456',' 123456']){const storage={session:map(),local:map()};rememberInvite('project',code,storage,1);assert.equal(pendingInvite('project',storage,2),'')}const storage={session:map(),local:map()};rememberInvite('project','000039',storage,1);assert.equal(pendingInvite('project',storage,2),'000039')});
