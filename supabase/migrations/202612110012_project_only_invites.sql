-- Keep historical invite records, but expose only project-based admission.
begin;
alter function public.create_devug_invite(text,text,text,integer,integer) set schema devug_private;
alter function public.redeem_devug_invite(text,text) set schema devug_private;
revoke all on function devug_private.create_devug_invite(text,text,text,integer,integer),devug_private.redeem_devug_invite(text,text) from public,anon,authenticated;
create function public.create_devug_invite(p_kind text,p_name text default '',p_project text default null,p_max_uses integer default 1,p_hours integer default 48)
returns jsonb language plpgsql security definer set search_path='' as $$ begin
  if p_kind is distinct from 'project' or p_project is null then raise exception 'Invitations must belong to one project.' using errcode='22023'; end if;
  return devug_private.create_devug_invite('project',p_name,p_project,p_max_uses,p_hours);
end $$;
create function public.redeem_devug_invite(p_code text,p_kind text default 'project') returns jsonb
language plpgsql security definer set search_path='' as $$ begin
  if p_kind is distinct from 'project' then raise exception 'Invitations must belong to one project.' using errcode='22023'; end if;
  return devug_private.redeem_devug_invite(p_code,'project');
end $$;
revoke all on function public.create_devug_invite(text,text,text,integer,integer),public.redeem_devug_invite(text,text),public.inspect_devug_invite(text),public.inspect_devug_join_invite(text) from public,anon,authenticated;
grant execute on function public.create_devug_invite(text,text,text,integer,integer),public.redeem_devug_invite(text,text) to authenticated;
commit;
