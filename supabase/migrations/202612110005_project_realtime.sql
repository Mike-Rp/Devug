-- Project-scoped invalidations for the existing JSON document schema.
-- Never publish the workspace document, invite secrets, or private prompts.
begin;
create table public.devug_project_events (
  project_id text primary key,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.devug_project_events enable row level security;
alter table public.devug_project_events replica identity full;
revoke all on public.devug_project_events from public,anon,authenticated;
grant select on public.devug_project_events to authenticated;

create function public.devug_can_realtime_project(p_project text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.devug_team_members m,public.devug_workspaces w
    where m.user_id=auth.uid() and m.active and w.owner_id=devug_private.owner_id()
    and devug_private.can_project(auth.uid(),p_project,w.document))
$$;
revoke all on function public.devug_can_realtime_project(text) from public,anon,authenticated;
grant execute on function public.devug_can_realtime_project(text) to authenticated;
create policy "Project members receive invalidations" on public.devug_project_events for select to authenticated
  using (public.devug_can_realtime_project(project_id));

create function devug_private.touch_project_events() returns trigger
language plpgsql security definer set search_path = '' as $$
declare doc jsonb; previous jsonb := '{"projects":[]}'::jsonb; pid text;
begin
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id();
  if tg_table_name='devug_workspaces' and tg_op='UPDATE' then previous:=old.document; end if;
  for pid in select distinct p->>'id' from jsonb_array_elements(coalesce(doc->'projects','[]')||coalesce(previous->'projects','[]')) p loop
    insert into public.devug_project_events(project_id) values(pid)
      on conflict(project_id) do update set revision=public.devug_project_events.revision+1,updated_at=now();
  end loop;
  return null;
end $$;
create trigger devug_document_realtime after insert or update or delete on public.devug_workspaces
  for each row execute function devug_private.touch_project_events();
create trigger devug_members_realtime after insert or update or delete on public.devug_team_members
  for each row execute function devug_private.touch_project_events();
create trigger devug_invites_realtime after insert or update or delete on public.devug_team_invites
  for each row execute function devug_private.touch_project_events();
create trigger devug_votes_realtime after insert or update or delete on public.devug_prompt_votes
  for each row execute function devug_private.touch_project_events();
insert into public.devug_project_events(project_id)
  select p->>'id' from public.devug_workspaces w,jsonb_array_elements(w.document->'projects') p
  where w.owner_id=devug_private.owner_id() on conflict do nothing;
alter publication supabase_realtime add table public.devug_project_events;

create policy "Devug project presence receive" on realtime.messages for select to authenticated
  using (extension='presence' and (select realtime.topic()) like 'devug:project:%'
    and public.devug_can_realtime_project(substring((select realtime.topic()) from 15)));
create policy "Devug project presence publish" on realtime.messages for insert to authenticated
  with check (extension='presence' and (select realtime.topic()) like 'devug:project:%'
    and public.devug_can_realtime_project(substring((select realtime.topic()) from 15)));

-- Repair historical repeat-redemption inflation. Rate-limit attempts remain separate.
update public.devug_team_invites i set uses=(select count(*) from public.devug_invite_redemptions r where r.invite_id=i.id)
  where i.kind='project';
create or replace function public.redeem_devug_invite(p_code text,p_kind text default 'workspace') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); status jsonb; i public.devug_team_invites; doc jsonb; p jsonb; owner_uuid uuid := devug_private.owner_id(); begin
  if actor is null then raise exception 'Sign in before redeeming an invite.' using errcode='42501'; end if;
  if not exists(select 1 from auth.users u where u.id=actor and u.email_confirmed_at is not null)
    and not exists(select 1 from auth.identities identity_row where identity_row.user_id=actor and identity_row.provider='github') then
    raise exception 'Confirm your email before joining the workspace.' using errcode='42501'; end if;
  if p_kind not in ('workspace','project') then raise exception 'Invalid invite type.'; end if;

  status := devug_private.inspect_invite(p_code,p_kind);
  if status->>'status'<>'valid' then return status; end if;
  select document into doc from public.devug_workspaces where owner_id=owner_uuid for update;
  select * into i from public.devug_team_invites where code_hash=encode(sha256(convert_to(p_code,'UTF8')),'hex') and kind=p_kind for update;
  if i.id is null or i.revoked_at is not null or i.expires_at<=now() or i.uses>=i.max_uses then return jsonb_build_object('status','invalid'); end if;
  if p_kind='workspace' then
    if exists(select 1 from public.devug_team_members where user_id=actor and active) then return jsonb_build_object('status','already_member'); end if;
    if exists(select 1 from public.devug_invite_redemptions where invite_id=i.id and user_id=actor) then return jsonb_build_object('status','invalid'); end if;
  else
    select item into p from jsonb_array_elements(doc->'projects') item where item->>'id'=i.project_id;
    if p is null then return jsonb_build_object('status','invalid'); end if;
    if devug_private.can_project(actor,i.project_id,doc) and exists(select 1 from public.devug_team_members where user_id=actor and active) then return jsonb_build_object('status','already_member','project',p); end if;
  end if;
  perform devug_private.profile(actor);
  if p_kind='project' then
    p := p || jsonb_build_object('members',case when p->'members' @> jsonb_build_array(actor::text) then p->'members' else (p->'members')||jsonb_build_array(actor::text) end,
      'joined',coalesce(p->'joined','{}')||jsonb_build_object(actor::text,to_char(now(),'Mon FMDD')));
    doc := jsonb_set(doc,'{projects}',(select jsonb_agg(case when item->>'id'=i.project_id then p else item end) from jsonb_array_elements(doc->'projects') item));
  end if;
  insert into public.devug_invite_redemptions(invite_id,user_id) values(i.id,actor)
    on conflict(invite_id,user_id) do nothing;
  if found then update public.devug_team_invites set uses=uses+1 where id=i.id; end if;
  if p_kind='project' then
    doc := jsonb_set(doc,'{notifications}',coalesce(doc->'notifications','[]')||jsonb_build_array(jsonb_build_object(
      'id',gen_random_uuid()::text,'who',actor::text,'lead',(select name from public.devug_team_members where user_id=actor),
      'text','joined '||(p->>'name'),'when','just now','group','Today','unread',true,'kind','invite',
      'recipient',owner_uuid::text,'project',i.project_id,'target',jsonb_build_object('type','route','route','settings'))));
  end if;
  update public.devug_workspaces set document=doc,revision=revision+1,updated_at=now() where owner_id=owner_uuid;
  return jsonb_build_object('status','joined','project',p);
end $$;
commit;
