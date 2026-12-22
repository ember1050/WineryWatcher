-- From now, saves from apps before version 4 are refused. Older code dropped the fields
-- from a reading set it edited or copied. The app that sends version 4 is live; older tabs
-- must reload to save.
update private.app_requirements set min_client_version = 4;
