"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdminProfile } from "@/lib/auth/profile";
import { generateComponentDescription } from "@/lib/inventory/description";
import { formatComponentTitle } from "@/lib/inventory/relations";
import {
  componentCategorySchema,
  type ComponentCategory,
  getProcessorGeneration,
  manufacturerChoices,
  parseComponentSpecs,
  parseSpecFormValue,
  specChoices,
  specFields,
  socketChoicesByManufacturer,
  storageInterfaceRequiresSsd,
} from "@/lib/inventory/specs";
import { createClient } from "@/lib/supabase/server";

const componentFieldsSchema = z.object({
  manufacturer: z.string().trim().min(1).max(100),
  model: z.string().trim().max(140),
  lotCode: z.string().trim().max(80).optional(),
  lotNoInformation: z.string().optional(),
  quantity: z.preprocess((value) => value === null ? undefined : value, z.coerce.number().int().min(0).max(100000)),
  notes: z.string().trim().max(500).optional(),
});

export type DuplicateComponentCandidate = {
  id: string;
  category: ComponentCategory;
  title: string;
  available: number;
  reserved: number;
  exactMatch: boolean;
};

export type CreateComponentState = {
  error: "invalid-input" | "invalid-specs" | "duplicate-found" | "save-failed" | null;
  detail?: string;
  duplicates?: DuplicateComponentCandidate[];
  requestedQuantity?: number;
  requestedLotCode?: string | null;
  requestedLotNoInformation?: boolean;
  requestedNotes?: string;
  submissionKey?: number;
};

export type QuickAddStockState = {
  error: string | null;
  componentId?: string;
};

type DuplicateRpcRow = {
  id: string;
  category: string;
  manufacturer: string;
  name: string | null;
  model: string;
  description: string | null;
  available_quantity: number | null;
  reserved_quantity: number | null;
  exact_match: boolean;
};

export async function createComponent(_state: CreateComponentState, formData: FormData): Promise<CreateComponentState> {
  await requireAdminProfile();
  const category = componentCategorySchema.safeParse(formData.get("category"));
  const fields = componentFieldsSchema.safeParse({
    manufacturer: formData.get("manufacturer") ?? "",
    model: formData.get("model") ?? "",
    lotCode: formData.get("lotCode") ?? "",
    lotNoInformation: formData.get("lotNoInformation") ?? "false",
    quantity: formData.get("quantity"),
    notes: formData.get("notes") ?? "",
  });
  if (!category.success || !fields.success) return { error: "invalid-input" };
  if (category.data !== "MOTHERBOARD" && category.data !== "RAM" && category.data !== "STORAGE" && category.data !== "PSU" && category.data !== "CASE" && category.data !== "CPU_COOLER" && !fields.data.model) return { error: "invalid-input" };
  if (category.data === "RAM" && fields.data.lotNoInformation !== "true" && !fields.data.lotCode) return { error: "invalid-input" };
  const categoryManufacturerChoices = manufacturerChoices[category.data];
  if (categoryManufacturerChoices && !categoryManufacturerChoices.includes(fields.data.manufacturer)) return { error: "invalid-input" };
  const rawSpecs: Record<string, unknown> = {};
  for (const field of specFields[category.data]) {
    const value = parseSpecFormValue(field, formData.get(`spec_${field.key}`));
    if (value !== undefined) rawSpecs[field.key] = value;
  }
  if (category.data === "MOTHERBOARD") {
    const interfaceChoices = specChoices.MOTHERBOARD?.storageInterfaces ?? [];
    const selectedInterfaces = Array.isArray(rawSpecs.storageInterfaces) ? rawSpecs.storageInterfaces : [];
    const counts: Record<string, number> = {};
    for (const interfaceName of selectedInterfaces) {
      if (typeof interfaceName !== "string" || !interfaceChoices.includes(interfaceName)) return { error: "invalid-specs" };
      const index = interfaceChoices.indexOf(interfaceName);
      const rawCount = formData.get(`spec_storageInterfaceCount_${index}`);
      const count = typeof rawCount === "string" ? Number(rawCount) : NaN;
      const maximum = interfaceName.startsWith("M.2") || interfaceName.startsWith("PCIe") ? 7 : 12;
      if (!Number.isInteger(count) || count < 1 || count > maximum) return { error: "invalid-specs" };
      counts[interfaceName] = count;
    }
    rawSpecs.storageInterfaceCounts = counts;
    if (
      !selectedInterfaces.length
      || typeof rawSpecs.socket !== "string"
      || !["ATX", "m-ATX", "Mini-ITX", "E-ATX", "Mini-DTX", "XL-ATX"].includes(String(rawSpecs.formFactor))
      || !["DDR2", "DDR3", "DDR3L", "DDR4", "DDR5"].includes(String(rawSpecs.memoryType))
      || ![2, 4, 8].includes(Number(rawSpecs.memorySlots))
      || typeof rawSpecs.maxMemoryGb !== "number" || !Number.isInteger(rawSpecs.maxMemoryGb) || rawSpecs.maxMemoryGb < 1
      || !Array.isArray(rawSpecs.supportedMemoryFrequenciesMhz) || rawSpecs.supportedMemoryFrequenciesMhz.length !== 1
      || typeof rawSpecs.pcieSlots !== "number" || !Number.isInteger(rawSpecs.pcieSlots) || rawSpecs.pcieSlots < 1 || rawSpecs.pcieSlots > 7
    ) return { error: "invalid-specs" };
  }
  if (category.data === "CPU") {
    const processorSockets: readonly string[] = fields.data.manufacturer === "Intel"
      ? socketChoicesByManufacturer.Intel
      : fields.data.manufacturer === "AMD" ? socketChoicesByManufacturer.AMD : [];
    const allowedMemoryTypes = specChoices.CPU?.memoryTypes ?? [];
    const generation = typeof rawSpecs.socket === "string"
      ? getProcessorGeneration(fields.data.manufacturer, rawSpecs.socket)
      : undefined;
    const baseClock = typeof rawSpecs.baseClockMhz === "number" ? rawSpecs.baseClockMhz : undefined;
    const boostClock = typeof rawSpecs.boostClockMhz === "number" ? rawSpecs.boostClockMhz : undefined;
    if (
      !generation
      || rawSpecs.generation !== generation
      || !processorSockets.includes(rawSpecs.socket as string)
      || typeof rawSpecs.cores !== "number" || !Number.isInteger(rawSpecs.cores) || rawSpecs.cores < 1
      || typeof rawSpecs.threads !== "number" || !Number.isInteger(rawSpecs.threads) || rawSpecs.threads < rawSpecs.cores
      || (baseClock !== undefined && boostClock !== undefined && boostClock < baseClock)
      || typeof rawSpecs.integratedGraphics !== "boolean"
      || !Array.isArray(rawSpecs.memoryTypes) || rawSpecs.memoryTypes.length === 0
      || rawSpecs.memoryTypes.some((item) => typeof item !== "string" || !allowedMemoryTypes.includes(item))
    ) return { error: "invalid-specs" };
  }
  if (category.data === "RAM") {
    const memoryTypes = specChoices.RAM?.memoryType ?? [];
    const frequencies = specChoices.RAM?.frequencyMhz ?? [];
    const formFactors = specChoices.RAM?.formFactor ?? [];
    if (
      typeof rawSpecs.memoryType !== "string" || !memoryTypes.includes(rawSpecs.memoryType)
      || typeof rawSpecs.capacityGb !== "number" || !Number.isFinite(rawSpecs.capacityGb) || rawSpecs.capacityGb < 1
      || typeof rawSpecs.frequencyMhz !== "number" || !frequencies.includes(String(rawSpecs.frequencyMhz))
      || typeof rawSpecs.formFactor !== "string" || !formFactors.includes(rawSpecs.formFactor)
      || (rawSpecs.ecc !== undefined && typeof rawSpecs.ecc !== "boolean")
    ) return { error: "invalid-specs" };
  }
  if (category.data === "GPU") {
    const chipBrands = specChoices.GPU?.chipBrand ?? [];
    const vramChoices = specChoices.GPU?.vramGb ?? [];
    const pcieChoices = specChoices.GPU?.pcieVersion ?? [];
    if (
      typeof rawSpecs.chipBrand !== "string" || !chipBrands.includes(rawSpecs.chipBrand)
      || typeof rawSpecs.vramGb !== "number" || !vramChoices.includes(String(rawSpecs.vramGb))
      || typeof rawSpecs.recommendedPsuW !== "number" || !(specChoices.GPU?.recommendedPsuW ?? []).includes(String(rawSpecs.recommendedPsuW))
      || (rawSpecs.pcieVersion !== undefined && (typeof rawSpecs.pcieVersion !== "string" || !pcieChoices.includes(rawSpecs.pcieVersion)))
    ) return { error: "invalid-specs" };
  }
  if (category.data === "STORAGE") {
    const interfaces = specChoices.STORAGE?.interface ?? [];
    const types = specChoices.STORAGE?.type ?? [];
    const capacities = specChoices.STORAGE?.capacityGb ?? [];
    if (
      typeof rawSpecs.interface !== "string" || !interfaces.includes(rawSpecs.interface)
      || typeof rawSpecs.type !== "string" || !types.includes(rawSpecs.type)
      || (storageInterfaceRequiresSsd(String(rawSpecs.interface)) && rawSpecs.type !== "SSD")
      || typeof rawSpecs.capacityGb !== "number" || !capacities.includes(String(rawSpecs.capacityGb))
    ) return { error: "invalid-specs" };
  }
  if (category.data === "PSU") {
    const wattages = specChoices.PSU?.wattageW ?? [];
    const certifications = specChoices.PSU?.efficiencyRating ?? [];
    const formFactors = specChoices.PSU?.formFactor ?? [];
    if (
      typeof rawSpecs.wattageW !== "number" || !wattages.includes(String(rawSpecs.wattageW))
      || typeof rawSpecs.efficiencyRating !== "string" || !certifications.includes(rawSpecs.efficiencyRating)
      || typeof rawSpecs.formFactor !== "string" || !formFactors.includes(rawSpecs.formFactor)
      || typeof rawSpecs.activePfc !== "boolean"
    ) return { error: "invalid-specs" };
  }
  if (category.data === "CASE") {
    const motherboardFormats = specChoices.CASE?.formFactorSupport ?? [];
    const psuFormats = specChoices.CASE?.psuFormFactors ?? [];
    if (
      !Array.isArray(rawSpecs.formFactorSupport) || rawSpecs.formFactorSupport.length === 0
      || rawSpecs.formFactorSupport.some((format) => typeof format !== "string" || !motherboardFormats.includes(format))
      || !Array.isArray(rawSpecs.psuFormFactors) || rawSpecs.psuFormFactors.length === 0
      || rawSpecs.psuFormFactors.some((format) => typeof format !== "string" || !psuFormats.includes(format))
    ) return { error: "invalid-specs" };
  }
  if (category.data === "CPU_COOLER") {
    const allSockets: readonly string[] = [...socketChoicesByManufacturer.Intel, ...socketChoicesByManufacturer.AMD];
    const base = rawSpecs.socketBase;
    const adapters = rawSpecs.adapterSockets;
    if (typeof base !== "string" || (base !== "Genérico" && !allSockets.includes(base))) return { error: "invalid-specs" };
    if (base === "Genérico") {
      if (rawSpecs.socketAdapter === true || (Array.isArray(adapters) && adapters.length > 0)) return { error: "invalid-specs" };
      rawSpecs.socketAdapter = false;
      delete rawSpecs.adapterSockets;
      rawSpecs.supportedSockets = allSockets;
    } else {
      if (typeof rawSpecs.socketAdapter !== "boolean") return { error: "invalid-specs" };
      if (rawSpecs.socketAdapter === true) {
        if (!Array.isArray(adapters) || adapters.length === 0 || adapters.some((socket) => typeof socket !== "string" || !allSockets.includes(socket) || socket === base)) return { error: "invalid-specs" };
      } else if (Array.isArray(adapters) && adapters.length > 0) return { error: "invalid-specs" };
      rawSpecs.supportedSockets = [base, ...(rawSpecs.socketAdapter === true && Array.isArray(adapters) ? adapters : [])];
    }
    if (typeof rawSpecs.coolerType !== "string" || !(specChoices.CPU_COOLER?.coolerType ?? []).includes(rawSpecs.coolerType)) return { error: "invalid-specs" };
  }
  const specs = parseComponentSpecs(category.data, rawSpecs);
  if (!specs.success) return { error: "invalid-specs" };
  const description = generateComponentDescription(
    category.data,
    fields.data.manufacturer,
    fields.data.model,
    specs.data as Record<string, unknown>,
  );
  const effectiveModel = fields.data.model || fields.data.manufacturer;
  const storedName = effectiveModel.toLocaleLowerCase("pt-BR").startsWith(fields.data.manufacturer.toLocaleLowerCase("pt-BR"))
    ? effectiveModel
    : `${fields.data.manufacturer} ${effectiveModel}`;
  const effectiveLotCode = category.data === "RAM"
    ? fields.data.lotNoInformation === "true" ? "Sem Informação" : fields.data.lotCode || null
    : category.data === "PSU" || category.data === "CASE" || category.data === "CPU_COOLER" ? null : fields.data.lotCode || null;
  const duplicateResolution = formData.get("duplicateResolution");

  const supabase = await createClient();
  const { data: duplicateRows, error: duplicateError } = await supabase.rpc("admin_find_duplicate_components", {
    p_category: category.data,
    p_manufacturer: fields.data.manufacturer,
    p_model: effectiveModel,
    p_specs: specs.data,
  });

  if (duplicateError) {
    return {
      error: "save-failed",
      detail: duplicateError.message || "Não foi possível verificar duplicidade no estoque.",
    };
  }

  const matchedDuplicates: DuplicateComponentCandidate[] = ((duplicateRows ?? []) as DuplicateRpcRow[]).flatMap((row) => {
    const parsedCat = componentCategorySchema.safeParse(row.category);
    if (!parsedCat.success) return [];
    return [
      {
        id: row.id,
        category: parsedCat.data,
        title: formatComponentTitle(row),
        available: row.available_quantity ?? 0,
        reserved: row.reserved_quantity ?? 0,
        exactMatch: Boolean(row.exact_match),
      },
    ];
  });

  const hasExactDuplicate = matchedDuplicates.some((item) => item.exactMatch);
  if (matchedDuplicates.length > 0 && (duplicateResolution !== "confirm-create" || hasExactDuplicate)) {
    return {
      error: "duplicate-found",
      duplicates: matchedDuplicates,
      requestedQuantity: fields.data.quantity,
      requestedLotCode: effectiveLotCode,
      requestedLotNoInformation: fields.data.lotNoInformation === "true",
      requestedNotes: fields.data.notes ?? "",
      submissionKey: Date.now(),
    };
  }

  const { data: componentId, error } = await supabase.rpc("admin_create_component", {
    p_category: category.data,
    p_manufacturer: fields.data.manufacturer,
    p_name: storedName,
    p_model: effectiveModel,
    p_description: description,
    p_specs: specs.data,
    p_lot_code: effectiveLotCode,
    p_quantity: fields.data.quantity,
    p_purchase_date: null,
    p_notes: fields.data.notes ?? "",
  });

  if (error || !componentId) return { error: "save-failed", detail: error?.message ?? "O banco não retornou o identificador da peça criada." };
  revalidatePath("/estoque");
  revalidatePath("/dashboard");
  redirect("/estoque/novo?created=1");
}

const quickAddStockSchema = z.object({
  componentId: z.uuid(),
  category: componentCategorySchema.optional(),
  lotCode: z.string().trim().max(80).optional(),
  lotNoInformation: z.string().optional(),
  quantity: z.preprocess((value) => (value === null ? undefined : value), z.coerce.number().int().positive().max(100000)),
  notes: z.string().trim().max(500).optional(),
});

export async function quickAddStock(_state: QuickAddStockState, formData: FormData): Promise<QuickAddStockState> {
  await requireAdminProfile();
  const rawComponentId = typeof formData.get("componentId") === "string" ? String(formData.get("componentId")) : undefined;
  const parsed = quickAddStockSchema.safeParse({
    componentId: formData.get("componentId"),
    category: formData.get("category") || undefined,
    lotCode: formData.get("lotCode") ?? "",
    lotNoInformation: formData.get("lotNoInformation") ?? "false",
    quantity: formData.get("quantity"),
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) {
    return {
      error: "Informe uma quantidade inteira positiva (mínimo 1).",
      componentId: rawComponentId,
    };
  }

  if (
    parsed.data.category === "RAM" &&
    parsed.data.lotNoInformation !== "true" &&
    !parsed.data.lotCode
  ) {
    return {
      error: "Informe o código do lote da memória RAM ou marque Sem Informação.",
      componentId: parsed.data.componentId,
    };
  }

  const cleanLotCode =
    parsed.data.category === "RAM"
      ? parsed.data.lotNoInformation === "true"
        ? "Sem Informação"
        : parsed.data.lotCode || "Sem Informação"
      : parsed.data.lotCode || null;

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_receive_stock", {
    p_component_id: parsed.data.componentId,
    p_lot_code: cleanLotCode,
    p_quantity: parsed.data.quantity,
    p_purchase_date: null,
    p_notes: parsed.data.notes ?? "",
  });
  if (error) {
    return {
      error: error.message || "Não foi possível somar a quantidade no estoque.",
      componentId: parsed.data.componentId,
    };
  }

  revalidatePath("/estoque");
  revalidatePath(`/estoque/${parsed.data.componentId}`);
  revalidatePath("/dashboard");
  redirect(`/estoque/novo?added=1&qty=${parsed.data.quantity}&componentId=${parsed.data.componentId}`);
}

const receiveStockSchema = z.object({
  componentId: z.uuid(),
  lotCode: z.string().trim().max(80).optional(),
  quantity: z.preprocess((value) => value === null ? undefined : value, z.coerce.number().int().positive().max(100000)),
  notes: z.string().trim().max(500).optional(),
});

export async function receiveStock(formData: FormData) {
  await requireAdminProfile();
  const parsed = receiveStockSchema.safeParse({
    componentId: formData.get("componentId"),
    lotCode: formData.get("lotCode") ?? "",
    quantity: formData.get("quantity"),
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) redirect("/estoque?error=invalid-input");

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_receive_stock", {
    p_component_id: parsed.data.componentId,
    p_lot_code: parsed.data.lotCode || null,
    p_quantity: parsed.data.quantity,
    p_purchase_date: null,
    p_notes: parsed.data.notes ?? "",
  });
  if (error) redirect(`/estoque/${parsed.data.componentId}?error=stock-failed`);

  revalidatePath("/estoque");
  revalidatePath(`/estoque/${parsed.data.componentId}`);
  redirect(`/estoque/${parsed.data.componentId}?notice=stock-received`);
}

const removeStockSchema = z.object({
  componentId: z.uuid(),
  lotId: z.uuid(),
  quantity: z.preprocess((value) => value === null ? undefined : value, z.coerce.number().int().positive().max(100000)),
});

export async function removeStock(formData: FormData) {
  await requireAdminProfile();
  const parsed = removeStockSchema.safeParse({
    componentId: formData.get("componentId"),
    lotId: formData.get("lotId"),
    quantity: formData.get("quantity"),
  });
  if (!parsed.success) redirect("/estoque?error=invalid-input");

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_remove_stock", {
    p_lot_id: parsed.data.lotId,
    p_quantity: parsed.data.quantity,
  });
  if (error) redirect(`/estoque/${parsed.data.componentId}?error=stock-failed`);

  revalidatePath("/estoque");
  revalidatePath(`/estoque/${parsed.data.componentId}`);
  redirect(`/estoque/${parsed.data.componentId}?notice=stock-removed`);
}
