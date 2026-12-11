begin;
alter table public.task_attachments add column kind text not null default 'image' check(kind in ('image','markdown')),
  add column name text;
alter table public.task_attachments add constraint task_attachment_kind_size check(kind<>'markdown' or size<=1048576);
update public.task_attachments set name='Attachment.'||split_part(path,'.',array_length(string_to_array(path,'.'),1)) where name is null;
update storage.buckets set allowed_mime_types=array['image/png','image/jpeg','image/webp','text/markdown'],file_size_limit=5242880 where id='task-attachments';

-- Only the Edge Function can reserve a path, after validating the actual bytes.
-- A browser cannot bypass content validation by uploading to Storage directly.
drop policy "Project attachment uploads" on storage.objects;
create table devug_private.attachment_uploads (
  id uuid primary key,path text unique not null,project_id text not null,task_id text not null,
  actor uuid not null references auth.users(id),name text not null,kind text not null,
  size bigint not null,mime text not null,expires_at timestamptz not null default now()+interval '2 minutes'
);
revoke all on devug_private.attachment_uploads from public,anon,authenticated;
alter table devug_private.attachment_uploads enable row level security;
create function public.reserve_devug_attachment(p_actor uuid,p_id uuid,p_project text,p_task text,p_name text,p_kind text,p_size bigint,p_mime text) returns text
language plpgsql security definer set search_path='' as $$
declare doc jsonb; task_row jsonb; destination text; extension text;
begin
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id();
  if not exists(select 1 from public.devug_team_members where user_id=p_actor and active) or not devug_private.can_project(p_actor,p_project,doc) then raise exception 'Project access denied.' using errcode='42501'; end if;
  select t into task_row from jsonb_array_elements(doc->'tasks') t where t->>'id'=p_task and t->>'project'=p_project;
  if task_row is null then raise exception 'Task does not exist.'; end if;
  if p_project !~ '^[A-Za-z0-9_-]+$' or p_task !~ '^[A-Za-z0-9_-]+$' or coalesce(length(p_name),0) not between 1 and 255 or p_name ~ '[/\\]' then raise exception 'Invalid attachment path.'; end if;
  if p_kind not in ('image','markdown') or p_size<0 then raise exception 'Only PNG, JPG, WebP or .md files'; end if;
  if p_kind='markdown' then
    if p_size>1048576 then raise exception '.md files max 1 MB'; end if;
    if p_mime<>'text/markdown' or p_name !~* '\.md$' then raise exception 'Only PNG, JPG, WebP or .md files'; end if;
    extension:='md';
  else
    if p_size>5242880 then raise exception 'Images max 5 MB'; end if;
    if p_mime not in ('image/png','image/jpeg','image/webp') or p_name !~* '\.(png|jpe?g|webp)$' then raise exception 'Only PNG, JPG, WebP or .md files'; end if;
    extension:=case p_mime when 'image/png' then 'png' when 'image/jpeg' then 'jpg' else 'webp' end;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_project||'/'||p_task,0));
  delete from devug_private.attachment_uploads where expires_at<=now();
  if (select count(*) from public.task_attachments where project_id=p_project and task_id=p_task)
    +(select count(*) from devug_private.attachment_uploads where project_id=p_project and task_id=p_task)
    +jsonb_array_length(coalesce(task_row->'screenshots','[]'))>=5 then raise exception 'Max 5 attachments'; end if;
  destination:=p_project||'/'||p_task||'/'||p_id::text||'.'||extension;
  insert into devug_private.attachment_uploads(id,path,project_id,task_id,actor,name,kind,size,mime)
    values(p_id,destination,p_project,p_task,p_actor,p_name,p_kind,p_size,p_mime);
  return destination;
end $$;
create function public.cancel_devug_attachment(p_id uuid) returns void
language sql security definer set search_path='' as $$delete from devug_private.attachment_uploads where id=p_id$$;
revoke all on function public.reserve_devug_attachment(uuid,uuid,text,text,text,text,bigint,text),public.cancel_devug_attachment(uuid) from public,anon,authenticated;
grant execute on function public.reserve_devug_attachment(uuid,uuid,text,text,text,text,bigint,text),public.cancel_devug_attachment(uuid) to service_role;

create or replace function devug_private.sync_task_attachment() returns trigger
language plpgsql security definer set search_path='' as $$
declare ticket devug_private.attachment_uploads; doc jsonb;
begin
  if tg_op='DELETE' then
    if old.bucket_id='task-attachments' then delete from public.task_attachments where path=old.name; end if;
    return old;
  end if;
  if new.bucket_id<>'task-attachments' or new.metadata->>'size' is null then return new; end if;
  select * into ticket from devug_private.attachment_uploads where path=new.name and expires_at>now() for update;
  if ticket.id is null then raise exception 'Upload through the validated attachment endpoint.' using errcode='42501'; end if;
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id();
  if not exists(select 1 from public.devug_team_members where user_id=ticket.actor and active) or not devug_private.can_project(ticket.actor,ticket.project_id,doc)
    or not exists(select 1 from jsonb_array_elements(doc->'tasks') t where t->>'id'=ticket.task_id and t->>'project'=ticket.project_id) then raise exception 'Project access denied.' using errcode='42501'; end if;
  if (new.metadata->>'size')::bigint is distinct from ticket.size or new.metadata->>'mimetype' is distinct from ticket.mime then raise exception 'Invalid file content metadata.'; end if;
  insert into public.task_attachments(id,task_id,project_id,path,uploaded_by,size,kind,name)
    values(ticket.id,ticket.task_id,ticket.project_id,ticket.path,ticket.actor,ticket.size,ticket.kind,ticket.name);
  delete from devug_private.attachment_uploads where id=ticket.id;
  return new;
end $$;
commit;
