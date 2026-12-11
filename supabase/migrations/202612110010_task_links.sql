-- Resolve deep links without exposing the contents of inaccessible tasks.
create function public.resolve_devug_task(p_task text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid(); doc jsonb; task jsonb;
begin
  if actor is null then raise exception 'Sign in is required.' using errcode='42501'; end if;
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id();
  select item into task from jsonb_array_elements(doc->'tasks') item where item->>'id'=p_task;
  if task is null then return jsonb_build_object('status','not_found'); end if;
  if exists(select 1 from public.devug_team_members where user_id=actor and active)
    and devug_private.can_project(actor,task->>'project',doc) then
    return jsonb_build_object('status','accessible');
  end if;
  return jsonb_build_object('status','forbidden');
end $$;
revoke all on function public.resolve_devug_task(text) from public,anon,authenticated;
grant execute on function public.resolve_devug_task(text) to authenticated;
