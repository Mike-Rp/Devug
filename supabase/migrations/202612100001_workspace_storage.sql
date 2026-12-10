-- Run once in your Supabase SQL Editor. No application secrets are needed.
-- This first database release provides one private workspace per account.
begin;

create table public.devug_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  document jsonb not null default '{"schemaVersion":1,"projects":[],"tasks":[],"prompts":[],"checkins":[],"members":[],"invites":[],"codes":[],"notifications":[]}'::jsonb,
  revision bigint not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now(),
  constraint document_is_object check (jsonb_typeof(document) = 'object'),
  constraint document_size_limit check (octet_length(document::text) <= 2097152)
);

alter table public.devug_workspaces enable row level security;
create policy "Read your own workspace" on public.devug_workspaces
  for select to authenticated using (owner_id = (select auth.uid()));

-- Writes go through the functions below to enforce revision checks.
revoke all on public.devug_workspaces from anon, authenticated;
grant select on public.devug_workspaces to authenticated;

create function public.load_devug_workspace()
returns table (document jsonb, revision bigint)
language plpgsql security definer set search_path = ''
as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Sign in to load your workspace' using errcode = '42501'; end if;
  insert into public.devug_workspaces (owner_id) values (actor) on conflict (owner_id) do nothing;
  return query select w.document, w.revision from public.devug_workspaces w where w.owner_id = actor;
end;
$$;

create function public.save_devug_workspace(p_owner_id uuid, p_document jsonb, p_revision bigint)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare actor uuid := auth.uid(); next_revision bigint; collection text;
begin
  if actor is null or actor <> p_owner_id then
    raise exception 'You cannot save another account''s workspace' using errcode = '42501';
  end if;
  if p_document is null or jsonb_typeof(p_document) <> 'object'
    or (p_document->>'schemaVersion') is distinct from '1' then
    raise exception 'Invalid workspace document' using errcode = '22023';
  end if;
  foreach collection in array array['projects','tasks','prompts','checkins','members','invites','codes','notifications'] loop
    if jsonb_typeof(p_document->collection) is distinct from 'array' then
      raise exception 'Invalid workspace collection: %', collection using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(p_document->collection) element
      where jsonb_typeof(element) <> 'object' or jsonb_typeof(element->'id') is distinct from 'string') then
      raise exception 'Invalid record in collection: %', collection using errcode = '22023';
    end if;
  end loop;
  update public.devug_workspaces w
    set document = p_document, revision = w.revision + 1, updated_at = now()
    where w.owner_id = actor and w.revision = p_revision
    returning w.revision into next_revision;
  if next_revision is null then
    raise exception 'Workspace changed in another tab. Export your unsaved changes, then reload.' using errcode = '40001';
  end if;
  return next_revision;
end;
$$;

revoke all on function public.load_devug_workspace() from public, anon;
revoke all on function public.save_devug_workspace(uuid, jsonb, bigint) from public, anon;
grant execute on function public.load_devug_workspace() to authenticated;
grant execute on function public.save_devug_workspace(uuid, jsonb, bigint) to authenticated;

commit;
