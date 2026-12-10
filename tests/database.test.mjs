import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

test('database enforces ownership, anonymous restrictions, validation, and stale-write rejection', async () => {
  const db = new PGlite()
  try {
    const alice = '11111111-1111-4111-8111-111111111111'
    const bob = '22222222-2222-4222-8222-222222222222'
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key);
      insert into auth.users values ('${alice}'), ('${bob}');
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth, public to anon, authenticated;
      grant execute on function auth.uid() to anon, authenticated;
    `)
    await db.exec(await readFile(new URL('../supabase/migrations/202612100001_workspace_storage.sql', import.meta.url), 'utf8'))
    await db.exec('set role anon')
    await assert.rejects(db.query('select public.load_devug_workspace()'), /permission denied/)
    await assert.rejects(db.query('select * from public.devug_workspaces'), /permission denied/)
    await db.exec(`reset role; set role authenticated; set request.jwt.claim.sub = '${alice}'`)
    const { rows: [first] } = await db.query('select * from public.load_devug_workspace()')
    assert.equal(first.revision, 0)
    assert.deepEqual(first.document.tasks, [])
    const document = { ...first.document, projects: [{ id: 'private-project' }] }
    const save = (owner, value, revision) => db.query('select public.save_devug_workspace($1, $2::jsonb, $3) as revision', [owner, JSON.stringify(value), revision])
    assert.equal((await save(alice, document, 0)).rows[0].revision, 1)
    await assert.rejects(save(alice, first.document, 0), /changed in another tab/)
    await assert.rejects(save(alice, { ...document, tasks: 'invalid' }, 1), /Invalid workspace collection/)
    await assert.rejects(save(alice, { ...document, tasks: [{}] }, 1), /Invalid record/)
    await assert.rejects(save(alice, { ...document, schemaVersion: 2 }, 1), /Invalid workspace document/)
    await assert.rejects(db.query('update public.devug_workspaces set revision = 999'), /permission denied/)
    await db.exec(`set request.jwt.claim.sub = '${bob}'`)
    assert.equal((await db.query('select * from public.devug_workspaces')).rows.length, 0)
    const { rows: [second] } = await db.query('select * from public.load_devug_workspace()')
    assert.deepEqual(second.document.projects, [])
    await assert.rejects(save(alice, document, 1), /another account/)
    await save(bob, { ...second.document, projects: [{ id: 'bobs-project' }] }, 0)
    await db.exec(`set request.jwt.claim.sub = '${alice}'`)
    const { rows: [restored] } = await db.query('select * from public.load_devug_workspace()')
    assert.deepEqual(restored.document.projects, [{ id: 'private-project' }])
    assert.equal(restored.revision, 1)
    await db.exec("set request.jwt.claim.sub = ''")
    await assert.rejects(db.query('select * from public.load_devug_workspace()'), /Sign in/)
  } finally { await db.close() }
})
