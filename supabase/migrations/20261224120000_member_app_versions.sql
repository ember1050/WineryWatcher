-- Each member's latest save says which version of the app made it (#7). Raising the minimum
-- refuses saves from older apps, and those changes are lost, so a release that raises it waits
-- until every member's latest save comes from the new version (supabase/README.md).
create table private.member_app_versions (
  winery_id uuid not null references public.wineries (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  client_version integer not null,
  saved_at timestamptz not null default now(),
  primary key (winery_id, user_id)
);
alter table private.member_app_versions enable row level security;
revoke all on private.member_app_versions from public, anon, authenticated;

create or replace function public.apply_winery_changes(
  p_winery_id uuid,
  p_changes jsonb,
  p_summary text default null,
  p_request_id uuid default null,
  p_client_version integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_role public.winery_role;
  v_actor_name text;
  v_revision bigint;
  v_prior jsonb;
  v_result jsonb;
  v_change jsonb;
  v_collection text;
  v_id text;
  v_op text;
  v_data jsonb;
  v_base integer;
  v_existing public.winery_records%rowtype;
  v_found boolean;
  v_version integer;
  v_versions jsonb := '[]'::jsonb;
  v_log jsonb := '[]'::jsonb;
  v_worker_collections constant text[] := array[
    'batches', 'lineage', 'work-orders', 'inventory-lots', 'inventory-movements',
    'treatment-applications', 'fermentation-plans', 'vessels'
  ];
  -- Lists an owner can open to cellar workers, each with the name the
  -- winery's settings record uses for it in "workerAdds".
  v_addable constant jsonb := '{"treatment-products": "treatmentProducts", "varieties": "varieties", "analysis-definitions": "analysisDefinitions", "list-items": "listItems"}';
  v_worker_adds jsonb := '[]'::jsonb;
begin
  -- Apps from before a change in what saved values mean must reload first (#7).
  if coalesce(p_client_version, 0) < (select r.min_client_version from private.app_requirements r) then
    raise exception 'WineryWatcher has been updated. Reload the page to keep saving.'
      using errcode = 'PT426';
  end if;

  select m.role, m.display_name into v_role, v_actor_name
  from public.winery_members m
  where m.winery_id = p_winery_id and m.user_id = v_user;
  if v_role is null then
    raise exception 'You''re not a member of this winery.' using errcode = '42501';
  end if;
  if v_role = 'viewer' then
    raise exception 'Viewers can''t change records.' using errcode = '42501';
  end if;
  if v_role = 'cellar_worker' then
    select coalesce(r.data -> 'workerAdds', '[]'::jsonb) into v_worker_adds
    from public.winery_records r
    where r.winery_id = p_winery_id and r.collection = 'settings' and r.id = 'winery';
    v_worker_adds := coalesce(v_worker_adds, '[]'::jsonb);
  end if;
  if jsonb_typeof(p_changes) is distinct from 'array' then
    raise exception 'There were no changes to save.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_changes) = 0 then
    raise exception 'There were no changes to save.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_changes) > 2000 then
    raise exception 'Too many changes in one save.' using errcode = '54000';
  end if;

  -- One save at a time per winery keeps versions and the revision in step.
  select w.revision into v_revision from public.wineries w where w.id = p_winery_id for update;

  if p_request_id is not null then
    select a.result into v_prior from public.winery_activity a
    where a.winery_id = p_winery_id and a.request_id = p_request_id;
    if v_prior is not null then
      return v_prior;
    end if;
  end if;

  for v_change in select value from jsonb_array_elements(p_changes) loop
    v_collection := v_change ->> 'collection';
    v_id := v_change ->> 'id';
    v_op := coalesce(v_change ->> 'op', 'upsert');
    v_data := v_change -> 'data';
    v_base := (v_change ->> 'baseVersion')::integer;

    if v_collection is null or v_id is null or v_op not in ('upsert', 'delete') then
      raise exception 'A change was malformed.' using errcode = '22023';
    end if;

    select * into v_existing from public.winery_records r
    where r.winery_id = p_winery_id and r.collection = v_collection and r.id = v_id
    for update;
    v_found := found;

    if v_role = 'cellar_worker' then
      if v_op = 'delete' then
        raise exception 'Only owners can delete records.' using errcode = '42501';
      end if;
      if v_collection = 'sanitation-records' then
        -- Workers add to the cleaning history; changing it stays with owners.
        if v_found then
          raise exception 'Only owners can change cleaning history.' using errcode = '42501';
        end if;
      elsif v_addable ? v_collection and v_worker_adds ? (v_addable ->> v_collection) then
        -- In a list an owner opened to them, cellar workers add new items only.
        if v_found then
          raise exception 'Only owners can change existing %.', replace(v_collection, '-', ' ')
            using errcode = '42501';
        end if;
      elsif not (v_collection = any (v_worker_collections)) then
        raise exception 'Only owners can change % settings.', replace(v_collection, '-', ' ')
          using errcode = '42501';
      end if;
      if v_collection = 'vessels' then
        if not v_found then
          raise exception 'Only owners can add tanks.' using errcode = '42501';
        end if;
        if (v_existing.data - 'batchId' - 'cleanliness' - 'lastSanitizedAt')
          is distinct from (v_data - 'batchId' - 'cleanliness' - 'lastSanitizedAt') then
          raise exception 'Only owners can edit tank details.' using errcode = '42501';
        end if;
      end if;
    end if;

    if v_op = 'delete' then
      if v_found then
        if v_base is distinct from v_existing.version then
          raise exception 'Someone else changed this record.' using
            errcode = 'PT409',
            detail = jsonb_build_object('collection', v_collection, 'id', v_id)::text;
        end if;
        delete from public.winery_records r
        where r.winery_id = p_winery_id and r.collection = v_collection and r.id = v_id;
        v_log := v_log || jsonb_build_object('collection', v_collection, 'id', v_id, 'op', 'delete');
      end if;
      continue;
    end if;

    if v_data is null or jsonb_typeof(v_data) <> 'object' then
      raise exception 'A record was malformed.' using errcode = '22023';
    end if;

    if v_found then
      if v_base is distinct from v_existing.version then
        raise exception 'Someone else changed this record.' using
          errcode = 'PT409',
          detail = jsonb_build_object('collection', v_collection, 'id', v_id)::text;
      end if;
      update public.winery_records r
        set data = v_data, version = r.version + 1, updated_at = now(), updated_by = v_user
        where r.winery_id = p_winery_id and r.collection = v_collection and r.id = v_id
        returning r.version into v_version;
    else
      if v_base is not null then
        raise exception 'Someone else deleted this record.' using
          errcode = 'PT409',
          detail = jsonb_build_object('collection', v_collection, 'id', v_id)::text;
      end if;
      insert into public.winery_records (winery_id, collection, id, data, updated_by)
        values (p_winery_id, v_collection, v_id, v_data, v_user)
        returning version into v_version;
    end if;

    v_versions := v_versions || jsonb_build_object(
      'collection', v_collection, 'id', v_id, 'version', v_version
    );
    v_log := v_log || jsonb_build_object(
      'collection', v_collection,
      'id', v_id,
      'op', case when v_found then 'update' else 'insert' end
    );
  end loop;

  update public.wineries w
    set revision = w.revision + 1, updated_at = now()
    where w.id = p_winery_id
    returning w.revision into v_revision;
  v_result := jsonb_build_object('revision', v_revision, 'versions', v_versions);
  insert into public.winery_activity (
    winery_id, actor, actor_name, summary, changes, revision, request_id, result
  )
  values (
    p_winery_id,
    v_user,
    v_actor_name,
    left(coalesce(nullif(btrim(p_summary), ''), 'Records updated'), 300),
    v_log,
    v_revision,
    p_request_id,
    v_result
  );
  -- Which version of the app this member last saved with, so a release can wait to raise the
  -- minimum until everyone has moved to the new version.
  insert into private.member_app_versions (winery_id, user_id, client_version, saved_at)
    values (p_winery_id, v_user, coalesce(p_client_version, 0), now())
    on conflict (winery_id, user_id) do update
      set client_version = excluded.client_version, saved_at = excluded.saved_at;
  return v_result;
end;
$$;

notify pgrst, 'reload schema';
