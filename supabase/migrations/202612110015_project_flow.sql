begin;
create table public.project_flows (
  project_id text primary key, repo text not null default '',branch text not null default '',sha text not null default '',commit_message text not null default '',
  graphs jsonb not null default '{}',mermaid jsonb not null default '{}',manual_sources jsonb not null default '{}',
  synced_at timestamptz,status text not null default 'idle' check(status in ('idle','syncing','ready','error')),error text,
  webhook_ready boolean not null default false,sync_generation uuid,updated_at timestamptz not null default now()
);
alter table public.project_flows enable row level security;
alter table public.project_flows replica identity full;
grant select on public.project_flows to authenticated;
create policy "Members read project flows" on public.project_flows for select to authenticated using(public.devug_can_realtime_project(project_id));
create table public.project_flow_deployments (
  project_id text not null,id text not null,state text not null,url text,sha text not null default '',author text not null default '',description text,
  created_at timestamptz not null default now(),screenshot_path text,primary key(project_id,id)
);
create index project_flow_deployments_recent on public.project_flow_deployments(project_id,created_at desc);
alter table public.project_flow_deployments enable row level security;
alter table public.project_flow_deployments replica identity full;
grant select on public.project_flow_deployments to authenticated;
create policy "Members read project deployments" on public.project_flow_deployments for select to authenticated using(public.devug_can_realtime_project(project_id));
alter publication supabase_realtime add table public.project_flows,public.project_flow_deployments;
create table devug_private.flow_connections (
  project_id text primary key,repo text not null,token_secret uuid,webhook_secret uuid not null,webhook_id bigint,updated_at timestamptz not null default now()
);
create table devug_private.flow_deliveries(project_id text not null,delivery text not null,received_at timestamptz not null default now(),primary key(project_id,delivery));
alter table devug_private.flow_connections enable row level security;
alter table devug_private.flow_deliveries enable row level security;
revoke all on public.project_flows,public.project_flow_deployments from anon;
revoke insert,update,delete on public.project_flows,public.project_flow_deployments from authenticated;
revoke all on devug_private.flow_connections,devug_private.flow_deliveries from public,anon,authenticated;
grant all on public.project_flows,public.project_flow_deployments to service_role;

create function public.get_devug_flow_connection(p_project text,p_actor uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare doc jsonb;p jsonb;c devug_private.flow_connections;begin
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id();
  select item into p from jsonb_array_elements(doc->'projects') item where item->>'id'=p_project;
  if p is null then raise exception 'Project not found.'; end if;
  if p_actor is not null and (not exists(select 1 from public.devug_team_members where user_id=p_actor and active) or not devug_private.can_project(p_actor,p_project,doc)) then raise exception 'Project access denied.' using errcode='42501'; end if;
  select * into c from devug_private.flow_connections where project_id=p_project;
  return jsonb_build_object('project',jsonb_build_object('id',p_project,'repo',p->>'repo','project_type',coalesce(p->>'project_type','web-system'),'live_url',p->>'live_url'),
    'owner',p_actor=devug_private.owner_id(),'repo',c.repo,'hook_id',c.webhook_id,
    'token',(select decrypted_secret from vault.decrypted_secrets where id=c.token_secret),
    'secret',(select decrypted_secret from vault.decrypted_secrets where id=c.webhook_secret));
end $$;
create function public.set_devug_flow_connection(p_actor uuid,p_project text,p_repo text,p_token text,p_secret text,p_hook_id bigint default null) returns void
language plpgsql security definer set search_path='' as $$
declare c devug_private.flow_connections;info jsonb;token_id uuid;secret_id uuid;begin
  perform devug_private.require_owner(p_actor);
  info:=public.get_devug_flow_connection(p_project,p_actor);
  if lower(info->'project'->>'repo') is distinct from lower(p_repo) or p_repo !~ '^[A-Za-z0-9-]+/[A-Za-z0-9_.-]+$' or length(p_secret)<32 then raise exception 'Invalid repository connection.'; end if;
  select * into c from devug_private.flow_connections where project_id=p_project;
  if p_token is not null then
    if c.token_secret is null then select vault.create_secret(p_token) into token_id;
    else perform vault.update_secret(c.token_secret,p_token);token_id:=c.token_secret;end if;
  else token_id:=c.token_secret;end if;
  if c.webhook_secret is null then select vault.create_secret(p_secret) into secret_id;
  else perform vault.update_secret(c.webhook_secret,p_secret);secret_id:=c.webhook_secret;end if;
  insert into devug_private.flow_connections(project_id,repo,token_secret,webhook_secret,webhook_id) values(p_project,p_repo,token_id,secret_id,p_hook_id)
    on conflict(project_id) do update set repo=excluded.repo,token_secret=excluded.token_secret,webhook_secret=excluded.webhook_secret,webhook_id=excluded.webhook_id,updated_at=now();
  insert into public.project_flows(project_id,repo,webhook_ready) values(p_project,p_repo,p_hook_id is not null)
    on conflict(project_id) do update set repo=excluded.repo,webhook_ready=excluded.webhook_ready,
      graphs=case when public.project_flows.repo<>excluded.repo then '{}'::jsonb else public.project_flows.graphs end,
      mermaid=case when public.project_flows.repo<>excluded.repo then '{}'::jsonb else public.project_flows.mermaid end,
      sha=case when public.project_flows.repo<>excluded.repo then '' else public.project_flows.sha end,
      synced_at=case when public.project_flows.repo<>excluded.repo then null else public.project_flows.synced_at end,updated_at=now();
end $$;
create function public.claim_devug_flow_sync(p_project text) returns uuid
language plpgsql security definer set search_path='' as $$ declare generation uuid:=gen_random_uuid();begin
  perform public.get_devug_flow_connection(p_project);
  insert into public.project_flows(project_id,status,sync_generation) values(p_project,'syncing',generation)
    on conflict(project_id) do update set status='syncing',error=null,sync_generation=generation,updated_at=now();
  return generation;
end $$;
create function public.finish_devug_flow_sync(p_project text,p_generation uuid,p_result jsonb,p_error text default null) returns boolean
language plpgsql security definer set search_path='' as $$begin
  if pg_column_size(p_result)>3000000 then raise exception 'Flow graph exceeds the size limit.'; end if;
  if p_error is not null then update public.project_flows set status='error',error=left(p_error,500),updated_at=now() where project_id=p_project and sync_generation=p_generation;
  else update public.project_flows set repo=p_result->>'repo',branch=p_result->>'branch',sha=p_result->>'sha',commit_message=left(p_result->>'commit_message',500),
    graphs=coalesce(p_result->'graphs',graphs),mermaid=coalesce(p_result->'mermaid',mermaid),synced_at=now(),status='ready',error=null,updated_at=now()
    where project_id=p_project and sync_generation=p_generation;end if;
  return found;
end $$;
create function public.accept_devug_flow_delivery(p_project text,p_delivery text) returns boolean
language plpgsql security definer set search_path='' as $$ begin
  if length(p_delivery) not between 1 and 100 then raise exception 'Invalid delivery.';end if;
  delete from devug_private.flow_deliveries where received_at<now()-interval '7 days';
  insert into devug_private.flow_deliveries values(p_project,p_delivery,now()) on conflict do nothing;return found;
end $$;
create function public.set_devug_flow_source(p_project text,p_kind text,p_source text) returns void
language plpgsql security definer set search_path='' as $$ begin
  if not public.devug_can_realtime_project(p_project) then raise exception 'Project access denied.' using errcode='42501';end if;
  if p_kind not in ('flow','scenes') or length(p_source)>50000 then raise exception 'Invalid flow source.';end if;
  insert into public.project_flows(project_id,manual_sources) values(p_project,jsonb_build_object(p_kind,p_source))
    on conflict(project_id) do update set manual_sources=public.project_flows.manual_sources||excluded.manual_sources,updated_at=now();
end $$;
revoke all on function public.get_devug_flow_connection(text,uuid),public.set_devug_flow_connection(uuid,text,text,text,text,bigint),public.claim_devug_flow_sync(text),public.finish_devug_flow_sync(text,uuid,jsonb,text),public.accept_devug_flow_delivery(text,text) from public,anon,authenticated;
grant execute on function public.get_devug_flow_connection(text,uuid),public.set_devug_flow_connection(uuid,text,text,text,text,bigint),public.claim_devug_flow_sync(text),public.finish_devug_flow_sync(text,uuid,jsonb,text),public.accept_devug_flow_delivery(text,text) to service_role;
revoke all on function public.set_devug_flow_source(text,text,text) from public,anon;
grant execute on function public.set_devug_flow_source(text,text,text) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('project-flow-previews','project-flow-previews',false,5242880,array['image/png','image/jpeg','image/webp']);
create policy "Project members read deployment previews" on storage.objects for select to authenticated
using(bucket_id='project-flow-previews' and public.devug_can_realtime_project((storage.foldername(name))[1]));
commit;
