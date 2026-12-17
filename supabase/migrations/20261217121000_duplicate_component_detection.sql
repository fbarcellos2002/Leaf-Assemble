-- Server/database-side duplicate component detection so `/estoque/novo` can
-- ask the admin to confirm adding quantity to an existing component instead of
-- silently creating duplicate inventory rows.

create or replace function public.admin_find_duplicate_components(
  p_category public.component_category,
  p_manufacturer text,
  p_model text,
  p_specs jsonb default '{}'::jsonb
)
returns table (
  id uuid,
  category public.component_category,
  manufacturer text,
  name text,
  model text,
  description text,
  specs jsonb,
  available_quantity integer,
  reserved_quantity integer,
  exact_match boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_manufacturer text := lower(trim(coalesce(p_manufacturer, '')));
  clean_model text := lower(trim(coalesce(p_model, '')));
  clean_specs jsonb := coalesce(p_specs, '{}'::jsonb);
  has_distinct_model boolean := clean_model <> '' and clean_model <> clean_manufacturer;
begin
  if not public.is_active_admin() then
    raise exception 'Apenas administradores ativos podem consultar duplicidade de cadastro.'
      using errcode = '42501';
  end if;

  if clean_manufacturer = '' then
    return;
  end if;

  return query
  with candidates as (
    select
      c.id,
      c.category,
      c.manufacturer,
      c.name,
      c.model,
      c.description,
      c.specs,
      c.created_at,
      (
        lower(trim(c.manufacturer)) = clean_manufacturer
        and lower(trim(c.model)) = clean_model
        and c.specs = clean_specs
      ) as is_exact
    from public.components c
    where c.category = p_category
      and lower(trim(c.manufacturer)) = clean_manufacturer
      and (
        (
          lower(trim(c.model)) = clean_model
          and c.specs = clean_specs
        )
        or (
          has_distinct_model
          and p_category in ('CPU', 'MOTHERBOARD', 'GPU', 'CASE')
          and lower(trim(c.model)) = clean_model
        )
        or (
          p_category = 'RAM'
          and coalesce(c.specs->>'memoryType', '') = coalesce(clean_specs->>'memoryType', '')
          and coalesce(c.specs->>'capacityGb', '') = coalesce(clean_specs->>'capacityGb', '')
          and coalesce(c.specs->>'frequencyMhz', '') = coalesce(clean_specs->>'frequencyMhz', '')
          and coalesce(c.specs->>'formFactor', '') = coalesce(clean_specs->>'formFactor', '')
          and coalesce((c.specs->>'ecc')::boolean, false) = coalesce((clean_specs->>'ecc')::boolean, false)
        )
        or (
          p_category = 'STORAGE'
          and coalesce(c.specs->>'interface', '') = coalesce(clean_specs->>'interface', '')
          and coalesce(c.specs->>'type', '') = coalesce(clean_specs->>'type', '')
          and coalesce(c.specs->>'capacityGb', '') = coalesce(clean_specs->>'capacityGb', '')
        )
        or (
          p_category = 'PSU'
          and coalesce(c.specs->>'wattageW', '') = coalesce(clean_specs->>'wattageW', '')
          and coalesce(c.specs->>'efficiencyRating', '') = coalesce(clean_specs->>'efficiencyRating', '')
          and coalesce(c.specs->>'formFactor', '') = coalesce(clean_specs->>'formFactor', '')
          and coalesce((c.specs->>'activePfc')::boolean, false) = coalesce((clean_specs->>'activePfc')::boolean, false)
        )
        or (
          p_category = 'CPU_COOLER'
          and coalesce(c.specs->>'socketBase', '') = coalesce(clean_specs->>'socketBase', '')
          and coalesce(c.specs->>'coolerType', '') = coalesce(clean_specs->>'coolerType', '')
          and coalesce((c.specs->>'socketAdapter')::boolean, false) = coalesce((clean_specs->>'socketAdapter')::boolean, false)
        )
      )
  )
  select
    cand.id,
    cand.category,
    cand.manufacturer,
    cand.name,
    cand.model,
    cand.description,
    cand.specs,
    coalesce(sum(l.available_quantity), 0)::integer as available_quantity,
    coalesce(sum(l.reserved_quantity), 0)::integer as reserved_quantity,
    cand.is_exact as exact_match
  from candidates cand
  left join public.component_lots l on l.component_id = cand.id
  group by
    cand.id,
    cand.category,
    cand.manufacturer,
    cand.name,
    cand.model,
    cand.description,
    cand.specs,
    cand.created_at,
    cand.is_exact
  order by cand.is_exact desc, cand.created_at asc
  limit 3;
end;
$$;

revoke all on function public.admin_find_duplicate_components(
  public.component_category,
  text,
  text,
  jsonb
) from public, anon;

grant execute on function public.admin_find_duplicate_components(
  public.component_category,
  text,
  text,
  jsonb
) to authenticated;
