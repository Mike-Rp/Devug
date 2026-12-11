begin;
create table devug_private.record_imports (
  id uuid primary key, actor uuid not null, entity text not null, project_id text not null,
  created_at timestamptz not null default clock_timestamp(), result jsonb not null, undone boolean not null default false
);
alter table devug_private.record_imports enable row level security;
revoke all on devug_private.record_imports from public,anon,authenticated;

create function public.import_devug_records(p_entity text,p_project text,p_rows jsonb,p_import_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();doc jsonb;project jsonb;previous devug_private.record_imports;entry jsonb;raw jsonb;item jsonb;
  changes jsonb:='[]';created jsonb:='[]';failed jsonb:='[]';prefix text;next_id bigint;task_id text;row_key text;reason text;
  title text;remarks text;kind text;state text;priority text;assignee text;due text;result jsonb;row_keys text[]:='{}';
begin
  perform devug_private.require_member(actor);
  if p_entity is distinct from 'task' then raise exception 'This entity is not configured for import.';end if;
  if p_import_id is null or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 100 or pg_column_size(p_rows)>2097152 then raise exception 'Import must contain 1 to 100 records, max 2 MB.';end if;
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
  if not devug_private.can_project(actor,p_project,doc) then raise exception 'Project access denied.' using errcode='42501';end if;
  select * into previous from devug_private.record_imports where id=p_import_id;
  if found then
    if previous.actor<>actor or previous.project_id<>p_project or previous.entity<>p_entity then raise exception 'Invalid import ID.' using errcode='42501';end if;
    if previous.undone then raise exception 'This import was already undone. Start a new import.';end if;
    return previous.result;
  end if;
  select value into project from jsonb_array_elements(doc->'projects') where value->>'id'=p_project;
  if project is null then raise exception 'Project not found.';end if;
  prefix:=project->>'prefix';
  select coalesce(max(substring(t->>'id' from length(prefix)+2)::bigint),0)+1 into next_id
    from jsonb_array_elements(doc->'tasks') t where left(t->>'id',length(prefix)+1)=prefix||'-' and substring(t->>'id' from length(prefix)+2)~'^[0-9]{1,12}$';
  for entry in select value from jsonb_array_elements(p_rows) loop
    raw:=entry->'values';row_key:=entry->>'key';reason:=null;
    if jsonb_typeof(raw) is distinct from 'object' or coalesce(length(row_key),0) not between 1 and 100 or row_key=any(row_keys) then raise exception 'Invalid import row key.';end if;
    row_keys:=array_append(row_keys,row_key);
    if exists(select 1 from jsonb_each(raw) where jsonb_typeof(value)<>'string') then reason:='Fields must contain text values.';end if;
    title:=btrim(regexp_replace(coalesce(raw->>'title',''),'[[:cntrl:]]','','g'));
    remarks:=replace(replace(coalesce(raw->>'description',''),chr(13)||chr(10),chr(10)),chr(13),chr(10));
    remarks:=regexp_replace(remarks,'[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]','','g');
    kind:=coalesce(nullif(raw->>'type',''),'Feature');state:=coalesce(nullif(raw->>'status',''),'To Do');priority:=coalesce(nullif(raw->>'priority',''),'Medium');
    assignee:=nullif(btrim(raw->>'assignee'),'');due:=coalesce(nullif(btrim(raw->>'due'),''),'');
    if length(title) not between 3 and 500 then reason:='Title must be 3 to 500 characters.';
    elsif length(remarks)>50000 then reason:='Remarks max 50,000 characters.';
    elsif kind not in ('Feature','Bug','Change','Improvement') then reason:='Choose a valid type.';
    elsif state not in ('To Do','In Progress','Review','Done') then reason:='Choose a valid status.';
    elsif priority not in ('Urgent','High','Medium','Low') then reason:='Choose a valid priority.';
    elsif assignee is not null and (not project->'members' @> jsonb_build_array(assignee) or not exists(select 1 from public.devug_team_members where user_id::text=assignee and active)) then reason:='Assignee is not a project member.';
    end if;
    if due<>'' then begin
      if due!~'^\d{4}-\d{2}-\d{2}$' or to_char(due::date,'YYYY-MM-DD')<>due then reason:='Due date must be YYYY-MM-DD.';end if;
    exception when others then reason:='Due date must be a valid date.';end;end if;
    if reason is not null then failed:=failed||jsonb_build_array(jsonb_build_object('key',row_key,'reason',reason));continue;end if;
    task_id:=prefix||'-'||next_id;next_id:=next_id+1;
    item:=jsonb_strip_nulls(jsonb_build_object('id',task_id,'project',p_project,'title',title,'description',remarks,'type',kind,'status',state,'priority',priority,'assignee',assignee,'due',due,
      'reporter',actor::text,'importId',p_import_id::text,'severity',case when kind='Bug' then 'High' end,'commits','[]'::jsonb,'comments','[]'::jsonb,
      'activity',jsonb_build_array(jsonb_build_object('id',gen_random_uuid()::text,'who',actor::text,'text','created this task','when','just now')),
      'doneAt',case when state='Done' then to_char(current_date,'Mon FMDD') end,'completedBy',case when state='Done' then actor::text end,'fixedBy',case when state='Done' and kind='Bug' then actor::text end));
    if kind='Bug' then item:=item||jsonb_build_object('steps','[]'::jsonb);end if;
    changes:=changes||jsonb_build_array(jsonb_build_object('collection','tasks','id',task_id,'before',null,'after',item));
    created:=created||jsonb_build_array(jsonb_build_object('key',row_key,'id',task_id));
  end loop;
  if jsonb_array_length(changes)>0 then perform public.apply_devug_changes(changes);end if;
  result:=jsonb_build_object('importId',p_import_id,'created',created,'failed',failed);
  insert into devug_private.record_imports(id,actor,entity,project_id,result) values(p_import_id,actor,p_entity,p_project,result);
  return result;
end $$;

create function public.undo_devug_import(p_import_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();batch devug_private.record_imports;doc jsonb;record jsonb;changes jsonb:='[]';begin
  perform devug_private.require_member(actor);
  select document into doc from public.devug_workspaces where owner_id=devug_private.owner_id() for update;
  select * into batch from devug_private.record_imports where id=p_import_id for update;
  if not found or batch.actor<>actor then raise exception 'Import access denied.' using errcode='42501';end if;
  if batch.undone then return;end if;
  if clock_timestamp()>batch.created_at+interval '30 seconds' then raise exception 'Undo expired after 30 seconds.';end if;
  if not devug_private.can_project(actor,batch.project_id,doc) then raise exception 'Project access denied.' using errcode='42501';end if;
  for record in select t from jsonb_array_elements(doc->'tasks') t where t->>'importId'=p_import_id::text and t->>'reporter'=actor::text and t->>'project'=batch.project_id
    and exists(select 1 from jsonb_array_elements(batch.result->'created') ids where ids->>'id'=t->>'id') loop
    changes:=changes||jsonb_build_array(jsonb_build_object('collection','tasks','id',record->>'id','before',record,'after',null));
  end loop;
  if jsonb_array_length(changes)>0 then perform public.apply_devug_changes(changes);end if;
  update devug_private.record_imports set undone=true where id=p_import_id;
end $$;
revoke all on function public.import_devug_records(text,text,jsonb,uuid),public.undo_devug_import(uuid) from public,anon;
grant execute on function public.import_devug_records(text,text,jsonb,uuid),public.undo_devug_import(uuid) to authenticated;
commit;
