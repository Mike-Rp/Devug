import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const owner = '11111111-1111-4111-8111-111111111111'
const member = '22222222-2222-4222-8222-222222222222'
const stranger = '33333333-3333-4333-8333-333333333333'

test('the real team requires invites, pins Mike-Rp ownership, and enforces project/private record access', async () => {
  const db = new PGlite()
  const actor = async (id, role = 'authenticated') => db.exec(`reset role; set role ${role}; set request.jwt.claim.sub='${id}'; set request.headers='{"x-forwarded-for":"${id || 'anonymous-test'}"}'`)
  const rpc = async (name, args = []) => (await db.query(`select public.${name}(${args.map((_, i) => `$${i + 1}`).join(',')}) as result`, args)).rows[0].result
  const load = async () => (await db.query('select * from public.load_devug_workspace()')).rows[0]
  const change = async (collection, id, before, after) => rpc('apply_devug_changes', [JSON.stringify([{ collection, id, before, after }])])
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz default now());
      create table auth.identities(user_id uuid references auth.users(id),provider text,identity_data jsonb);
      create schema realtime;
      create table realtime.messages(extension text);
      alter table realtime.messages enable row level security;
      create function realtime.topic() returns text language sql stable as $$select current_setting('realtime.topic',true)$$;
      create publication supabase_realtime;
      create schema storage;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,owner uuid,owner_id text);
      alter table storage.objects enable row level security;
      create function storage.foldername(path text) returns text[] language sql immutable as $$select string_to_array(path,'/')$$;
      grant usage on schema storage to authenticated;
      grant select,insert,update,delete on storage.objects to authenticated;
      -- Local contract fixture for Supabase Vault. Production encryption is provided by the Vault extension.
      create schema vault;
      create table vault.secrets(id uuid primary key default gen_random_uuid(),secret text,name text,description text);
      create view vault.decrypted_secrets as select id,secret as decrypted_secret from vault.secrets;
      create function vault.create_secret(new_secret text,new_name text default null,new_description text default null) returns uuid
        language plpgsql as $$declare secret_id uuid; begin insert into vault.secrets(secret,name,description) values(new_secret,new_name,new_description) returning id into secret_id; return secret_id; end$$;
      insert into auth.users(id,raw_user_meta_data) values ('${owner}','{"name":"Mike","user_name":"Mike-Rp"}'),('${member}','{"name":"Lia"}'),('${stranger}','{"name":"Intruder","role":"Owner","user_name":"Mike-Rp","sub":"229563193"}');
      insert into auth.identities values('${owner}','github','{"sub":"229563193"}'),('${stranger}','github','{"sub":"999999999"}');
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth,public to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;`)
    for (const migration of ['202612100001_workspace_storage.sql', '202612100002_owner_and_invites.sql', '202612110001_project_invite_admission.sql', '202612110002_member_profiles.sql', '202612110003_reveal_invite_codes.sql', '202612110004_project_invite_rejoin.sql', '202612110005_project_realtime.sql', '202612110006_authored_entries.sql', '202612110007_bug_screenshots.sql', '202612110008_task_attachments.sql', '202612110009_storage_upload_probe.sql', '202612110010_task_links.sql', '202612110011_profile_avatars.sql']) {
      await db.exec(await readFile(new URL(`../supabase/migrations/${migration}`, import.meta.url), 'utf8'))
    }
    await actor(stranger)
    assert.equal((await rpc('devug_access')).state, 'invite_required')
    await assert.rejects(load(), /invitation is required/)
    await actor(owner)
    assert.equal((await rpc('devug_access')).state, 'owner')
    await actor(stranger)
    assert.equal((await rpc('devug_access')).state, 'invite_required')
    await assert.rejects(rpc('create_devug_invite', ['workspace', 'Fake', null, 1, 48]), /invitation is required/)
    await actor(owner)
    const invitation = await rpc('create_devug_invite', ['workspace', 'Lia', null, 1, 48])
    assert.match(invitation.code, /^\d{6}$/)
    assert.notEqual(invitation.invite.code, invitation.code)
    assert.equal(await rpc('reveal_devug_invite', [invitation.invite.id]), invitation.code)
    // An existing hash-only code can be recovered without replacement, including leading zeroes.
    await db.exec(`reset role; update public.devug_team_invites set reveal_secret_id=null,code_hash=encode(sha256(convert_to('000039','UTF8')),'hex'),hint='039' where id='${invitation.invite.id}'`)
    invitation.code = '000039'
    await actor(owner)
    assert.equal(await rpc('reveal_devug_invite', [invitation.invite.id]), '000039')
    assert.equal(await rpc('reveal_devug_invite', [invitation.invite.id]), '000039', 'subsequent reveals use the stored Vault secret')
    await actor('', 'anon')
    await assert.rejects(rpc('reveal_devug_invite', [invitation.invite.id]), /permission denied/)
    await assert.rejects(db.query('select * from vault.decrypted_secrets'), /permission denied/)
    assert.equal((await rpc('inspect_devug_invite', [invitation.code])).status, 'valid')
    await assert.rejects(db.query('select * from public.devug_team_invites'), /permission denied/)
    await assert.rejects(load(), /permission denied/)
    await actor(member)
    assert.equal((await rpc('redeem_devug_invite', [invitation.code, 'workspace'])).status, 'joined')
    assert.equal((await rpc('devug_access')).state, 'member')
    await assert.rejects(rpc('reveal_devug_invite', [invitation.invite.id]), /Only Mike-Rp/)
    await assert.rejects(db.query('select * from vault.decrypted_secrets'), /permission denied/)
    assert.equal((await load()).document.members.find(person => person.id === member).onboarded, false)
    await assert.rejects(rpc('update_devug_profile', ['x', 'Frontend']), /3 to 24/)
    await assert.rejects(rpc('update_devug_profile', ['LiaCodes', 'Owner']), /developer role/)
    await rpc('update_devug_profile', ['LiaCodes', 'Frontend'])
    const profile = (await load()).document.members.find(person => person.id === member)
    assert.equal(profile.name, 'LiaCodes')
    assert.equal(profile.handle, 'liacodes')
    assert.equal(profile.specialty, 'Frontend')
    assert.equal(profile.onboarded, true)
    assert.equal(profile.role, 'Member')
    assert.equal((await load()).document.members.filter(m => m.role === 'Owner').length, 1)
    await assert.rejects(rpc('create_devug_invite', ['workspace', 'Escalate', null, 1, 48]), /Only Mike-Rp/)
    await actor(stranger)
    assert.notEqual((await rpc('redeem_devug_invite', [invitation.code, 'workspace'])).status, 'joined')
    await actor(owner)
    const project = { id: 'web', name: 'Devug Web', prefix: 'DVG', members: [owner], joined: {}, progress: 0, milestone: '', repo: '', color: '#0A84FF' }
    const lockedProject = { ...project, id: 'private', name: 'Owner only', prefix: 'OWN' }
    await change('projects', 'web', null, project)
    await change('projects', 'private', null, lockedProject)
    await db.query('insert into storage.objects(bucket_id,name) values($1,$2)', ['devug-bug-screenshots', `private/${owner}/owner.png`])
    assert.equal((await db.query("select count(*)::int as n from public.devug_project_events")).rows[0].n, 2, 'owner can select event rows for all projects')
    const task = { id: 'DVG-1', project: 'web', title: 'First task', reporter: owner, status: 'To Do', type: 'Feature', priority: 'Medium', due: '', description: '', comments: [], activity: [], commits: [] }
    await change('tasks', task.id, null, task)
    assert.equal((await rpc('resolve_devug_task', [task.id])).status, 'accessible')
    assert.equal((await rpc('resolve_devug_task', ['MISSING'])).status, 'not_found')
    await db.query('insert into storage.objects(bucket_id,name,metadata,owner_id) values($1,$2,$3,$4)', ['avatars', owner + '/avatar.webp', JSON.stringify({size:5000,mimetype:'image/webp'}),owner])
    assert.ok((await load()).document.members.find(person => person.id === owner).avatarVersion)
    await actor(member)
    assert.equal((await db.query("select count(*)::int as n from storage.objects where bucket_id='avatars'")).rows[0].n, 0, 'profiles without a shared project cannot read the photo')
    await assert.rejects(db.query('insert into storage.objects(bucket_id,name,metadata,owner_id) values($1,$2,$3,$4)', ['avatars', owner + '/avatar.webp', JSON.stringify({size:5000,mimetype:'image/webp'}),member]), /row-level security/)
    await assert.rejects(db.query('insert into storage.objects(bucket_id,name,metadata,owner_id) values($1,$2,$3,$4)', ['avatars', member + '/avatar.webp', JSON.stringify({size:2097153,mimetype:'image/webp'}),member]), /up to 2 MB/)
    await assert.rejects(db.query('insert into storage.objects(bucket_id,name,metadata,owner_id) values($1,$2,$3,$4)', ['avatars', member + '/avatar.webp', JSON.stringify({size:5000,mimetype:'image/png'}),member]), /WebP/)
    await rpc('update_devug_preferences', [false, true])
    assert.deepEqual((await load()).document.members.find(person => person.id === member).notificationPreferences, {mentions:false,activity:true})
    await actor(owner)
    const privatePrompt = { id: 'secret', author: owner, title: 'Private', visibility: 'Private', versions: [], tags: [] }
    await change('prompts', 'secret', null, privatePrompt)
    await actor(member)
    assert.equal((await rpc('resolve_devug_task', [task.id])).status, 'forbidden')
    await actor('', 'anon')
    await assert.rejects(rpc('resolve_devug_task', [task.id]), /permission denied/)
    await actor(member)
    assert.deepEqual((await load()).document.projects, [])
    assert.deepEqual((await db.query('select * from public.devug_project_events')).rows, [], 'uninvited project members receive no event metadata')
    assert.equal(await rpc('devug_can_realtime_project', ['web']), false)
    assert.deepEqual((await db.query('select * from storage.objects')).rows, [], 'nonmembers cannot view screenshots')
    await assert.rejects(db.query('insert into storage.objects(bucket_id,name) values($1,$2)', ['devug-bug-screenshots', `web/${member}/blocked.png`]), /row-level security/)
    await assert.rejects(change('tasks', task.id, task, { ...task, title: 'Forbidden' }), /access denied/)
    await actor(owner)
    const projectInvite = await rpc('create_devug_invite', ['project', 'Web access', 'web', 5, 48])
    await actor('', 'anon')
    assert.equal((await rpc('inspect_devug_project_invite', [projectInvite.code])).status, 'valid')
    assert.equal((await rpc('inspect_devug_join_invite', [projectInvite.code])).kind, 'project')
    await actor(stranger)
    assert.equal((await rpc('devug_access')).state, 'invite_required')
    await assert.rejects(rpc('update_devug_profile', ['Intruder', 'Backend']), /invitation is required/)
    assert.notEqual((await rpc('redeem_devug_invite', ['not-a-code', 'project'])).status, 'joined')
    assert.equal((await rpc('devug_access')).state, 'invite_required', 'invalid project codes never admit a new person')
    assert.equal((await rpc('redeem_devug_invite', [projectInvite.code, 'project'])).status, 'joined')
    assert.equal((await rpc('devug_access')).state, 'member')
    await assert.rejects(rpc('update_devug_profile', ['LIACODES', 'Backend']), /already taken/)
    await rpc('update_devug_profile', ['GameCoder', 'Game development'])
    const newcomerView = (await load()).document
    assert.deepEqual((await db.query('select project_id from public.devug_project_events')).rows.map(row => row.project_id), ['web'])
    assert.equal(await rpc('devug_can_realtime_project', ['web']), true)
    assert.equal(await rpc('devug_can_realtime_project', ['private']), false)
    await assert.rejects(db.query("update public.devug_project_events set revision=0"), /permission denied/)
    await assert.rejects(db.query('select * from public.devug_workspaces'), /permission denied/)
    assert.deepEqual(newcomerView.projects.map(project => project.id), ['web'], 'a project ticket grants access only to its project')
    assert.equal(newcomerView.members.find(person => person.id === stranger).role, 'Member')
    assert.deepEqual(newcomerView.prompts, [])
    await actor(member)
    assert.equal((await rpc('redeem_devug_invite', [projectInvite.code, 'project'])).status, 'joined')
    const visible = (await load()).document
    await db.query('insert into storage.objects(bucket_id,name) values($1,$2)', ['devug-bug-screenshots', `web/${member}/bug.png`])
    assert.equal((await db.query("select * from storage.objects where bucket_id='devug-bug-screenshots'")).rows.length, 1, 'project members can read only their project screenshots')
    await assert.rejects(db.query('insert into storage.objects(bucket_id,name) values($1,$2)', ['devug-bug-screenshots', `web/${owner}/spoof.png`]), /row-level security/)
    const unassignedBug = { ...task, id: 'DVG-BUG', type: 'Bug', reporter: member, due: '', screenshots: [{ id: 'shot', name: 'bug.png', path: `web/${member}/bug.png` }] }
    await change('tasks', unassignedBug.id, null, unassignedBug)
    const savedBug = (await load()).document.tasks.find(t => t.id === unassignedBug.id)
    assert.equal(savedBug.assignee, undefined)
    assert.equal(savedBug.due, '')
    assert.equal(savedBug.screenshots.length, 1)
    const attachmentPath = n => `web/DVG-1/44444444-4444-4444-8444-${String(n).padStart(12, '0')}.png`
    const upload = (n, metadata = { size: 100, mimetype: 'image/png' }, path = attachmentPath(n)) => db.query(
      'insert into storage.objects(bucket_id,name,metadata) values($1,$2,$3)', ['task-attachments', path, JSON.stringify(metadata)])
    const beforeAttachmentRevision = (await db.query("select revision from public.devug_project_events where project_id='web'")).rows[0].revision
    await db.exec('begin')
    await upload(1, { mimetype: 'image/png', contentLength: 100 })
    assert.equal((await db.query('select * from public.task_attachments')).rows.length, 0, 'Storage permission probes have no final file metadata and create no attachment')
    await db.exec('rollback; reset role; set request.jwt.claim.sub=\'\'')
    await db.query('insert into storage.objects(bucket_id,name,metadata,owner_id) values($1,$2,$3,$4)', ['task-attachments', attachmentPath(1), JSON.stringify({ size: 100, mimetype: 'image/png' }), member])
    await actor(member)
    assert.equal((await db.query('select * from public.task_attachments')).rows[0].uploaded_by, member)
    assert.equal((await db.query('select * from public.task_attachments')).rows[0].task_id, 'DVG-1', 'Feature tasks support attachments')
    assert.ok((await db.query("select revision from public.devug_project_events where project_id='web'")).rows[0].revision > beforeAttachmentRevision, 'metadata changes invalidate the project live')
    await assert.rejects(upload(9, { size: 5242881, mimetype: 'image/png' }), /File too large/)
    await assert.rejects(upload(9, { size: 1, mimetype: 'image/svg+xml' }), /Only PNG, JPG or WebP/)
    await assert.rejects(upload(9, { size: 1, mimetype: 'image/jpeg' }), /Only PNG, JPG or WebP/, 'extension must match the MIME type')
    await assert.rejects(upload(9, undefined, attachmentPath(9).replace('DVG-1', 'MISSING')), /Task does not exist/)
    await assert.rejects(upload(9, undefined, attachmentPath(9).replace('web/', 'private/')), /row-level security/)
    await assert.rejects(db.query('insert into public.task_attachments(id,task_id,project_id,path,uploaded_by,size) values(gen_random_uuid(),$1,$2,$3,$4,1)', ['DVG-1', 'web', 'fake', member]), /permission denied/, 'clients cannot forge metadata')
    await upload(2); await upload(3)
    await assert.rejects(upload(4), /Max 3 images/)
    await actor(owner)
    assert.equal((await db.query('select * from public.task_attachments')).rows.length, 3, 'another project member sees attachments')
    await db.query('delete from storage.objects where bucket_id=$1 and name=$2', ['task-attachments', attachmentPath(1)])
    assert.equal((await db.query('select * from public.task_attachments')).rows.length, 2, 'members can delete another member\'s image and metadata is removed atomically')
    await actor(member)
    await upload(4)
    assert.deepEqual(visible.projects.map(p => p.id), ['web'])
    assert.equal(visible.tasks.length, 1)
    assert.deepEqual(visible.prompts, [])
    await assert.rejects(change('projects', 'web', visible.projects[0], { ...visible.projects[0], members: [member] }), /Only Mike-Rp/)
    assert.equal((await db.query("select count(*)::int as n from storage.objects where bucket_id='avatars'")).rows[0].n, 1, 'shared project members can view the owner photo')
    await change('tasks', task.id, task, { ...task, status: 'In Progress' })
    const authoredTask = { ...task, id: 'DVG-LIVE', reporter: member, activity: [{ id: 'created', who: member, text: 'created task', when: 'just now' }] }
    await change('tasks', authoredTask.id, null, authoredTask)
    await actor(owner)
    await change('tasks', authoredTask.id, authoredTask, { ...authoredTask, status: 'In Progress', activity: [...authoredTask.activity, { id: 'moved', who: owner, text: 'changed status', when: 'just now' }] })
    await actor(member)
    assert.equal((await load()).document.tasks.find(t => t.id === authoredTask.id).status, 'In Progress', 'an edit with existing activity reaches another account')
    await assert.rejects(change('tasks', task.id, task, { ...task, title: 'Stale edit' }), /changed in another session/)
    await assert.rejects(change('tasks', task.id, { ...task, status: 'In Progress' }, { ...task, status: 'Done', comments: [{ id: 'spoof', author: owner, text: 'Fake' }] }), /impersonate/)
    const memberPrivate = { ...privatePrompt, id: 'member-secret', author: member }
    await change('prompts', memberPrivate.id, null, memberPrivate)
    const sharedPrompt = { ...privatePrompt, id: 'shared', author: member, visibility: 'Project', project: 'web' }
    await change('prompts', sharedPrompt.id, null, sharedPrompt)
    assert.equal((await rpc('vote_devug_prompt', ['shared', true])).upvotes, 1)
    assert.equal((await rpc('vote_devug_prompt', ['shared', true])).upvotes, 1, 'repeated votes are idempotent')
    await assert.rejects(rpc('vote_devug_prompt', ['secret', true]), /access denied/)
    await assert.rejects(rpc('save_devug_workspace', [member, '{}', 0]), /permission denied/)
    await actor(owner)
    assert.ok((await load()).document.notifications.some(n => n.who === stranger && n.text === 'joined Devug Web' && n.unread), 'a committed join creates an owner notification')
    const beforeEvent = (await db.query("select revision from public.devug_project_events where project_id='web'")).rows[0].revision
    assert.deepEqual((await load()).document.prompts.map(p => p.id).sort(), ['secret', 'shared'])
    // A stale document revision may still save an unchanged individual record.
    await change('tasks', task.id, { ...task, status: 'In Progress' }, { ...task, status: 'Review' })
    assert.ok((await db.query("select revision from public.devug_project_events where project_id='web'")).rows[0].revision > beforeEvent, 'task mutations invalidate the project channel')
    await change('prompts', privatePrompt.id, privatePrompt, { ...privatePrompt, title: 'Independent edit' })
    assert.equal((await load()).document.tasks.find(t => t.id === task.id).status, 'Review')
    // Reproduce Settings -> Remove from project, followed by the same shared ticket.
    const beforeRemoval = (await load()).document.projects.find(p => p.id === 'web')
    await change('projects', 'web', beforeRemoval, { ...beforeRemoval, members: beforeRemoval.members.filter(id => id !== member) })
    await actor(member)
    assert.deepEqual((await load()).document.projects, [], 'signing in alone does not undo removal')
    assert.deepEqual((await db.query('select * from public.task_attachments')).rows, [], 'removed members cannot read attachment metadata')
    await assert.rejects(upload(5), /row-level security/, 'removed members cannot upload')
    assert.equal((await db.query('delete from storage.objects where bucket_id=$1 returning id', ['task-attachments'])).rows.length, 0, 'removed members cannot delete')
    await assert.rejects(change('tasks', 'DVG-REMOVED', null, { ...task, id: 'DVG-REMOVED', reporter: member }), /access denied/, 'a removed member cannot create a task from a stale board')
    await assert.rejects(change('tasks', task.id, { ...task, status: 'Review' }, { ...task, status: 'Done' }), /access denied/, 'a removed member cannot edit an existing task')
    assert.equal((await rpc('redeem_devug_invite', [projectInvite.code, 'project'])).status, 'joined')
    assert.deepEqual((await load()).document.projects.map(p => p.id), ['web'])
    assert.equal((await rpc('redeem_devug_invite', [projectInvite.code, 'project'])).status, 'already_member')
    await actor(owner)
    assert.equal((await load()).document.codes.find(c => c.id === projectInvite.invite.id).used, 2, 'only distinct successful redeemers consume uses; rejoining and duplicate callbacks do not')
    const rejoined = (await load()).document.projects.find(p => p.id === 'web')
    await change('projects', 'web', rejoined, { ...rejoined, members: rejoined.members.filter(id => id !== member) })
    await rpc('revoke_devug_invite', [projectInvite.invite.id])
    await actor(member)
    assert.equal((await rpc('redeem_devug_invite', [projectInvite.code, 'project'])).status, 'invalid', 'revoked codes cannot restore a removed member')
    assert.deepEqual((await load()).document.projects, [])
    await actor(owner)
    const singleUse = await rpc('create_devug_invite', ['project', 'Replacement access', 'web', 1, 48])
    await actor(member)
    assert.equal((await rpc('redeem_devug_invite', [singleUse.code, 'project'])).status, 'joined')
    await actor(owner)
    const lastJoined = (await load()).document.projects.find(p => p.id === 'web')
    await change('projects', 'web', lastJoined, { ...lastJoined, members: lastJoined.members.filter(id => id !== member) })
    await actor(member)
    assert.equal((await rpc('redeem_devug_invite', [singleUse.code, 'project'])).status, 'invalid', 'exhausted codes cannot restore a removed member')
    assert.deepEqual((await load()).document.projects, [])
    await actor(owner)
    await assert.rejects(rpc('remove_devug_member', [owner]), /sole owner/)
    const revoked = await rpc('create_devug_invite', ['workspace', 'Revoked', null, 1, 48])
    await rpc('revoke_devug_invite', [revoked.invite.id])
    await assert.rejects(rpc('reveal_devug_invite', [revoked.invite.id]), /no longer active/)
    await actor('', 'anon')
    assert.equal((await rpc('inspect_devug_invite', [revoked.code])).status, 'invalid')
    await actor(owner)
    const expired = await rpc('create_devug_invite', ['workspace', 'Expired', null, 1, 48])
    await db.exec(`reset role; update public.devug_team_invites set expires_at=now()-interval '1 second' where id='${expired.invite.id}'`)
    await actor('', 'anon')
    assert.equal((await rpc('inspect_devug_invite', [expired.code])).status, 'expired')
    await actor(owner)
    const activeCodes = []
    for (let index = 0; index < 10; index++) activeCodes.push(await rpc('create_devug_invite', ['workspace', `Member ${index}`, null, 1, 48]))
    await assert.rejects(rpc('create_devug_invite', ['workspace', 'Eleventh', null, 1, 48]), /10 active/)
    await rpc('revoke_devug_invite', [activeCodes[0].invite.id])
    assert.match((await rpc('create_devug_invite', ['workspace', 'Replacement', null, 1, 48])).code, /^\d{6}$/)
    await rpc('remove_devug_member', [member])
    await actor(member)
    await assert.rejects(load(), /invitation is required/)
    await actor('', 'anon')
    await db.exec("set request.headers='{" + '"x-forwarded-for":"rate-limit-test"' + "}'")
    for (let attempt = 0; attempt < 4; attempt++) {
      const result = await rpc('inspect_devug_invite', ['not-a-code'])
      assert.equal(result.status, attempt === 3 ? 'locked' : 'invalid')
    }
    assert.equal((await rpc('inspect_devug_invite', [expired.code])).status, 'locked')
    // The final migration retires workspace-only admission without removing existing users.
    await db.exec('reset role')
    await db.exec(await readFile(new URL('../supabase/migrations/202612110012_project_only_invites.sql', import.meta.url), 'utf8'))
    await actor(owner)
    await assert.rejects(rpc('create_devug_invite', ['workspace', 'Retired', null, 1, 48]), /one project/)
    await assert.rejects(rpc('redeem_devug_invite', [expired.code, 'workspace']), /one project/)
    const finalInvite = await rpc('create_devug_invite', ['project', 'Project only', 'web', 5, 48])
    await actor(member)
    assert.equal((await rpc('redeem_devug_invite', [finalInvite.code])).status, 'joined', 'the default redemption is project-only and still admits a real member')
    assert.ok((await load()).document.projects.some(project => project.id === 'web'))
    await actor('', 'anon')
    await assert.rejects(rpc('inspect_devug_invite', [expired.code]), /permission denied/)
    await assert.rejects(rpc('inspect_devug_join_invite', [finalInvite.code]), /permission denied/)
    assert.equal((await rpc('inspect_devug_project_invite', [finalInvite.code])).status, 'valid')
    await db.exec('reset role')
    await db.exec(await readFile(new URL('../supabase/migrations/202612110013_notification_order.sql', import.meta.url), 'utf8'))
    await actor(owner)
    const notice = (id,recipient) => ({id,recipient,who:'system',lead:id,text:'test',unread:true,kind:'invite',when:'just now',group:'Today',target:{type:'route',route:'settings'}})
    await change('notifications','order-A',null,notice('order-A',owner))
    const firstNotice = (await load()).document.notifications.find(n=>n.id==='order-A')
    assert.ok(firstNotice.created_at,'new notifications receive a server timestamp')
    await change('notifications','order-B',null,notice('order-B',owner))
    await change('notifications','member-only',null,notice('member-only',member))
    let notices = (await load()).document.notifications
    assert.deepEqual(notices.slice(0,2).map(n=>n.id),['order-B','order-A'])
    const secondNotice = notices.find(n=>n.id==='order-B')
    await change('notifications','order-B',secondNotice,{...secondNotice,unread:false})
    notices = (await load()).document.notifications
    assert.deepEqual(notices.slice(0,2).map(n=>[n.id,n.unread]),[['order-B',false],['order-A',true]])
    assert.equal(notices[0].created_at,secondNotice.created_at,'reading does not change creation time or order')
    await actor(member)
    const memberNotice = (await load()).document.notifications.find(n=>n.id==='member-only')
    assert.equal(memberNotice.unread,true,'owner reads do not affect member notifications')
    await assert.rejects(change('notifications','order-A',firstNotice,{...firstNotice,unread:false}),/access denied/)
    await change('notifications','member-only',memberNotice,{...memberNotice,unread:false})
    await actor(owner)
    assert.equal((await load()).document.notifications.find(n=>n.id==='order-A').unread,true)
    const liveProject = {...project,id:'notification-joins',name:'Notification joins',prefix:'NTF'}
    await change('projects',liveProject.id,null,liveProject)
    const liveInvite = await rpc('create_devug_invite',['project','Notification test',liveProject.id,5,48])
    await actor(member)
    assert.equal((await rpc('redeem_devug_invite',[liveInvite.code])).status,'joined')
    await actor(stranger)
    assert.equal((await rpc('redeem_devug_invite',[liveInvite.code])).status,'joined')
    await actor(owner)
    const joins = (await load()).document.notifications.filter(n=>n.project===liveProject.id)
    assert.deepEqual(joins.map(n=>[n.who,n.unread]),[[stranger,true],[member,true]],'B joins after A and is first; both unread')
    await change('notifications',joins[0].id,joins[0],{...joins[0],unread:false})
    const readJoins = (await load()).document.notifications.filter(n=>n.project===liveProject.id)
    assert.deepEqual(readJoins.map(n=>[n.who,n.unread]),[[stranger,false],[member,true]])
    assert.equal(readJoins.filter(n=>n.unread).length,1,'two unread joins become one after reading B')
  } finally { await db.close() }
})
