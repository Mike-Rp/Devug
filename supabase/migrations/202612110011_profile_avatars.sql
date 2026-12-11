begin;
alter table public.devug_team_members add column avatar_updated_at timestamptz, add column last_seen_at timestamptz, add column notification_preferences jsonb not null default '{"mentions":true,"activity":true}';
create or replace function devug_private.view_document(actor uuid, doc jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb := '{"schemaVersion":1}'::jsonb; collection text; entries jsonb;
begin
  foreach collection in array array['projects','tasks','prompts','checkins','notifications'] loop
    select coalesce(jsonb_agg(case when collection='prompts' then
      (item-'upvoted'-'upvotes') || jsonb_build_object('upvotes',(select count(*) from public.devug_prompt_votes v where v.prompt_id=item->>'id'),
        'upvoted',exists(select 1 from public.devug_prompt_votes v where v.prompt_id=item->>'id' and v.user_id=actor)) else item end),'[]'::jsonb)
      into entries from jsonb_array_elements(doc->collection) item where devug_private.can_read(actor,collection,item,doc);
    result := result || jsonb_build_object(collection,entries);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.name,'first',split_part(m.name,' ',1),'handle',m.handle,
    'role',case when m.user_id=devug_private.owner_id() then 'Owner' else 'Member' end,'joined',to_char(m.joined_at,'Mon FMDD'),
    'avatarVersion',m.avatar_updated_at,'lastSeen',m.last_seen_at,'notificationPreferences',case when m.user_id=actor then m.notification_preferences else null end,'color',m.color,'online',m.user_id=actor,'specialty',m.developer_role,'onboarded',m.profile_completed_at is not null) order by (m.user_id=devug_private.owner_id()) desc,m.joined_at),'[]'::jsonb)
    into entries from public.devug_team_members m where m.active;
  result := result || jsonb_build_object('members',entries);
  select coalesce(jsonb_agg(devug_private.invite_metadata(i) order by i.created_at desc),'[]'::jsonb) into entries
    from public.devug_team_invites i where i.kind='workspace' and actor=devug_private.owner_id();
  result := result || jsonb_build_object('invites',entries);
  select coalesce(jsonb_agg(devug_private.invite_metadata(i) order by i.created_at desc),'[]'::jsonb) into entries
    from public.devug_team_invites i where i.kind='project' and actor=devug_private.owner_id();
  return result || jsonb_build_object('codes',entries);
end $$;

create function public.update_devug_preferences(p_mentions boolean,p_activity boolean) returns void
language plpgsql security definer set search_path='' as $$ begin
perform devug_private.require_member(auth.uid());
update public.devug_team_members set notification_preferences=jsonb_build_object('mentions',p_mentions,'activity',p_activity) where user_id=auth.uid();
end $$;
revoke all on function public.update_devug_preferences(boolean,boolean) from public,anon,authenticated;
grant execute on function public.update_devug_preferences(boolean,boolean) to authenticated;
create function public.devug_avatar_visible(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
select exists(select 1 from public.devug_team_members a,public.devug_team_members b,public.devug_workspaces w
where a.user_id=auth.uid() and a.active and b.user_id=p_user and b.active and w.owner_id=devug_private.owner_id()
and (a.user_id=b.user_id or exists(select 1 from jsonb_array_elements(w.document->'projects') p where devug_private.can_project(a.user_id,p->>'id',w.document) and devug_private.can_project(b.user_id,p->>'id',w.document))))
$$;
revoke all on function public.devug_avatar_visible(uuid) from public,anon,authenticated;
grant execute on function public.devug_avatar_visible(uuid) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('avatars','avatars',false,2097152,array['image/webp']);
create policy "Shared teammates read avatars" on storage.objects for select to authenticated
using(bucket_id='avatars' and public.devug_avatar_visible((storage.foldername(name))[1]::uuid));
create policy "Own avatar upload" on storage.objects for insert to authenticated
with check(bucket_id='avatars' and name=auth.uid()::text||'/avatar.webp' and public.devug_avatar_visible(auth.uid()));
create policy "Own avatar replace" on storage.objects for update to authenticated
using(bucket_id='avatars' and name=auth.uid()::text||'/avatar.webp' and public.devug_avatar_visible(auth.uid()))
with check(bucket_id='avatars' and name=auth.uid()::text||'/avatar.webp' and public.devug_avatar_visible(auth.uid()));
create policy "Own avatar remove" on storage.objects for delete to authenticated
using(bucket_id='avatars' and name=auth.uid()::text||'/avatar.webp' and public.devug_avatar_visible(auth.uid()));
create function devug_private.sync_avatar() returns trigger
language plpgsql security definer set search_path='' as $$
declare object_name text; object_bucket text; actor uuid; target uuid;
begin
object_bucket:=case when tg_op='DELETE' then old.bucket_id else new.bucket_id end;
if object_bucket<>'avatars' then return null; end if;
object_name:=case when tg_op='DELETE' then old.name else new.name end;
if object_name !~ '^[0-9a-f-]{36}/avatar[.]webp$' then raise exception 'Invalid avatar path.'; end if;
target:=split_part(object_name,'/',1)::uuid;
if tg_op<>'DELETE' then
  if new.metadata->>'size' is null then return null; end if;
  actor:=coalesce(auth.uid(),new.owner_id::uuid,new.owner);
  if actor is distinct from target then raise exception 'Only your own avatar can be changed.' using errcode='42501'; end if;
  if (new.metadata->>'size')::bigint>2097152 or lower(coalesce(new.metadata->>'mimetype',''))<>'image/webp' then raise exception 'Avatars must be WebP images up to 2 MB.'; end if;
  update public.devug_team_members set avatar_updated_at=clock_timestamp() where user_id=target;
else
  update public.devug_team_members set avatar_updated_at=null where user_id=target;
end if;
return null;
end $$;
create trigger devug_avatar_uploaded after insert or update of metadata on storage.objects for each row execute function devug_private.sync_avatar();
create trigger devug_avatar_removed after delete on storage.objects for each row execute function devug_private.sync_avatar();
create function public.touch_devug_presence() returns void
language plpgsql security definer set search_path='' as $$ begin
update public.devug_team_members set last_seen_at=now() where user_id=auth.uid() and active and (last_seen_at is null or last_seen_at<now()-interval '2 minutes');
end $$;
revoke all on function public.touch_devug_presence() from public,anon,authenticated;
grant execute on function public.touch_devug_presence() to authenticated;
commit;
