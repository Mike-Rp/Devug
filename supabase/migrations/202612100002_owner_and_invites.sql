-- Devug Team: Mike-Rp is the sole owner. All other users require an invitation.
-- Existing personal documents are preserved; only the verified owner's document is shared.
begin;
create schema if not exists devug_private;
revoke all on schema devug_private from public, anon, authenticated;

create table public.devug_team_settings (
  singleton boolean primary key default true check (singleton),
  owner_github_id text not null default '229563193' check (owner_github_id = '229563193'),
  owner_user_id uuid unique references auth.users(id)
);
insert into public.devug_team_settings(singleton) values (true);
create table public.devug_team_members (
  user_id uuid primary key references auth.users(id),
  name text not null,
  handle text not null,
  color text not null default '#0A84FF',
  joined_at timestamptz not null default now(),
  active boolean not null default true
);
create table public.devug_team_invites (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('workspace','project')),
  project_id text,
  name text not null,
  code_hash text unique not null,
  hint text not null,
  max_uses integer not null check (max_uses between 1 and 10),
  uses integer not null default 0 check (uses >= 0 and uses <= max_uses),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'workspace' and project_id is null and max_uses = 1) or (kind = 'project' and project_id is not null))
);
create table public.devug_invite_redemptions (
  invite_id uuid references public.devug_team_invites(id), user_id uuid references auth.users(id),
  redeemed_at timestamptz not null default now(), primary key(invite_id,user_id)
);
create table public.devug_invite_attempts (
  fingerprint text primary key, failures integer not null default 0,
  window_started timestamptz not null default now(), blocked_until timestamptz
);
create table public.devug_prompt_votes (
  prompt_id text not null, user_id uuid references auth.users(id), primary key(prompt_id,user_id)
);

alter table public.devug_team_settings enable row level security;
alter table public.devug_team_members enable row level security;
alter table public.devug_team_invites enable row level security;
alter table public.devug_invite_redemptions enable row level security;
alter table public.devug_invite_attempts enable row level security;
alter table public.devug_prompt_votes enable row level security;
revoke all on public.devug_team_settings, public.devug_team_members, public.devug_team_invites,
  public.devug_invite_redemptions, public.devug_invite_attempts, public.devug_prompt_votes,
  public.devug_workspaces from public, anon, authenticated;
-- Old whole-document writes are no longer available to any application user.
revoke all on function public.save_devug_workspace(uuid,jsonb,bigint) from public, anon, authenticated;

create function devug_private.owner_id() returns uuid language sql stable security definer set search_path = ''
as $$ select owner_user_id from public.devug_team_settings where singleton $$;
create function devug_private.require_member(actor uuid) returns void language plpgsql security definer set search_path = ''
as $$ begin
  if actor is null or not exists(select 1 from public.devug_team_members where user_id=actor and active) then
    raise exception 'A valid workspace invitation is required.' using errcode='42501';
  end if;
end $$;
create function devug_private.require_owner(actor uuid) returns void language plpgsql security definer set search_path = ''
as $$ begin
  perform devug_private.require_member(actor);
  if actor is distinct from devug_private.owner_id() then raise exception 'Only Mike-Rp can manage this workspace.' using errcode='42501'; end if;
end $$;
create function devug_private.profile(actor uuid) returns void language plpgsql security definer set search_path = ''
as $$ declare meta jsonb; display_name text; username text; begin
  select raw_user_meta_data into meta from auth.users where id=actor;
  display_name := left(coalesce(nullif(meta->>'name',''),nullif(meta->>'full_name',''),nullif(meta->>'user_name',''),'Team member'),80);
  username := left(coalesce(nullif(meta->>'user_name',''),nullif(meta->>'preferred_username',''),regexp_replace(lower(display_name),'[^a-z0-9-]','','g')),40);
  insert into public.devug_team_members(user_id,name,handle) values(actor,display_name,username)
    on conflict(user_id) do update set active=true;
end $$;

create function public.devug_access() returns jsonb language plpgsql security definer set search_path = ''
as $$ declare actor uuid := auth.uid(); owner_uuid uuid; github_id text; begin
  if actor is null then return jsonb_build_object('state','invite_required'); end if;
  select owner_user_id,owner_github_id into owner_uuid,github_id from public.devug_team_settings where singleton for update;
  -- auth.identities is maintained by Supabase Auth. Editable user_metadata never grants ownership.
  if owner_uuid is null and exists(select 1 from auth.identities i where i.user_id=actor and i.provider='github'
    and coalesce(i.identity_data->>'sub',i.identity_data->>'provider_id')=github_id) then
    update public.devug_team_settings set owner_user_id=actor where singleton;
    owner_uuid := actor;
    perform devug_private.profile(actor);
    insert into public.devug_workspaces(owner_id) values(actor) on conflict(owner_id) do nothing;
  end if;
  if exists(select 1 from public.devug_team_members where user_id=actor and active) then
    return jsonb_build_object('state',case when actor=owner_uuid then 'owner' else 'member' end,'owner_id',owner_uuid);
  end if;
  return jsonb_build_object('state','invite_required','owner_id',owner_uuid);
end $$;

create function devug_private.can_project(actor uuid, project_id text, doc jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select actor=devug_private.owner_id() or exists(select 1 from jsonb_array_elements(doc->'projects') p
    where p->>'id'=project_id and p->'members' @> jsonb_build_array(actor::text))
$$;
create function devug_private.can_read(actor uuid, collection text, item jsonb, doc jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select case collection
    when 'projects' then devug_private.can_project(actor,item->>'id',doc)
    when 'tasks' then devug_private.can_project(actor,item->>'project',doc)
    when 'prompts' then item->>'author'=actor::text or (item->>'visibility'='Project' and devug_private.can_project(actor,item->>'project',doc))
    when 'checkins' then item->>'member'=actor::text or actor=devug_private.owner_id() or exists(
      select 1 from jsonb_array_elements(doc->'projects') p where p->'members' @> jsonb_build_array(actor::text,item->>'member'))
    when 'notifications' then item->>'recipient'=actor::text or (actor=devug_private.owner_id() and not item ? 'recipient')
    else false end
$$;
create function devug_private.invite_metadata(i public.devug_team_invites) returns jsonb
language sql stable set search_path = '' as $$ select jsonb_build_object(
  'id',i.id,'name',i.name,'code','•••'||i.hint,'role','Member',
  'status',case when i.revoked_at is not null then 'Revoked' when i.uses>=i.max_uses then 'Used' when i.expires_at<=now() then 'Expired' else 'Pending' end,
  'expires',to_char(i.expires_at at time zone 'UTC','Mon FMDD, HH24:MI')||' UTC',
  'project',i.project_id,'used',i.uses,'max',i.max_uses,
  'expiresIn',greatest(0,ceil(extract(epoch from (i.expires_at-now()))/3600)),'revoked',i.revoked_at is not null
) $$;
create function devug_private.view_document(actor uuid, doc jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb := '{"schemaVersion":1}'::jsonb; collection text; entries jsonb;
begin
  foreach collection in array array['projects','tasks','prompts','checkins','notifications'] loop
    select coalesce(jsonb_agg(case when collection='prompts' then
      (item-'upvoted'-'upvotes') || jsonb_build_object('upvotes',(select count(*) from public.devug_prompt_votes v where v.prompt_id=item->>'id'),
        'upvoted',exists(select 1 from public.devug_prompt_votes v where v.prompt_id=item->>'id' and v.user_id=actor)) else item end),'[]'::jsonb)
      into entries from jsonb_array_elements(doc->collection) item where devug_private.can_read(actor,collection,item,doc);
    result := result || jsonb_build_object(collection,entries);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.name,'first',split_part(m.name,' ',1),'handle',m.handle,
    'role',case when m.user_id=devug_private.owner_id() then 'Owner' else 'Member' end,'joined',to_char(m.joined_at,'Mon FMDD'),
    'color',m.color,'online',m.user_id=actor) order by (m.user_id=devug_private.owner_id()) desc,m.joined_at),'[]'::jsonb)
    into entries from public.devug_team_members m where m.active;
  result := result || jsonb_build_object('members',entries);
  select coalesce(jsonb_agg(devug_private.invite_metadata(i) order by i.created_at desc),'[]'::jsonb) into entries
    from public.devug_team_invites i where i.kind='workspace' and actor=devug_private.owner_id();
  result := result || jsonb_build_object('invites',entries);
  select coalesce(jsonb_agg(devug_private.invite_metadata(i) order by i.created_at desc),'[]'::jsonb) into entries
    from public.devug_team_invites i where i.kind='project' and actor=devug_private.owner_id();
  return result || jsonb_build_object('codes',entries);
end $$;
create or replace function public.load_devug_workspace() returns table(document jsonb,revision bigint)
language plpgsql security definer set search_path = '' as $$ declare actor uuid := auth.uid(); begin
  perform devug_private.require_member(actor);
  return query select devug_private.view_document(actor,w.document),w.revision from public.devug_workspaces w where w.owner_id=devug_private.owner_id();
end $$;

create function public.create_devug_invite(p_kind text,p_name text default '',p_project text default null,p_max_uses integer default 1,p_hours integer default 48)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare code text; i public.devug_team_invites; doc jsonb; begin
  perform devug_private.require_owner(auth.uid());
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
  if p_kind not in ('workspace','project') or p_hours not in (24,48,168) or p_max_uses not in (1,5,10) then raise exception 'Invalid invite options.'; end if;
  if p_kind='workspace' and (p_max_uses<>1 or length(trim(p_name)) not between 1 and 80) then raise exception 'Workspace invites need a name and are single use.'; end if;
  if p_kind='project' and not exists(select 1 from jsonb_array_elements(doc->'projects') p where p->>'id'=p_project) then raise exception 'Project not found.'; end if;
  if (select count(*) from public.devug_team_invites where kind='workspace' and revoked_at is null and expires_at>now() and uses<max_uses)>=10 and p_kind='workspace' then
    raise exception 'You have reached 10 active workspace invites. Revoke one first.';
  end if;
  loop
    code := lpad((((('x'||left(replace(gen_random_uuid()::text,'-',''),8))::bit(32)::bigint)%1000000))::text,6,'0');
    exit when not exists(select 1 from public.devug_team_invites where code_hash=encode(sha256(convert_to(code,'UTF8')),'hex'));
  end loop;
  insert into public.devug_team_invites(kind,project_id,name,code_hash,hint,max_uses,expires_at)
    values(p_kind,case when p_kind='project' then p_project end,coalesce(nullif(trim(p_name),''),'Project invitation'),
      encode(sha256(convert_to(code,'UTF8')),'hex'),right(code,3),p_max_uses,now()+make_interval(hours=>p_hours)) returning * into i;
  return jsonb_build_object('code',code,'invite',devug_private.invite_metadata(i));
end $$;

-- Server-side attempt budgets: per authenticated user or gateway-supplied IP, plus a global ceiling.
-- The global budget also limits guessing if a caller rotates sessions or request headers.
create function devug_private.inspect_invite(p_code text,p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare headers jsonb := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  source text; key text; limits public.devug_invite_attempts; global_limits public.devug_invite_attempts;
  i public.devug_team_invites; state text;
begin
  source := coalesce(auth.uid()::text,nullif(headers->>'cf-connecting-ip',''),nullif(split_part(headers->>'x-forwarded-for',',',1),''),'unknown');
  key := encode(sha256(convert_to(source,'UTF8')),'hex');
  insert into public.devug_invite_attempts(fingerprint) values('global') on conflict do nothing;
  select * into global_limits from public.devug_invite_attempts where fingerprint='global' for update;
  if global_limits.window_started<now()-interval '15 minutes' then
    update public.devug_invite_attempts set failures=0,window_started=now() where fingerprint='global'; global_limits.failures:=0;
  end if;
  if global_limits.failures>=60 then return jsonb_build_object('status','locked','retryAfter',900,'remaining',0); end if;
  update public.devug_invite_attempts set failures=failures+1 where fingerprint='global';
  insert into public.devug_invite_attempts(fingerprint) values(key) on conflict do nothing;
  select * into limits from public.devug_invite_attempts where fingerprint=key for update;
  if limits.blocked_until>now() then return jsonb_build_object('status','locked','remaining',0,'retryAfter',ceil(extract(epoch from(limits.blocked_until-now())))); end if;
  if limits.window_started<now()-interval '15 minutes' then
    update public.devug_invite_attempts set failures=0,blocked_until=null,window_started=now() where fingerprint=key; limits.failures:=0;
  end if;
  select * into i from public.devug_team_invites where code_hash=encode(sha256(convert_to(coalesce(p_code,''),'UTF8')),'hex') and kind=p_kind;
  state := case when p_code !~ '^[0-9]{6}$' or i.id is null or i.revoked_at is not null or i.uses>=i.max_uses then 'invalid'
    when i.expires_at<=now() then 'expired' else 'valid' end;
  if state='invalid' then
    update public.devug_invite_attempts set failures=failures+1,
      blocked_until=case when failures+1>=4 then now()+interval '15 minutes' end where fingerprint=key returning * into limits;
    if limits.failures>=4 then return jsonb_build_object('status','locked','remaining',0,'retryAfter',900); end if;
  end if;
  return jsonb_build_object('status',state,'remaining',greatest(0,4-limits.failures),'retryAfter',0);
end $$;
create function public.inspect_devug_invite(p_code text) returns jsonb
language sql security definer set search_path = '' as $$ select devug_private.inspect_invite(p_code,'workspace') $$;

create function public.redeem_devug_invite(p_code text,p_kind text default 'workspace') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); status jsonb; i public.devug_team_invites; doc jsonb; p jsonb; owner_uuid uuid := devug_private.owner_id(); begin
  if actor is null then raise exception 'Sign in before redeeming an invite.' using errcode='42501'; end if;
  if not exists(select 1 from auth.users u where u.id=actor and u.email_confirmed_at is not null)
    and not exists(select 1 from auth.identities identity_row where identity_row.user_id=actor and identity_row.provider='github') then
    raise exception 'Confirm your email before joining the workspace.' using errcode='42501'; end if;
  if p_kind not in ('workspace','project') then raise exception 'Invalid invite type.'; end if;
  if p_kind='project' then perform devug_private.require_member(actor); end if;
  status := devug_private.inspect_invite(p_code,p_kind);
  if status->>'status'<>'valid' then return status; end if;
  select document into doc from public.devug_workspaces where owner_id=owner_uuid for update;
  select * into i from public.devug_team_invites where code_hash=encode(sha256(convert_to(p_code,'UTF8')),'hex') and kind=p_kind for update;
  if i.id is null or i.revoked_at is not null or i.expires_at<=now() or i.uses>=i.max_uses then return jsonb_build_object('status','invalid'); end if;
  if p_kind='workspace' then
    if exists(select 1 from public.devug_team_members where user_id=actor and active) then return jsonb_build_object('status','already_member'); end if;
  else
    select item into p from jsonb_array_elements(doc->'projects') item where item->>'id'=i.project_id;
    if p is null then return jsonb_build_object('status','invalid'); end if;
    if devug_private.can_project(actor,i.project_id,doc) then return jsonb_build_object('status','already_member','project',p); end if;
  end if;
  if exists(select 1 from public.devug_invite_redemptions where invite_id=i.id and user_id=actor) then return jsonb_build_object('status','invalid'); end if;
  if p_kind='workspace' then perform devug_private.profile(actor);
  else
    p := p || jsonb_build_object('members',(p->'members')||jsonb_build_array(actor::text),'joined',coalesce(p->'joined','{}')||jsonb_build_object(actor::text,to_char(now(),'Mon FMDD')));
    doc := jsonb_set(doc,'{projects}',(select jsonb_agg(case when item->>'id'=i.project_id then p else item end) from jsonb_array_elements(doc->'projects') item));
  end if;
  insert into public.devug_invite_redemptions(invite_id,user_id) values(i.id,actor);
  update public.devug_team_invites set uses=uses+1 where id=i.id;
  update public.devug_workspaces set document=doc,revision=revision+1,updated_at=now() where owner_id=owner_uuid;
  return jsonb_build_object('status','joined','project',p);
end $$;

create function public.revoke_devug_invite(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$ begin
  perform devug_private.require_owner(auth.uid()); update public.devug_team_invites set revoked_at=now() where id=p_id;
end $$;
create function public.remove_devug_member(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$ declare doc jsonb; begin
  perform devug_private.require_owner(auth.uid());
  if p_user_id=devug_private.owner_id() then raise exception 'The sole owner cannot be removed.'; end if;
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
  update public.devug_team_members set active=false where user_id=p_user_id;
  doc := jsonb_set(doc,'{projects}',coalesce((select jsonb_agg(p||jsonb_build_object('members',(p->'members')-p_user_id::text)) from jsonb_array_elements(doc->'projects') p),'[]'));
  update public.devug_workspaces set document=doc,revision=revision+1,updated_at=now() where owner_id=devug_private.owner_id();
end $$;

-- Checks authored comments/activity so members cannot impersonate another teammate.
create function devug_private.check_authored(before_item jsonb,after_item jsonb,list_key text,author_key text,actor uuid) returns void
language plpgsql security definer set search_path = '' as $$ declare item jsonb; previous jsonb; begin
  if jsonb_typeof(after_item->list_key) is distinct from 'array' then raise exception 'Invalid % list.',list_key; end if;
  for item in select value from jsonb_array_elements(after_item->list_key) loop
    select value into previous from jsonb_array_elements(coalesce(before_item->list_key,'[]')) where value->>'id'=item->>'id';
    if previous is null and item->>author_key is distinct from actor::text then raise exception 'Cannot impersonate another member.' using errcode='42501'; end if;
    if previous is not null and item is distinct from previous and (item->>author_key is distinct from previous->>author_key or
      (previous->>author_key<>actor::text and actor<>devug_private.owner_id())) then raise exception 'Cannot edit another member''s entry.' using errcode='42501'; end if;
  end loop;
  for previous in select value from jsonb_array_elements(coalesce(before_item->list_key,'[]')) loop
    if previous->>author_key<>actor::text and actor<>devug_private.owner_id() and not exists(select 1 from jsonb_array_elements(after_item->list_key) item where item->>'id'=previous->>'id') then
      raise exception 'Cannot delete another member''s entry.' using errcode='42501'; end if;
  end loop;
end $$;

create function public.apply_devug_changes(p_changes jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); doc jsonb; change jsonb; collection text; item_id text; old_item jsonb; new_item jsonb; expected jsonb;
  next_revision bigint; project jsonb; owner_uuid uuid := devug_private.owner_id();
begin
  perform devug_private.require_member(actor);
  if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes)>1000 then raise exception 'Invalid change batch.'; end if;
  select document into doc from public.devug_workspaces where owner_id=owner_uuid for update;
  for change in select value from jsonb_array_elements(p_changes) loop
    collection:=change->>'collection'; item_id:=change->>'id'; expected:=nullif(change->'before','null'); new_item:=nullif(change->'after','null'); old_item:=null;
    if collection not in ('projects','tasks','prompts','checkins','notifications') or item_id is null then raise exception 'Invalid collection.'; end if;
    select value into old_item from jsonb_array_elements(doc->collection) where value->>'id'=item_id;
    if old_item is not null and not devug_private.can_read(actor,collection,old_item,doc) then raise exception 'Project access denied.' using errcode='42501'; end if;
    if collection='prompts' then old_item:=old_item-'upvotes'-'upvoted'; end if;
    if old_item is distinct from expected then raise exception 'This record changed in another session. Export unsaved changes, then reload.' using errcode='40001'; end if;
    if new_item is not null and (jsonb_typeof(new_item)<>'object' or new_item->>'id' is distinct from item_id) then raise exception 'Invalid record.'; end if;
    if collection='projects' then
      perform devug_private.require_owner(actor);
      if new_item is not null then
        if coalesce(length(trim(new_item->>'name')),0) not between 2 and 120 or coalesce(new_item->>'prefix','') !~ '^[A-Z][A-Z0-9]{1,4}$' or
          jsonb_typeof(new_item->'members') is distinct from 'array' or not new_item->'members' @> jsonb_build_array(owner_uuid::text) then raise exception 'Invalid project.'; end if;
        if exists(select 1 from jsonb_array_elements(doc->'projects') p where p->>'id'<>item_id and p->>'prefix'=new_item->>'prefix') then raise exception 'Project prefix already exists.'; end if;
        if exists(select 1 from jsonb_array_elements_text(new_item->'members') id where not exists(select 1 from public.devug_team_members m where m.user_id::text=id and m.active)) then raise exception 'Project members must belong to this workspace.'; end if;
      elsif exists(select 1 from jsonb_array_elements(doc->'tasks') t where t->>'project'=item_id) or exists(select 1 from jsonb_array_elements(doc->'prompts') p where p->>'project'=item_id) then
        raise exception 'Remove the project''s tasks and shared prompts before deleting the project.';
      end if;
    elsif collection='tasks' then
      if new_item is not null then
        if not devug_private.can_project(actor,new_item->>'project',doc) or not exists(select 1 from jsonb_array_elements(doc->'projects') p where p->>'id'=new_item->>'project') then raise exception 'Project access denied.' using errcode='42501'; end if;
        if old_item is null and new_item->>'reporter' is distinct from actor::text then raise exception 'Invalid reporter.'; end if;
        if old_item is not null and new_item->>'reporter' is distinct from old_item->>'reporter' then raise exception 'Reporter cannot change.'; end if;
        if coalesce(new_item->>'status','') not in ('To Do','In Progress','Review','Done') or coalesce(new_item->>'type','') not in ('Feature','Bug','Change','Improvement') or coalesce(new_item->>'priority','') not in ('Urgent','High','Medium','Low') or coalesce(length(trim(new_item->>'title')),0) not between 3 and 500 then raise exception 'Invalid task.'; end if;
        if new_item ? 'assignee' and not exists(select 1 from jsonb_array_elements(doc->'projects') p where p->>'id'=new_item->>'project' and p->'members' @> jsonb_build_array(new_item->>'assignee')) then raise exception 'Assignee is not a project member.'; end if;
        perform devug_private.check_authored(old_item,new_item,'comments','author',actor);
        perform devug_private.check_authored(old_item,new_item,'activity','who',actor);
      end if;
    elsif collection='prompts' then
      if old_item is not null and old_item->>'author'<>actor::text then raise exception 'Only the author can edit this prompt.' using errcode='42501'; end if;
      if new_item is not null then
        if new_item->>'author' is distinct from actor::text or coalesce(new_item->>'visibility','') not in ('Private','Project') or coalesce(length(trim(new_item->>'title')),0)<1 or jsonb_typeof(new_item->'versions') is distinct from 'array' or jsonb_typeof(new_item->'tags') is distinct from 'array' then raise exception 'Invalid prompt author or visibility.'; end if;
        if new_item->>'visibility'='Project' and not devug_private.can_project(actor,new_item->>'project',doc) then raise exception 'Project access denied.' using errcode='42501'; end if;
        new_item:=new_item-'upvotes'-'upvoted';
      end if;
    elsif collection='checkins' then
      if (old_item is not null and old_item->>'member'<>actor::text) or (new_item is not null and new_item->>'member' is distinct from actor::text) then raise exception 'You can only edit your own daily update.' using errcode='42501'; end if;
      if new_item is not null and (jsonb_typeof(new_item->'done') is distinct from 'string' or jsonb_typeof(new_item->'doing') is distinct from 'string' or jsonb_typeof(new_item->'blocked') is distinct from 'string') then raise exception 'Invalid daily update.'; end if;
    elsif collection='notifications' then
      if old_item is null or new_item is null then
        if actor<>owner_uuid then raise exception 'Only the owner can create or remove notifications.' using errcode='42501'; end if;
      elsif new_item-'unread' is distinct from old_item-'unread' then raise exception 'Only notification read state can change.'; end if;
    end if;
    doc:=jsonb_set(doc,array[collection],coalesce((select jsonb_agg(value) from jsonb_array_elements(doc->collection) where value->>'id'<>item_id),'[]') || case when new_item is null then '[]'::jsonb else jsonb_build_array(new_item) end);
  end loop;
  update public.devug_workspaces set document=doc,revision=revision+1,updated_at=now() where owner_id=owner_uuid returning revision into next_revision;
  return next_revision;
end $$;

create function public.vote_devug_prompt(p_id text,p_voted boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$ declare actor uuid:=auth.uid(); doc jsonb; prompt jsonb; begin
  perform devug_private.require_member(actor);
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id();
  select value into prompt from jsonb_array_elements(doc->'prompts') where value->>'id'=p_id;
  if prompt is null or not devug_private.can_read(actor,'prompts',prompt,doc) then raise exception 'Prompt access denied.' using errcode='42501'; end if;
  if p_voted then insert into public.devug_prompt_votes(prompt_id,user_id) values(p_id,actor) on conflict do nothing;
  else delete from public.devug_prompt_votes where prompt_id=p_id and user_id=actor; end if;
  return jsonb_build_object('upvotes',(select count(*) from public.devug_prompt_votes where prompt_id=p_id),'upvoted',p_voted);
end $$;

revoke execute on all functions in schema devug_private from public,anon,authenticated;
revoke all on function public.devug_access(),public.create_devug_invite(text,text,text,integer,integer),
  public.inspect_devug_invite(text),public.redeem_devug_invite(text,text),public.revoke_devug_invite(uuid),
  public.remove_devug_member(uuid),public.apply_devug_changes(jsonb),public.vote_devug_prompt(text,boolean) from public,anon,authenticated;
grant execute on function public.inspect_devug_invite(text) to anon,authenticated;
grant execute on function public.devug_access(),public.create_devug_invite(text,text,text,integer,integer),
  public.redeem_devug_invite(text,text),public.revoke_devug_invite(uuid),public.remove_devug_member(uuid),
  public.apply_devug_changes(jsonb),public.vote_devug_prompt(text,boolean) to authenticated;
commit;
