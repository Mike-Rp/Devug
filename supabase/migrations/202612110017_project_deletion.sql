-- Permanent project deletion. Storage objects must be removed through the
-- Storage API before the final database transaction can commit.
begin;
create table devug_private.project_delete_challenges (
  id uuid primary key default gen_random_uuid(), actor uuid not null, project_id text not null,
  name text not null, initial_session text not null, created_at timestamptz not null default clock_timestamp(),
  attempts int not null default 0
);
create table devug_private.project_delete_jobs (
  project_id text primary key, actor uuid not null, name text not null, members jsonb not null,
  counts jsonb not null, started_at timestamptz not null default clock_timestamp()
);
create table public.devug_deleted_projects (
  project_id text primary key, name text not null, deleted_by uuid not null,
  deleted_at timestamptz not null default clock_timestamp(), members jsonb not null, counts jsonb not null
);
alter table devug_private.project_delete_challenges enable row level security;
alter table devug_private.project_delete_jobs enable row level security;
alter table public.devug_deleted_projects enable row level security;
revoke all on devug_private.project_delete_challenges,devug_private.project_delete_jobs,public.devug_deleted_projects from public,anon,authenticated;
grant select on public.devug_deleted_projects to authenticated;
create policy "Former members read deletion notices" on public.devug_deleted_projects for select to authenticated
  using(deleted_by=auth.uid() or members @> jsonb_build_array(auth.uid()::text));
alter publication supabase_realtime add table public.devug_deleted_projects;

-- Old updates had no project key. Only migrate unambiguous single-project users.
update public.devug_workspaces w set document=jsonb_set(document,'{checkins}',coalesce((
  select jsonb_agg(case when not c ? 'project' and jsonb_array_length(matches.projects)=1
    then c||jsonb_build_object('project',matches.projects->>0) else c end)
  from jsonb_array_elements(coalesce(document->'checkins','[]')) c
  cross join lateral (select coalesce(jsonb_agg(p->>'id'),'[]') projects
    from jsonb_array_elements(document->'projects') p where p->'members' @> jsonb_build_array(c->>'member')) matches
),'[]'));

create function devug_private.project_delete_counts(doc jsonb,pid text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'tasks',(select count(*) from jsonb_array_elements(doc->'tasks') t where t->>'project'=pid and t->>'type'<>'Bug'),
  'bugs',(select count(*) from jsonb_array_elements(doc->'tasks') t where t->>'project'=pid and t->>'type'='Bug'),
  'changelog',(select count(*) from jsonb_array_elements(doc->'tasks') t where t->>'project'=pid and t->>'status'='Done' and t ? 'doneAt'),
  'prompts',(select count(*) from jsonb_array_elements(doc->'prompts') p where p->>'project'=pid),
  'daily_updates',(select count(*) from jsonb_array_elements(doc->'checkins') c where c->>'project'=pid),
  'comments',(select coalesce(sum(jsonb_array_length(coalesce(t->'comments','[]'))),0) from jsonb_array_elements(doc->'tasks') t where t->>'project'=pid),
  'attachments',(select count(*) from storage.objects where bucket_id in ('task-attachments','devug-bug-screenshots','project-flow-previews') and split_part(name,'/',1)=pid),
  'members',(select count(distinct m) from jsonb_array_elements(doc->'projects') p cross join lateral jsonb_array_elements_text(p->'members') m where p->>'id'=pid and m<>devug_private.owner_id()::text),
  'unscoped_updates',(select count(*) from jsonb_array_elements(doc->'checkins') c where not c ? 'project')
 )
$$;
create function public.devug_project_delete_info(p_project text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare doc jsonb;p jsonb;begin
 perform devug_private.require_owner(auth.uid());
 select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id();
 select value into p from jsonb_array_elements(doc->'projects') where value->>'id'=p_project;
 if p is null then raise exception 'This project was already deleted.';end if;
 return jsonb_build_object('name',p->>'name','counts',devug_private.project_delete_counts(doc,p_project),
   'deleting',exists(select 1 from devug_private.project_delete_jobs where project_id=p_project));
end $$;
create function public.prepare_devug_project_delete(p_project text,p_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare info jsonb;challenge uuid;begin
 perform devug_private.require_owner(auth.uid());
 -- Lock the workspace to serialize rate checks from concurrent tabs.
 perform 1 from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
 if (select count(*) from devug_private.project_delete_challenges where actor=auth.uid() and created_at>clock_timestamp()-interval '15 minutes')>=5
 then return jsonb_build_object('error','Too many attempts. Wait 15 minutes before trying again.');end if;
 info:=public.devug_project_delete_info(p_project);
 if p_name is distinct from info->>'name' then return jsonb_build_object('error','The project name must match exactly.');end if;
 if coalesce(auth.jwt()->>'session_id','')='' then raise exception 'Start a new sign-in before deleting a project.';end if;
 insert into devug_private.project_delete_challenges(actor,project_id,name,initial_session)
   values(auth.uid(),p_project,p_name,auth.jwt()->>'session_id') returning id into challenge;
 return jsonb_build_object('challenge',challenge);
end $$;
create function public.devug_project_delete_auth_attempt(p_challenge uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c devug_private.project_delete_challenges;total int;begin
 perform devug_private.require_owner(auth.uid());
 select * into c from devug_private.project_delete_challenges where id=p_challenge and actor=auth.uid() for update;
 if c.id is null or c.created_at<clock_timestamp()-interval '15 minutes' then return jsonb_build_object('error','Confirmation expired. Start again.');end if;
 select coalesce(sum(attempts),0) into total from devug_private.project_delete_challenges where actor=auth.uid() and created_at>clock_timestamp()-interval '15 minutes';
 if total>=5 then return jsonb_build_object('error','Too many sign-in attempts. Wait 15 minutes before trying again.');end if;
 update devug_private.project_delete_challenges set attempts=attempts+1 where id=c.id;
 return jsonb_build_object('ok',true);
end $$;
create function devug_private.require_delete_proof(challenge uuid,pid text,typed_name text) returns void
language plpgsql security definer set search_path='' as $$
declare c devug_private.project_delete_challenges;begin
 perform devug_private.require_owner(auth.uid());
 select * into c from devug_private.project_delete_challenges where id=challenge and actor=auth.uid() and project_id=pid;
 if c.id is null or c.created_at<clock_timestamp()-interval '15 minutes' or c.attempts<1 or c.name is distinct from typed_name
 then raise exception 'Confirmation expired. Start again.' using errcode='42501';end if;
 -- JWT iat alone is unsafe: a token refresh is not re-authentication.
 if coalesce(auth.jwt()->>'session_id','') in ('',c.initial_session) or not exists(
  select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]')) a
  where a->>'method' in ('password','oauth') and (a->>'timestamp')::numeric>=floor(extract(epoch from c.created_at))
   and (a->>'timestamp')::numeric>=extract(epoch from clock_timestamp()-interval '5 minutes')
   and (a->>'timestamp')::numeric<=extract(epoch from clock_timestamp()+interval '30 seconds')
 ) then raise exception 'A fresh sign-in is required. Verify your identity again.' using errcode='42501';end if;
end $$;
create function public.begin_devug_project_delete(p_challenge uuid,p_project text,p_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare doc jsonb;p jsonb;begin
 perform devug_private.require_delete_proof(p_challenge,p_project,p_name);
 select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
 select value into p from jsonb_array_elements(doc->'projects') where value->>'id'=p_project;
 if p is null then raise exception 'This project was already deleted.';end if;
 if p->>'name' is distinct from p_name then raise exception 'The project name changed. Start again.';end if;
 insert into devug_private.project_delete_jobs(project_id,actor,name,members,counts)
  values(p_project,auth.uid(),p_name,p->'members',devug_private.project_delete_counts(doc,p_project)) on conflict(project_id) do nothing;
 return jsonb_build_object('files',coalesce((select jsonb_agg(jsonb_build_object('bucket',bucket_id,'path',name)) from storage.objects
  where bucket_id in ('task-attachments','devug-bug-screenshots','project-flow-previews') and split_part(name,'/',1)=p_project),'[]'));
end $$;

create function devug_private.guard_project_deletion() returns trigger
language plpgsql security definer set search_path='' as $$
declare job record;collection text;before_entries jsonb;after_entries jsonb;pid text;begin
 if current_setting('devug.finalizing_delete',true)='on' then return new;end if;
 -- A removed member cannot write a new update against a stale project view.
 if auth.uid() is not null then
  for job in select c from jsonb_array_elements(coalesce(new.document->'checkins','[]')) c
   where c ? 'project' and not exists(select 1 from jsonb_array_elements(coalesce(old.document->'checkins','[]')) b where b=c) loop
   if not exists(select 1 from jsonb_array_elements(new.document->'projects') p where p->>'id'=job.c->>'project')
    or not devug_private.can_project(auth.uid(),job.c->>'project',new.document)
   then raise exception 'Project access denied.' using errcode='42501';end if;
  end loop;
 end if;
 for pid in select p->>'id' from jsonb_array_elements(old.document->'projects') p
  where not exists(select 1 from jsonb_array_elements(new.document->'projects') q where q->>'id'=p->>'id') loop
  raise exception 'Use the project Danger zone to delete a project.' using errcode='42501';
 end loop;
 if exists(select 1 from jsonb_array_elements(new.document->'projects') p join public.devug_deleted_projects d on d.project_id=p->>'id')
 then raise exception 'This project ID was permanently deleted. Create a new project.';end if;
 for job in select project_id from devug_private.project_delete_jobs loop
  foreach collection in array array['projects','tasks','prompts','checkins'] loop
   select coalesce(jsonb_agg(v order by v->>'id'),'[]') into before_entries from jsonb_array_elements(coalesce(old.document->collection,'[]')) v
    where case when collection='projects' then v->>'id' else v->>'project' end=job.project_id;
   select coalesce(jsonb_agg(v order by v->>'id'),'[]') into after_entries from jsonb_array_elements(coalesce(new.document->collection,'[]')) v
    where case when collection='projects' then v->>'id' else v->>'project' end=job.project_id;
   if before_entries is distinct from after_entries then raise exception 'This project is being deleted. Changes are disabled.' using errcode='42501';end if;
  end loop;
 end loop;
 return new;
end $$;
create trigger devug_guard_project_delete before update of document on public.devug_workspaces for each row execute function devug_private.guard_project_deletion();
create function devug_private.guard_deleting_project_upload() returns trigger
language plpgsql security definer set search_path='' as $$
declare pid text;begin
 if new.bucket_id not in ('task-attachments','devug-bug-screenshots','project-flow-previews') then return new;end if;
 pid:=split_part(new.name,'/',1);
 -- Serialize uploads with begin/finalize; includes uploads already in flight.
 perform 1 from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
 if exists(select 1 from devug_private.project_delete_jobs where project_id=pid) or not exists(
  select 1 from public.devug_workspaces w cross join lateral jsonb_array_elements(w.document->'projects') p
   where w.owner_id=devug_private.owner_id() and p->>'id'=pid)
 then raise exception 'This project is being deleted or no longer exists.' using errcode='42501';end if;
 return new;
end $$;
create trigger devug_guard_project_upload before insert or update on storage.objects for each row execute function devug_private.guard_deleting_project_upload();
create function devug_private.guard_deleting_project_flow() returns trigger
language plpgsql security definer set search_path='' as $$ begin
 perform 1 from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
 if exists(select 1 from devug_private.project_delete_jobs where project_id=new.project_id) or not exists(
  select 1 from public.devug_workspaces w cross join lateral jsonb_array_elements(w.document->'projects') p
   where w.owner_id=devug_private.owner_id() and p->>'id'=new.project_id)
 then raise exception 'This project is being deleted or no longer exists.' using errcode='42501';end if;
 return new;
end $$;
create trigger devug_guard_flow_delete before insert or update on public.project_flows for each row execute function devug_private.guard_deleting_project_flow();
create trigger devug_guard_deployment_delete before insert or update on public.project_flow_deployments for each row execute function devug_private.guard_deleting_project_flow();

create function public.finish_devug_project_delete(p_challenge uuid,p_project text,p_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare doc jsonb;job devug_private.project_delete_jobs;collection text;entries jsonb;actor_name text;recipient text;task_ids jsonb;prompt_ids jsonb;secret_ids uuid[];begin
 perform devug_private.require_delete_proof(p_challenge,p_project,p_name);
 select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
 select * into job from devug_private.project_delete_jobs where project_id=p_project for update;
 if job.project_id is null then raise exception 'This project was already deleted or deletion has not started.';end if;
 if job.name is distinct from p_name then raise exception 'The project name must match exactly.';end if;
 if exists(select 1 from storage.objects where bucket_id in ('task-attachments','devug-bug-screenshots','project-flow-previews') and split_part(name,'/',1)=p_project)
 then raise exception 'File cleanup is incomplete. Retry deletion.';end if;
 select coalesce(jsonb_agg(t->>'id'),'[]') into task_ids from jsonb_array_elements(doc->'tasks') t where t->>'project'=p_project;
 select coalesce(jsonb_agg(p->>'id'),'[]') into prompt_ids from jsonb_array_elements(doc->'prompts') p where p->>'project'=p_project;
 foreach collection in array array['projects','tasks','prompts','checkins'] loop
  select coalesce(jsonb_agg(v),'[]') into entries from jsonb_array_elements(coalesce(doc->collection,'[]')) v
   where (case when collection='projects' then v->>'id' else v->>'project' end) is distinct from p_project;
  doc:=jsonb_set(doc,array[collection],entries);
 end loop;
 select coalesce(jsonb_agg(n),'[]') into entries from jsonb_array_elements(doc->'notifications') n
  where n->>'project' is distinct from p_project and not task_ids ? coalesce(n->>'task',n->'target'->>'id','') and not prompt_ids ? coalesce(n->'target'->>'id','');
 doc:=jsonb_set(doc,'{notifications}',entries);
 select name into actor_name from public.devug_team_members where user_id=auth.uid();
 for recipient in select distinct m from jsonb_array_elements_text(job.members||jsonb_build_array(auth.uid()::text)) m loop
  doc:=jsonb_set(doc,'{notifications}',(doc->'notifications')||jsonb_build_array(jsonb_build_object(
   'id',gen_random_uuid()::text,'recipient',recipient,'who',auth.uid()::text,'lead',actor_name,
   'text','deleted project '||p_name,'when','just now','group','Today','unread',true,'kind','project_deleted',
   'deletedProjectId',p_project,'target',jsonb_build_object('type','route','route','home'))));
 end loop;
 select array_agg(id) into secret_ids from (
  select reveal_secret_id id from public.devug_team_invites where project_id=p_project
  union select token_secret from devug_private.flow_connections where project_id=p_project
  union select webhook_secret from devug_private.flow_connections where project_id=p_project
 ) secrets where id is not null;
 delete from public.devug_invite_redemptions where invite_id in(select id from public.devug_team_invites where project_id=p_project);
 delete from public.devug_team_invites where project_id=p_project;
 delete from public.devug_prompt_votes where prompt_ids ? prompt_id;
 delete from public.task_attachments where project_id=p_project;
 delete from devug_private.attachment_uploads where project_id=p_project;
 delete from public.project_flow_deployments where project_id=p_project;
 delete from public.project_flows where project_id=p_project;
 delete from devug_private.flow_deliveries where project_id=p_project;
 delete from devug_private.flow_connections where project_id=p_project;
 delete from devug_private.record_imports where project_id=p_project;
 delete from vault.secrets where id=any(secret_ids);
 insert into public.devug_deleted_projects(project_id,name,deleted_by,members,counts) values(p_project,p_name,auth.uid(),job.members,job.counts);
 perform set_config('devug.finalizing_delete','on',true);
 update public.devug_workspaces set document=doc,revision=revision+1,updated_at=clock_timestamp() where owner_id=devug_private.owner_id();
 perform set_config('devug.finalizing_delete','off',true);
 delete from devug_private.project_delete_jobs where project_id=p_project;
 -- Keep short-lived challenges for endpoint rate accounting, even after success.
 return jsonb_build_object('deleted',true,'name',p_name);
end $$;
revoke all on function devug_private.project_delete_counts(jsonb,text),devug_private.require_delete_proof(uuid,text,text),devug_private.guard_project_deletion(),devug_private.guard_deleting_project_upload(),devug_private.guard_deleting_project_flow() from public,anon,authenticated;
revoke all on function public.devug_project_delete_info(text),public.prepare_devug_project_delete(text,text),public.devug_project_delete_auth_attempt(uuid),public.begin_devug_project_delete(uuid,text,text),public.finish_devug_project_delete(uuid,text,text) from public,anon;
grant execute on function public.devug_project_delete_info(text),public.prepare_devug_project_delete(text,text),public.devug_project_delete_auth_attempt(uuid),public.begin_devug_project_delete(uuid,text,text),public.finish_devug_project_delete(uuid,text,text) to authenticated;
commit;
