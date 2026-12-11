import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {securityDatabase,member} from './helpers/security-db.mjs';
test('invites persist a hash and a masked hint rather than leaking the code to a member',async()=>{
 const f=await securityDatabase();try{const invite=await f.rpc('create_devug_invite',['project','Member','alpha',5,48]);await f.db.exec('reset role');const row=(await f.db.query('select code_hash,hint from public.devug_team_invites where id=$1',[invite.invite.id])).rows[0];assert.equal(row.code_hash,createHash('sha256').update(invite.code).digest('hex'));assert.notEqual(row.code_hash,invite.code);assert.equal(row.hint,invite.code.slice(-3));await f.actor(member);await assert.rejects(f.db.query('select * from public.devug_team_invites'),/permission denied/);await assert.rejects(f.rpc('reveal_devug_invite',[invite.invite.id]),/Only Mike-Rp/)}finally{await f.db.close()}
});
