-- VSBIL Business Suite Realtime V1
-- Run in the Supabase SQL editor after database/business_suite.sql.
-- The server forwards only change metadata to the authenticated owner; row
-- contents are reloaded through the existing owner-scoped REST endpoints.

do $$
declare
  table_name text;
  business_tables text[] := array[
    'business_shops',
    'inventory_products',
    'inventory_stock_movements',
    'business_invoices',
    'landlord_properties',
    'landlord_tenants',
    'landlord_payments',
    'church_offerings',
    'funeral_campaigns'
  ];
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise exception 'Supabase publication supabase_realtime is missing; enable Realtime in Supabase first.';
  end if;

  foreach table_name in array business_tables loop
    if to_regclass(format('public.%I', table_name)) is not null then
      execute format('alter table public.%I replica identity full', table_name);
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end if;
  end loop;
end
$$;
