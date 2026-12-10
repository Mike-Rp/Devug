-- Owner-issued project invitations admit new people as Members of that project only.
begin;
create or replace function public.redeem_devug_invite(p_code text,p_kind text default 'workspace') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); status jsonb; i public.devug_team_invites; doc jsonb; p jsonb; owner_uuid uuid := devug_private.owner_id(); begin
  if actor is null then raise exception 'Sign in before redeeming an invite.' using errcode='42501'; end if;
  if not exists(select 1 from auth.users u where u.id=actor and u.email_confirmed_at is not null)
    and not exists(select 1 from auth.identities identity_row where identity_row.user_id=actor and identity_row.provider='github') then
    raise exception 'Confirm your email before joining the workspace.' using errcode='42501'; end if;
  if p_kind not in ('workspace','project') then raise exception 'Invalid invite type.'; end if;

  status := devug_private.inspect_invite(p_code,p_kind);
  if status->>'status'<>'valid' then return status; end if;
  select document into doc from public.devug_workspaces where owner_id=owner_uuid for update;
  select * into i from public.devug_team_invites where code_hash=encode(sha256(convert_to(p_code,'UTF8')),'hex') and kind=p_kind for update;
  if i.id is null or i.revoked_at is not null or i.expires_at<=now() or i.uses>=i.max_uses then return jsonb_build_object('status','invalid'); end if;
  if p_kind='workspace' then
    if exists(select 1 from public.devug_team_members where user_id=actor and active) then return jsonb_build_object('status','already_member'); end if;
  else
    select item into p from jsonb_array_elements(doc->'projects') item where item->>'id'=i.project_id;
    if p is null then return jsonb_build_object('status','invalid'); end if;
    if devug_private.can_project(actor,i.project_id,doc) and exists(select 1 from public.devug_team_members where user_id=actor and active) then return jsonb_build_object('status','already_member','project',p); end if;
  end if;
  if exists(select 1 from public.devug_invite_redemptions where invite_id=i.id and user_id=actor) then return jsonb_build_object('status','invalid'); end if;
  perform devug_private.profile(actor);
  if p_kind='project' then
    p := p || jsonb_build_object('members',(p->'members')||jsonb_build_array(actor::text),'joined',coalesce(p->'joined','{}')||jsonb_build_object(actor::text,to_char(now(),'Mon FMDD')));
    doc := jsonb_set(doc,'{projects}',(select jsonb_agg(case when item->>'id'=i.project_id then p else item end) from jsonb_array_elements(doc->'projects') item));
  end if;
  insert into public.devug_invite_redemptions(invite_id,user_id) values(i.id,actor);
  update public.devug_team_invites set uses=uses+1 where id=i.id;
  update public.devug_workspaces set document=doc,revision=revision+1,updated_at=now() where owner_id=owner_uuid;
  return jsonb_build_object('status','joined','project',p);
end $$;

create function public.inspect_devug_project_invite(p_code text) returns jsonb
language sql security definer set search_path = '' as $$ select devug_private.inspect_invite(p_code,'project') $$;
revoke all on function public.inspect_devug_project_invite(text) from public,anon,authenticated;
grant execute on function public.inspect_devug_project_invite(text) to anon,authenticated;
create function public.inspect_devug_join_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare invite_kind text; result jsonb;
begin
  select kind into invite_kind from public.devug_team_invites where code_hash=encode(sha256(convert_to(coalesce(p_code,''),'UTF8')),'hex');
  invite_kind := coalesce(invite_kind,'workspace');
  result := devug_private.inspect_invite(p_code,invite_kind);
  return result || jsonb_build_object('kind',invite_kind);
end $$;
revoke all on function public.inspect_devug_join_invite(text) from public,anon,authenticated;
grant execute on function public.inspect_devug_join_invite(text) to anon,authenticated;
commit;
