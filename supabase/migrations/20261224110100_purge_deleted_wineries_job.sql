-- Copies of deleted wineries are kept for 14 days (the previous migration);
-- each night at 03:17 UTC, older ones are removed.
create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

select cron.schedule('purge-deleted-wineries', '17 3 * * *', 'select private.purge_deleted_wineries()');
