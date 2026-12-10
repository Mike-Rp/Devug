-- Qualify JSON aliases so existing activity/comments can be edited safely.
begin;
create or replace function devug_private.check_authored(before_item jsonb,after_item jsonb,list_key text,author_key text,actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare entry jsonb; previous_entry jsonb;
begin
  if jsonb_typeof(after_item->list_key) is distinct from 'array' then raise exception 'Invalid % list.',list_key; end if;
  for entry in select e.value from jsonb_array_elements(after_item->list_key) e loop
    select e.value into previous_entry from jsonb_array_elements(coalesce(before_item->list_key,'[]')) e where e.value->>'id'=entry->>'id';
    if previous_entry is null and entry->>author_key is distinct from actor::text then raise exception 'Cannot impersonate another member.' using errcode='42501'; end if;
    if previous_entry is not null and entry is distinct from previous_entry and (entry->>author_key is distinct from previous_entry->>author_key or
      (previous_entry->>author_key<>actor::text and actor<>devug_private.owner_id())) then raise exception 'Cannot edit another member''s entry.' using errcode='42501'; end if;
  end loop;
  for previous_entry in select e.value from jsonb_array_elements(coalesce(before_item->list_key,'[]')) e loop
    if previous_entry->>author_key<>actor::text and actor<>devug_private.owner_id() and not exists(select 1 from jsonb_array_elements(after_item->list_key) e where e.value->>'id'=previous_entry->>'id') then
      raise exception 'Cannot delete another member''s entry.' using errcode='42501'; end if;
  end loop;
end $$;
commit;
