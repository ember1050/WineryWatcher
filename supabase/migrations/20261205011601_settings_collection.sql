-- Winery-wide settings, such as the batch number format, are one record in a
-- new "settings" collection. Only owners can change them, because cellar
-- workers may write only the collections apply_winery_changes lists.
alter table public.winery_records drop constraint winery_records_collection_check;
alter table public.winery_records add constraint winery_records_collection_check check (
  collection in (
    'cellars', 'vessels', 'layout', 'categories', 'varieties',
    'analysis-definitions', 'batches', 'lineage', 'work-orders',
    'treatment-products', 'inventory-lots', 'inventory-movements',
    'treatment-applications', 'plan-templates', 'fermentation-plans',
    'settings'
  )
);
