import { asRecord } from "@/lib/inventory/relations";
import {
  type ComponentCategory,
  getProcessorGeneration,
  socketChoicesByManufacturer as defaultSocketChoices,
  specFields,
} from "@/lib/inventory/specs";

export type CatalogMatch = {
  id: string;
  category: ComponentCategory;
  manufacturer: string;
  model: string;
  displayName: string;
  specs: Record<string, unknown>;
};

export type InventoryMatch = {
  id: string;
  category: ComponentCategory;
  manufacturer: string;
  model: string;
  title: string;
  available: number;
  reserved: number;
  specs: Record<string, unknown>;
};

export type CatalogSearchResponse = {
  inventory: InventoryMatch[];
  catalog: CatalogMatch[];
};

type SocketOptions = { Intel: readonly string[]; AMD: readonly string[] };

export function buildSpecFormState(
  category: ComponentCategory,
  manufacturer: string,
  rawSpecs: Record<string, unknown>,
  socketChoices: SocketOptions = defaultSocketChoices,
): {
  specValues: Record<string, string>;
  socketPlatform: "Intel" | "AMD" | "";
} {
  const specs = asRecord(rawSpecs);
  const specValues: Record<string, string> =
    category === "CPU"
      ? { integratedGraphics: "false" }
      : category === "PSU"
        ? { activePfc: "false" }
        : {};

  for (const field of specFields[category]) {
    const value = specs[field.key];
    if (value === undefined || value === null) continue;

    if (field.type === "boolean") {
      if (typeof value === "boolean") {
        specValues[field.key] = value ? "true" : "false";
      }
      continue;
    }

    if (field.type === "number") {
      if (typeof value === "number" && Number.isFinite(value)) {
        specValues[field.key] = String(value);
      }
      continue;
    }

    if (field.type === "text-list") {
      if (Array.isArray(value)) {
        const items = value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
        if (items.length) specValues[field.key] = items.join(", ");
      }
      continue;
    }

    if (field.type === "number-list") {
      if (Array.isArray(value)) {
        const items = value.filter((item): item is number => typeof item === "number" && Number.isFinite(item));
        if (items.length) specValues[field.key] = items.join(", ");
      }
      continue;
    }

    if (typeof value === "string" && value.trim()) {
      specValues[field.key] = value.trim();
    }
  }

  let socketPlatform: "Intel" | "AMD" | "" = "";

  if (category === "CPU" && specValues.socket) {
    const derivedGeneration = getProcessorGeneration(manufacturer, specValues.socket);
    if (derivedGeneration) specValues.generation = derivedGeneration;
  }

  if (category === "MOTHERBOARD") {
    const socket = specValues.socket ?? "";
    if (socketChoices.Intel.includes(socket)) socketPlatform = "Intel";
    else if (socketChoices.AMD.includes(socket)) socketPlatform = "AMD";

    const counts = asRecord(specs.storageInterfaceCounts);
    for (const [interfaceName, count] of Object.entries(counts)) {
      if (typeof count === "number" && Number.isInteger(count) && count >= 1) {
        specValues[`storageInterfaceCount:${interfaceName}`] = String(count);
      }
    }
  }

  if (category === "CPU_COOLER" && specValues.socketBase === "Genérico") {
    specValues.socketAdapter = "";
    specValues.adapterSockets = "";
  }

  return { specValues, socketPlatform };
}

export function summarizeCatalogSpecs(
  category: ComponentCategory,
  rawSpecs: Record<string, unknown>,
): string[] {
  const specs = asRecord(rawSpecs);
  const str = (key: string) =>
    typeof specs[key] === "string" && (specs[key] as string).trim()
      ? (specs[key] as string).trim()
      : undefined;
  const num = (key: string) =>
    typeof specs[key] === "number" && Number.isFinite(specs[key] as number)
      ? (specs[key] as number)
      : undefined;
  const list = (key: string) =>
    Array.isArray(specs[key])
      ? (specs[key] as unknown[]).filter((item): item is string => typeof item === "string")
      : [];

  switch (category) {
    case "CPU": {
      const chips: string[] = [];
      if (str("socket")) chips.push(str("socket")!);
      if (num("cores") && num("threads")) chips.push(`${num("cores")}N/${num("threads")}T`);
      if (list("memoryTypes").length) chips.push(list("memoryTypes").join("/"));
      if (num("tdpW")) chips.push(`${num("tdpW")} W`);
      chips.push(specs.integratedGraphics === true ? "c/ vídeo integrado" : "s/ vídeo integrado");
      return chips;
    }
    case "MOTHERBOARD": {
      const chips: string[] = [];
      if (str("socket")) chips.push(str("socket")!);
      if (str("formFactor")) chips.push(str("formFactor")!);
      if (str("memoryType")) chips.push(str("memoryType")!);
      if (num("memorySlots")) chips.push(`${num("memorySlots")} slots RAM`);
      if (str("chipset")) chips.push(str("chipset")!);
      return chips;
    }
    case "RAM": {
      const chips: string[] = [];
      if (str("memoryType")) chips.push(str("memoryType")!);
      if (num("capacityGb")) chips.push(`${num("capacityGb")} GB`);
      if (num("frequencyMhz")) chips.push(`${num("frequencyMhz")} MHz`);
      if (str("formFactor")) chips.push(str("formFactor")!);
      return chips;
    }
    case "GPU": {
      const chips: string[] = [];
      if (str("chipBrand")) chips.push(str("chipBrand")!);
      if (num("vramGb")) chips.push(`${num("vramGb")} GB VRAM`);
      if (num("recommendedPsuW")) chips.push(`Fonte ${num("recommendedPsuW")} W`);
      if (str("pcieVersion")) chips.push(str("pcieVersion")!);
      return chips;
    }
    case "STORAGE": {
      const chips: string[] = [];
      if (num("capacityGb")) chips.push(`${num("capacityGb")} GB`);
      if (str("interface")) chips.push(str("interface")!);
      if (str("type")) chips.push(str("type")!);
      if (num("readSpeedMbS")) chips.push(`${num("readSpeedMbS")} MB/s`);
      return chips;
    }
    case "PSU": {
      const chips: string[] = [];
      if (num("wattageW")) chips.push(`${num("wattageW")} W`);
      if (str("efficiencyRating")) chips.push(str("efficiencyRating")!);
      if (str("formFactor")) chips.push(str("formFactor")!);
      if (specs.activePfc === true) chips.push("PFC Ativo");
      return chips;
    }
    case "CASE": {
      const chips: string[] = [];
      if (list("formFactorSupport").length) chips.push(list("formFactorSupport").join(", "));
      if (list("psuFormFactors").length) chips.push(`PSU ${list("psuFormFactors").join("/")}`);
      return chips;
    }
    case "CPU_COOLER": {
      const chips: string[] = [];
      if (str("coolerType")) chips.push(str("coolerType")!);
      if (str("socketBase")) chips.push(str("socketBase")!);
      const adapters = list("adapterSockets");
      if (adapters.length) chips.push(`+${adapters.length} sockets`);
      return chips;
    }
  }
}
