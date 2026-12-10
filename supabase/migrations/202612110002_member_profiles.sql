-- Preferred usernames and developer specialties. These never grant permissions.
begin;
alter table public.devug_team_members add column developer_role text, add column profile_completed_at timestamptz;
-- Existing members keep access; only newly admitted members need first-sign-in setup.
update public.devug_team_members set profile_completed_at=now();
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
    'color',m.color,'online',m.user_id=actor,'specialty',m.developer_role,'onboarded',m.profile_completed_at is not null) order by (m.user_id=devug_private.owner_id()) desc,m.joined_at),'[]'::jsonb)
    into entries from public.devug_team_members m where m.active;
  result := result || jsonb_build_object('members',entries);
  select coalesce(jsonb_agg(devug_private.invite_metadata(i) order by i.created_at desc),'[]'::jsonb) into entries
    from public.devug_team_invites i where i.kind='workspace' and actor=devug_private.owner_id();
  result := result || jsonb_build_object('invites',entries);
  select coalesce(jsonb_agg(devug_private.invite_metadata(i) order by i.created_at desc),'[]'::jsonb) into entries
    from public.devug_team_invites i where i.kind='project' and actor=devug_private.owner_id();
  return result || jsonb_build_object('codes',entries);
end $$;
alter table public.devug_team_members add constraint devug_developer_role_valid check (
  developer_role is null or developer_role in ('Frontend','Backend','Full-stack','Mobile','Game development','DevOps / infrastructure','QA / testing','Other','Still exploring')
);
-- Older default handles may collide; uniqueness applies when a preferred profile is chosen.
create unique index devug_preferred_handle_unique on public.devug_team_members(lower(handle))
  where profile_completed_at is not null and developer_role is not null;

create function public.update_devug_profile(p_username text,p_specialty text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); username text := trim(p_username);
begin
  perform devug_private.require_member(actor);
  if username is null or username !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,23}$' then
    raise exception 'Use 3 to 24 letters, numbers, underscores or hyphens; start with a letter or number.';
  end if;
  if p_specialty is null or p_specialty not in ('Frontend','Backend','Full-stack','Mobile','Game development','DevOps / infrastructure','QA / testing','Other','Still exploring') then
    raise exception 'Choose your developer role, or Still exploring.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(61211002);
  if exists(select 1 from public.devug_team_members where user_id<>actor and lower(handle)=lower(username)) then
    raise exception 'That username is already taken. Try another one.' using errcode='23505';
  end if;
  update public.devug_team_members set name=username,handle=lower(username),developer_role=p_specialty,
    profile_completed_at=coalesce(profile_completed_at,now()) where user_id=actor;
end $$;
revoke all on function public.update_devug_profile(text,text) from public,anon,authenticated;
grant execute on function public.update_devug_profile(text,text) to authenticated;
commit;
