import test from 'node:test';import assert from 'node:assert/strict';
import {securityDatabase,owner,member} from './helpers/security-db.mjs';
test('removing a project member immediately revokes existing attachment reads and deletes',async()=>{
 const f=await securityDatabase();try{
  await f.db.exec('reset role');const id='aaaaaaaa-0000-4000-8000-000000000001';
  const path=await f.rpc('reserve_devug_attachment',[owner,id,'alpha','ALP-1','proof.jpg','image',120,'image/jpeg']);
  await f.db.query("insert into storage.objects(bucket_id,name,owner,owner_id,metadata) values('task-attachments',$1,$2::uuid,$2::text,$3)",[path,owner,JSON.stringify({size:120,mimetype:'image/jpeg'})]);
  await f.actor(member);assert.equal((await f.db.query('select * from public.task_attachments')).rows.length,1);
  await f.actor(owner);const p=(await f.load()).projects.find(p=>p.id==='alpha');await f.rpc('apply_devug_changes',[JSON.stringify([{collection:'projects',id:p.id,before:p,after:{...p,members:[owner]}}])]);
  await f.actor(member);assert.equal((await f.db.query('select * from public.task_attachments')).rows.length,0);assert.equal((await f.db.query('delete from storage.objects returning id')).rows.length,0);
  await f.actor(owner);assert.equal((await f.db.query('select * from public.task_attachments')).rows.length,1);
 }finally{await f.db.close()}
});
