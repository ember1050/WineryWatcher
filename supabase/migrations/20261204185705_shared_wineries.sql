-- Shared wineries: membership, invitations, versioned records, and audit.
--
-- Every winery record (tank, batch, work order, ...) is one row in
-- winery_records, holding the app's JSON for that record. Key fields are
-- extracted into generated columns so the database enforces the rules that
-- matter across users: unique tank names and batch numbers, and at most one
-- active batch per tank. Members can only read their own wineries. All
-- writes go through security-definer functions that check the member's role
-- and the record's version, so concurrent edits never silently overwrite
-- each other.

create type public.winery_role as enum ('owner', 'cellar_worker', 'viewer');

-- Helpers used by policies and functions. The API doesn't expose this schema.
create schema private;
grant usage on schema private to authenticated;

create table public.wineries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  revision bigint not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.winery_members (
  winery_id uuid not null references public.wineries (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.winery_role not null,
  display_name text not null check (char_length(display_name) between 1 and 80),
  email text,
  joined_at timestamptz not null default now(),
  primary key (winery_id, user_id)
);

create index winery_members_user on public.winery_members (user_id);
create index wineries_created_by on public.wineries (created_by);

-- Invite links carry a random token; only its SHA-256 hash is stored.
create table public.winery_invitations (
  id uuid primary key default gen_random_uuid(),
  winery_id uuid not null references public.wineries (id) on delete cascade,
  token_hash text not null unique,
  role public.winery_role not null,
  display_name text not null check (char_length(display_name) between 1 and 80),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz
);

create index winery_invitations_winery on public.winery_invitations (winery_id);

create table public.winery_records (
  winery_id uuid not null references public.wineries (id) on delete cascade,
  collection text not null check (
    collection in (
      'cellars', 'vessels', 'layout', 'categories', 'varieties',
      'analysis-definitions', 'batches', 'lineage', 'work-orders',
      'treatment-products', 'inventory-lots', 'inventory-movements',
      'treatment-applications', 'plan-templates', 'fermentation-plans'
    )
  ),
  id text not null check (char_length(id) between 1 and 200),
  data jsonb not null check (
    jsonb_typeof(data) = 'object' and octet_length(data::text) <= 2000000
  ),
  version integer not null default 1,
  seq bigint generated always as identity,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  vessel_name text generated always as (
    case when collection = 'vessels' then lower(btrim(data ->> 'name')) end
  ) stored,
  batch_number text generated always as (
    case when collection = 'batches' then lower(btrim(data ->> 'number')) end
  ) stored,
  active_vessel_id text generated always as (
    case
      when collection = 'batches' and data ->> 'status' = 'active'
        then data ->> 'vesselId'
    end
  ) stored,
  primary key (winery_id, collection, id),
  constraint winery_records_batch_volume check (
    collection <> 'batches' or (data ->> 'currentVolumeL')::numeric >= 0
  ),
  constraint winery_records_vessel_capacity check (
    collection <> 'vessels' or (data ->> 'capacityL')::numeric > 0
  ),
  constraint winery_records_lot_quantity check (
    collection <> 'inventory-lots' or (data ->> 'currentQuantity')::numeric >= 0
  ),
  -- Deferred so one save can, for example, move a batch out of a tank and
  -- another into it in either order.
  constraint winery_records_unique_vessel_name exclude using btree (
    winery_id with =, vessel_name with =
  ) where (vessel_name is not null) deferrable initially deferred,
  constraint winery_records_unique_batch_number exclude using btree (
    winery_id with =, batch_number with =
  ) where (batch_number is not null) deferrable initially deferred,
  constraint winery_records_one_active_batch_per_vessel exclude using btree (
    winery_id with =, active_vessel_id with =
  ) where (active_vessel_id is not null) deferrable initially deferred
);

create index winery_records_order on public.winery_records (winery_id, seq);
create index winery_records_updated_by on public.winery_records (updated_by);

-- One row per save. request_id makes a retried save return its first result.
create table public.winery_activity (
  id bigint generated always as identity primary key,
  winery_id uuid not null references public.wineries (id) on delete cascade,
  actor uuid references auth.users (id) on delete set null,
  actor_name text,
  summary text not null,
  changes jsonb not null,
  revision bigint not null,
  request_id uuid,
  result jsonb not null,
  created_at timestamptz not null default now()
);

create index winery_activity_winery on public.winery_activity (winery_id, id desc);
create unique index winery_activity_request on public.winery_activity (winery_id, request_id)
  where request_id is not null;

create table public.beta_feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  winery_id uuid references public.wineries (id) on delete set null,
  message text not null check (char_length(message) between 1 and 4000),
  context jsonb not null default '{}'::jsonb check (octet_length(context::text) <= 20000),
  created_at timestamptz not null default now()
);

create table public.client_errors (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  stack text check (char_length(stack) <= 8000),
  context jsonb not null default '{}'::jsonb check (octet_length(context::text) <= 20000),
  created_at timestamptz not null default now()
);

-- Membership helpers. Security definer so policies on winery_members can use
-- them without recursing through their own RLS.
create function private.is_winery_member(p_winery_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.winery_members m
    where m.winery_id = p_winery_id and m.user_id = (select auth.uid())
  )
$$;

create function private.winery_role_of(p_winery_id uuid)
returns public.winery_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.winery_members m
  where m.winery_id = p_winery_id and m.user_id = (select auth.uid())
$$;

alter table public.wineries enable row level security;
alter table public.winery_members enable row level security;
alter table public.winery_invitations enable row level security;
alter table public.winery_records enable row level security;
alter table public.winery_activity enable row level security;
alter table public.beta_feedback enable row level security;
alter table public.client_errors enable row level security;

create policy "Members read their wineries" on public.wineries
  for select to authenticated using (private.is_winery_member(id));
create policy "Members read their winery's members" on public.winery_members
  for select to authenticated using (private.is_winery_member(winery_id));
create policy "Owners read their winery's invitations" on public.winery_invitations
  for select to authenticated using (private.winery_role_of(winery_id) = 'owner');
create policy "Members read their winery's records" on public.winery_records
  for select to authenticated using (private.is_winery_member(winery_id));
create policy "Members read their winery's activity" on public.winery_activity
  for select to authenticated using (private.is_winery_member(winery_id));
create policy "Users send their own feedback" on public.beta_feedback
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users report their own errors" on public.client_errors
  for insert to authenticated with check (user_id = (select auth.uid()));

-- Reads go through RLS; every change goes through the functions below.
revoke all on public.wineries, public.winery_members, public.winery_invitations,
  public.winery_records, public.winery_activity, public.beta_feedback,
  public.client_errors from anon, authenticated;
grant select on public.wineries, public.winery_members, public.winery_invitations,
  public.winery_records, public.winery_activity to authenticated;
grant insert on public.beta_feedback, public.client_errors to authenticated;

-- Returns the caller's user ID, or raises a friendly error when signed out.
create function private.require_user()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  return v_user;
end;
$$;

create function public.list_my_wineries()
returns table (winery_id uuid, name text, role public.winery_role, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select w.id, w.name, m.role, m.display_name
  from public.winery_members m
  join public.wineries w on w.id = m.winery_id
  where m.user_id = (select auth.uid())
  order by lower(w.name)
$$;

create function public.create_winery(p_name text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_name text := btrim(coalesce(p_name, ''));
  v_display_name text := btrim(coalesce(p_display_name, ''));
  v_winery uuid;
begin
  if char_length(v_name) not between 1 and 120 then
    raise exception 'Enter a winery name of up to 120 characters.' using errcode = '22023';
  end if;
  if char_length(v_display_name) not between 1 and 80 then
    raise exception 'Enter your name, up to 80 characters.' using errcode = '22023';
  end if;
  if (select count(*) from public.wineries w where w.created_by = v_user) >= 5 then
    raise exception 'Each account can create up to 5 wineries during the beta.'
      using errcode = '54000';
  end if;

  insert into public.wineries (name, created_by) values (v_name, v_user)
    returning id into v_winery;
  insert into public.winery_members (winery_id, user_id, role, display_name, email)
    select v_winery, v_user, 'owner', v_display_name, u.email
    from auth.users u where u.id = v_user;
  return v_winery;
end;
$$;

create function public.rename_winery(p_winery_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  perform private.require_user();
  if private.winery_role_of(p_winery_id) is distinct from 'owner' then
    raise exception 'Only owners can rename the winery.' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 120 then
    raise exception 'Enter a winery name of up to 120 characters.' using errcode = '22023';
  end if;
  update public.wineries
    set name = v_name, revision = revision + 1, updated_at = now()
    where id = p_winery_id;
end;
$$;

create function public.create_winery_invitation(
  p_winery_id uuid,
  p_role public.winery_role,
  p_display_name text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_display_name text := btrim(coalesce(p_display_name, ''));
  v_token text;
begin
  if private.winery_role_of(p_winery_id) is distinct from 'owner' then
    raise exception 'Only owners can invite members.' using errcode = '42501';
  end if;
  if char_length(v_display_name) not between 1 and 80 then
    raise exception 'Enter the person''s name, up to 80 characters.' using errcode = '22023';
  end if;
  if (
    select count(*) from public.winery_invitations i
    where i.winery_id = p_winery_id and i.accepted_at is null
      and i.revoked_at is null and i.expires_at > now()
  ) >= 50 then
    raise exception 'Revoke some open invitations before creating more.' using errcode = '54000';
  end if;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.winery_invitations (winery_id, token_hash, role, display_name, created_by)
  values (
    p_winery_id,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    p_role,
    v_display_name,
    v_user
  );
  return v_token;
end;
$$;

create function public.preview_winery_invitation(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_result jsonb;
begin
  select jsonb_build_object(
    'wineryId', w.id,
    'wineryName', w.name,
    'role', i.role,
    'displayName', i.display_name,
    'status', case
      when i.revoked_at is not null then 'revoked'
      when i.accepted_at is not null then 'accepted'
      when i.expires_at <= now() then 'expired'
      else 'open'
    end,
    'alreadyMember', exists (
      select 1 from public.winery_members m
      where m.winery_id = i.winery_id and m.user_id = v_user
    )
  )
  into v_result
  from public.winery_invitations i
  join public.wineries w on w.id = i.winery_id
  where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  return v_result;
end;
$$;

create function public.accept_winery_invitation(p_token text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_invitation public.winery_invitations%rowtype;
  v_display_name text := btrim(coalesce(p_display_name, ''));
begin
  select * into v_invitation from public.winery_invitations i
  where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
  for update;

  if not found then
    raise exception 'This invite link isn''t valid.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.winery_members m
    where m.winery_id = v_invitation.winery_id and m.user_id = v_user
  ) then
    return v_invitation.winery_id;
  end if;
  if v_invitation.revoked_at is not null then
    raise exception 'This invite was revoked. Ask the owner for a new link.' using errcode = '22023';
  end if;
  if v_invitation.accepted_at is not null then
    raise exception 'This invite was already used. Ask the owner for a new link.' using errcode = '22023';
  end if;
  if v_invitation.expires_at <= now() then
    raise exception 'This invite has expired. Ask the owner for a new link.' using errcode = '22023';
  end if;
  if char_length(v_display_name) = 0 then
    v_display_name := v_invitation.display_name;
  end if;
  if char_length(v_display_name) > 80 then
    raise exception 'Enter your name, up to 80 characters.' using errcode = '22023';
  end if;

  insert into public.winery_members (winery_id, user_id, role, display_name, email)
    select v_invitation.winery_id, v_user, v_invitation.role, v_display_name, u.email
    from auth.users u where u.id = v_user;
  update public.winery_invitations
    set accepted_by = v_user, accepted_at = now()
    where id = v_invitation.id;
  update public.wineries
    set revision = revision + 1, updated_at = now()
    where id = v_invitation.winery_id;
  return v_invitation.winery_id;
end;
$$;

create function public.revoke_winery_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_winery uuid;
begin
  perform private.require_user();
  select i.winery_id into v_winery from public.winery_invitations i where i.id = p_invitation_id;
  if v_winery is null or private.winery_role_of(v_winery) is distinct from 'owner' then
    raise exception 'Only owners can revoke invitations.' using errcode = '42501';
  end if;
  update public.winery_invitations
    set revoked_at = coalesce(revoked_at, now())
    where id = p_invitation_id and accepted_at is null;
end;
$$;

-- Owners can change anyone's role or name; members can change their own name.
create function public.update_winery_member(
  p_winery_id uuid,
  p_user_id uuid,
  p_role public.winery_role,
  p_display_name text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_caller_role public.winery_role := private.winery_role_of(p_winery_id);
  v_current public.winery_members%rowtype;
  v_display_name text := btrim(coalesce(p_display_name, ''));
begin
  select * into v_current from public.winery_members m
  where m.winery_id = p_winery_id and m.user_id = p_user_id
  for update;
  if not found or v_caller_role is null then
    raise exception 'That member isn''t part of this winery.' using errcode = '42501';
  end if;
  if v_caller_role <> 'owner' and (p_user_id <> v_user or p_role <> v_current.role) then
    raise exception 'Only owners can change other members or roles.' using errcode = '42501';
  end if;
  if char_length(v_display_name) not between 1 and 80 then
    raise exception 'Enter a name of up to 80 characters.' using errcode = '22023';
  end if;
  if v_current.role = 'owner' and p_role <> 'owner' and (
    select count(*) from public.winery_members m
    where m.winery_id = p_winery_id and m.role = 'owner'
  ) = 1 then
    raise exception 'A winery needs at least one owner.' using errcode = '22023';
  end if;
  update public.winery_members
    set role = p_role, display_name = v_display_name
    where winery_id = p_winery_id and user_id = p_user_id;
  update public.wineries
    set revision = revision + 1, updated_at = now()
    where id = p_winery_id;
end;
$$;

-- Owners can remove members; anyone can leave. The last owner can't.
create function public.remove_winery_member(p_winery_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_target_role public.winery_role;
begin
  if private.winery_role_of(p_winery_id) is distinct from 'owner' and p_user_id <> v_user then
    raise exception 'Only owners can remove other members.' using errcode = '42501';
  end if;
  select m.role into v_target_role from public.winery_members m
  where m.winery_id = p_winery_id and m.user_id = p_user_id;
  if v_target_role is null then
    return;
  end if;
  if v_target_role = 'owner' and (
    select count(*) from public.winery_members m
    where m.winery_id = p_winery_id and m.role = 'owner'
  ) = 1 then
    raise exception 'A winery needs at least one owner.' using errcode = '22023';
  end if;
  delete from public.winery_members where winery_id = p_winery_id and user_id = p_user_id;
  update public.wineries
    set revision = revision + 1, updated_at = now()
    where id = p_winery_id;
end;
$$;

create function public.get_winery_snapshot(p_winery_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.winery_role;
begin
  perform private.require_user();
  v_role := private.winery_role_of(p_winery_id);
  if v_role is null then
    raise exception 'You''re not a member of this winery.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'winery', (
      select jsonb_build_object('id', w.id, 'name', w.name, 'revision', w.revision)
      from public.wineries w where w.id = p_winery_id
    ),
    'role', v_role,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', m.user_id,
        'role', m.role,
        'displayName', m.display_name,
        'email', m.email,
        'joinedAt', m.joined_at
      ) order by m.joined_at)
      from public.winery_members m where m.winery_id = p_winery_id
    ), '[]'::jsonb),
    'records', coalesce((
      select jsonb_agg(jsonb_build_object(
        'collection', r.collection,
        'id', r.id,
        'data', r.data,
        'version', r.version
      ) order by r.seq)
      from public.winery_records r where r.winery_id = p_winery_id
    ), '[]'::jsonb)
  );
end;
$$;

-- Applies one save atomically. Each change is
--   { collection, id, op: 'upsert' | 'delete', data?, baseVersion? }
-- where baseVersion is the version the client last saw (null for a new
-- record). A stale baseVersion raises SQLSTATE PT409, which the API returns
-- as HTTP 409 so the client can reload instead of overwriting. Retrying with
-- the same p_request_id returns the first result without applying it again.
create function public.apply_winery_changes(
  p_winery_id uuid,
  p_changes jsonb,
  p_summary text default null,
  p_request_id uuid default null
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
begin
  select m.role, m.display_name into v_role, v_actor_name
  from public.winery_members m
  where m.winery_id = p_winery_id and m.user_id = v_user;
  if v_role is null then
    raise exception 'You''re not a member of this winery.' using errcode = '42501';
  end if;
  if v_role = 'viewer' then
    raise exception 'Viewers can''t change records.' using errcode = '42501';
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
      if not (v_collection = any (v_worker_collections)) then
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
  return v_result;
end;
$$;

-- Functions are callable only by signed-in users.
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function
  private.is_winery_member(uuid),
  private.winery_role_of(uuid),
  private.require_user(),
  public.list_my_wineries(),
  public.create_winery(text, text),
  public.rename_winery(uuid, text),
  public.create_winery_invitation(uuid, public.winery_role, text),
  public.preview_winery_invitation(text),
  public.accept_winery_invitation(text, text),
  public.revoke_winery_invitation(uuid),
  public.update_winery_member(uuid, uuid, public.winery_role, text),
  public.remove_winery_member(uuid, uuid),
  public.get_winery_snapshot(uuid),
  public.apply_winery_changes(uuid, jsonb, text, uuid)
to authenticated;

-- Clients listen for revision bumps and then reload the winery.
alter publication supabase_realtime add table public.wineries;
