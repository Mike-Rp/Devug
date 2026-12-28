begin;

-- A check-in for a specific project must never be returned through a different shared project.
create or replace function devug_private.can_read(actor uuid, collection text, item jsonb, doc jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select case collection
    when 'projects' then devug_private.can_project(actor,item->>'id',doc)
    when 'tasks' then devug_private.can_project(actor,item->>'project',doc)
    when 'prompts' then item->>'author'=actor::text or (item->>'visibility'='Project' and devug_private.can_project(actor,item->>'project',doc))
    when 'checkins' then case when item ? 'project' then devug_private.can_project(actor,item->>'project',doc)
      else item->>'member'=actor::text or actor=devug_private.owner_id() or exists(
        select 1 from jsonb_array_elements(doc->'projects') p where p->'members' @> jsonb_build_array(actor::text,item->>'member')) end
    when 'notifications' then item->>'recipient'=actor::text or (actor=devug_private.owner_id() and not item ? 'recipient')
    else false end
$$;

create table devug_private.github_changes (
  project_id text references devug_private.flow_connections(project_id) on delete cascade,
  sha text, author_id uuid not null, subject text not null,
  received_at timestamptz not null default now(),
  work_day date not null default (now() at time zone 'Asia/Manila')::date,
  posted boolean not null default false,
  primary key(project_id,sha)
);
alter table devug_private.github_changes enable row level security;
revoke all on devug_private.github_changes from public,anon,authenticated;
create index github_pending on devug_private.github_changes(work_day) where not posted;

-- Invoked only after webhook signature, repository and default branch checks.
create function public.record_devug_push(p_project text,p_repo text,p_commits jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  doc jsonb; tasks jsonb; c jsonb; t jsonb; actor uuid; msg text; digest text; title text;
  slot integer; closes boolean; label text:=to_char(now() at time zone 'Asia/Manila','Mon FMDD');
begin
  select document into strict doc from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
  if not exists(select 1 from jsonb_array_elements(doc->'projects') p
    join devug_private.flow_connections f on f.project_id=p->>'id'
    where f.project_id=p_project and lower(f.repo)=lower(p_repo) and lower(p->>'repo')=lower(p_repo))
    then raise exception 'Project connection changed.'; end if;
  tasks:=doc->'tasks';
  for c in select value from jsonb_array_elements(p_commits) loop
    digest:=lower(c->>'id');
    msg:=c->>'message';
    if digest is null or digest !~ '^[0-9a-f]{40}$' or nullif(trim(msg),'') is null then continue; end if;
    -- Never trust the pusher, editable Devug profile or a free-form commit name.
    select i.user_id into actor from auth.identities i
      join public.devug_team_members m on m.user_id=i.user_id and m.active
      where i.provider='github' and lower(coalesce(i.identity_data->>'user_name',i.identity_data->>'preferred_username'))=lower(c->'author'->>'username')
      and devug_private.can_project(i.user_id,p_project,doc);
    if actor is null then continue; end if;
    title:=left(split_part(msg,E'\n',1),240);
    insert into devug_private.github_changes(project_id,sha,author_id,subject)
      values(p_project,digest,actor,title) on conflict do nothing;
    if not found then continue; end if;
    for t,slot in select value,(ordinality-1)::int from jsonb_array_elements(tasks) with ordinality
      where value->>'project'=p_project and value->>'id' ~ '^[A-Za-z0-9]+-[0-9]+$'
      and msg ~* ('\m'||(value->>'id')||'\M') loop
      closes:=t->>'status'<>'Done' and msg ~* ('(?n)^[ \t]*((feat|fix|chore|refactor|perf|test|docs)(\([^)]+\))?!?:[ \t]*)?(fix(es|ed)?|close[sd]?|resolve[sd]?)[ \t]+#?'||(t->>'id')||'\M');
      t:=t||jsonb_build_object(
        'commits',coalesce(t->'commits','[]')||jsonb_build_array(digest),
        'githubCommits',coalesce(t->'githubCommits','[]')||jsonb_build_array(jsonb_build_object('hash',digest,'msg',title)),
        'activity',coalesce(t->'activity','[]')||jsonb_build_array(jsonb_build_object(
          'id',gen_random_uuid()::text,'who',actor,'when',label,'text',
          (case when closes then 'marked as done via ' else 'linked commit ' end)||left(digest,7))));
      if closes then
        t:=t||jsonb_build_object('prevStatus',t->>'status','status','Done','completedBy',actor,'doneAt',label);
        if t->>'type'='Bug' then t:=t||jsonb_build_object('fixedBy',actor); end if;
      end if;
      tasks:=jsonb_set(tasks,array[slot::text],t);
    end loop;
  end loop;
  if tasks is distinct from doc->'tasks' then
    update public.devug_workspaces set document=jsonb_set(doc,'{tasks}',tasks),revision=revision+1,updated_at=now()
      where owner_id=devug_private.owner_id();
  end if;
end $$;
revoke all on function public.record_devug_push(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.record_devug_push(text,text,jsonb) to service_role;

create function devug_private.post_github_updates() returns void
language plpgsql security definer set search_path='' as $$
declare doc jsonb; entries jsonb; batch record; idx integer; entry jsonb;
  today date:=(now() at time zone 'Asia/Manila')::date;
begin
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
  if doc is null then return; end if;
  entries:=coalesce(doc->'checkins','[]');
  for batch in
    select project_id,author_id,work_day,jsonb_agg(jsonb_build_object('hash',sha,'msg',subject) order by received_at,sha) changes
      from devug_private.github_changes where not posted and work_day<today
      group by project_id,author_id,work_day order by work_day
  loop
    if devug_private.can_project(batch.author_id,batch.project_id,doc) and exists(
      select 1 from public.devug_team_members where user_id=batch.author_id and active) then
      select value,(ordinality-1)::int into entry,idx from jsonb_array_elements(entries) with ordinality
        where value->>'project'=batch.project_id and value->>'member'=batch.author_id::text and value->>'date'=batch.work_day::text limit 1;
      if entry is null then
        entry:=jsonb_build_object('id',gen_random_uuid()::text,'project',batch.project_id,'member',batch.author_id,
          'day','Yesterday','date',batch.work_day,'when','GitHub · 12:01 AM PHT','done','','doing','','blocked','');
      end if;
      entry:=entry||jsonb_build_object('githubCommits',coalesce(entry->'githubCommits','[]')||batch.changes);
      if idx is null then entries:=jsonb_build_array(entry)||entries;
      else entries:=jsonb_set(entries,array[idx::text],entry); end if;
    end if;
    update devug_private.github_changes set posted=true where project_id=batch.project_id and author_id=batch.author_id and work_day=batch.work_day;
  end loop;
  if entries is distinct from doc->'checkins' then
    update public.devug_workspaces set document=jsonb_set(doc,'{checkins}',entries),revision=revision+1,updated_at=now()
      where owner_id=devug_private.owner_id();
  end if;
end $$;
revoke all on function devug_private.post_github_updates() from public,anon,authenticated;

-- Supabase cron runs in UTC. The in-memory test database has no cron extension.
do $$ begin
  if exists(select 1 from pg_available_extensions where name='pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('devug-github-daily','1 16 * * *','select devug_private.post_github_updates()');
  end if;
end $$;
commit;
