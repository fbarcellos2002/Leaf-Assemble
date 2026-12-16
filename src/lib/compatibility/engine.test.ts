import { describe, expect, it } from "vitest";

import { evaluateCompatibility, storageInterfaceSupported } from "@/lib/compatibility/engine";

describe("processadores, memória e compatibilidade", () => {
  it("considera cooler genérico compatível com socket de CPU e placa-mãe", () => {
    const result = evaluateCompatibility([
      { id: "cpu", category: "CPU", manufacturer: "Intel", model: "CPU", specs: { socket: "LGA 1700" } },
      { id: "board", category: "MOTHERBOARD", manufacturer: "Marca", model: "Placa", specs: { socket: "LGA 1700" } },
      { id: "cooler", category: "CPU_COOLER", manufacturer: "Marca", model: "Cooler", specs: { socketBase: "Genérico", coolerType: "Air cooler" } },
    ]);

    const coolerChecks = result.checks.filter((check) => check.components.includes("Marca Cooler"));
    expect(coolerChecks).toHaveLength(2);
    expect(coolerChecks.every((check) => check.status === "compatible")).toBe(true);
  });

  it("considera sockets de adaptador além do socket base do cooler", () => {
    const result = evaluateCompatibility([
      { id: "cpu", category: "CPU", manufacturer: "AMD", model: "CPU", specs: { socket: "AM4" } },
      { id: "cooler", category: "CPU_COOLER", manufacturer: "Marca", model: "Cooler", specs: { socketBase: "AM5", socketAdapter: true, adapterSockets: ["AM4"], coolerType: "Air cooler" } },
    ]);

    expect(result.checks).toHaveLength(1);
    expect(result.checks[0]?.status).toBe("compatible");
  });

  it("avisa quando a frequência da RAM excede o limite informado da CPU", () => {
    const result = evaluateCompatibility([
      {
        id: "cpu",
        category: "CPU",
        manufacturer: "Intel",
        model: "Processador de teste",
        specs: { maxMemoryFrequencyMhz: 3200 },
      },
      {
        id: "ram",
        category: "RAM",
        manufacturer: "Marca de teste",
        model: "Memória de teste",
        specs: { frequencyMhz: 3600 },
      },
    ]);

    expect(result.status).toBe("warning");
    expect(result.checks[0]?.details).toContain("CPU até 3200 MHz");
  });

  it("respeita o menor limite de capacidade de RAM entre CPU e placa-mãe", () => {
    const result = evaluateCompatibility([
      {
        id: "cpu",
        category: "CPU",
        manufacturer: "Intel",
        model: "Core",
        specs: { socket: "LGA 1700", memoryTypes: ["DDR4"], maxMemoryCapacityGb: 32 },
      },
      {
        id: "board",
        category: "MOTHERBOARD",
        manufacturer: "ASUS",
        model: "Placa",
        specs: { socket: "LGA 1700", memoryType: "DDR4", memorySlots: 4, maxMemoryGb: 64, supportedMemoryFrequenciesMhz: [3200] },
      },
      { id: "ram-1", category: "RAM", manufacturer: "Kingston", model: "32GB", specs: { memoryType: "DDR4", capacityGb: 32, frequencyMhz: 3200 } },
      { id: "ram-2", category: "RAM", manufacturer: "Kingston", model: "32GB", specs: { memoryType: "DDR4", capacityGb: 32, frequencyMhz: 3200 } },
    ]);

    expect(result.status).toBe("incompatible");
    expect(result.checks.some((check) => check.reason.includes("O processador suporta até 32 GB de RAM."))).toBe(true);
  });

  it("valida hierarquia de formato entre placa-mãe e gabinete", () => {
    const fits = evaluateCompatibility([
      { id: "board", category: "MOTHERBOARD", manufacturer: "ASUS", model: "M-ATX", specs: { formFactor: "m-ATX" } },
      { id: "case", category: "CASE", manufacturer: "Bluecase", model: "ATX", specs: { formFactorSupport: ["ATX"] } },
    ]);
    expect(fits.status).toBe("compatible");

    const tooLarge = evaluateCompatibility([
      { id: "board", category: "MOTHERBOARD", manufacturer: "ASUS", model: "ATX", specs: { formFactor: "ATX" } },
      { id: "case", category: "CASE", manufacturer: "Bluecase", model: "ITX", specs: { formFactorSupport: ["Mini-ITX"] } },
    ]);
    expect(tooLarge.status).toBe("incompatible");
  });

  it("diferencia interfaces de armazenamento M.2 NVMe, PCIe x4, M.2 SATA e SATA convencional", () => {
    expect(storageInterfaceSupported("M.2 NVMe", ["NVMe"])).toBe(true);
    expect(storageInterfaceSupported("M.2 NVMe", ["PCIe 4.0 x4"])).toBe(true);
    expect(storageInterfaceSupported("PCIe 4.0 x4", ["M.2 NVMe"])).toBe(true);
    expect(storageInterfaceSupported("SATA III", ["SATA"])).toBe(true);
    expect(storageInterfaceSupported("M.2 SATA", ["SATA III"])).toBe(false);
    expect(storageInterfaceSupported("M.2 NVMe", ["SATA III"])).toBe(false);
    expect(storageInterfaceSupported("PCIe 4.0 x4", ["M.2 SATA"])).toBe(false);
  });

  it("bloqueia memória SO-DIMM em placa-mãe desktop e avisa em placa compacta", () => {
    const desktopBoard = {
      id: "board-atx",
      category: "MOTHERBOARD" as const,
      manufacturer: "ASUS",
      model: "B550",
      specs: {
        socket: "AM4",
        formFactor: "ATX",
        memoryType: "DDR4",
        memorySlots: 4,
        maxMemoryGb: 128,
        supportedMemoryFrequenciesMhz: [3200],
      },
    };
    const sodimm = {
      id: "ram-so",
      category: "RAM" as const,
      manufacturer: "Kingston",
      model: "SO-DIMM",
      specs: { memoryType: "DDR4", capacityGb: 16, frequencyMhz: 3200, formFactor: "SO-DIMM" },
    };

    expect(evaluateCompatibility([desktopBoard, sodimm]).status).toBe("incompatible");

    const itxBoard = { ...desktopBoard, id: "board-itx", specs: { ...desktopBoard.specs, formFactor: "Mini-ITX" } };
    expect(evaluateCompatibility([itxBoard, sodimm]).status).toBe("warning");
  });

  it("valida potência da fonte frente à GPU recomendada mesmo sem TDP opcional na CPU", () => {
    const cpu = { id: "cpu", category: "CPU" as const, manufacturer: "AMD", model: "Ryzen", specs: { tdpW: 65 } };
    const cpuWithoutTdp = { id: "cpu-no-tdp", category: "CPU" as const, manufacturer: "AMD", model: "Ryzen", specs: {} };
    const gpu = { id: "gpu", category: "GPU" as const, manufacturer: "MSI", model: "RTX", specs: { recommendedPsuW: 650 } };

    const low = evaluateCompatibility([cpu, gpu, { id: "psu", category: "PSU", manufacturer: "Corsair", model: "500W", specs: { wattageW: 500 } }]);
    expect(low.status).toBe("incompatible");

    const tight = evaluateCompatibility([cpu, gpu, { id: "psu", category: "PSU", manufacturer: "Corsair", model: "700W", specs: { wattageW: 700 } }]);
    expect(tight.status).toBe("warning");

    const comfortable = evaluateCompatibility([cpu, gpu, { id: "psu", category: "PSU", manufacturer: "Corsair", model: "850W", specs: { wattageW: 850 } }]);
    expect(comfortable.status).toBe("compatible");

    const withoutCpuTdp = evaluateCompatibility([cpuWithoutTdp, gpu, { id: "psu", category: "PSU", manufacturer: "Corsair", model: "850W", specs: { wattageW: 850 } }]);
    expect(withoutCpuTdp.status).toBe("compatible");
  });

  it("emite alerta quando GPU ou SSD usa geração PCIe superior à da placa-mãe e quando RAMs têm frequências diferentes", () => {
    const board = {
      id: "board",
      category: "MOTHERBOARD" as const,
      manufacturer: "MSI",
      model: "B550",
      specs: {
        pcieSlots: 2,
        pcieVersion: "PCIe 3.0",
        storageInterfaces: ["PCIe 3.0 x4"],
        memoryType: "DDR4",
        memorySlots: 4,
        maxMemoryGb: 64,
        supportedMemoryFrequenciesMhz: [3600],
      },
    };
    const gpu = { id: "gpu", category: "GPU" as const, manufacturer: "MSI", model: "RTX", specs: { pcieVersion: "PCIe 4.0" } };
    const ssd = { id: "ssd", category: "STORAGE" as const, manufacturer: "WD", model: "SN850X", specs: { interface: "PCIe 4.0 x4" } };
    const ram1 = { id: "ram-1", lotId: "lot-1", category: "RAM" as const, manufacturer: "Kingston", model: "8GB", specs: { memoryType: "DDR4", capacityGb: 8, frequencyMhz: 2666, formFactor: "DIMM" } };
    const ram2 = { id: "ram-2", lotId: "lot-1", category: "RAM" as const, manufacturer: "Kingston", model: "8GB", specs: { memoryType: "DDR4", capacityGb: 8, frequencyMhz: 3200, formFactor: "DIMM" } };

    expect(evaluateCompatibility([board, gpu]).status).toBe("warning");
    expect(evaluateCompatibility([board, ssd]).status).toBe("warning");
    const mixedRam = evaluateCompatibility([board, ram1, ram2]);
    expect(mixedRam.status).toBe("warning");
    expect(mixedRam.checks.some((check) => check.reason.includes("menor frequência"))).toBe(true);
  });
});
