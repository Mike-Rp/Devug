-- Notifications stay recipient-specific in the workspace document. Never derive
-- their creation time from array position or from the time they are read.
begin;

-- Recover exact historical join times only where one redemption is unambiguous.
-- Older repeated joins without an audit timestamp retain their stable sequence.
update public.devug_workspaces w set document=jsonb_set(w.document,'{notifications}',coalesce((
  select jsonb_agg(n.item || jsonb_build_object('recipient',coalesce(n.item->>'recipient',w.owner_id::text),'sequence',n.position)
    || case when n.item ? 'created_at' or recovered.created_at is null then '{}'::jsonb else jsonb_build_object('created_at',recovered.created_at) end order by n.position)
  from jsonb_array_elements(coalesce(w.document->'notifications','[]')) with ordinality n(item,position)
  left join lateral (
    select min(r.redeemed_at) as created_at from public.devug_invite_redemptions r
    join public.devug_team_invites i on i.id=r.invite_id
    where r.user_id::text=n.item->>'who' and i.project_id=n.item->>'project' and n.item->>'kind'='invite'
    having count(*)=1 and (select count(*) from jsonb_array_elements(w.document->'notifications') sibling
      where sibling->>'who'=n.item->>'who' and sibling->>'project'=n.item->>'project' and sibling->>'kind'='invite')=1
  ) recovered on true
),'[]'::jsonb)),revision=w.revision+1;

create function devug_private.ordered_notifications(doc jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select coalesce(jsonb_agg(n order by (n->>'created_at')::timestamptz desc nulls last,(n->>'sequence')::bigint desc nulls last,n->>'id'),'[]'::jsonb)
  from jsonb_array_elements(coalesce(doc->'notifications','[]')) n
$$;

create function devug_private.stamp_notifications() returns trigger
language plpgsql security definer set search_path='' as $$
declare item jsonb; previous jsonb; entries jsonb:='[]'::jsonb; sequence_number bigint:=0; old_entries jsonb:='[]'::jsonb;
begin
  if tg_op='UPDATE' then old_entries:=coalesce(old.document->'notifications','[]'); end if;
  select coalesce(max((n->>'sequence')::bigint),0) into sequence_number from jsonb_array_elements(old_entries) n;
  for item in select value from jsonb_array_elements(coalesce(new.document->'notifications','[]')) loop
    select n into previous from jsonb_array_elements(old_entries) n where n->>'id'=item->>'id';
    if previous is null then
      sequence_number:=sequence_number+1;
      item:=(item-'created_at'-'sequence')||jsonb_build_object('created_at',clock_timestamp(),'sequence',sequence_number,'recipient',coalesce(item->>'recipient',new.owner_id::text));
    else
      -- A read/unread update cannot change chronology or ownership.
      item:=(item-'created_at'-'sequence'-'recipient') || jsonb_build_object('sequence',previous->'sequence','recipient',previous->'recipient')
        || case when previous ? 'created_at' then jsonb_build_object('created_at',previous->'created_at') else '{}'::jsonb end;
    end if;
    entries:=entries||jsonb_build_array(item);
  end loop;
  new.document:=jsonb_set(new.document,'{notifications}',devug_private.ordered_notifications(jsonb_build_object('notifications',entries)));
  return new;
end $$;
create trigger devug_notification_chronology before insert or update of document on public.devug_workspaces
  for each row execute function devug_private.stamp_notifications();

create or replace function public.load_devug_workspace() returns table(document jsonb,revision bigint)
language plpgsql security definer set search_path='' as $$ declare actor uuid:=auth.uid(); begin
  perform devug_private.require_member(actor);
  return query select jsonb_set(v.doc,'{notifications}',devug_private.ordered_notifications(v.doc)),w.revision
    from public.devug_workspaces w cross join lateral (select devug_private.view_document(actor,w.document) as doc) v
    where w.owner_id=devug_private.owner_id();
end $$;
revoke all on function devug_private.ordered_notifications(jsonb),devug_private.stamp_notifications() from public,anon,authenticated;
commit;
