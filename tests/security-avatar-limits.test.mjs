import test from 'node:test';import assert from 'node:assert/strict';
import {loadTs,inlineModule} from './helpers/load-ts.mjs';
const {validateAvatar}=await loadTs('src/lib/avatars.ts',{'./supabase':inlineModule('export const supabase=null;'),'../data':inlineModule("export const ME='fixture';")});
test('avatar validation keeps the two-megabyte limit and excludes active file types',()=>{assert.equal(validateAvatar({type:'image/webp',size:2097152}),'');assert.match(validateAvatar({type:'image/webp',size:2097153}),/2 MB/);for(const type of ['image/svg+xml','text/html','application/javascript'])assert.match(validateAvatar({type,size:10}),/Only PNG/)});
