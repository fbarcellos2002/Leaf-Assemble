import type { ComponentCategory } from "@/lib/inventory/specs";

export type CompatibilityStatus = "compatible" | "warning" | "incompatible" | "unknown";

export type CompatibilityResult = {
  status: CompatibilityStatus;
  reason: string;
  details?: string;
  components: string[];
};

export type CompatibilityPart = {
  id: string;
  lotId?: string;
  category: ComponentCategory;
  manufacturer: string;
  name?: string | null;
  model: string;
  description?: string | null;
  specs: Record<string, unknown>;
};

const partName = (part: CompatibilityPart) => part.description?.trim() || part.name?.trim() || `${part.manufacturer} ${part.model}`;
const textValue = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : undefined;
const numberValue = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : undefined;
const stringsValue = (value: unknown) =>
  Array.isArray(value) && value.every((item) => typeof item === "string")
    ? value as string[]
    : undefined;
const normalized = (value: string) => value.trim().toLocaleLowerCase("pt-BR").replace("micro-atx", "m-atx");
const isNvmeOrPcieInterface = (value: string) => value.includes("nvme") || value.includes("pcie");

function parsePcieGeneration(value: string | undefined) {
  if (!value) return undefined;
  const match = value.match(/pcie\s*(\d+(?:\.\d+)?)/i);
  if (!match) return undefined;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function storageInterfaceSupported(storageInterface: string, supportedInterfaces: string[]) {
  const requested = normalized(storageInterface);
  return supportedInterfaces.some((item) => {
    const supported = normalized(item);
    if (requested === supported) return true;
    if (isNvmeOrPcieInterface(requested) && isNvmeOrPcieInterface(supported)) return true;
    const sameSataForm = requested.includes("m.2") === supported.includes("m.2");
    return sameSataForm && requested.includes("sata") && supported.includes("sata");
  });
}

function normalizedSocket(value: string) {
  return value.trim().toLocaleUpperCase("pt-BR")
    .replace(/^SOCKET\s*/, "")
    .replace(/^(INTEL|AMD)\s+/, "")
    .replace(/^(?:FC)?LGA\s*/, "")
    .replace(/[\s_-]+/g, "");
}

function compareSocket(left: CompatibilityPart, right: CompatibilityPart, label: string): CompatibilityResult {
  const leftValue = textValue(left.specs.socket);
  const rightValue = textValue(right.specs.socket);
  if (!leftValue || !rightValue) return result("unknown", `Não há dados suficientes para conferir ${label}.`, [left, right]);
  if (normalizedSocket(leftValue) !== normalizedSocket(rightValue)) {
    return result("incompatible", `${label} incompatível.`, [left, right], `${leftValue} × ${rightValue}`);
  }
  return result("compatible", `${label} compatível.`, [left, right], `${leftValue} · ${rightValue}`);
}

function result(
  status: CompatibilityStatus,
  reason: string,
  parts: CompatibilityPart[],
  details?: string,
): CompatibilityResult {
  return { status, reason, details, components: parts.map(partName) };
}

function cpuMotherboard(cpu: CompatibilityPart, board: CompatibilityPart) {
  const socketCheck = compareSocket(cpu, board, "Socket da CPU e da placa-mãe");
  const cpuMemoryTypes = stringsValue(cpu.specs.memoryTypes);
  const boardMemoryType = textValue(board.specs.memoryType);
  if (!cpuMemoryTypes || !boardMemoryType) {
    return [socketCheck, result("unknown", "Tipos de memória suportados pela CPU ou placa-mãe não informados.", [cpu, board])];
  }
  const memoryCheck = cpuMemoryTypes.some((type) => normalized(type) === normalized(boardMemoryType))
    ? result("compatible", "A CPU suporta o tipo de memória da placa-mãe.", [cpu, board], boardMemoryType)
    : result("incompatible", "A CPU não suporta o tipo de memória da placa-mãe.", [cpu, board], `${cpuMemoryTypes.join(", ")} × ${boardMemoryType}`);
  return [socketCheck, memoryCheck];
}

function ramMotherboard(rams: CompatibilityPart[], board: CompatibilityPart, cpu?: CompatibilityPart) {
  const type = textValue(board.specs.memoryType);
  const slots = numberValue(board.specs.memorySlots);
  const boardMaxGb = numberValue(board.specs.maxMemoryGb);
  const cpuMaxGb = cpu ? numberValue(cpu.specs.maxMemoryCapacityGb) : undefined;
  const maxGb = boardMaxGb !== undefined && cpuMaxGb !== undefined
    ? Math.min(boardMaxGb, cpuMaxGb)
    : boardMaxGb ?? cpuMaxGb;
  const frequencies = Array.isArray(board.specs.supportedMemoryFrequenciesMhz)
    ? (board.specs.supportedMemoryFrequenciesMhz as unknown[]).filter((value): value is number => typeof value === "number")
    : undefined;

  if (!rams.length) return [];
  const modules = rams.reduce((sum, ram) => sum + (numberValue(ram.specs.moduleCount) ?? 1), 0);
  if (slots !== undefined && modules > slots) {
    return [result("incompatible", "A quantidade de módulos excede os slots da placa-mãe.", [...rams, board], `${modules} módulos para ${slots} slots`)];
  }

  const capacities = rams.map((ram) => numberValue(ram.specs.capacityGb));
  const totalCapacity = capacities.every((value): value is number => value !== undefined)
    ? capacities.reduce((sum, value) => sum + value, 0)
    : undefined;
  if (totalCapacity !== undefined && maxGb !== undefined && totalCapacity > maxGb) {
    const limitingPart = cpuMaxGb !== undefined && (boardMaxGb === undefined || cpuMaxGb < boardMaxGb) ? "O processador" : "A placa-mãe";
    return [result("incompatible", `${limitingPart} suporta até ${maxGb} GB de RAM.`, [...rams, board, ...(cpu ? [cpu] : [])], `${totalCapacity} GB selecionados; limite efetivo de ${maxGb} GB`)];
  }

  const boardFormFactor = textValue(board.specs.formFactor);
  const desktopDimmBoards = new Set(["atx", "m-atx", "e-atx", "xl-atx"]);
  const compactBoards = new Set(["mini-itx", "mini-dtx"]);

  const results: CompatibilityResult[] = [];
  for (const ram of rams) {
    const ramType = textValue(ram.specs.memoryType);
    if (!type || !ramType) {
      results.push(result("unknown", "Tipo de memória não informado para CPU/RAM ou placa-mãe.", [ram, board]));
    } else if (normalized(type) !== normalized(ramType)) {
      results.push(result("incompatible", "Tipo de memória incompatível.", [ram, board], `${ramType} × ${type}`));
    }

    const ramFormFactor = textValue(ram.specs.formFactor);
    if (ramFormFactor && boardFormFactor) {
      const normalizedRamForm = normalized(ramFormFactor);
      const normalizedBoardForm = normalized(boardFormFactor);
      if (normalizedRamForm === "so-dimm" || normalizedRamForm === "camm2") {
        if (desktopDimmBoards.has(normalizedBoardForm)) {
          results.push(result(
            "incompatible",
            "Formato de memória incompatível com placa-mãe desktop (DIMM).",
            [ram, board],
            `${ramFormFactor} × placa-mãe ${boardFormFactor}`,
          ));
        } else if (compactBoards.has(normalizedBoardForm)) {
          results.push(result(
            "warning",
            "Confira se a placa-mãe compacta possui slots para este formato de memória.",
            [ram, board],
            `${ramFormFactor} em placa-mãe ${boardFormFactor}`,
          ));
        }
      }
    }

    const frequency = numberValue(ram.specs.frequencyMhz);
    if (frequency !== undefined && frequencies) {
      const maxFrequency = frequencies.length ? Math.max(...frequencies) : undefined;
      if (maxFrequency !== undefined && frequency > maxFrequency) {
        results.push(result("warning", "A memória pode operar em frequência reduzida.", [ram, board], `${frequency} MHz; placa-mãe suporta até ${maxFrequency} MHz`));
      } else if (maxFrequency === undefined) {
        results.push(result("unknown", "A placa-mãe não informa frequências de memória suportadas.", [ram, board]));
      }
    } else {
      results.push(result("unknown", "Frequência da RAM ou suporte da placa-mãe não informado.", [ram, board]));
    }
  }

  if (slots === undefined || maxGb === undefined) {
    results.push(result("unknown", "Slots ou capacidade máxima de memória não informados.", [...rams, board, ...(cpu ? [cpu] : [])]));
  }
  return results;
}

function cpuRamFrequency(cpu: CompatibilityPart, ram: CompatibilityPart) {
  const maxFrequency = numberValue(cpu.specs.maxMemoryFrequencyMhz);
  const frequency = numberValue(ram.specs.frequencyMhz);
  if (maxFrequency === undefined || frequency === undefined || frequency <= maxFrequency) return [];
  return [result(
    "warning",
    "A frequência da RAM excede a frequência máxima informada para a CPU.",
    [cpu, ram],
    `${frequency} MHz na memória; CPU até ${maxFrequency} MHz`,
  )];
}

function coolerSocket(cooler: CompatibilityPart, target: CompatibilityPart) {
  const baseSocket = textValue(cooler.specs.socketBase);
  if (baseSocket === "Genérico") {
    return result("compatible", "Cooler genérico compatível com qualquer socket.", [cooler, target], "Genérico");
  }
  const socket = textValue(target.specs.socket);
  const adapters = stringsValue(cooler.specs.adapterSockets) ?? [];
  const legacySupported = stringsValue(cooler.specs.supportedSockets);
  const supported = baseSocket ? [baseSocket, ...(cooler.specs.socketAdapter === true ? adapters : [])] : legacySupported;
  if (!supported || !socket) {
    return result("unknown", "Socket compatível do cooler ou socket do componente não informado.", [cooler, target]);
  }
  if (!supported.some((item) => normalizedSocket(item) === normalizedSocket(socket))) {
    return result("incompatible", "O cooler não informa suporte a este socket.", [cooler, target], `Cooler: ${supported.join(", ")}; socket: ${socket}`);
  }
  return result("compatible", "O cooler suporta o socket selecionado.", [cooler, target], socket);
}

function gpuMotherboard(gpu: CompatibilityPart, board: CompatibilityPart) {
  const slots = numberValue(board.specs.pcieSlots);
  if (slots === undefined) {
    return result("unknown", "Quantidade de slots PCIe da placa-mãe não informada.", [gpu, board]);
  }
  if (slots < 1) {
    return result("incompatible", "A placa-mãe não informa um slot PCIe para a GPU.", [gpu, board]);
  }
  const gpuPcieLabel = textValue(gpu.specs.pcieVersion);
  const boardPcieLabel = textValue(board.specs.pcieVersion);
  const gpuPcieGen = parsePcieGeneration(gpuPcieLabel);
  const boardPcieGen = parsePcieGeneration(boardPcieLabel);
  if (gpuPcieGen !== undefined && boardPcieGen !== undefined && gpuPcieGen > boardPcieGen) {
    return result(
      "warning",
      "A GPU usa uma geração PCIe mais nova que a placa-mãe e funcionará por retrocompatibilidade.",
      [gpu, board],
      `${gpuPcieLabel} em slot ${boardPcieLabel}`,
    );
  }
  return result("compatible", "A placa-mãe tem slot PCIe para a GPU.", [gpu, board]);
}

function gpuSlotCount(gpus: CompatibilityPart[], board: CompatibilityPart) {
  const slots = numberValue(board.specs.pcieSlots);
  if (slots === undefined) return result("unknown", "Quantidade de slots PCIe da placa-mãe não informada.", [...gpus, board]);
  if (gpus.length > slots) {
    return result("incompatible", "A quantidade de GPUs excede os slots PCIe informados.", [...gpus, board], `${gpus.length} GPUs para ${slots} slots`);
  }
  return result("compatible", "A quantidade de GPUs cabe nos slots PCIe informados.", [...gpus, board]);
}

function motherboardCase(board: CompatibilityPart, pcCase: CompatibilityPart) {
  const formFactor = textValue(board.specs.formFactor);
  const supported = stringsValue(pcCase.specs.formFactorSupport);
  if (!formFactor || !supported) {
    return result("unknown", "Formato da placa-mãe ou formatos suportados pelo gabinete não informado.", [board, pcCase]);
  }
  const formFactorRank = (value: string) => {
    const valueNormalized = normalized(value);
    if (valueNormalized.includes("xl-atx")) return 5;
    if (valueNormalized.includes("e-atx")) return 4;
    if (valueNormalized === "atx") return 3;
    if (valueNormalized.includes("m-atx")) return 2;
    if (valueNormalized.includes("mini-itx") || valueNormalized.includes("mini-dtx")) return 1;
    return 0;
  };
  const boardRank = formFactorRank(formFactor);
  if (!supported.some((item) => normalized(item) === normalized(formFactor) || formFactorRank(item) >= boardRank && boardRank > 0)) {
    return result("incompatible", "O formato da placa-mãe não é suportado pelo gabinete.", [board, pcCase], `${formFactor}; suporta ${supported.join(", ")}`);
  }
  return result("compatible", "O gabinete suporta o formato da placa-mãe.", [board, pcCase], formFactor);
}

function psuCase(psu: CompatibilityPart, pcCase: CompatibilityPart) {
  const psuFormat = textValue(psu.specs.formFactor);
  const supported = stringsValue(pcCase.specs.psuFormFactors);
  if (!psuFormat || !supported) {
    return result("unknown", "Formato da fonte ou formatos aceitos pelo gabinete não informado.", [psu, pcCase]);
  }
  if (!supported.some((item) => normalized(item) === normalized(psuFormat))) {
    return result("incompatible", "O gabinete não informa suporte ao formato da fonte.", [psu, pcCase], `${psuFormat}; suporta ${supported.join(", ")}`);
  }
  return result("compatible", "O gabinete suporta o formato da fonte.", [psu, pcCase], psuFormat);
}

function storageMotherboard(storage: CompatibilityPart, board: CompatibilityPart) {
  const storageInterface = textValue(storage.specs.interface);
  const supported = stringsValue(board.specs.storageInterfaces);
  if (!storageInterface || !supported) {
    return result("unknown", "Interface do armazenamento ou interfaces da placa-mãe não informadas.", [storage, board]);
  }
  if (!storageInterfaceSupported(storageInterface, supported)) {
    return result("incompatible", "A placa-mãe não informa suporte à interface do armazenamento.", [storage, board], `${storageInterface}; suporta ${supported.join(", ")}`);
  }
  const storagePcieGen = parsePcieGeneration(storageInterface);
  if (storagePcieGen !== undefined) {
    const matchingNvme = supported.filter((item) => isNvmeOrPcieInterface(normalized(item)));
    const hasGenericNvme = matchingNvme.some((item) => parsePcieGeneration(item) === undefined);
    const boardGens = matchingNvme
      .map((item) => ({ label: item, gen: parsePcieGeneration(item) }))
      .filter((entry): entry is { label: string; gen: number } => entry.gen !== undefined);
    if (!hasGenericNvme && boardGens.length > 0) {
      const bestBoard = boardGens.sort((a, b) => b.gen - a.gen)[0];
      if (bestBoard && storagePcieGen > bestBoard.gen) {
        return result(
          "warning",
          "O armazenamento operará limitado à geração PCIe da placa-mãe.",
          [storage, board],
          `${storageInterface} em slot ${bestBoard.label}`,
        );
      }
    }
  }
  return result("compatible", "A interface do armazenamento é suportada.", [storage, board], storageInterface);
}

function powerSupply(psu: CompatibilityPart, cpu?: CompatibilityPart, gpus: CompatibilityPart[] = []): CompatibilityResult | null {
  if (!cpu && gpus.length === 0) return null;
  const wattage = numberValue(psu.specs.wattageW);
  const components = [psu, ...(cpu ? [cpu] : []), ...gpus];
  if (wattage === undefined) {
    return result("unknown", "Potência da fonte não informada.", components);
  }

  const cpuTdp = cpu ? numberValue(cpu.specs.tdpW) : undefined;
  const estimated = cpuTdp !== undefined ? cpuTdp + 100 : undefined;

  if (gpus.length === 0) {
    if (estimated !== undefined) {
      if (wattage < estimated) {
        return result("incompatible", "A potência da fonte é inferior ao requisito estimado.", components, `${wattage} W disponíveis; pelo menos ${Math.ceil(estimated)} W necessários`);
      }
      if (wattage < estimated * 1.2) {
        return result("warning", "A fonte está próxima do limite estimado do sistema.", components, `${wattage} W para requisito de ${Math.ceil(estimated)} W`);
      }
      return result("compatible", "A potência da fonte atende ao sistema sem GPU dedicada.", components, `${wattage} W`);
    }
    if (wattage < 300) {
      return result("warning", "Fonte abaixo de 300 W sem TDP da CPU informado; confira o consumo do sistema.", components, `${wattage} W`);
    }
    return result("compatible", "A potência da fonte atende ao sistema com gráficos integrados.", components, `${wattage} W`);
  }

  const gpuRecommendations = gpus.map((gpu) => numberValue(gpu.specs.recommendedPsuW));
  const maxRecommended = gpuRecommendations.every((value): value is number => value !== undefined)
    ? Math.max(...gpuRecommendations)
    : undefined;
  const required = Math.max(estimated ?? 0, maxRecommended ?? 0);

  if (required > 0 && wattage < required) {
    return result("incompatible", "A potência da fonte é inferior ao requisito estimado.", components, `${wattage} W disponíveis; pelo menos ${Math.ceil(required)} W necessários`);
  }
  if (maxRecommended === undefined) {
    return result("unknown", "Faltam dados de potência recomendada da GPU para validar a fonte com segurança.", components);
  }
  if (required > 0 && wattage < required * 1.2) {
    return result("warning", "A fonte está próxima do limite estimado do sistema.", components, `${wattage} W para requisito de ${Math.ceil(required)} W`);
  }
  return result("compatible", "A potência da fonte atende aos componentes informados.", components, `${wattage} W`);
}

function ramCombination(rams: CompatibilityPart[]) {
  if (rams.length < 2) return [];
  const checks: CompatibilityResult[] = [];
  const lotIds = rams.map((ram) => ram.lotId ?? ram.id);
  if (new Set(lotIds).size > 1) {
    checks.push(result("warning", "Módulos de RAM de itens/lotes diferentes podem não operar como um kit pareado.", rams));
  }
  const frequencies = rams
    .map((ram) => numberValue(ram.specs.frequencyMhz))
    .filter((value): value is number => value !== undefined);
  if (new Set(frequencies).size > 1) {
    const min = Math.min(...frequencies);
    const max = Math.max(...frequencies);
    checks.push(result(
      "warning",
      "Módulos de RAM com frequências diferentes operarão na menor frequência.",
      rams,
      `${min} MHz × ${max} MHz`,
    ));
  }
  const eccValues = rams
    .map((ram) => (typeof ram.specs.ecc === "boolean" ? ram.specs.ecc : undefined))
    .filter((value): value is boolean => value !== undefined);
  if (new Set(eccValues).size > 1) {
    checks.push(result(
      "warning",
      "Misturar módulos ECC e não-ECC pode impedir a inicialização ou desativar a correção de erros.",
      rams,
    ));
  }
  return checks;
}

const statusPriority: Record<CompatibilityStatus, number> = {
  compatible: 0,
  warning: 1,
  unknown: 2,
  incompatible: 3,
};

export function evaluateCompatibility(parts: CompatibilityPart[]) {
  const byCategory = (category: ComponentCategory) => parts.filter((part) => part.category === category);
  const cpus = byCategory("CPU");
  const boards = byCategory("MOTHERBOARD");
  const rams = byCategory("RAM");
  const gpus = byCategory("GPU");
  const storages = byCategory("STORAGE");
  const psus = byCategory("PSU");
  const cases = byCategory("CASE");
  const coolers = byCategory("CPU_COOLER");
  const checks: CompatibilityResult[] = [];

  for (const cpu of cpus) for (const board of boards) checks.push(...cpuMotherboard(cpu, board));
  for (const cpu of cpus) for (const ram of rams) checks.push(...cpuRamFrequency(cpu, ram));
  for (const board of boards) checks.push(...ramMotherboard(rams, board, cpus[0]));
  checks.push(...ramCombination(rams));
  for (const cooler of coolers) {
    for (const cpu of cpus) {
      checks.push(coolerSocket(cooler, cpu));
    }
    for (const board of boards) checks.push(coolerSocket(cooler, board));
  }
  for (const gpu of gpus) {
    for (const board of boards) checks.push(gpuMotherboard(gpu, board));
  }
  for (const board of boards) if (gpus.length) checks.push(gpuSlotCount(gpus, board));
  for (const board of boards) for (const pcCase of cases) checks.push(motherboardCase(board, pcCase));
  for (const psu of psus) for (const pcCase of cases) checks.push(psuCase(psu, pcCase));
  for (const storage of storages) for (const board of boards) checks.push(storageMotherboard(storage, board));
  for (const psu of psus) {
    const powerCheck = powerSupply(psu, cpus[0], gpus);
    if (powerCheck) checks.push(powerCheck);
  }

  const overall = [...checks].sort((a, b) => statusPriority[b.status] - statusPriority[a.status])[0]?.status ?? "unknown";
  return { status: overall, checks };
}
