-- Reference catalog of common PC components used strictly to prefill
-- new component registration forms. Never implies physical stock.

create extension if not exists pg_trgm with schema extensions;

create table if not exists public.hardware_catalog (
  id uuid primary key default gen_random_uuid(),
  category public.component_category not null,
  manufacturer text not null,
  model text not null,
  display_name text not null,
  aliases text not null default '',
  specs jsonb not null default '{}'::jsonb,
  search_text text generated always as (
    lower(
      coalesce(manufacturer, '') || ' ' ||
      coalesce(model, '') || ' ' ||
      coalesce(display_name, '') || ' ' ||
      coalesce(aliases, '')
    )
  ) stored,
  created_at timestamptz not null default now(),
  constraint hardware_catalog_manufacturer_not_blank check (length(trim(manufacturer)) > 0),
  constraint hardware_catalog_model_not_blank check (length(trim(model)) > 0),
  constraint hardware_catalog_display_name_not_blank check (length(trim(display_name)) > 0),
  constraint hardware_catalog_unique_entry unique (category, manufacturer, model)
);

create index if not exists hardware_catalog_category_idx
  on public.hardware_catalog (category, manufacturer, model);

create index if not exists hardware_catalog_search_trgm_idx
  on public.hardware_catalog using gin (search_text extensions.gin_trgm_ops);

alter table public.hardware_catalog enable row level security;

revoke all on public.hardware_catalog from public, anon, authenticated;
grant select on public.hardware_catalog to authenticated;

drop policy if exists "Active users can read hardware catalog" on public.hardware_catalog;
create policy "Active users can read hardware catalog"
on public.hardware_catalog
for select
to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.auth_user_id = (select auth.uid())
      and p.is_active
  )
);
