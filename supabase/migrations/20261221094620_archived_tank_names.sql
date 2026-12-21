-- An archived tank keeps its name in its history, but tanks in use may take it: only
-- tanks in use need names of their own (2026-12-20). No record has archivedAt before
-- the app can archive tanks, so every name stays as it was.
alter table public.winery_records
  alter column vessel_name set expression as (
    case
      when collection = 'vessels' and data ->> 'archivedAt' is null
        then lower(btrim(data ->> 'name'))
    end
  );
