-- Codes remain hashed for redemption; recoverable copies are encrypted in Supabase Vault.
begin;
alter table public.devug_team_invites add column reveal_secret_id uuid;
revoke all on vault.secrets,vault.decrypted_secrets from public,anon,authenticated;

create or replace function public.create_devug_invite(p_kind text,p_name text default '',p_project text default null,p_max_uses integer default 1,p_hours integer default 48)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare code text; i public.devug_team_invites; doc jsonb; begin
  perform devug_private.require_owner(auth.uid());
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
  if p_kind not in ('workspace','project') or p_hours not in (24,48,168) or p_max_uses not in (1,5,10) then raise exception 'Invalid invite options.'; end if;
  if p_kind='workspace' and (p_max_uses<>1 or length(trim(p_name)) not between 1 and 80) then raise exception 'Workspace invites need a name and are single use.'; end if;
  if p_kind='project' and not exists(select 1 from jsonb_array_elements(doc->'projects') p where p->>'id'=p_project) then raise exception 'Project not found.'; end if;
  if (select count(*) from public.devug_team_invites where kind='workspace' and revoked_at is null and expires_at>now() and uses<max_uses)>=10 and p_kind='workspace' then
    raise exception 'You have reached 10 active workspace invites. Revoke one first.';
  end if;
  loop
    code := lpad((((('x'||left(replace(gen_random_uuid()::text,'-',''),8))::bit(32)::bigint)%1000000))::text,6,'0');
    exit when not exists(select 1 from public.devug_team_invites where code_hash=encode(sha256(convert_to(code,'UTF8')),'hex'));
  end loop;
  insert into public.devug_team_invites(kind,project_id,name,code_hash,hint,max_uses,expires_at)
    values(p_kind,case when p_kind='project' then p_project end,coalesce(nullif(trim(p_name),''),'Project invitation'),
      encode(sha256(convert_to(code,'UTF8')),'hex'),right(code,3),p_max_uses,now()+make_interval(hours=>p_hours)) returning * into i;
  update public.devug_team_invites set reveal_secret_id=vault.create_secret(code,'devug-invite-'||i.id::text,'Owner-revealable Devug invitation')
    where id=i.id returning * into i;
  return jsonb_build_object('code',code,'invite',devug_private.invite_metadata(i));
end $$;

create function public.reveal_devug_invite(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare i public.devug_team_invites; original text; candidate text; prefix integer;
begin
  perform devug_private.require_owner(auth.uid());
  select * into i from public.devug_team_invites where id=p_id for update;
  if i.id is null then raise exception 'Invitation not found.'; end if;
  if i.revoked_at is not null or i.expires_at<=now() or i.uses>=i.max_uses then
    raise exception 'This invitation is no longer active. Generate a new code.';
  end if;
  if i.reveal_secret_id is not null then
    select decrypted_secret into original from vault.decrypted_secrets where id=i.reveal_secret_id;
  else
    -- Legacy codes retain three digits. The owner can verify the bounded 1,000 prefixes once.
    for prefix in 0..999 loop
      candidate := lpad(prefix::text,3,'0')||i.hint;
      if encode(sha256(convert_to(candidate,'UTF8')),'hex')=i.code_hash then original:=candidate; exit; end if;
    end loop;
    if original is not null then
      update public.devug_team_invites set reveal_secret_id=vault.create_secret(original,'devug-invite-'||i.id::text,'Owner-revealable Devug invitation') where id=i.id;
    end if;
  end if;
  if original is null or original !~ '^[0-9]{6}$' or encode(sha256(convert_to(original,'UTF8')),'hex')<>i.code_hash then
    raise exception 'This code cannot be revealed. Generate a new one.';
  end if;
  return original;
end $$;
revoke all on function public.reveal_devug_invite(uuid) from public,anon,authenticated;
grant execute on function public.reveal_devug_invite(uuid) to authenticated;
commit;
