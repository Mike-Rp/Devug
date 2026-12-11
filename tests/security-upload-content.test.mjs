import test from 'node:test';import assert from 'node:assert/strict';
import {loadTs,inlineModule} from './helpers/load-ts.mjs';
const {validateAttachmentContent}=await loadTs('supabase/functions/task-attachments-upload/validation.ts');
test('server file validation rejects renamed binary payloads and mismatched signatures',()=>{for(const content of ['MZbinary','%PDF-document','PK\x03\x04archive'])assert.throws(()=>validateAttachmentContent('notes.md','text/markdown',new TextEncoder().encode(content)),/content/);const png=new Uint8Array(24);png.set([137,80,78,71,13,10,26,10]);png.set(new TextEncoder().encode('IHDR'),12);assert.equal(validateAttachmentContent('real.png','image/png',png).kind,'image');assert.throws(()=>validateAttachmentContent('fake.jpg','image/jpeg',png),/content/)});
