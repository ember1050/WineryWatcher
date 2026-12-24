-- From now, saves from apps before version 5 are refused. A wine can be in several tanks, a part in
-- each: older code would show the wine itself as waiting for a tank and let people put it in one,
-- and would finalize a planned rack or blend into several tanks as one into the first. The app
-- that sends version 5 is live; older tabs must reload to save.
update private.app_requirements set min_client_version = 5;

-- Deleting a winery now needs its name typed (#19); the version without it was kept for older apps.
drop function public.delete_winery(uuid);

notify pgrst, 'reload schema';
