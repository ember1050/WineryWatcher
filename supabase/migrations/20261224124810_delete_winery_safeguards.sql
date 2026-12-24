-- Safer deletion of a winery (#19). The owner types its name, which the
-- server now checks as well. Every deletion is logged for good, and a copy of
-- everything in the winery is kept for 14 days, so a mistake can be undone by
-- hand (private.restore_winery). Copies older than that are removed whenever a
-- winery is deleted, and nightly (the next migration).

-- Who deleted which winery, and when. Kept for good; nothing from the winery
-- itself is in it beyond its name and how much it held.
create table private.winery_deletions (
  id bigint generated always as identity primary key,
  winery_id uuid not null,
  name text not null,
  deleted_by uuid,
  deleted_by_email text,
  deleted_at timestamptz not null default now(),
  records integer not null,
  members integer not null
);

-- Everything a deleted winery held, for 14 days.
create table private.deleted_wineries (
  deletion_id bigint primary key references private.winery_deletions (id),
  winery_id uuid not null,
  deleted_at timestamptz not null default now(),
  winery jsonb not null,
  members jsonb not null,
  invitations jsonb not null,
  -- Oldest first, as the app loads them.
  records jsonb not null,
  activity jsonb not null
);
create index deleted_wineries_winery on private.deleted_wineries (winery_id, deleted_at desc);

-- Not for the app: only the database's owner reads these.
alter table private.winery_deletions enable row level security;
alter table private.deleted_wineries enable row level security;
revoke all on private.winery_deletions, private.deleted_wineries from public, anon, authenticated;

-- Removes the copies kept longer than 14 days; returns how many went.
create function private.purge_deleted_wineries()
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from private.deleted_wineries where deleted_at < now() - interval '14 days' returning 1
  )
  select count(*)::integer from gone
$$;

-- Logs the deletion, keeps a copy of everything, then deletes the winery
-- (members, invites, records, and history go with it).
create function private.delete_winery_keeping_copy(p_winery_id uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_winery public.wineries;
  v_deletion bigint;
begin
  select * into v_winery from public.wineries w where w.id = p_winery_id for update;
  if not found then
    raise exception 'This winery no longer exists.' using errcode = 'P0002';
  end if;
  insert into private.winery_deletions (winery_id, name, deleted_by, deleted_by_email, records, members)
  values (
    p_winery_id,
    v_winery.name,
    p_user,
    (select u.email from auth.users u where u.id = p_user),
    (select count(*) from public.winery_records r where r.winery_id = p_winery_id),
    (select count(*) from public.winery_members m where m.winery_id = p_winery_id)
  )
  returning id into v_deletion;
  insert into private.deleted_wineries (deletion_id, winery_id, winery, members, invitations, records, activity)
  values (
    v_deletion,
    p_winery_id,
    to_jsonb(v_winery),
    coalesce((select jsonb_agg(to_jsonb(m)) from public.winery_members m where m.winery_id = p_winery_id), '[]'::jsonb),
    coalesce((select jsonb_agg(to_jsonb(i)) from public.winery_invitations i where i.winery_id = p_winery_id), '[]'::jsonb),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'collection', r.collection,
            'id', r.id,
            'data', r.data,
            'version', r.version,
            'created_at', r.created_at,
            'updated_at', r.updated_at,
            'updated_by', r.updated_by
          )
          order by r.seq
        )
        from public.winery_records r
        where r.winery_id = p_winery_id
      ),
      '[]'::jsonb
    ),
    coalesce((select jsonb_agg(to_jsonb(a) order by a.id) from public.winery_activity a where a.winery_id = p_winery_id), '[]'::jsonb)
  );
  delete from public.wineries w where w.id = p_winery_id;
  perform private.purge_deleted_wineries();
end;
$$;

-- What the app calls: owners only, with the winery's name typed exactly.
create function public.delete_winery(p_winery_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  if private.winery_role_of(p_winery_id) is distinct from 'owner' then
    raise exception 'Only owners can delete the winery.' using errcode = '42501';
  end if;
  if btrim(coalesce(p_name, '')) is distinct from (select btrim(w.name) from public.wineries w where w.id = p_winery_id) then
    raise exception 'Type the winery''s name exactly as it is to delete it.' using errcode = '22023';
  end if;
  perform private.delete_winery_keeping_copy(p_winery_id, v_user);
end;
$$;

revoke execute on function public.delete_winery(uuid, text) from public, anon;
grant execute on function public.delete_winery(uuid, text) to authenticated;

-- App versions before 5 call this one, without the name. Until the server
-- requires version 5, it keeps a copy too; that step drops it.
create or replace function public.delete_winery(p_winery_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  if private.winery_role_of(p_winery_id) is distinct from 'owner' then
    raise exception 'Only owners can delete the winery.' using errcode = '42501';
  end if;
  perform private.delete_winery_keeping_copy(p_winery_id, v_user);
end;
$$;

-- Brings back a winery deleted in the last 14 days, from the SQL editor:
--   select private.restore_winery('<winery id>');
-- Members whose accounts were deleted since stay out. Invitations aren't
-- brought back (owners invite again), and feedback sent from the winery stays
-- unlinked from it.
create function private.restore_winery(p_winery_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_copy private.deleted_wineries;
  v_record jsonb;
  v_user uuid;
begin
  select * into v_copy from private.deleted_wineries d
  where d.winery_id = p_winery_id
  order by d.deleted_at desc
  limit 1;
  if not found then
    raise exception 'No copy of winery % is kept.', p_winery_id using errcode = 'P0002';
  end if;
  if exists (select 1 from public.wineries w where w.id = p_winery_id) then
    raise exception 'Winery % exists already.', p_winery_id using errcode = '23505';
  end if;

  v_user := (v_copy.winery ->> 'created_by')::uuid;
  insert into public.wineries (id, name, revision, created_by, created_at, updated_at)
  values (
    p_winery_id,
    v_copy.winery ->> 'name',
    -- One past the last revision, so open apps load the winery afresh.
    (v_copy.winery ->> 'revision')::bigint + 1,
    case when exists (select 1 from auth.users u where u.id = v_user) then v_user end,
    (v_copy.winery ->> 'created_at')::timestamptz,
    now()
  );
  insert into public.winery_members (winery_id, user_id, role, display_name, email, joined_at)
  select m.winery_id, m.user_id, m.role, m.display_name, m.email, m.joined_at
  from jsonb_populate_recordset(null::public.winery_members, v_copy.members) m
  where exists (select 1 from auth.users u where u.id = m.user_id);
  -- One at a time, oldest first, so they load in the order they were saved.
  for v_record in select r from jsonb_array_elements(v_copy.records) with ordinality as e(r, n) order by n loop
    v_user := (v_record ->> 'updated_by')::uuid;
    insert into public.winery_records (winery_id, collection, id, data, version, created_at, updated_at, updated_by)
    values (
      p_winery_id,
      v_record ->> 'collection',
      v_record ->> 'id',
      v_record -> 'data',
      (v_record ->> 'version')::integer,
      (v_record ->> 'created_at')::timestamptz,
      (v_record ->> 'updated_at')::timestamptz,
      case when exists (select 1 from auth.users u where u.id = v_user) then v_user end
    );
  end loop;
  insert into public.winery_activity (id, winery_id, actor, actor_name, summary, changes, revision, request_id, result, created_at)
  overriding system value
  select
    a.id,
    a.winery_id,
    case when exists (select 1 from auth.users u where u.id = a.actor) then a.actor end,
    a.actor_name,
    a.summary,
    a.changes,
    a.revision,
    a.request_id,
    a.result,
    a.created_at
  from jsonb_populate_recordset(null::public.winery_activity, v_copy.activity) a;
  delete from private.deleted_wineries d where d.deletion_id = v_copy.deletion_id;
end;
$$;

revoke execute on function private.purge_deleted_wineries() from public, anon, authenticated;
revoke execute on function private.delete_winery_keeping_copy(uuid, uuid) from public, anon, authenticated;
revoke execute on function private.restore_winery(uuid) from public, anon, authenticated;
