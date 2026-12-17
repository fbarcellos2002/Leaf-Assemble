import { describe, expect, it } from "vitest";

import { buildSpecFormState, summarizeCatalogSpecs } from "@/lib/inventory/catalog";

describe("catálogo de referência e autopreenchimento", () => {
  it("converte specs de placa-mãe para estado de formulário com plataforma e contagens de armazenamento", () => {
    const result = buildSpecFormState("MOTHERBOARD", "Gigabyte", {
      socket: "AM4",
      chipset: "B550",
      formFactor: "m-ATX",
      memoryType: "DDR4",
      memorySlots: 4,
      maxMemoryGb: 128,
      supportedMemoryFrequenciesMhz: [4266],
      storageInterfaces: ["PCIe 4.0 x4", "SATA III"],
      storageInterfaceCounts: { "PCIe 4.0 x4": 1, "SATA III": 4 },
      pcieSlots: 3,
      pcieVersion: "PCIe 4.0",
    });

    expect(result.socketPlatform).toBe("AMD");
    expect(result.specValues.socket).toBe("AM4");
    expect(result.specValues.supportedMemoryFrequenciesMhz).toBe("4266");
    expect(result.specValues.storageInterfaces).toBe("PCIe 4.0 x4, SATA III");
    expect(result.specValues["storageInterfaceCount:PCIe 4.0 x4"]).toBe("1");
    expect(result.specValues["storageInterfaceCount:SATA III"]).toBe("4");
  });

  it("deriva geração da CPU automaticamente pelo fabricante e socket", () => {
    const result = buildSpecFormState("CPU", "Intel", {
      socket: "LGA 1700",
      cores: 6,
      threads: 12,
      integratedGraphics: false,
      memoryTypes: ["DDR4", "DDR5"],
    });

    expect(result.specValues.generation).toBe("12ª, 13ª e 14ª geração (varia por placa-mãe)");
    expect(result.specValues.integratedGraphics).toBe("false");
    expect(result.specValues.memoryTypes).toBe("DDR4, DDR5");
  });

  it("limpa campos de adaptador para cooler genérico e resume specs em tags legíveis", () => {
    const cooler = buildSpecFormState("CPU_COOLER", "Genérico", {
      socketBase: "Genérico",
      socketAdapter: false,
      coolerType: "Air cooler",
    });
    expect(cooler.specValues.socketBase).toBe("Genérico");
    expect(cooler.specValues.socketAdapter).toBe("");

    const summary = summarizeCatalogSpecs("GPU", {
      chipBrand: "NVIDIA",
      vramGb: 8,
      recommendedPsuW: 550,
      pcieVersion: "PCIe 4.0",
    });
    expect(summary).toEqual(["NVIDIA", "8 GB VRAM", "Fonte 550 W", "PCIe 4.0"]);
  });
});
