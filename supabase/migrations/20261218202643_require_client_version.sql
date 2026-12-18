-- From now, saves from apps before the version check are refused (#7). The app that
-- sends version 1 is live; tabs still on older code, including any from before
-- density units (#6), must reload before they can save.
update private.app_requirements set min_client_version = 1;
