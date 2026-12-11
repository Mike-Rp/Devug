-- Screenshots remain private to the project; no public image URLs are stored.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('devug-bug-screenshots','devug-bug-screenshots',false,5242880,array['image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy "Project screenshot reads" on storage.objects for select to authenticated
using(bucket_id='devug-bug-screenshots' and public.devug_can_realtime_project((storage.foldername(name))[1]));
create policy "Project screenshot uploads" on storage.objects for insert to authenticated
with check(bucket_id='devug-bug-screenshots' and (storage.foldername(name))[2]=(select auth.uid())::text
  and public.devug_can_realtime_project((storage.foldername(name))[1]));
create policy "Project screenshot upload cleanup" on storage.objects for delete to authenticated
using(bucket_id='devug-bug-screenshots' and (storage.foldername(name))[2]=(select auth.uid())::text
  and public.devug_can_realtime_project((storage.foldername(name))[1]));
commit;
