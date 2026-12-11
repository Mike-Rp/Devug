import test from 'node:test';import assert from 'node:assert/strict';
import {securityDatabase,member,stranger} from './helpers/security-db.mjs';
test('a member can read only their project while an uninvited user cannot load workspace data',async()=>{
 const f=await securityDatabase();try{await f.actor(member);const doc=await f.load();assert.deepEqual(doc.projects.map(p=>p.id),['alpha']);assert.deepEqual(doc.tasks.map(t=>t.project),['alpha']);await f.actor(stranger);await assert.rejects(f.load(),/invitation/)}finally{await f.db.close()}
});
