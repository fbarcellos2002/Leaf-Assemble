-- Switch read-only duplicate lookup to SECURITY INVOKER so it runs with the
-- caller's RLS context (while still requiring public.is_active_admin()).
alter function public.admin_find_duplicate_components(
  public.component_category,
  text,
  text,
  jsonb
) security invoker;
