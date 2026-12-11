-- Files and metadata are created/deleted together by Storage's transaction.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('task-attachments','task-attachments',false,5242880,array['image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create table public.task_attachments (
  id uuid primary key,
  task_id text not null,
  project_id text not null,
  path text not null unique,
  uploaded_by uuid not null references auth.users(id),
  size bigint not null check(size between 0 and 5242880),
  created_at timestamptz not null default now()
);
create index task_attachments_task on public.task_attachments(project_id,task_id);
alter table public.task_attachments enable row level security;
alter table public.task_attachments replica identity full;
revoke all on public.task_attachments from public,anon,authenticated;
grant select on public.task_attachments to authenticated;
create policy "Project members read task attachments" on public.task_attachments for select to authenticated
using(public.devug_can_realtime_project(project_id));

create policy "Project attachment reads" on storage.objects for select to authenticated
using(bucket_id='task-attachments' and public.devug_can_realtime_project((storage.foldername(name))[1]));
create policy "Project attachment uploads" on storage.objects for insert to authenticated
with check(bucket_id='task-attachments' and public.devug_can_realtime_project((storage.foldername(name))[1]));
create policy "Project attachment deletes" on storage.objects for delete to authenticated
using(bucket_id='task-attachments' and public.devug_can_realtime_project((storage.foldername(name))[1]));

create function devug_private.sync_task_attachment() returns trigger
language plpgsql security definer set search_path='' as $$
declare parts text[]; task_row jsonb; file_size bigint; mime text; legacy_count int; file_id uuid;
begin
  if tg_op='DELETE' then
    if old.bucket_id='task-attachments' then delete from public.task_attachments where path=old.name; end if;
    return old;
  end if;
  if new.bucket_id<>'task-attachments' then return new; end if;
  parts:=string_to_array(new.name,'/');
  if cardinality(parts)<>3 or parts[1]='' or parts[2]='' or
    parts[3] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$' then
    raise exception 'Invalid task attachment path.';
  end if;
  if auth.uid() is null or not public.devug_can_realtime_project(parts[1]) then
    raise exception 'Project access denied.' using errcode='42501';
  end if;
  select t into task_row from public.devug_workspaces w,jsonb_array_elements(w.document->'tasks') t
    where w.owner_id=devug_private.owner_id() and t->>'id'=parts[2] and t->>'project'=parts[1];
  if task_row is null then raise exception 'Task does not exist in this project.'; end if;
  file_size:=(new.metadata->>'size')::bigint;
  mime:=new.metadata->>'mimetype';
  if file_size is null or file_size<0 or file_size>5242880 then raise exception 'File too large (max 5 MB)'; end if;
  if mime is null or mime not in ('image/png','image/jpeg','image/webp') or
    split_part(parts[3],'.',2)<>(case mime when 'image/png' then 'png' when 'image/jpeg' then 'jpg' else 'webp' end) then
    raise exception 'Only PNG, JPG or WebP';
  end if;
  -- Serialize concurrent uploads for the same task, including different users.
  perform pg_advisory_xact_lock(hashtextextended(parts[1]||'/'||parts[2],0));
  legacy_count:=jsonb_array_length(coalesce(task_row->'screenshots','[]'::jsonb));
  if (select count(*) from public.task_attachments where project_id=parts[1] and task_id=parts[2])+legacy_count>=3 then
    raise exception 'Max 3 images';
  end if;
  file_id:=split_part(parts[3],'.',1)::uuid;
  insert into public.task_attachments(id,task_id,project_id,path,uploaded_by,size)
    values(file_id,parts[2],parts[1],new.name,auth.uid(),file_size);
  return new;
end $$;
create trigger task_attachment_uploaded after insert on storage.objects
  for each row execute function devug_private.sync_task_attachment();
create trigger task_attachment_deleted after delete on storage.objects
  for each row execute function devug_private.sync_task_attachment();
alter publication supabase_realtime add table public.task_attachments;
-- Filtered DELETE payloads can omit project_id under RLS. The existing safe
-- project invalidation also refreshes attachments after every metadata change.
create trigger task_attachments_realtime after insert or update or delete on public.task_attachments
  for each row execute function devug_private.touch_project_events();

-- Existing screenshots keep their private bucket; members can remove them too.
create policy "Project members delete legacy screenshots" on storage.objects for delete to authenticated
using(bucket_id='devug-bug-screenshots' and public.devug_can_realtime_project((storage.foldername(name))[1]));
commit;
