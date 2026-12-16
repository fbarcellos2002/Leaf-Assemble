import type { CompatibilityPart } from "@/lib/compatibility/engine";
import { componentCategorySchema, type ComponentCategory } from "@/lib/inventory/specs";

export const categoryLabels: Record<ComponentCategory, string> = {
  CPU: "Processador",
  MOTHERBOARD: "Placa-mãe",
  RAM: "Memória RAM",
  GPU: "Placa de vídeo (GPU)",
  STORAGE: "Armazenamento",
  PSU: "Fonte de alimentação",
  CASE: "Gabinete",
  CPU_COOLER: "Cooler do processador",
};

export const categoryShortLabels: Record<ComponentCategory, string> = {
  CPU: "Processador",
  MOTHERBOARD: "Placa-mãe",
  RAM: "RAM",
  GPU: "GPU",
  STORAGE: "Armazenamento",
  PSU: "Fonte",
  CASE: "Gabinete",
  CPU_COOLER: "Cooler",
};

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export type RelatedComponentRow = {
  id?: string;
  category: string;
  manufacturer: string;
  name?: string | null;
  model: string;
  description?: string | null;
  specs: unknown;
};

export function unwrapRelatedComponent(value: unknown): RelatedComponentRow | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || typeof candidate !== "object") return null;
  if (!("category" in candidate) || !("manufacturer" in candidate) || !("model" in candidate)) {
    return null;
  }
  return candidate as RelatedComponentRow;
}

export function formatComponentTitle(component: {
  description?: string | null;
  name?: string | null;
  manufacturer: string;
  model: string;
}) {
  return (
    component.description?.trim() ||
    component.name?.trim() ||
    `${component.manufacturer} ${component.model}`
  );
}

export function toCompatibilityPart(
  component: RelatedComponentRow & { id: string },
  lotId?: string,
): CompatibilityPart | null {
  const parsedCategory = componentCategorySchema.safeParse(component.category);
  if (!parsedCategory.success) return null;
  return {
    id: component.id,
    ...(lotId ? { lotId } : {}),
    category: parsedCategory.data,
    manufacturer: component.manufacturer,
    name: component.name ?? null,
    model: component.model,
    description: component.description ?? null,
    specs: asRecord(component.specs),
  };
}
