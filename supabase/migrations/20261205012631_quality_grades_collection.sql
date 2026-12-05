-- Quality grades become an editable list in a new "quality-grades"
-- collection. Only owners can change them.
alter table public.winery_records drop constraint winery_records_collection_check;
alter table public.winery_records add constraint winery_records_collection_check check (
  collection in (
    'cellars', 'vessels', 'layout', 'categories', 'varieties',
    'analysis-definitions', 'batches', 'lineage', 'work-orders',
    'treatment-products', 'inventory-lots', 'inventory-movements',
    'treatment-applications', 'plan-templates', 'fermentation-plans',
    'settings', 'quality-grades'
  )
);
