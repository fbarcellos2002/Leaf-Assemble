-- Align database compatibility checks (build_slot_conflict & build_selection_conflict)
-- with the domain compatibility engine:
-- 1. Treat M.2 NVMe / NVMe and PCIe x4 storage interfaces as mutually compatible NVMe slots.
-- 2. Block SO-DIMM and CAMM2 RAM modules on standard desktop ATX/m-ATX/E-ATX/XL-ATX boards.
-- 3. Normalize sockets with public.normalize_socket_label and respect generic CPU coolers.

create or replace function public.build_slot_conflict(
  p_build_id uuid,
  p_component_id uuid,
  p_slot_key text
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  candidate public.components;
  board public.components;
  cpu public.components;
  pc_case public.components;
  psu public.components;
  slot_number integer;
  memory_limit numeric;
  board_memory_limit numeric;
  cpu_memory_limit numeric;
  selected_memory numeric;
  ram_form_factor text;
  board_form_factor text;
  storage_offset integer := 0;
  storage_count integer;
  storage_interface text;
  storage_entry record;
  candidate_interface text;
  psu_format text;
  supported_psu_formats jsonb;
begin
  select * into candidate from public.components where id = p_component_id;
  if candidate.id is null then return 'Componente não encontrado.'; end if;

  select c.* into board
  from public.build_components bc join public.components c on c.id = bc.component_id
  where bc.build_id = p_build_id and bc.is_active and c.category = 'MOTHERBOARD'
  limit 1;

  if candidate.category <> 'MOTHERBOARD' and board.id is null then
    return 'Selecione a placa-mãe antes das outras peças.';
  end if;

  if candidate.category = 'RAM' then
    slot_number := split_part(p_slot_key, '-', 2)::integer;
    if slot_number > coalesce((board.specs ->> 'memorySlots')::integer, 0) then
      return 'A placa-mãe não possui esse slot de memória.';
    end if;

    ram_form_factor := lower(trim(coalesce(candidate.specs ->> 'formFactor', '')));
    board_form_factor := lower(trim(coalesce(board.specs ->> 'formFactor', '')));
    if ram_form_factor in ('so-dimm', 'camm2')
      and board_form_factor in ('atx', 'm-atx', 'micro-atx', 'e-atx', 'xl-atx') then
      return 'Memória SO-DIMM/CAMM2 não é compatível com placas-mãe desktop com slots DIMM.';
    end if;

    select c.* into cpu
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'CPU'
    limit 1;
    if cpu.id is null then return 'Selecione o processador antes da memória RAM.'; end if;
    board_memory_limit := (board.specs ->> 'maxMemoryGb')::numeric;
    cpu_memory_limit := nullif(cpu.specs ->> 'maxMemoryCapacityGb', '')::numeric;
    memory_limit := case
      when cpu_memory_limit is null then board_memory_limit
      else least(board_memory_limit, cpu_memory_limit)
    end;
    select coalesce(sum((c.specs ->> 'capacityGb')::numeric * bc.quantity), 0)
    into selected_memory
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'RAM';
    if selected_memory + coalesce((candidate.specs ->> 'capacityGb')::numeric, 0) > memory_limit then
      if cpu_memory_limit is not null and cpu_memory_limit < board_memory_limit then
        return format('O processador suporta até %s GB de RAM.', cpu_memory_limit);
      end if;
      return format('A placa-mãe suporta até %s GB de RAM.', board_memory_limit);
    end if;
  elsif candidate.category = 'GPU' then
    slot_number := split_part(p_slot_key, '-', 2)::integer;
    if slot_number > coalesce((board.specs ->> 'pcieSlots')::integer, 0) then
      return 'A placa-mãe não possui esse slot PCIe.';
    end if;
  elsif candidate.category = 'STORAGE' then
    slot_number := split_part(p_slot_key, '-', 2)::integer;
    for storage_entry in
      select value from jsonb_array_elements_text(board.specs -> 'storageInterfaces') with ordinality as interfaces(value, position)
      order by position
    loop
      storage_count := coalesce((board.specs -> 'storageInterfaceCounts' ->> storage_entry.value)::integer, 0);
      if slot_number > storage_offset and slot_number <= storage_offset + storage_count then
        storage_interface := storage_entry.value;
        exit;
      end if;
      storage_offset := storage_offset + storage_count;
    end loop;
    if storage_interface is null then return 'A placa-mãe não possui esse encaixe de armazenamento.'; end if;
    candidate_interface := coalesce(candidate.specs ->> 'interface', '');
    if lower(candidate_interface) <> lower(storage_interface)
      and not (
        (candidate_interface ilike '%nvme%' or candidate_interface ilike '%pcie%')
        and (storage_interface ilike '%nvme%' or storage_interface ilike '%pcie%')
      )
      and not (
        candidate_interface ilike '%sata%'
        and storage_interface ilike '%sata%'
        and (candidate_interface ilike '%m.2%') = (storage_interface ilike '%m.2%')
      ) then
      return format('Este slot é %s e não aceita a interface %s.', storage_interface, candidate_interface);
    end if;
  elsif candidate.category = 'PSU' then
    select c.* into cpu
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'CPU'
    limit 1;
    if cpu.id is null then return 'Selecione o processador antes da fonte.'; end if;
    if cpu.specs ->> 'integratedGraphics' <> 'true' and not exists (
      select 1 from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'GPU'
    ) then
      return 'Selecione a placa de vídeo antes da fonte.';
    end if;
    select c.* into pc_case
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'CASE'
    limit 1;
    if pc_case.id is not null then
      psu_format := candidate.specs ->> 'formFactor';
      supported_psu_formats := pc_case.specs -> 'psuFormFactors';
      if psu_format is not null and supported_psu_formats is not null
        and not exists (
          select 1 from jsonb_array_elements_text(supported_psu_formats) as formats(value)
          where lower(formats.value) = lower(psu_format)
        ) then
        return 'O gabinete não suporta o formato da fonte selecionada.';
      end if;
    end if;
  elsif candidate.category = 'CASE' then
    if board.id is not null and not public.case_supports_motherboard(candidate.specs -> 'formFactorSupport', board.specs ->> 'formFactor') then
      return 'O gabinete não suporta o formato da placa-mãe.';
    end if;
    select c.* into psu
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'PSU'
    limit 1;
    if psu.id is not null then
      psu_format := psu.specs ->> 'formFactor';
      supported_psu_formats := candidate.specs -> 'psuFormFactors';
      if psu_format is not null and supported_psu_formats is not null
        and not exists (
          select 1 from jsonb_array_elements_text(supported_psu_formats) as formats(value)
          where lower(formats.value) = lower(psu_format)
        ) then
        return 'O gabinete não suporta o formato da fonte selecionada.';
      end if;
    end if;
  end if;

  return null;
end;
$$;

create or replace function public.build_selection_conflict(
  p_build_id uuid,
  p_component_id uuid
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  candidate public.components;
  cpu_socket text;
  board_socket text;
  board_type text;
  board_form_factor text;
  ram_form_factor text;
  case_gpu_limit numeric;
  gpu_length numeric;
  slots integer;
  selected_gpus integer;
  selected_ram_modules integer;
  selected_ram_capacity numeric;
  max_memory numeric;
  tdp_sum numeric;
  psu_requirement numeric;
  psu_wattage numeric;
  candidate_interface text;
begin
  select * into candidate from public.components where id = p_component_id;
  if not found then return 'Componente não encontrado.'; end if;

  if candidate.category = 'CPU' then
    select c.specs ->> 'socket' into board_socket
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'MOTHERBOARD' limit 1;
    cpu_socket := candidate.specs ->> 'socket';
    if cpu_socket is not null and board_socket is not null
      and public.normalize_socket_label(cpu_socket) <> public.normalize_socket_label(board_socket) then
      return 'Socket da CPU incompatível com a placa-mãe.';
    end if;
    select c.specs ->> 'memoryType' into board_type
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'MOTHERBOARD' limit 1;
    if board_type is not null and candidate.specs ? 'memoryTypes'
      and not exists (select 1 from jsonb_array_elements_text(candidate.specs -> 'memoryTypes') as types(value) where lower(types.value) = lower(board_type)) then
      return 'A CPU não suporta o tipo de memória da placa-mãe.';
    end if;
  elsif candidate.category = 'MOTHERBOARD' then
    select c.specs ->> 'socket' into cpu_socket
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'CPU' limit 1;
    board_socket := candidate.specs ->> 'socket';
    if cpu_socket is not null and board_socket is not null
      and public.normalize_socket_label(cpu_socket) <> public.normalize_socket_label(board_socket) then
      return 'Socket da placa-mãe incompatível com a CPU.';
    end if;
    board_type := candidate.specs ->> 'memoryType';
    if board_type is not null and exists (
      select 1 from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'RAM'
        and c.specs ->> 'memoryType' is not null
        and lower(c.specs ->> 'memoryType') <> lower(board_type)
    ) then return 'Tipo de RAM incompatível com a placa-mãe.'; end if;
    board_form_factor := lower(trim(coalesce(candidate.specs ->> 'formFactor', '')));
    if board_form_factor in ('atx', 'm-atx', 'micro-atx', 'e-atx', 'xl-atx') and exists (
      select 1 from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'RAM'
        and lower(trim(coalesce(c.specs ->> 'formFactor', ''))) in ('so-dimm', 'camm2')
    ) then return 'Memória SO-DIMM/CAMM2 não é compatível com placas-mãe desktop com slots DIMM.'; end if;
    if candidate.specs ->> 'memorySlots' is not null then
      select coalesce(sum(coalesce((c.specs ->> 'moduleCount')::integer, 1) * bc.quantity), 0)
        into selected_ram_modules
      from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'RAM';
      if selected_ram_modules > (candidate.specs ->> 'memorySlots')::integer then
        return 'A quantidade de módulos de RAM excede os slots da placa-mãe.';
      end if;
    end if;
    if candidate.specs ->> 'maxMemoryGb' is not null then
      select coalesce(sum((c.specs ->> 'capacityGb')::numeric * bc.quantity), 0)
        into selected_ram_capacity
      from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'RAM'
        and c.specs ->> 'capacityGb' is not null;
      if selected_ram_capacity > (candidate.specs ->> 'maxMemoryGb')::numeric then
        return 'A capacidade de RAM excede o limite da placa-mãe.';
      end if;
    end if;
  elsif candidate.category = 'RAM' then
    select c.specs ->> 'memoryType', c.specs ->> 'formFactor', (c.specs ->> 'maxMemoryGb')::numeric, (c.specs ->> 'memorySlots')::integer
      into board_type, board_form_factor, max_memory, slots
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'MOTHERBOARD' limit 1;
    if board_type is not null and candidate.specs ->> 'memoryType' is not null
      and lower(board_type) <> lower(candidate.specs ->> 'memoryType') then
      return 'Tipo de RAM incompatível com a placa-mãe.';
    end if;
    ram_form_factor := lower(trim(coalesce(candidate.specs ->> 'formFactor', '')));
    if ram_form_factor in ('so-dimm', 'camm2')
      and lower(trim(coalesce(board_form_factor, ''))) in ('atx', 'm-atx', 'micro-atx', 'e-atx', 'xl-atx') then
      return 'Memória SO-DIMM/CAMM2 não é compatível com placas-mãe desktop com slots DIMM.';
    end if;
    if max_memory is not null and candidate.specs ->> 'capacityGb' is not null then
      select coalesce(sum((c.specs ->> 'capacityGb')::numeric * bc.quantity), 0)
        into selected_ram_capacity
      from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'RAM'
        and c.specs ->> 'capacityGb' is not null;
      if selected_ram_capacity + (candidate.specs ->> 'capacityGb')::numeric > max_memory then
        return 'A capacidade de RAM excede o limite da placa-mãe.';
      end if;
    end if;
    if slots is not null then
      select coalesce(sum(coalesce((c.specs ->> 'moduleCount')::integer, 1) * bc.quantity), 0)
        into selected_ram_modules
      from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'RAM';
      if selected_ram_modules + coalesce((candidate.specs ->> 'moduleCount')::integer, 1) > slots then
        return 'A quantidade de módulos de RAM excede os slots da placa-mãe.';
      end if;
    end if;
  elsif candidate.category = 'GPU' then
    select (c.specs ->> 'gpuMaxLengthMm')::numeric into case_gpu_limit
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'CASE' limit 1;
    gpu_length := (candidate.specs ->> 'lengthMm')::numeric;
    if case_gpu_limit is not null and gpu_length is not null and gpu_length > case_gpu_limit then
      return 'A GPU é maior que o espaço disponível no gabinete.';
    end if;
    select (c.specs ->> 'pcieSlots')::integer into slots
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'MOTHERBOARD' limit 1;
    if slots is not null then
      select count(*)::integer into selected_gpus
      from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'GPU';
      if selected_gpus + 1 > slots then return 'A quantidade de GPUs excede os slots PCIe.'; end if;
    end if;
  elsif candidate.category = 'CASE' then
    if candidate.specs ? 'gpuMaxLengthMm' and exists (
      select 1 from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'GPU'
        and c.specs ->> 'lengthMm' is not null
        and (c.specs ->> 'lengthMm')::numeric > (candidate.specs ->> 'gpuMaxLengthMm')::numeric
    ) then return 'A GPU é maior que o espaço disponível no gabinete.'; end if;
    if candidate.specs ? 'cpuCoolerMaxHeightMm' and exists (
      select 1 from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'CPU_COOLER'
        and c.specs ->> 'heightMm' is not null
        and (c.specs ->> 'heightMm')::numeric > (candidate.specs ->> 'cpuCoolerMaxHeightMm')::numeric
    ) then return 'O cooler é mais alto que o limite do gabinete.'; end if;
    if candidate.specs ? 'formFactorSupport' and exists (
      select 1 from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'MOTHERBOARD'
        and c.specs ->> 'formFactor' is not null
        and not public.case_supports_motherboard(candidate.specs -> 'formFactorSupport', c.specs ->> 'formFactor')
    ) then return 'O gabinete não suporta o formato da placa-mãe.'; end if;
  elsif candidate.category = 'CPU_COOLER' then
    if coalesce(candidate.specs ->> 'socketBase', '') <> 'Genérico'
      and candidate.specs ? 'supportedSockets' and exists (
      select 1 from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category in ('CPU','MOTHERBOARD')
        and c.specs ->> 'socket' is not null
        and not exists (
          select 1 from jsonb_array_elements_text(candidate.specs -> 'supportedSockets') as sockets(value)
          where public.normalize_socket_label(sockets.value) = public.normalize_socket_label(c.specs ->> 'socket')
        )
    ) then return 'O cooler não suporta o socket selecionado.'; end if;
    if candidate.specs ->> 'heightMm' is not null and exists (
      select 1 from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'CASE'
        and c.specs ->> 'cpuCoolerMaxHeightMm' is not null
        and (candidate.specs ->> 'heightMm')::numeric > (c.specs ->> 'cpuCoolerMaxHeightMm')::numeric
    ) then return 'O cooler é mais alto que o limite do gabinete.'; end if;
  elsif candidate.category = 'STORAGE' then
    candidate_interface := coalesce(candidate.specs ->> 'interface', '');
    if candidate_interface <> '' and exists (
      select 1 from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'MOTHERBOARD'
        and c.specs ? 'storageInterfaces'
        and not exists (
          select 1 from jsonb_array_elements_text(c.specs -> 'storageInterfaces') as interfaces(value)
          where lower(interfaces.value) = lower(candidate_interface)
            or (
              (candidate_interface ilike '%nvme%' or candidate_interface ilike '%pcie%')
              and (interfaces.value ilike '%nvme%' or interfaces.value ilike '%pcie%')
            )
            or (
              candidate_interface ilike '%sata%'
              and interfaces.value ilike '%sata%'
              and (candidate_interface ilike '%m.2%') = (interfaces.value ilike '%m.2%')
            )
        )
    ) then return 'A placa-mãe não suporta a interface de armazenamento.'; end if;
  end if;

  if candidate.category = 'GPU' and exists (
    select 1 from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'PSU'
      and public.power_connector_conflict(candidate.specs, c.specs)
  ) then return 'A fonte não informa os conectores necessários para a GPU.'; end if;
  if candidate.category = 'PSU' and exists (
    select 1 from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'GPU'
      and public.power_connector_conflict(c.specs, candidate.specs)
  ) then return 'A fonte não informa os conectores necessários para a GPU.'; end if;

  if candidate.category in ('PSU','CPU','GPU') then
    select max((c.specs ->> 'wattageW')::numeric) into psu_wattage
    from public.build_components bc join public.components c on c.id = bc.component_id
    where bc.build_id = p_build_id and bc.is_active and c.category = 'PSU';
    if candidate.category = 'PSU' then psu_wattage := (candidate.specs ->> 'wattageW')::numeric; end if;
    if psu_wattage is not null then
      select coalesce(sum((c.specs ->> 'tdpW')::numeric * bc.quantity), 0)
        into tdp_sum
      from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category in ('CPU','GPU')
        and c.specs ->> 'tdpW' is not null;
      if candidate.category in ('CPU','GPU') and candidate.specs ->> 'tdpW' is not null then
        tdp_sum := tdp_sum + (candidate.specs ->> 'tdpW')::numeric;
      end if;
      select coalesce(max((c.specs ->> 'recommendedPsuW')::numeric), 0)
        into psu_requirement
      from public.build_components bc join public.components c on c.id = bc.component_id
      where bc.build_id = p_build_id and bc.is_active and c.category = 'GPU'
        and c.specs ->> 'recommendedPsuW' is not null;
      if candidate.category = 'GPU' and candidate.specs ->> 'recommendedPsuW' is not null then
        psu_requirement := greatest(psu_requirement, (candidate.specs ->> 'recommendedPsuW')::numeric);
      end if;
      if greatest(tdp_sum + 100, psu_requirement) > psu_wattage then
        return 'A potência da fonte é inferior ao requisito estimado do sistema.';
      end if;
    end if;
  end if;

  return null;
end;
$$;

revoke all on function public.build_slot_conflict(uuid, uuid, text) from public;
revoke all on function public.build_selection_conflict(uuid, uuid) from public;
