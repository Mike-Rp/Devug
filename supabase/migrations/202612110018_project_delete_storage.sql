begin;
-- Deployment previews are normally writable only by the sync service. Grant the
-- Owner cleanup access only after the server has accepted fresh re-authentication
-- and locked this specific project for deletion.
create function public.devug_can_delete_project_files(p_project text) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid()=devug_private.owner_id() and exists(
  select 1 from devug_private.project_delete_jobs where project_id=p_project and actor=auth.uid())
$$;
revoke all on function public.devug_can_delete_project_files(text) from public,anon;
grant execute on function public.devug_can_delete_project_files(text) to authenticated;
create policy "Owner cleans files during confirmed project deletion" on storage.objects for delete to authenticated
 using(bucket_id in ('task-attachments','devug-bug-screenshots','project-flow-previews')
  and public.devug_can_delete_project_files((storage.foldername(name))[1]));
commit;
