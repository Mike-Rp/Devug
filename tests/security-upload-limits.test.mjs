import test from 'node:test';import assert from 'node:assert/strict';
import {loadTs,inlineModule} from './helpers/load-ts.mjs';
const {validateScreenshots}=await loadTs('src/lib/bug-screenshots.ts',{'./supabase':inlineModule('export const supabase=null;'),'./parse-json':new URL('../src/lib/parse-json.ts',import.meta.url).href});
test('attachment limits are inclusive and reject mismatched file metadata',()=>{assert.doesNotThrow(()=>validateScreenshots([{name:'a.webp',type:'image/webp',size:5242880}],4));assert.throws(()=>validateScreenshots([{name:'a.webp',type:'image/webp',size:5242881}]),/5 MB/);assert.throws(()=>validateScreenshots([{name:'a.jpg',type:'image/png',size:1}]),/Only PNG/);assert.throws(()=>validateScreenshots([{name:'a.md',type:'text/markdown',size:1048577}]),/1 MB/)});
