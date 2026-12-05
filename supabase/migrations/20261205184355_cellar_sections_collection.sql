-- Sections drawn on cellar maps get a "cellar-sections" collection. Only
-- owners can change them, like the rest of the layout.
alter table public.winery_records drop constraint winery_records_collection_check;
alter table public.winery_records add constraint winery_records_collection_check check (
  collection in (
    'cellars', 'vessels', 'layout', 'cellar-sections', 'categories', 'varieties',
    'analysis-definitions', 'batches', 'lineage', 'work-orders',
    'treatment-products', 'inventory-lots', 'inventory-movements',
    'treatment-applications', 'plan-templates', 'fermentation-plans',
    'settings', 'quality-grades'
  )
);
