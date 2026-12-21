-- From now, saves from apps before version 3 are refused. Older code deleted records of
-- collections it didn't know, so records of a collection added later would be lost to its
-- open tabs. The app that sends version 3 is live; older tabs must reload to save.
update private.app_requirements set min_client_version = 3;
