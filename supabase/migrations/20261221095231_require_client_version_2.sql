-- From now, saves from apps before tanks could be archived (#12) are refused. Older
-- code would show an archived tank as an empty one, put wine in it, and delete tanks
-- that held wine. The app that sends version 2 is live; older tabs must reload to save.
update private.app_requirements set min_client_version = 2;
