# Supabase backend

The shared-winery beta stores each winery's records in a Supabase Postgres
project. The migrations in `migrations/` are the source of truth for the
schema; apply new ones in filename order.

## Design

- `winery_records` holds one row per app record (tank, batch, work order, and
  so on) as JSON, with a `version` that increases on every change. Generated
  columns let the database enforce unique tank names and batch numbers and at
  most one active batch per tank.
- Row-level security lets members read only their own wineries. Nobody can
  write to the tables directly: every change goes through
  `apply_winery_changes`, which checks the member's role and each record's
  version, applies the whole save in one transaction, and logs it in
  `winery_activity`.
- Roles: owners can change everything; cellar workers can record batch work,
  work orders, treatments, and stock but not settings or tank details;
  viewers are read-only. Owners can let cellar workers add treatment
  products, varieties, or analyses (`workerAdds` in the settings record);
  workers add new items only.
- Invite links carry a random token. Only its SHA-256 hash is stored, and a
  link works once.
- Saves carry the app's version (`p_client_version`). `apply_winery_changes`
  refuses a save from a version below `private.app_requirements.min_client_version`
  with `PT426` and stores nothing of it, so a tab still running older code
  can't save values that now mean something else; the app asks for a reload.
  Raise the minimum only once the app sending the new version is live, and
  everyone has moved to it (below, and `docs/architecture.md`, "New versions
  and old tabs"). Each save records the version it came from and when, one row
  a member, in `private.member_app_versions`.
- Owners can delete a winery (`delete_winery`), typing its name, which the
  server checks too. It removes the winery's members, invites, records, and
  history; members who still have it open are told it is gone the next time
  the app checks for changes. Each deletion is logged for good in
  `private.winery_deletions`, and a copy of everything is kept in
  `private.deleted_wineries` for 14 days. Older copies go nightly (the
  `purge-deleted-wineries` cron job) and whenever another winery is deleted.
- Supabase's security advisor warns that the `public` functions can be called
  by signed-in users. That's intended: they are the app's API, and each one
  checks the caller's sign-in, membership, and role. Policy helpers live in
  the `private` schema, which the API doesn't expose.

## Apply migrations

With the [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
supabase link --project-ref mvfysqrzyvklqztfaxwb
supabase db push
```

Or paste each new migration into the dashboard's SQL editor in order.

## Check the backend

`scripts/check-backend.mjs` signs in as temporary owner, cellar worker,
viewer, and outsider accounts and checks permissions, conflicts, and
invitations against the real project, then deletes everything it created.
It needs the project's secret key, which must never be committed:

```bash
SUPABASE_SECRET_KEY=sb_secret_... node scripts/check-backend.mjs
```

## Raise the app's minimum version

A refused save is a change someone has to save again. Apps from version 5.1.0
keep it in that browser and offer it after the reload; older ones lose it. So
the minimum waits for people.
Once the new app is live, see which version each member last saved with:

```sql
select w.name as winery, m.display_name, m.role, v.client_version, v.saved_at
from public.winery_members m
join public.wineries w on w.id = m.winery_id
left join private.member_app_versions v
  on v.winery_id = m.winery_id and v.user_id = m.user_id
order by v.saved_at desc nulls last;
```

Raise it when every member's latest save is from the new version, or more
than a week old, or there is none, with a migration:
`update private.app_requirements set min_client_version = N;`.

## Restore a deleted winery

Within 14 days of a deletion, from the dashboard's SQL editor, and only with
the winery owner's OK:

```sql
select winery_id, name, deleted_by_email, deleted_at
from private.winery_deletions order by deleted_at desc;

select private.restore_winery('<winery id>');
```

It brings back the winery, its members (but not accounts deleted since), its
records in the order they were saved, and its history. Invitations aren't
restored, and feedback sent from it stays unlinked.

## Backups

The Free plan keeps no backups, so a nightly job in a separate private
repository copies the `public` and `private` schemas with `pg_dump`: their
tables and functions, and every winery's records. Each copy is restored into
a throwaway database before it's kept, and a run that can't copy or restore
fails loudly. Sign-in accounts aren't copied.

The job connects as `winerywatcher_backup`
(`migrations/20261218214845_backup_role.sql`), a login that can read every
table but change nothing. Its password is kept only in that repository's
secrets. Restoring is done by hand: into a throwaway database first, and
never over the live records without the owner's OK.
