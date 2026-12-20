-- A read-only login for the nightly backup (2026-12-18). It reads every table, past
-- row-level security, and can change nothing: no writes, and no access to the save
-- function. Its password is set outside migrations and kept only as the backup job's
-- secret.
create role winerywatcher_backup with login bypassrls connection limit 2;
grant pg_read_all_data to winerywatcher_backup;
