-- Work-order templates get a "work-order-templates" collection. Only owners
-- can change them; everyone in the winery reads them to start an order.
alter table public.winery_records drop constraint winery_records_collection_check;
alter table public.winery_records add constraint winery_records_collection_check check (
  collection in (
    'cellars', 'vessels', 'layout', 'cellar-sections', 'categories', 'varieties',
    'analysis-definitions', 'batches', 'lineage', 'work-orders',
    'treatment-products', 'inventory-lots', 'inventory-movements',
    'treatment-applications', 'plan-templates', 'fermentation-plans',
    'settings', 'quality-grades', 'sanitation-records', 'work-order-templates'
  )
);
