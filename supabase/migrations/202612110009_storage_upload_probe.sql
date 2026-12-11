-- Storage probes INSERT permissions with incomplete metadata, then rolls back.
-- Validate/register only the final object, including completion as Storage's role.
begin;
create or replace function devug_private.sync_task_attachment() returns trigger
language plpgsql security definer set search_path='' as $$
declare parts text[]; task_row jsonb; doc jsonb; actor uuid; file_size bigint; mime text; legacy_count int; file_id uuid;
begin
  if tg_op='DELETE' then
    if old.bucket_id='task-attachments' then delete from public.task_attachments where path=old.name; end if;
    return old;
  end if;
  if new.bucket_id<>'task-attachments' then return new; end if;
  -- The bucket still enforces MIME and byte limits while streaming the body.
  if new.metadata->>'size' is null then return new; end if;
  parts:=string_to_array(new.name,'/');
  if cardinality(parts)<>3 or parts[1]='' or parts[2]='' or
    parts[3] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$' then
    raise exception 'Invalid task attachment path.';
  end if;
  -- The final Storage write can run as its service role. Use the original
  -- owner recorded by Storage, while ordinary callers always use their session.
  actor:=coalesce(auth.uid(),nullif(new.owner_id,'')::uuid,new.owner);
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id();
  if actor is null or not exists(select 1 from public.devug_team_members where user_id=actor and active)
    or not devug_private.can_project(actor,parts[1],doc) then
    raise exception 'Project access denied.' using errcode='42501';
  end if;
  select t into task_row from jsonb_array_elements(doc->'tasks') t where t->>'id'=parts[2] and t->>'project'=parts[1];
  if task_row is null then raise exception 'Task does not exist in this project.'; end if;
  file_size:=(new.metadata->>'size')::bigint;
  mime:=new.metadata->>'mimetype';
  if file_size<0 or file_size>5242880 then raise exception 'File too large (max 5 MB)'; end if;
  if mime is null or mime not in ('image/png','image/jpeg','image/webp') or
    split_part(parts[3],'.',2)<>(case mime when 'image/png' then 'png' when 'image/jpeg' then 'jpg' else 'webp' end) then
    raise exception 'Only PNG, JPG or WebP';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(parts[1]||'/'||parts[2],0));
  file_id:=split_part(parts[3],'.',1)::uuid;
  legacy_count:=jsonb_array_length(coalesce(task_row->'screenshots','[]'::jsonb));
  if (select count(*) from public.task_attachments where project_id=parts[1] and task_id=parts[2] and id<>file_id)+legacy_count>=3 then
    raise exception 'Max 3 images';
  end if;
  insert into public.task_attachments(id,task_id,project_id,path,uploaded_by,size)
    values(file_id,parts[2],parts[1],new.name,actor,file_size)
    on conflict(path) do update set size=excluded.size;
  return new;
end $$;
drop trigger task_attachment_uploaded on storage.objects;
create trigger task_attachment_uploaded after insert or update of metadata on storage.objects
  for each row execute function devug_private.sync_task_attachment();
commit;
