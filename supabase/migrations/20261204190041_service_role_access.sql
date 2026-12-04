-- Maintenance scripts that use the project's secret key (such as
-- scripts/check-backend.mjs cleaning up its test winery) act as service_role.
-- New projects don't grant it table access by default.
grant select, insert, update, delete on
  public.wineries,
  public.winery_members,
  public.winery_invitations,
  public.winery_records,
  public.winery_activity,
  public.beta_feedback,
  public.client_errors
to service_role;
