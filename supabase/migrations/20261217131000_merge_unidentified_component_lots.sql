-- Merge unidentified lots (lot_code IS NULL) per component into a single lot,
-- enforce at most one unidentified lot per component via a partial unique index,
-- and update admin_receive_stock so future stock entries without a lot code
-- atomically add to that single unidentified lot instead of creating extra rows.

do $$
declare
  grp record;
  other_ids uuid[];
begin
  for grp in
    select
      component_id,
      (array_agg(id order by created_at asc, id asc))[1] as keep_id,
      array_agg(id order by created_at asc, id asc) as all_ids,
      sum(quantity_total)::integer as total_qty,
      sum(reserved_quantity)::integer as total_reserved,
      sum(used_quantity)::integer as total_used,
      min(purchase_date) as earliest_purchase_date,
      nullif(
        string_agg(distinct nullif(trim(notes), ''), ' · '),
        ''
      ) as merged_notes
    from public.component_lots
    where lot_code is null
    group by component_id
    having count(*) > 1
  loop
    other_ids := grp.all_ids[2:array_length(grp.all_ids, 1)];

    -- Update the kept lot first so quantity_total >= reserved + used always holds.
    update public.component_lots
    set
      quantity_total = grp.total_qty,
      reserved_quantity = grp.total_reserved,
      used_quantity = grp.total_used,
      purchase_date = grp.earliest_purchase_date,
      notes = grp.merged_notes
    where id = grp.keep_id;

    -- Repoint any build_components referencing the merged lots.
    update public.build_components
    set lot_id = grp.keep_id
    where component_id = grp.component_id
      and lot_id = any(other_ids);

    delete from public.component_lots
    where id = any(other_ids);
  end loop;
end $$;

create unique index if not exists component_lots_single_unidentified_idx
  on public.component_lots (component_id)
  where lot_code is null;

create or replace function public.admin_receive_stock(
  p_component_id uuid,
  p_lot_code text,
  p_quantity integer,
  p_purchase_date date,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_profile_id uuid;
  clean_lot_code text := nullif(trim(p_lot_code), '');
  clean_notes text := nullif(trim(p_notes), '');
  previous_lot public.component_lots;
  updated_lot public.component_lots;
begin
  if not public.is_active_admin() then
    raise exception 'Apenas administradores ativos podem alterar o estoque.'
      using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity > 100000 then
    raise exception 'Informe uma quantidade positiva.' using errcode = '22023';
  end if;

  perform 1 from public.components where id = p_component_id for update;
  if not found then
    raise exception 'Componente não encontrado.' using errcode = 'P0002';
  end if;
  select id into actor_profile_id from public.profiles where auth_user_id = actor_id;

  if clean_lot_code is null then
    select * into previous_lot
    from public.component_lots
    where component_id = p_component_id and lot_code is null
    for update;

    if previous_lot.id is not null then
      update public.component_lots
      set
        quantity_total = public.component_lots.quantity_total + p_quantity,
        purchase_date = coalesce(p_purchase_date, public.component_lots.purchase_date),
        notes = coalesce(clean_notes, public.component_lots.notes)
      where id = previous_lot.id
      returning * into updated_lot;
    else
      insert into public.component_lots (
        component_id, lot_code, quantity_total, purchase_date, notes
      ) values (
        p_component_id, null, p_quantity, p_purchase_date, clean_notes
      )
      returning * into updated_lot;
    end if;
  else
    select * into previous_lot
    from public.component_lots
    where component_id = p_component_id and lot_code = clean_lot_code
    for update;

    insert into public.component_lots (
      component_id, lot_code, quantity_total, purchase_date, notes
    ) values (
      p_component_id, clean_lot_code, p_quantity, p_purchase_date, clean_notes
    )
    on conflict (component_id, lot_code) do update
    set
      quantity_total = public.component_lots.quantity_total + excluded.quantity_total,
      purchase_date = coalesce(excluded.purchase_date, public.component_lots.purchase_date),
      notes = coalesce(excluded.notes, public.component_lots.notes)
    returning * into updated_lot;
  end if;

  insert into public.audit_logs (user_id, action, entity_type, entity_id, old_data, new_data)
  values (
    actor_profile_id,
    'inventory.received',
    'component_lot',
    updated_lot.id,
    case when previous_lot.id is null then null else to_jsonb(previous_lot) end,
    to_jsonb(updated_lot)
  );

  return updated_lot.id;
end;
$$;

revoke all on function public.admin_receive_stock(uuid, text, integer, date, text) from public, anon;
grant execute on function public.admin_receive_stock(uuid, text, integer, date, text) to authenticated;
