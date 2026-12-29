-- From now, saves from apps before version 7 are refused. A Treatment order lists its additions,
-- each added to its wine as it's ticked, and a treatment taken back stays on record, marked. Older
-- code showed such an order as a plain treatment it could mark done without adding anything, and
-- counted a taken-back treatment as still on the wine. The app that sends version 7 is live; older
-- tabs must reload to save.
update private.app_requirements set min_client_version = 7;
