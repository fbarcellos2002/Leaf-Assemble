"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

import { addBuildComponent, releaseBuildComponent } from "../actions";

export type AssemblySlot = {
  slot: string;
  category: string;
  label: string;
  interface?: string;
  selectable: boolean;
};

export type AssemblyOption = { selection: string; label: string };

export type InstalledPart = {
  buildComponentId: string;
  description: string;
  lot: string;
  quantity: number;
  status: string;
  category: string;
  specs: Record<string, unknown>;
};

type Props = {
  buildId: string;
  slots: AssemblySlot[];
  optionsBySlot: Record<string, AssemblyOption[]>;
  installedBySlot: Record<string, InstalledPart>;
  canEdit: boolean;
  motherboardHasM2: boolean;
  motherboardFormFactor?: string;
  motherboardMemoryType?: string;
  initialSlot?: string;
};

type GroupKey =
  | "case"
  | "cpu"
  | "gpu"
  | "psu"
  | "cpu_cooler"
  | "ram"
  | "motherboard"
  | "storage";

type CalloutNode = {
  key: GroupKey;
  side: "left" | "right";
  rowY: number;
  title: string;
  shortTitle: string;
  slots: AssemblySlot[];
  installedCount: number;
  totalCount: number;
  selectable: boolean;
  active: boolean;
  summary: string;
  primarySlot: string;
};

const statusLabels: Record<string, string> = {
  compatible: "Compatível",
  warning: "Alerta",
  incompatible: "Incompatível",
  unknown: "Dados insuficientes",
};

const statusPillClasses: Record<string, string> = {
  compatible: "status-success",
  warning: "status-warning",
  incompatible: "status-danger",
  unknown: "status-neutral",
};

// Millimeter-proportional PCB footprints anchored flush to the rear I/O plane (x = 308).
// Real dimensions: ATX 244×305, E-ATX 305×305, XL-ATX 262×345, m-ATX 244×244, Mini-DTX 170×203, Mini-ITX 170×170.
const boardDimensions: Record<string, { width: number; height: number; bracketSlots: number; y: number }> = {
  "XL-ATX": { width: 318, height: 368, bracketSlots: 8, y: 108 },
  "E-ATX": { width: 342, height: 352, bracketSlots: 7, y: 114 },
  ATX: { width: 296, height: 352, bracketSlots: 7, y: 114 },
  "m-ATX": { width: 284, height: 286, bracketSlots: 4, y: 114 },
  "Mini-DTX": { width: 226, height: 258, bracketSlots: 2, y: 114 },
  "Mini-ITX": { width: 224, height: 224, bracketSlots: 1, y: 114 },
};

function getBoardGeometry(formFactor?: string) {
  const spec = boardDimensions[formFactor ?? "ATX"] ?? boardDimensions.ATX;
  return { ...spec, x: 308 };
}

function getChassisGeometry(casePart?: InstalledPart, boardFormFactor?: string) {
  const supports = Array.isArray(casePart?.specs.formFactorSupport)
    ? (casePart?.specs.formFactorSupport as unknown[]).map((item) => String(item))
    : [];
  const hasBig =
    supports.includes("XL-ATX") ||
    supports.includes("E-ATX") ||
    boardFormFactor === "XL-ATX" ||
    boardFormFactor === "E-ATX";
  const isCompactItx =
    supports.length > 0 &&
    !supports.includes("ATX") &&
    !supports.includes("Micro-ATX") &&
    !supports.includes("E-ATX") &&
    !supports.includes("XL-ATX");
  const isMicroTower =
    supports.length > 0 &&
    !supports.includes("ATX") &&
    !supports.includes("E-ATX") &&
    !supports.includes("XL-ATX") &&
    supports.includes("Micro-ATX");

  if (hasBig) {
    return {
      label: "Full Tower",
      outerX: 266,
      outerY: 42,
      outerW: 632,
      outerH: 574,
      frontFanCount: 3,
      shroudY: 492,
    };
  }
  if (isCompactItx) {
    return {
      label: "Compact SFF / ITX",
      outerX: 274,
      outerY: 74,
      outerW: 520,
      outerH: 514,
      frontFanCount: 2,
      shroudY: 472,
    };
  }
  if (isMicroTower) {
    return {
      label: "Mini Tower m-ATX",
      outerX: 270,
      outerY: 56,
      outerW: 576,
      outerH: 548,
      frontFanCount: 2,
      shroudY: 484,
    };
  }
  return {
    label: "Mid Tower",
    outerX: 270,
    outerY: 46,
    outerW: 620,
    outerH: 566,
    frontFanCount: 3,
    shroudY: 488,
  };
}

function slotToGroup(slot: AssemblySlot): GroupKey {
  if (slot.slot === "case") return "case";
  if (slot.slot === "cpu") return "cpu";
  if (slot.slot === "cpu_cooler") return "cpu_cooler";
  if (slot.slot === "motherboard") return "motherboard";
  if (slot.slot === "psu") return "psu";
  if (slot.slot.startsWith("ram-")) return "ram";
  if (slot.slot.startsWith("gpu-")) return "gpu";
  return "storage";
}

function isM2Storage(iface?: string) {
  const lower = (iface ?? "").toLocaleLowerCase("pt-BR");
  return lower.includes("m.2") || lower.includes("nvme") || lower.includes("pcie");
}

function isStockLowProfileCooler(part?: InstalledPart) {
  if (!part) return false;
  const text = `${part.description} ${String(part.specs.coolerType ?? "")}`.toLocaleLowerCase("pt-BR");
  return (
    text.includes("box") ||
    text.includes("stock") ||
    text.includes("wraith stealth") ||
    text.includes("wraith spire") ||
    text.includes("wraith prism") ||
    text.includes("am1")
  );
}

function isLiquidCoolerPart(part?: InstalledPart) {
  if (!part) return false;
  const text = String(part.specs.coolerType ?? "").toLocaleLowerCase("pt-BR");
  return text.includes("aio") || text.includes("liquid");
}

function isCustomLiquidPart(part?: InstalledPart) {
  if (!part) return false;
  const text = String(part.specs.coolerType ?? "").toLocaleLowerCase("pt-BR");
  return text.includes("custom");
}

function shortPartTag(part?: InstalledPart, maxLen = 22) {
  if (!part) return "";
  const raw = part.description.split("·")[0]?.trim() || part.description;
  return raw.length > maxLen ? `${raw.slice(0, maxLen - 1)}…` : raw;
}

function ReserveButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      className="button button-primary h-[42px] w-full"
      disabled={disabled || pending}
      type="submit"
    >
      {pending ? "Reservando…" : "Reservar componente"}
    </button>
  );
}

/** Realistic side-profile 25mm case fan (mounted vertically on rear or front chassis wall). */
function SideProfileFan({
  x,
  y,
  height,
  orientation,
  active,
}: {
  x: number;
  y: number;
  height: number;
  orientation: "rear" | "front";
  active: boolean;
}) {
  const width = 20;
  const frameStroke = active ? "#4eb07f" : "#3a5045";
  const finColor = active ? "#67c797" : "#435b4f";
  const slats = Math.max(5, Math.floor((height - 16) / 14));
  const slatStep = (height - 16) / slats;

  return (
    <g>
      <rect
        fill="#0e1712"
        height={height}
        rx="3"
        stroke={frameStroke}
        strokeWidth="1.5"
        width={width}
        x={x}
        y={y}
      />
      {/* Corner rubber anti-vibration pads */}
      <rect fill={frameStroke} height="5" rx="1" width={width} x={x} y={y + 1} opacity="0.55" />
      <rect fill={frameStroke} height="5" rx="1" width={width} x={x} y={y + height - 6} opacity="0.55" />
      {/* Angled impeller blade profile */}
      {Array.from({ length: slats }, (_, idx) => {
        const sy = y + 9 + idx * slatStep;
        return (
          <line
            key={idx}
            stroke={finColor}
            strokeLinecap="round"
            strokeOpacity={active ? 0.65 : 0.35}
            strokeWidth="1.6"
            x1={orientation === "front" ? x + 4 : x + width - 4}
            x2={orientation === "front" ? x + width - 4 : x + 4}
            y1={sy}
            y2={sy + 6}
          />
        );
      })}
      {/* Motor hub silhouette */}
      <rect
        fill="#1a2c23"
        height={height * 0.28}
        rx="2"
        stroke={frameStroke}
        strokeWidth="1"
        width="6"
        x={orientation === "front" ? x + width - 7 : x + 1}
        y={y + height * 0.36}
      />
    </g>
  );
}

/** Realistic top-mounted horizontal fan/radiator profile. */
function TopRadiatorAssembly({
  x,
  y,
  width,
  selected,
  isCustom,
}: {
  x: number;
  y: number;
  width: number;
  selected: boolean;
  isCustom: boolean;
}) {
  const stroke = selected ? "#e8bf6f" : "#67c797";
  const fanCount = width >= 260 ? 3 : 2;
  const fanWidth = (width - 14 - (fanCount - 1) * 6) / fanCount;

  return (
    <g>
      {/* Aluminum radiator core (top) */}
      <rect fill="#1a2d24" height="17" rx="3" stroke={stroke} strokeWidth="1.8" width={width} x={x} y={y} />
      {/* Radiator micro-fins */}
      {Array.from({ length: Math.floor((width - 24) / 7) }, (_, idx) => (
        <line
          key={idx}
          stroke="#59a880"
          strokeOpacity="0.4"
          strokeWidth="1"
          x1={x + 12 + idx * 7}
          x2={x + 12 + idx * 7}
          y1={y + 3}
          y2={y + 14}
        />
      ))}
      {/* End tanks */}
      <rect fill="#243d31" height="17" rx="2" stroke={stroke} strokeWidth="1.2" width="12" x={x} y={y} />
      <rect
        fill="#243d31"
        height="17"
        rx="2"
        stroke={stroke}
        strokeWidth="1.2"
        width="16"
        x={x + width - 16}
        y={y}
      />
      {/* Bottom exhaust fans bolted under radiator */}
      {Array.from({ length: fanCount }, (_, idx) => {
        const fx = x + 7 + idx * (fanWidth + 6);
        return (
          <g key={idx}>
            <rect
              fill="#111d17"
              height="13"
              rx="2.5"
              stroke={selected ? "#e8bf6f" : "#4b7b63"}
              strokeWidth="1.3"
              width={fanWidth}
              x={fx}
              y={y + 18}
            />
            <line
              stroke="#67c797"
              strokeDasharray="6 4"
              strokeOpacity="0.55"
              strokeWidth="2"
              x1={fx + 8}
              x2={fx + fanWidth - 8}
              y1={y + 24.5}
              y2={y + 24.5}
            />
          </g>
        );
      })}
      <text
        fill="#c5f1db"
        fontSize="7"
        fontWeight="800"
        letterSpacing="0.8"
        textAnchor="middle"
        x={x + width / 2}
        y={y + 11}
      >
        {isCustom ? "RADIADOR CUSTOM 360MM" : `RADIADOR AIO ${fanCount === 3 ? "360" : "240"}MM`}
      </text>
    </g>
  );
}

function LeaderLine({
  points,
  anchorX,
  anchorY,
  state,
}: {
  points: string;
  anchorX: number;
  anchorY: number;
  state: "selected" | "installed" | "free" | "locked";
}) {
  const stroke =
    state === "selected"
      ? "#e8bf6f"
      : state === "installed"
        ? "#67c797"
        : state === "free"
          ? "#8fa99b"
          : "#465c50";
  const width = state === "selected" ? 2.4 : state === "installed" ? 1.75 : 1.3;
  return (
    <g className="pointer-events-none">
      <polyline
        fill="none"
        points={points}
        stroke={stroke}
        strokeDasharray={state === "locked" ? "4 4" : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={state === "locked" ? 0.45 : 0.92}
        strokeWidth={width}
      />
      <circle
        cx={anchorX}
        cy={anchorY}
        fill={state === "selected" ? "#e8bf6f" : state === "installed" ? "#67c797" : "#15231c"}
        r={state === "selected" ? 5 : 3.8}
        stroke={stroke}
        strokeWidth="2"
      />
    </g>
  );
}

function CalloutCard({
  node,
  onSelect,
  onHover,
}: {
  node: CalloutNode;
  onSelect: (slot: string) => void;
  onHover?: (group: GroupKey | null) => void;
}) {
  const installed = node.installedCount > 0;
  const full = node.totalCount > 0 && node.installedCount >= node.totalCount;
  const locked = !node.selectable && !installed;

  return (
    <button
      aria-pressed={node.active}
      className={`group flex w-full flex-col justify-between rounded-lg border px-2.5 py-2 text-left transition ${
        node.active
          ? "border-[#e8bf6f] bg-[#2a291b]/95 text-[#fff7e6] shadow-[0_0_0_2px_rgba(232,191,111,0.28)]"
          : installed
            ? "border-[#58b689]/75 bg-[#142a20]/95 text-[#edf7f1] hover:border-[#7fe0b0]"
            : node.selectable
              ? "border-[#4b6758] bg-[#13201a]/95 text-[#dcebe3] hover:border-[#82ce9e] hover:bg-[#1a2c23]"
              : "border-[#2c3d34] bg-[#101a15]/85 text-[#7c9487] opacity-70"
      } disabled:cursor-not-allowed`}
      disabled={locked}
      onClick={() => onSelect(node.primarySlot)}
      onMouseEnter={() => onHover?.(node.key)}
      onMouseLeave={() => onHover?.(null)}
      title={`${node.title} — ${node.summary}`}
      type="button"
    >
      <span className="flex items-center justify-between gap-1.5">
        <span className="truncate text-[10px] font-extrabold tracking-[0.08em] uppercase">
          {node.shortTitle}
        </span>
        <span
          className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold tabular-nums ${
            node.active
              ? "bg-[#e8bf6f] text-[#1a1d14]"
              : full
                ? "bg-[#356d51] text-[#e7f8ef]"
                : installed
                  ? "bg-[#29543e] text-[#b4ebd0]"
                  : node.selectable
                    ? "bg-[#24382d] text-[#a7c2b3]"
                    : "bg-[#1a2620] text-[#6d8376]"
          }`}
        >
          {node.totalCount > 1
            ? `${node.installedCount}/${node.totalCount}`
            : installed
              ? "OK"
              : node.selectable
                ? "LIVRE"
                : "BLQ"}
        </span>
      </span>
      <span className="mt-1 block truncate text-[10px] opacity-80">{node.summary}</span>
    </button>
  );
}

function TechnicalRigSvg({
  slots,
  selectedSlot,
  activeGroup,
  hoveredGroup,
  nodes,
  motherboardFormFactor,
  motherboardMemoryType,
  installedBySlot,
  onSelectSlot,
  onHoverGroup,
  compactView,
  showAirflow,
  showCables,
}: {
  slots: AssemblySlot[];
  selectedSlot: string;
  activeGroup: GroupKey;
  hoveredGroup: GroupKey | null;
  nodes: Record<GroupKey, CalloutNode>;
  motherboardFormFactor?: string;
  motherboardMemoryType?: string;
  installedBySlot: Record<string, InstalledPart>;
  onSelectSlot: (slot: string) => void;
  onHoverGroup: (group: GroupKey | null) => void;
  compactView: boolean;
  showAirflow: boolean;
  showCables: boolean;
}) {
  const installedBoard = installedBySlot.motherboard;
  const installedCpu = installedBySlot.cpu;
  const installedCase = installedBySlot.case;
  const installedPsu = installedBySlot.psu;
  const installedCooler = installedBySlot.cpu_cooler;

  const board = getBoardGeometry(motherboardFormFactor);
  const chassis = getChassisGeometry(installedCase, motherboardFormFactor);

  const memorySlots = slots.filter((slot) => slot.slot.startsWith("ram-"));
  const pcieSlots = slots.filter((slot) => slot.slot.startsWith("gpu-"));
  const storageSlots = slots.filter((slot) => slot.category === "STORAGE");
  const m2Slots = storageSlots.filter((slot) => isM2Storage(slot.interface));
  const sataSlots = storageSlots.filter((slot) => !isM2Storage(slot.interface));

  const installedRamCount = memorySlots.filter((slot) => installedBySlot[slot.slot]).length;
  const installedGpus = pcieSlots
    .map((slot, index) => ({ slot, index, part: installedBySlot[slot.slot] }))
    .filter((entry): entry is { slot: AssemblySlot; index: number; part: InstalledPart } =>
      Boolean(entry.part),
    );

  // Separate installed SATA drives into 2.5" SSDs (tray-mounted) vs 3.5" HDs/SSHDs (lower drive cage)
  const installedSataDrives = sataSlots
    .map((slot) => ({ slot, part: installedBySlot[slot.slot] }))
    .filter((entry): entry is { slot: AssemblySlot; part: InstalledPart } => Boolean(entry.part));
  const installedSataSsds = installedSataDrives.filter(
    (entry) => String(entry.part.specs.type ?? "").toUpperCase() === "SSD",
  );
  const installedSataHdds = installedSataDrives.filter(
    (entry) => String(entry.part.specs.type ?? "").toUpperCase() !== "SSD",
  );

  // Chassis interior bounds
  const innerX = chassis.outerX + 14;
  const innerY = chassis.outerY + 14;
  const innerW = chassis.outerW - 28;
  const innerRight = innerX + innerW;
  const shroudY = chassis.shroudY;
  const chamberH = shroudY - innerY;
  const lowerH = chassis.outerY + chassis.outerH - 12 - (shroudY + 8);

  // Motherboard internal geometry (supports both standard 2/4-DIMM and 8-DIMM HEDT quad-channel)
  const dimmCount = memorySlots.length;
  const isQuadChannel8 = dimmCount >= 8;

  const cpuW = isQuadChannel8 ? 74 : Math.min(82, Math.round(board.width * 0.29));
  const cpuH = isQuadChannel8 ? 82 : Math.min(82, Math.round(board.height * 0.27));
  const cpuX = isQuadChannel8
    ? board.x + Math.round(board.width * 0.34)
    : board.x + Math.round(board.width * 0.25);
  const cpuY = board.y + 38;
  const cpuCx = cpuX + cpuW / 2;
  const cpuCy = cpuY + cpuH / 2;

  const dimmY = board.y + 30;
  const dimmH = Math.min(134, Math.round(board.height * 0.46));
  const dimmSlotPositions = memorySlots.map((slot, idx) => {
    if (isQuadChannel8) {
      const half = Math.ceil(memorySlots.length / 2);
      const isLeftBank = idx < half;
      const bankIdx = isLeftBank ? idx : idx - half;
      const w = 6.5;
      const gap = 10;
      const x = isLeftBank
        ? cpuX - 12 - (half - bankIdx) * gap
        : cpuX + cpuW + 12 + bankIdx * gap;
      return { slot, x, w, isLeftBank };
    }
    const w = dimmCount <= 2 ? 10 : 8;
    const gap = dimmCount <= 2 ? 16 : 13;
    const totalW = Math.max(1, dimmCount) * gap;
    const startX = board.x + board.width - 22 - totalW;
    return { slot, x: startX + idx * gap, w, isLeftBank: false };
  });

  const rightmostDimm = dimmSlotPositions[dimmSlotPositions.length - 1];
  const dimmRightX = rightmostDimm ? rightmostDimm.x + rightmostDimm.w : board.x + board.width - 26;
  const dimmAnchorY = dimmY + dimmH * 0.42;

  // M.2 & PCIe exact vertical layout (no overlaps across Mini-ITX to XL-ATX)
  const isMiniItx = motherboardFormFactor === "Mini-ITX";
  const isMiniDtx = motherboardFormFactor === "Mini-DTX";
  const isMicroAtx = motherboardFormFactor === "m-ATX";

  const pcieStartY = isMiniItx
    ? board.y + board.height - 46
    : isMiniDtx
      ? board.y + board.height - 76
      : isMicroAtx
        ? board.y + 158
        : board.y + 172;
  const pcieGap = pcieSlots.length > 5 ? 21 : pcieSlots.length > 4 ? 24 : 28;
  const visiblePcieSlots = pcieSlots.slice(0, 7);

  // M.2_1 sits directly above primary PCIe x16; M.2_2/M.2_3 sit cleanly between lower PCIe lanes
  const primaryM2Y = Math.min(cpuY + cpuH + 13, pcieStartY - 22);
  const visibleM2Slots = m2Slots.slice(0, 3).map((slot, index) => {
    const y =
      index === 0
        ? primaryM2Y
        : Math.min(pcieStartY + index * pcieGap + 15, board.y + board.height - 24);
    const x = board.x + 40;
    const w = Math.min(126, Math.round(board.width * 0.44));
    return { slot, index, x, y, w };
  });

  // PCH / Chipset heatsink (bottom-right of PCB)
  const pchW = isMiniItx ? 40 : 54;
  const pchH = isMiniItx ? 30 : 44;
  const pchX = board.x + board.width - pchW - 18;
  const pchY = board.y + board.height - pchH - 16;
  const boardChipset = String(installedBoard?.specs.chipset ?? "").trim();

  // Cooler rendering mode
  const isLiquid = isLiquidCoolerPart(installedCooler);
  const isCustomLoop = isCustomLiquidPart(installedCooler);
  const isStockCooler = !isLiquid && isStockLowProfileCooler(installedCooler);
  const radW = Math.min(280, innerW - 180);
  const radX = innerX + 64;
  const radY = innerY + 4;

  // PSU exact geometry by form factor
  const psuForm = String(installedPsu?.specs.formFactor ?? "ATX");
  const psuW = psuForm === "TFX" ? 212 : psuForm === "SFX" || psuForm === "SFX-L" ? 136 : 188;
  const psuH = psuForm === "TFX" ? 54 : psuForm === "SFX" || psuForm === "SFX-L" ? 64 : 78;
  const psuX = innerX + 6;
  const psuY = shroudY + 8 + Math.max(8, lowerH - psuH - 10);

  // Storage cages (3.5" lower cage + 2.5" tray mounts)
  const cageW = Math.max(120, Math.min(194, innerRight - (psuX + psuW) - 52));
  const cageX = innerRight - cageW - 20;
  const cageY = shroudY + 14;
  const cageH = Math.max(76, lowerH - 18);

  const ssdTrayX = Math.min(innerRight - 108, Math.max(board.x + board.width + 44, 676));
  const showSsdTray = ssdTrayX + 78 < innerRight - 28;

  // Cable grommets on motherboard tray right of PCB
  const grommetX = board.x + board.width + 14;
  const hasGrommets = grommetX + 14 < innerRight - 34;

  // Compute leader line anchors cleanly without crossing
  const selectedPcieIdx = Math.max(
    0,
    visiblePcieSlots.findIndex((slot) => slot.slot === selectedSlot),
  );
  const pcieAnchorY = pcieStartY + selectedPcieIdx * pcieGap + 6;
  const boardAnchorY = Math.min(board.y + board.height - 26, pchY + pchH / 2);

  const selectedM2 = visibleM2Slots.find((item) => item.slot.slot === selectedSlot);
  const storageAnchorIsM2Only =
    Boolean(selectedM2) || (sataSlots.length === 0 && visibleM2Slots.length > 0);
  const m2Target = selectedM2 ?? visibleM2Slots[0];

  const isHighlighted = (key: GroupKey) => activeGroup === key || hoveredGroup === key;
  const nodeState = (key: GroupKey): "selected" | "installed" | "free" | "locked" => {
    const node = nodes[key];
    if (node.active || hoveredGroup === key) return "selected";
    if (node.installedCount > 0) return "installed";
    if (node.selectable) return "free";
    return "locked";
  };

  // GPU visual helper
  const getGpuVisual = (part: InstalledPart) => {
    const vram = Number(part.specs.vramGb ?? 0);
    const psuRec = Number(part.specs.recommendedPsuW ?? 0);
    const brand = String(part.specs.chipBrand ?? "").toUpperCase();
    const isLowProfile = psuRec > 0 && psuRec <= 350 && vram <= 6;
    const height = isLowProfile ? 28 : vram >= 16 ? 48 : 40;
    const maxAllowedW = innerRight - 34 - (innerX + 2);
    const desiredW = isLowProfile ? 236 : vram >= 16 ? 378 : vram >= 8 ? 320 : 272;
    const width = Math.min(maxAllowedW, Math.max(210, desiredW));
    const accent =
      brand === "AMD" ? "#e5735c" : brand === "INTEL" ? "#5da9e9" : "#67c797";
    const needsExternalPower = psuRec === 0 ? vram >= 6 : psuRec >= 400;
    return { vram, brand, height, width, accent, needsExternalPower };
  };

  return (
    <svg
      aria-label="Diagrama técnico 2D interativo da montagem do computador"
      className="block h-full w-full select-none"
      fill="none"
      role="img"
      viewBox={compactView ? "244 26 672 616" : "0 0 1160 664"}
    >
      <defs>
        <pattern height="20" id="cad-grid-minor" patternUnits="userSpaceOnUse" width="20">
          <path d="M20 0H0V20" fill="none" stroke="#68a386" strokeOpacity="0.065" strokeWidth="1" />
        </pattern>
        <pattern height="100" id="cad-grid-major" patternUnits="userSpaceOnUse" width="100">
          <rect fill="url(#cad-grid-minor)" height="100" width="100" />
          <path d="M100 0H0V100" fill="none" stroke="#76b897" strokeOpacity="0.12" strokeWidth="1" />
        </pattern>
        <linearGradient id="rig-chassis" x1="270" x2="890" y1="46" y2="612" gradientUnits="userSpaceOnUse">
          <stop stopColor="#263830" />
          <stop offset="0.5" stopColor="#17241e" />
          <stop offset="1" stopColor="#0f1814" />
        </linearGradient>
        <linearGradient id="rig-pcb" x1={board.x} x2={board.x + board.width} y1={board.y} y2={board.y + board.height} gradientUnits="userSpaceOnUse">
          <stop stopColor="#20352b" />
          <stop offset="1" stopColor="#13211a" />
        </linearGradient>
        <linearGradient id="rig-gpu-body" x1="290" x2="660" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#354940" />
          <stop offset="0.5" stopColor="#22312a" />
          <stop offset="1" stopColor="#16211c" />
        </linearGradient>
        <linearGradient id="rig-ihs" x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#9fb8aa" />
          <stop offset="0.5" stopColor="#728c7e" />
          <stop offset="1" stopColor="#526a5e" />
        </linearGradient>
        <marker id="airflow-cool" markerHeight="6" markerWidth="6" orient="auto" refX="4" refY="3">
          <path d="M0,0 L6,3 L0,6 Z" fill="#5da9e9" />
        </marker>
        <marker id="airflow-warm" markerHeight="6" markerWidth="6" orient="auto" refX="4" refY="3">
          <path d="M0,0 L6,3 L0,6 Z" fill="#e89a5a" />
        </marker>
      </defs>

      {/* Engineering Blueprint Grid */}
      <rect fill="url(#cad-grid-major)" height="664" width="1160" x="0" y="0" />

      {/* ==================================================================
          1. CHASSIS OUTER SHELL + STRUCTURAL CHAMBER + TRUE SIDE-PROFILE FANS
         ================================================================== */}
      <g
        className="cursor-pointer"
        onClick={() => {
          if (nodes.case.selectable || nodes.case.installedCount > 0) onSelectSlot("case");
        }}
        onMouseEnter={() => onHoverGroup("case")}
        onMouseLeave={() => onHoverGroup(null)}
      >
        {/* Outer steel chassis frame */}
        <rect
          fill="url(#rig-chassis)"
          height={chassis.outerH}
          rx="14"
          stroke={
            isHighlighted("case")
              ? "#e8bf6f"
              : installedCase
                ? "#5ab88a"
                : "#4a6457"
          }
          strokeDasharray={installedCase ? undefined : "8 6"}
          strokeWidth={isHighlighted("case") ? 3.2 : 2.2}
          width={chassis.outerW}
          x={chassis.outerX}
          y={chassis.outerY}
        />

        {/* Top perforated ventilation mesh bar */}
        <rect
          fill="#0c1410"
          height="5"
          rx="2"
          width={chassis.outerW - 96}
          x={chassis.outerX + 48}
          y={chassis.outerY + 4}
        />
        {/* Front perforated intake mesh bezel */}
        <rect
          fill="#111d17"
          height={chassis.outerH - 44}
          rx="3"
          stroke="#32483d"
          strokeWidth="1"
          width="6"
          x={chassis.outerX + chassis.outerW - 9}
          y={chassis.outerY + 22}
        />

        {/* Upper main interior chamber (motherboard tray backing) */}
        <rect
          fill="#0d1612"
          height={chamberH}
          rx="8"
          stroke="#2f453a"
          strokeWidth="1.4"
          width={innerW}
          x={innerX}
          y={innerY}
        />

        {/* Motherboard tray structural cutout behind CPU backplate */}
        <rect
          fill="#0a110e"
          height={cpuH + 14}
          rx="6"
          stroke="#1f3128"
          strokeWidth="1"
          width={cpuW + 14}
          x={cpuX - 7}
          y={cpuY - 7}
        />

        {/* Cable-management rubber grommets (right of motherboard) */}
        {hasGrommets
          ? [board.y + 48, board.y + 162, board.y + 276]
              .filter((gy) => gy + 44 < shroudY - 12)
              .map((gy, idx) => (
                <g key={idx}>
                  <rect
                    fill="#14201a"
                    height="46"
                    rx="6"
                    stroke="#2f443a"
                    strokeWidth="1.2"
                    width="14"
                    x={grommetX}
                    y={gy}
                  />
                  <line stroke="#0b120e" strokeWidth="1.5" x1={grommetX + 7} x2={grommetX + 7} y1={gy + 6} y2={gy + 40} />
                </g>
              ))
          : null}

        {/* Lower PSU & drive shroud steel divider */}
        <rect
          fill="#1a2821"
          height="8"
          width={innerW}
          x={innerX}
          y={shroudY}
        />
        <line stroke="#415b4e" strokeWidth="1.2" x1={innerX} x2={innerRight} y1={shroudY} y2={shroudY} />
        {/* Lower PSU shroud chamber */}
        <rect
          fill="#0c1410"
          height={lowerH}
          rx="6"
          stroke="#2f453a"
          strokeWidth="1.3"
          width={innerW}
          x={innerX}
          y={shroudY + 8}
        />

        {/* Chassis rubber feet */}
        <rect
          fill="#354a3f"
          height="11"
          rx="3"
          stroke="#4d675a"
          strokeWidth="1"
          width="58"
          x={chassis.outerX + 34}
          y={chassis.outerY + chassis.outerH}
        />
        <rect
          fill="#354a3f"
          height="11"
          rx="3"
          stroke="#4d675a"
          strokeWidth="1"
          width="58"
          x={chassis.outerX + chassis.outerW - 92}
          y={chassis.outerY + chassis.outerH}
        />

        {/* TRUE SIDE-PROFILE FANS: Rear 120mm exhaust (left wall) + Front intake stack (right wall) */}
        <SideProfileFan
          active={Boolean(installedCase)}
          height={104}
          orientation="rear"
          x={innerX + 2}
          y={board.y + 12}
        />
        {Array.from({ length: chassis.frontFanCount }, (_, idx) => {
          const fanH = chassis.frontFanCount === 3 ? 104 : 114;
          const totalH = chassis.frontFanCount * fanH + (chassis.frontFanCount - 1) * 14;
          const startY = innerY + Math.max(44, (chamberH - totalH) / 2);
          return (
            <SideProfileFan
              key={idx}
              active={Boolean(installedCase)}
              height={fanH}
              orientation="front"
              x={innerRight - 22}
              y={startY + idx * (fanH + 14)}
            />
          );
        })}

        {/* Rear chassis PCIe expansion slot brackets (aligned with motherboard PCIe slots!) */}
        {Array.from({ length: board.bracketSlots }, (_, idx) => {
          const by = pcieStartY + idx * pcieGap;
          if (by + 10 > shroudY - 6) return null;
          return (
            <rect
              key={idx}
              fill="#1a2821"
              height="10"
              rx="1.5"
              stroke="#466053"
              strokeWidth="1"
              width="12"
              x={chassis.outerX + 2}
              y={by + 1}
            />
          );
        })}
      </g>

      {/* ==================================================================
          2. SUBTLE INTERNAL POWER & DATA CABLING (when enabled & PSU/Board present)
         ================================================================== */}
      {showCables && installedBoard ? (
        <g className="pointer-events-none" opacity={installedPsu ? 0.85 : 0.32}>
          {/* 24-pin ATX main power harness from PSU shroud through grommet to right edge of PCB */}
          {hasGrommets ? (
            <path
              d={`M${psuX + psuW - 10} ${psuY + 18} C${grommetX + 8} ${psuY + 18}, ${grommetX + 10} ${board.y + 150}, ${grommetX + 7} ${board.y + 84} L${board.x + board.width - 2} ${board.y + 84}`}
              fill="none"
              stroke={installedPsu ? "#4a7c63" : "#35493f"}
              strokeLinecap="round"
              strokeWidth="5"
            />
          ) : null}
          {/* 8-pin EPS CPU power cable routed neatly to top-left corner */}
          <path
            d={`M${board.x + 20} ${board.y + 4} C${board.x + 20} ${innerY + 6}, ${innerX + 34} ${innerY + 8}, ${innerX + 24} ${innerY + 26}`}
            fill="none"
            stroke={installedPsu ? "#4a7c63" : "#35493f"}
            strokeLinecap="round"
            strokeWidth="3.2"
          />
          {/* SATA data cables from board edge to occupied SATA SSD / HDD bays */}
          {installedSataSsds.length > 0 && showSsdTray ? (
            <path
              d={`M${board.x + board.width} ${board.y + board.height - 86} C${board.x + board.width + 26} ${board.y + board.height - 86}, ${ssdTrayX - 18} 252, ${ssdTrayX} 252`}
              fill="none"
              stroke="#c99b44"
              strokeDasharray="4 3"
              strokeOpacity="0.65"
              strokeWidth="2"
            />
          ) : null}
          {installedSataHdds.length > 0 ? (
            <path
              d={`M${board.x + board.width} ${board.y + board.height - 68} C${board.x + board.width + 32} ${board.y + board.height - 68}, ${cageX - 18} ${cageY + 34}, ${cageX} ${cageY + 34}`}
              fill="none"
              stroke="#c99b44"
              strokeDasharray="4 3"
              strokeOpacity="0.65"
              strokeWidth="2"
            />
          ) : null}
        </g>
      ) : null}

      {/* ==================================================================
          3. MOTHERBOARD PCB (true form-factor proportions & real anatomy)
         ================================================================== */}
      <g
        className="cursor-pointer"
        onClick={() => onSelectSlot("motherboard")}
        onMouseEnter={() => onHoverGroup("motherboard")}
        onMouseLeave={() => onHoverGroup(null)}
      >
        <rect
          fill={installedBoard ? "url(#rig-pcb)" : "#111c16"}
          height={board.height}
          rx="7"
          stroke={
            isHighlighted("motherboard")
              ? "#e8bf6f"
              : installedBoard
                ? "#58b689"
                : "#506d5e"
          }
          strokeDasharray={installedBoard ? undefined : "7 5"}
          strokeWidth={isHighlighted("motherboard") ? 3 : 2}
          width={board.width}
          x={board.x}
          y={board.y}
        />

        {/* Subtle PCB copper trace paths */}
        <g opacity="0.22" stroke="#6ec79b" strokeWidth="1">
          <path d={`M${cpuX + cpuW} ${cpuY + 18} H${dimmRightX - 8}`} />
          <path d={`M${cpuX + cpuW} ${cpuY + 34} H${dimmRightX - 8}`} />
          <path d={`M${cpuCx} ${cpuY + cpuH} V${pcieStartY}`} />
          <path d={`M${cpuCx + 18} ${cpuY + cpuH} V${pchY + 10} H${pchX}`} />
        </g>

        {/* Realistic mounting standoffs (4 for ITX, 6 for m-ATX, 9 for ATX/E-ATX) */}
        {[
          [board.x + 10, board.y + 10],
          [board.x + board.width / 2, board.y + 10],
          [board.x + board.width - 10, board.y + 10],
          [board.x + 10, board.y + board.height - 10],
          [board.x + board.width - 10, board.y + board.height - 10],
          ...(!isMiniItx
            ? [
                [board.x + 10, board.y + board.height * 0.52],
                [board.x + board.width - 10, board.y + board.height * 0.52],
              ]
            : []),
          ...(board.height >= 330
            ? [
                [board.x + board.width / 2, board.y + board.height * 0.52],
                [board.x + board.width / 2, board.y + board.height - 10],
              ]
            : []),
        ].map(([sx, sy], idx) => (
          <g key={idx}>
            <circle cx={sx} cy={sy} fill="#8ea89a" r="3.2" stroke="#2c4237" strokeWidth="1.2" />
            <circle cx={sx} cy={sy} fill="#14211b" r="1.1" />
          </g>
        ))}

        {/* 8-pin EPS CPU Power Header (top-left of PCB) */}
        <rect
          fill="#1b2b23"
          height="9"
          rx="1.5"
          stroke="#5f7e6e"
          strokeWidth="1"
          width="20"
          x={board.x + 12}
          y={board.y + 4}
        />

        {/* Rear I/O Armor + Ports (flush to left edge of PCB) */}
        <rect
          fill="#192820"
          height={Math.min(104, board.height * 0.44)}
          rx="3"
          stroke="#597567"
          strokeWidth="1.4"
          width="26"
          x={board.x - 1}
          y={board.y + 18}
        />
        {/* I/O port slits */}
        {[0, 1, 2, 3, 4].map((p) => (
          <rect
            key={p}
            fill="#0d1612"
            height="10"
            rx="1"
            width="8"
            x={board.x + 2}
            y={board.y + 26 + p * 16}
          />
        ))}

        {/* Top VRM Heatsink + solid capacitors row */}
        <rect
          fill="#273d32"
          height="15"
          rx="3"
          stroke="#5c7a6b"
          strokeWidth="1.2"
          width={Math.min(118, board.width * 0.42)}
          x={cpuX - 4}
          y={board.y + 10}
        />
        {Array.from({ length: 5 }, (_, idx) => (
          <circle
            key={idx}
            cx={cpuX + 6 + idx * 14}
            cy={board.y + 30}
            fill="#698577"
            r="2.4"
            stroke="#22342b"
            strokeWidth="0.9"
          />
        ))}

        {/* 24-pin ATX Main Power Connector (right edge of PCB) */}
        <rect
          fill="#14201a"
          height={Math.min(68, board.height * 0.25)}
          rx="2"
          stroke="#5b7a6a"
          strokeWidth="1.2"
          width="9"
          x={board.x + board.width - 12}
          y={board.y + 50}
        />

        {/* CMOS CR2032 Coin Battery */}
        {!isMiniItx ? (
          <g>
            <circle
              cx={board.x + 34}
              cy={board.y + board.height - 32}
              fill="#8ca397"
              r="9"
              stroke="#3b5246"
              strokeWidth="1.5"
            />
            <circle cx={board.x + 34} cy={board.y + board.height - 32} fill="#b8cec2" r="5.5" />
          </g>
        ) : null}

        {/* PCH / Chipset Heatsink (bottom-right of PCB) */}
        <rect
          fill="#20342a"
          height={pchH}
          rx="5"
          stroke="#577565"
          strokeWidth="1.4"
          width={pchW}
          x={pchX}
          y={pchY}
        />
        <line
          stroke="#4d705e"
          strokeOpacity="0.6"
          strokeWidth="1"
          x1={pchX + 6}
          x2={pchX + pchW - 6}
          y1={pchY + 9}
          y2={pchY + 9}
        />
        <text
          fill="#9bc2ae"
          fontSize={boardChipset.length > 5 ? "6.5" : "7.5"}
          fontWeight="800"
          letterSpacing="0.8"
          textAnchor="middle"
          x={pchX + pchW / 2}
          y={pchY + pchH / 2 + 4}
        >
          {boardChipset || "PCH"}
        </text>

        {!installedBoard ? (
          <g>
            <rect
              fill="#0d1712"
              fillOpacity="0.88"
              height="36"
              rx="6"
              stroke="#587767"
              strokeWidth="1.2"
              width="210"
              x={board.x + (board.width - 210) / 2}
              y={board.y + board.height / 2 - 18}
            />
            <text
              fill="#b5d1c2"
              fontSize="10"
              fontWeight="800"
              letterSpacing="1"
              textAnchor="middle"
              x={board.x + board.width / 2}
              y={board.y + board.height / 2 + 3.5}
            >
              SELECIONE A PLACA-MÃE
            </text>
          </g>
        ) : null}
      </g>

      {/* ==================================================================
          4. CPU SOCKET + INSTALLED PROCESSOR IHS
         ================================================================== */}
      <g
        className={nodes.cpu.selectable || installedCpu ? "cursor-pointer" : "opacity-55"}
        onClick={() => {
          if (nodes.cpu.selectable || installedCpu) onSelectSlot("cpu");
        }}
        onMouseEnter={() => onHoverGroup("cpu")}
        onMouseLeave={() => onHoverGroup(null)}
      >
        {/* Outer socket ILM / retention bracket */}
        <rect
          fill="#111b16"
          height={cpuH}
          rx="6"
          stroke={
            selectedSlot === "cpu" || hoveredGroup === "cpu"
              ? "#e8bf6f"
              : installedCpu
                ? "#5ab88a"
                : "#6a8677"
          }
          strokeWidth={selectedSlot === "cpu" || hoveredGroup === "cpu" ? 2.8 : 1.8}
          width={cpuW}
          x={cpuX}
          y={cpuY}
        />
        {/* 4 cooler mounting screw holes around socket */}
        {[
          [cpuX - 5, cpuY - 5],
          [cpuX + cpuW + 5, cpuY - 5],
          [cpuX - 5, cpuY + cpuH + 5],
          [cpuX + cpuW + 5, cpuY + cpuH + 5],
        ].map(([hx, hy], idx) => (
          <circle key={idx} cx={hx} cy={hy} fill="#101814" r="2.6" stroke="#5b7869" strokeWidth="1" />
        ))}
        {/* Socket retention load lever on right edge */}
        <path
          d={`M${cpuX + cpuW + 2} ${cpuY + 10} V${cpuY + cpuH - 6} H${cpuX + cpuW - 4}`}
          fill="none"
          stroke="#7e9b8b"
          strokeLinecap="round"
          strokeWidth="1.6"
        />
        {/* Processor metallic IHS or empty pin array */}
        <rect
          fill={installedCpu ? "url(#rig-ihs)" : "#18261f"}
          height={cpuH - 16}
          rx="4"
          stroke={installedCpu ? "#d2e8dc" : "#40584b"}
          strokeWidth="1.4"
          width={cpuW - 16}
          x={cpuX + 8}
          y={cpuY + 8}
        />
        {/* Pin-1 orientation triangle */}
        <polygon
          fill="#e8bf6f"
          points={`${cpuX + 10},${cpuY + cpuH - 10} ${cpuX + 16},${cpuY + cpuH - 10} ${cpuX + 10},${cpuY + cpuH - 16}`}
        />
        <text
          fill={installedCpu ? "#0f1914" : "#89a394"}
          fontSize="9.5"
          fontWeight="800"
          letterSpacing="1"
          textAnchor="middle"
          x={cpuCx}
          y={cpuCy + (installedCpu ? -1 : 3.5)}
        >
          {installedCpu ? String(installedCpu.specs.socket ?? "CPU") : "CPU"}
        </text>
        {installedCpu ? (
          <text
            fill="#14221b"
            fontSize="7"
            fontWeight="700"
            textAnchor="middle"
            x={cpuCx}
            y={cpuCy + 10}
          >
            {String(installedCpu.specs.cores ?? "?")}N / {String(installedCpu.specs.threads ?? "?")}T
          </text>
        ) : null}
      </g>

      {/* ==================================================================
          5. RAM DIMM SLOTS (2, 4, or 8 Quad-Channel HEDT banks!)
         ================================================================== */}
      {dimmSlotPositions.map(({ slot, x, w }, index) => {
        const installed = installedBySlot[slot.slot];
        const selected = selectedSlot === slot.slot;
        const capGb = installed ? String(installed.specs.capacityGb ?? "") : "";
        return (
          <g
            key={slot.slot}
            className={slot.selectable || installed ? "cursor-pointer" : "opacity-50"}
            onClick={() => {
              if (slot.selectable || installed) onSelectSlot(slot.slot);
            }}
            onMouseEnter={() => onHoverGroup("ram")}
            onMouseLeave={() => onHoverGroup(null)}
          >
            {/* Top & bottom DIMM retention latches */}
            <rect fill="#7c9889" height="4" rx="1" width={w} x={x} y={dimmY - 5} />
            <rect fill="#7c9889" height="4" rx="1" width={w} x={x} y={dimmY + dimmH + 1} />
            {/* Slot channel / installed heatspreader */}
            <rect
              fill={
                installed
                  ? "#3b8f66"
                  : index % 2 === 1
                    ? "#14241c"
                    : "#0d1612"
              }
              height={dimmH}
              rx="2"
              stroke={
                selected || hoveredGroup === "ram"
                  ? "#e8bf6f"
                  : installed
                    ? "#9cf0c4"
                    : "#577364"
              }
              strokeWidth={selected ? 2.2 : 1.2}
              width={w}
              x={x}
              y={dimmY}
            />
            {/* Key notch */}
            {!installed ? (
              <rect fill="#476154" height="3" width={w - 2} x={x + 1} y={dimmY + dimmH * 0.56} />
            ) : (
              <>
                <line
                  stroke="#c8f7df"
                  strokeOpacity="0.85"
                  strokeWidth="1.6"
                  x1={x + w / 2}
                  x2={x + w / 2}
                  y1={dimmY + 6}
                  y2={dimmY + dimmH - 6}
                />
                {capGb && w >= 8 ? (
                  <text
                    fill="#0d1913"
                    fontSize="6"
                    fontWeight="900"
                    textAnchor="middle"
                    transform={`rotate(-90 ${x + w / 2} ${dimmY + dimmH / 2})`}
                    x={x + w / 2}
                    y={dimmY + dimmH / 2 + 2}
                  >
                    {capGb}G
                  </text>
                ) : null}
              </>
            )}
          </g>
        );
      })}

      {/* ==================================================================
          6. M.2 / NVMe SLOTS ON MOTHERBOARD PCB
         ================================================================== */}
      {visibleM2Slots.map(({ slot, index, x, y, w }) => {
        const installed = installedBySlot[slot.slot];
        const selected = selectedSlot === slot.slot;
        const capGb = installed ? Number(installed.specs.capacityGb ?? 0) : 0;
        const capLabel = capGb >= 1000 ? `${Math.round(capGb / 100) / 10} TB` : capGb > 0 ? `${capGb} GB` : "";

        return (
          <g
            key={slot.slot}
            className="cursor-pointer"
            onClick={() => onSelectSlot(slot.slot)}
            onMouseEnter={() => onHoverGroup("storage")}
            onMouseLeave={() => onHoverGroup(null)}
          >
            {/* M.2 Key-M connector block (right side) */}
            <rect fill="#22352b" height="15" rx="1.5" stroke="#5d7b6b" strokeWidth="1" width="9" x={x + w - 9} y={y} />
            {/* M.2 2280 stick or empty PCB mount */}
            <rect
              fill={installed ? "#c99b44" : "#0e1813"}
              height="15"
              rx="2.5"
              stroke={
                selected
                  ? "#e8bf6f"
                  : installed
                    ? "#f6dda1"
                    : "#617c6e"
              }
              strokeDasharray={installed ? undefined : "4 3"}
              strokeWidth={selected ? 2.4 : 1.3}
              width={w - 8}
              x={x}
              y={y}
            />
            {/* Standoff screw (left side) */}
            <circle cx={x + 6} cy={y + 7.5} fill="#d7e6de" r="2.3" stroke="#2d4237" strokeWidth="0.9" />
            <text
              fill={installed ? "#141d17" : "#9db8a9"}
              fontSize="7"
              fontWeight="800"
              textAnchor="middle"
              x={x + w * 0.48}
              y={y + 10}
            >
              {installed
                ? `M.2 ${capLabel || "NVMe"}`
                : `M.2_${index + 1}${index === 2 && m2Slots.length > 3 ? ` (+${m2Slots.length - 3})` : ""}`}
            </text>
          </g>
        );
      })}

      {/* ==================================================================
          7. RIGHT-ANGLED SATA HEADERS ON LOWER-RIGHT PCB EDGE
         ================================================================== */}
      {sataSlots.slice(0, 6).map((slot, index) => {
        const y = Math.min(board.y + board.height - 20, pchY - 26 + index * 13);
        const x = board.x + board.width - 14;
        const installed = Boolean(installedBySlot[slot.slot]);
        const selected = selectedSlot === slot.slot;
        return (
          <g
            key={slot.slot}
            className="cursor-pointer"
            onClick={() => onSelectSlot(slot.slot)}
            onMouseEnter={() => onHoverGroup("storage")}
            onMouseLeave={() => onHoverGroup(null)}
          >
            <rect
              fill={installed ? "#d9ae5b" : "#1d2e25"}
              height="9"
              rx="1.5"
              stroke={selected ? "#e8bf6f" : installed ? "#f6dca5" : "#5e7a6b"}
              strokeWidth={selected ? 2 : 1.1}
              width="14"
              x={x}
              y={y}
            />
          </g>
        );
      })}

      {/* ==================================================================
          8. PCIe EXPANSION SLOTS + TRUE SIDE-PROFILE GPU(S)
         ================================================================== */}
      {visiblePcieSlots.map((slot, index) => {
        const y = pcieStartY + index * pcieGap;
        if (y + 12 > board.y + board.height - 6) return null;
        const x = board.x + 14;
        const isPrimaryX16 = index === 0 || index === 2;
        const w = Math.round(board.width * (isPrimaryX16 ? 0.62 : 0.44));
        const installed = installedBySlot[slot.slot];
        const selected = selectedSlot === slot.slot;

        return (
          <g
            key={slot.slot}
            className="cursor-pointer"
            onClick={() => onSelectSlot(slot.slot)}
            onMouseEnter={() => onHoverGroup("gpu")}
            onMouseLeave={() => onHoverGroup(null)}
          >
            {/* Steel-reinforced PCIe slot */}
            <rect
              fill="#0d1612"
              height="10"
              rx="2"
              stroke={
                selected
                  ? "#e8bf6f"
                  : installed
                    ? "#67c797"
                    : isPrimaryX16
                      ? "#7c998a"
                      : "#506a5c"
              }
              strokeWidth={selected ? 2.4 : isPrimaryX16 ? 1.6 : 1.2}
              width={w}
              x={x}
              y={y}
            />
            <line stroke="#3e564a" strokeWidth="1.6" x1={x + 8} x2={x + w - 12} y1={y + 5} y2={y + 5} />
            {/* Retention clip on right end */}
            <rect fill="#688475" height="6" rx="1" width="6" x={x + w - 2} y={y + 2} />
          </g>
        );
      })}

      {/* Render installed GPU(s) ON TOP of PCIe slots in TRUE SIDE PROFILE */}
      {installedGpus.map(({ slot, index, part }) => {
        const y = pcieStartY + index * pcieGap;
        const selected = selectedSlot === slot.slot;
        const gpu = getGpuVisual(part);
        const gpuX = innerX + 2; // Flush to rear PCIe expansion wall!
        const gpuY = y + 2;

        return (
          <g
            key={`gpu-card-${slot.slot}`}
            className="cursor-pointer"
            onClick={() => onSelectSlot(slot.slot)}
            onMouseEnter={() => onHoverGroup("gpu")}
            onMouseLeave={() => onHoverGroup(null)}
          >
            {/* PCIe power cable curving from GPU power header down to PSU shroud */}
            {showCables && gpu.needsExternalPower ? (
              <path
                d={`M${gpuX + gpu.width - 54} ${gpuY + 2} C${gpuX + gpu.width - 54} ${gpuY - 12}, ${gpuX + gpu.width + 10} ${gpuY + 20}, ${gpuX + gpu.width - 28} ${shroudY}`}
                fill="none"
                stroke={installedPsu ? "#4a7c63" : "#3a5045"}
                strokeLinecap="round"
                strokeWidth="4"
              />
            ) : null}

            {/* Rear stainless steel I/O expansion bracket locked to chassis wall */}
            <rect
              fill="#7d9689"
              height={gpu.height + 6}
              rx="1.5"
              stroke="#2d4237"
              strokeWidth="1"
              width="7"
              x={chassis.outerX + 7}
              y={gpuY - 3}
            />

            {/* Main GPU shroud body (side profile) */}
            <rect
              fill="url(#rig-gpu-body)"
              height={gpu.height}
              rx="5"
              stroke={selected || hoveredGroup === "gpu" ? "#e8bf6f" : "#74c99e"}
              strokeWidth={selected || hoveredGroup === "gpu" ? 2.6 : 1.7}
              width={gpu.width}
              x={gpuX}
              y={gpuY}
            />

            {/* Anodized top metallic backplate */}
            <rect
              fill="#465e53"
              height="5"
              rx="2"
              width={gpu.width - 2}
              x={gpuX + 1}
              y={gpuY + 1}
            />

            {/* Visible internal aluminum heatsink fin stack along side vent */}
            <g opacity="0.45" stroke="#9ab5a7" strokeWidth="1">
              {Array.from({ length: Math.floor((gpu.width - 36) / 7) }, (_, finIdx) => (
                <line
                  key={finIdx}
                  x1={gpuX + 18 + finIdx * 7}
                  x2={gpuX + 18 + finIdx * 7}
                  y1={gpuY + 8}
                  y2={gpuY + 15}
                />
              ))}
            </g>

            {/* Brand accent LED/trim bar along shroud face */}
            <rect
              fill={gpu.accent}
              height="3"
              rx="1.5"
              width={Math.min(118, gpu.width * 0.42)}
              x={gpuX + 20}
              y={gpuY + gpu.height - 9}
            />

            {/* PCIe 8-pin / 12VHPWR power header notch on top-right edge */}
            {gpu.needsExternalPower ? (
              <rect
                fill="#111a15"
                height="6"
                rx="1"
                stroke="#85a695"
                strokeWidth="1"
                width="20"
                x={gpuX + gpu.width - 64}
                y={gpuY + 1}
              />
            ) : null}

            {/* Clean side-profile GPU typography */}
            <text
              fill="#eff8f3"
              fontSize="9"
              fontWeight="800"
              letterSpacing="0.8"
              x={gpuX + 20}
              y={gpuY + Math.round(gpu.height * 0.62)}
            >
              {gpu.brand || "GPU"} · {gpu.vram > 0 ? `${gpu.vram} GB` : shortPartTag(part, 16)}
            </text>
            <text
              fill="#a3bfb0"
              fontSize="7"
              fontWeight="700"
              textAnchor="end"
              x={gpuX + gpu.width - 14}
              y={gpuY + Math.round(gpu.height * 0.62)}
            >
              {String(part.specs.pcieVersion ?? "PCIe x16")}
            </text>
          </g>
        );
      })}

      {/* ==================================================================
          9. CPU COOLER (4 distinct true-to-life mechanical geometries!)
             - Stock / Low-Profile Box Cooler (circular top-down shroud)
             - Tower Air Cooler (finned aluminum tower + copper heatpipe caps + side push fan)
             - AIO Liquid Cooler (pump block + top horizontal radiator/fans + braided tubes)
             - Custom Liquid Cooling (waterblock + top radiator + right reservoir + tubes)
         ================================================================== */}
      {installedCooler ? (
        <g
          className="cursor-pointer"
          onClick={() => onSelectSlot("cpu_cooler")}
          onMouseEnter={() => onHoverGroup("cpu_cooler")}
          onMouseLeave={() => onHoverGroup(null)}
        >
          {isLiquid ? (
            <>
              {/* Top-mounted horizontal radiator + fans */}
              <TopRadiatorAssembly
                isCustom={isCustomLoop}
                selected={isHighlighted("cpu_cooler")}
                width={radW}
                x={radX}
                y={radY}
              />

              {/* Custom Loop vertical reservoir + pump mounted right of board */}
              {isCustomLoop && innerRight - (board.x + board.width) > 90 ? (
                <g>
                  <rect
                    fill="#142921"
                    height="120"
                    rx="12"
                    stroke={isHighlighted("cpu_cooler") ? "#e8bf6f" : "#67c797"}
                    strokeWidth="2"
                    width="30"
                    x={innerRight - 66}
                    y={board.y + 44}
                  />
                  <rect
                    fill="#3ca373"
                    fillOpacity="0.45"
                    height="78"
                    rx="8"
                    width="22"
                    x={innerRight - 62}
                    y={board.y + 78}
                  />
                </g>
              ) : null}

              {/* Braided coolant tubes routed from pump block to radiator end-tank */}
              <path
                d={`M${cpuCx + 12} ${cpuCy - 14} C${cpuCx + 52} ${cpuCy - 72}, ${radX + radW - 44} ${radY + 72}, ${radX + radW - 14} ${radY + 17}`}
                fill="none"
                stroke="#345646"
                strokeLinecap="round"
                strokeWidth="7.5"
              />
              <path
                d={`M${cpuCx + 12} ${cpuCy - 14} C${cpuCx + 52} ${cpuCy - 72}, ${radX + radW - 44} ${radY + 72}, ${radX + radW - 14} ${radY + 17}`}
                fill="none"
                stroke="#5ea884"
                strokeDasharray="3 4"
                strokeLinecap="round"
                strokeOpacity="0.45"
                strokeWidth="2.5"
              />
              <path
                d={`M${cpuCx + 18} ${cpuCy - 4} C${cpuCx + 68} ${cpuCy - 58}, ${radX + radW - 22} ${radY + 80}, ${radX + radW - 6} ${radY + 17}`}
                fill="none"
                stroke="#284236"
                strokeLinecap="round"
                strokeWidth="7.5"
              />

              {/* Circular AIO CPU pump waterblock */}
              <circle
                cx={cpuCx}
                cy={cpuCy}
                fill="#13221b"
                r={Math.min(cpuW, cpuH) * 0.38}
                stroke={isHighlighted("cpu_cooler") ? "#e8bf6f" : "#67c797"}
                strokeWidth="3.5"
              />
              <circle
                cx={cpuCx}
                cy={cpuCy}
                fill="#1f3b2e"
                r={Math.min(cpuW, cpuH) * 0.25}
                stroke="#85e0b3"
                strokeOpacity="0.65"
                strokeWidth="1.4"
              />
              <text
                fill="#d5f7e6"
                fontSize="7.5"
                fontWeight="800"
                textAnchor="middle"
                x={cpuCx}
                y={cpuCy + 2.8}
              >
                {isCustomLoop ? "LOOP" : "AIO"}
              </text>
            </>
          ) : isStockCooler ? (
            <>
              {/* Circular top-down Stock / Box cooler (Intel Box / AMD Wraith) */}
              <circle
                cx={cpuCx}
                cy={cpuCy}
                fill="#1a2c24"
                r={Math.min(cpuW, cpuH) * 0.48}
                stroke={isHighlighted("cpu_cooler") ? "#e8bf6f" : "#67c797"}
                strokeWidth="2.4"
              />
              <circle
                cx={cpuCx}
                cy={cpuCy}
                fill="#111c17"
                r={Math.min(cpuW, cpuH) * 0.37}
                stroke="#4b7561"
                strokeWidth="1.5"
              />
              {Array.from({ length: 7 }, (_, idx) => (
                <path
                  key={idx}
                  d={`M${cpuCx} ${cpuCy - 2} Q${cpuCx + 14} ${cpuCy - 14} ${cpuCx + 20} ${cpuCy - 3} Q${cpuCx + 10} ${cpuCy + 4} ${cpuCx} ${cpuCy - 2}`}
                  fill="#67c797"
                  opacity={idx % 2 ? "0.52" : "0.28"}
                  transform={`rotate(${idx * 51.4} ${cpuCx} ${cpuCy})`}
                />
              ))}
              <circle cx={cpuCx} cy={cpuCy} fill="#b7cfc2" r="7" />
              <circle cx={cpuCx} cy={cpuCy} fill="#182720" r="3" />
            </>
          ) : (
            <>
              {/* Realistic Tower Air Cooler (top-plate fin stack + copper heatpipe ends + right-mounted intake fan) */}
              <rect
                fill="#24382f"
                height={cpuH + 14}
                rx="6"
                stroke={isHighlighted("cpu_cooler") ? "#e8bf6f" : "#67c797"}
                strokeWidth="2.2"
                width={cpuW - 10}
                x={cpuX + 2}
                y={cpuY - 7}
              />
              {/* Anodized top plate horizontal fin grooves */}
              {Array.from({ length: 6 }, (_, idx) => (
                <line
                  key={idx}
                  stroke="#496e5d"
                  strokeOpacity="0.65"
                  strokeWidth="1.2"
                  x1={cpuX + 7}
                  x2={cpuX + cpuW - 13}
                  y1={cpuY + 4 + idx * ((cpuH - 8) / 5)}
                  y2={cpuY + 4 + idx * ((cpuH - 8) / 5)}
                />
              ))}
              {/* 4 copper heatpipe termination caps */}
              {[0, 1, 2, 3].map((p) => (
                <g key={p}>
                  <circle
                    cx={cpuX + 14 + p * ((cpuW - 34) / 3)}
                    cy={cpuY + 5}
                    fill="#c88352"
                    r="3.2"
                    stroke="#5a3820"
                    strokeWidth="1"
                  />
                  <circle
                    cx={cpuX + 14 + p * ((cpuW - 34) / 3)}
                    cy={cpuY + cpuH - 5}
                    fill="#c88352"
                    r="3.2"
                    stroke="#5a3820"
                    strokeWidth="1"
                  />
                </g>
              ))}
              {/* Side-mounted 120mm push fan clipped to right face of tower */}
              <rect
                fill="#121e18"
                height={cpuH + 10}
                rx="3"
                stroke={isHighlighted("cpu_cooler") ? "#e8bf6f" : "#56a880"}
                strokeWidth="1.8"
                width="16"
                x={cpuX + cpuW - 8}
                y={cpuY - 5}
              />
              <line
                stroke="#67c797"
                strokeDasharray="4 4"
                strokeOpacity="0.7"
                strokeWidth="2"
                x1={cpuX + cpuW}
                x2={cpuX + cpuW}
                y1={cpuY + 4}
                y2={cpuY + cpuH - 4}
              />
            </>
          )}
        </g>
      ) : null}

      {/* ==================================================================
          10. 2.5" SATA SSD TRAY MOUNTS (on motherboard tray, right of grommets)
         ================================================================== */}
      {showSsdTray && (sataSlots.length > 0 || installedSataSsds.length > 0) ? (
        <g
          className="cursor-pointer"
          onClick={() => {
            if (installedSataSsds[0]) onSelectSlot(installedSataSsds[0].slot.slot);
            else if (sataSlots[0]) onSelectSlot(sataSlots[0].slot);
          }}
          onMouseEnter={() => onHoverGroup("storage")}
          onMouseLeave={() => onHoverGroup(null)}
        >
          {[0, 1].map((bayIdx) => {
            const drive = installedSataSsds[bayIdx];
            const by = 186 + bayIdx * 96;
            if (by + 76 > shroudY - 12) return null;
            const capGb = drive ? Number(drive.part.specs.capacityGb ?? 0) : 0;
            const capText =
              capGb >= 1000 ? `${Math.round(capGb / 100) / 10} TB` : capGb > 0 ? `${capGb} GB` : "SSD";
            return (
              <g key={bayIdx}>
                <rect
                  fill={drive ? "#263d31" : "#101a15"}
                  height="74"
                  rx="6"
                  stroke={
                    drive && selectedSlot === drive.slot.slot
                      ? "#e8bf6f"
                      : drive
                        ? "#e0b35e"
                        : "#2f443a"
                  }
                  strokeDasharray={drive ? undefined : "4 4"}
                  strokeWidth={drive ? 1.8 : 1.1}
                  width="64"
                  x={ssdTrayX}
                  y={by}
                />
                <text
                  fill={drive ? "#f5dfa6" : "#5e786a"}
                  fontSize="7"
                  fontWeight="800"
                  letterSpacing="0.8"
                  textAnchor="middle"
                  x={ssdTrayX + 32}
                  y={by + 30}
                >
                  2.5&quot; SSD
                </text>
                <text
                  fill={drive ? "#eef7f2" : "#4b6256"}
                  fontSize="8"
                  fontWeight="800"
                  textAnchor="middle"
                  x={ssdTrayX + 32}
                  y={by + 44}
                >
                  {drive ? capText : "LIVRE"}
                </text>
              </g>
            );
          })}
        </g>
      ) : null}

      {/* ==================================================================
          11. LOWER CHAMBER: PSU (true ATX/SFX/TFX profile + rear AC inlet)
         ================================================================== */}
      <g
        className={nodes.psu.selectable || installedPsu ? "cursor-pointer" : "opacity-55"}
        onClick={() => {
          if (nodes.psu.selectable || installedPsu) onSelectSlot("psu");
        }}
        onMouseEnter={() => onHoverGroup("psu")}
        onMouseLeave={() => onHoverGroup(null)}
      >
        {/* Rear AC socket + rocker switch cutout on left chassis wall */}
        <rect
          fill="#1b2b23"
          height="28"
          rx="2"
          stroke="#597567"
          strokeWidth="1"
          width="10"
          x={chassis.outerX + 2}
          y={psuY + psuH / 2 - 14}
        />

        {/* Main PSU chassis */}
        <rect
          fill={installedPsu ? "#1f372b" : "#121e18"}
          height={psuH}
          rx="7"
          stroke={
            isHighlighted("psu")
              ? "#e8bf6f"
              : installedPsu
                ? "#5ab88a"
                : "#4c6658"
          }
          strokeDasharray={installedPsu ? undefined : "6 4"}
          strokeWidth={isHighlighted("psu") ? 2.8 : 1.8}
          width={psuW}
          x={psuX}
          y={psuY}
        />

        {/* Side ventilation grille pattern */}
        <g opacity="0.45" stroke="#6f9481" strokeWidth="1.2">
          {[0, 1, 2, 3, 4].map((line) => (
            <line
              key={line}
              x1={psuX + 12}
              x2={psuX + 42}
              y1={psuY + 14 + line * ((psuH - 28) / 4)}
              y2={psuY + 14 + line * ((psuH - 28) / 4)}
            />
          ))}
        </g>

        {/* Modular DC output sockets on right edge */}
        <rect
          fill="#0e1712"
          height={psuH - 20}
          rx="2"
          stroke="#466253"
          strokeWidth="1"
          width="10"
          x={psuX + psuW - 14}
          y={psuY + 10}
        />

        <text
          fill="#edf6f0"
          fontSize={psuForm === "TFX" ? "10" : "11.5"}
          fontWeight="800"
          x={psuX + 52}
          y={psuY + psuH / 2 - 3}
        >
          {installedPsu ? `${String(installedPsu.specs.wattageW ?? "?")} W` : "FONTE (PSU)"}
        </text>
        <text fill="#9db7a8" fontSize="8" fontWeight="600" x={psuX + 52} y={psuY + psuH / 2 + 11}>
          {installedPsu
            ? `${psuForm} · ${String(installedPsu.specs.efficiencyRating ?? "").replace("80 Plus ", "80+ ")}`
            : "Câmara inferior"}
        </text>
      </g>

      {/* ==================================================================
          12. LOWER CHAMBER: 3.5" HDD / SSHD DRIVE CAGE (bottom-right)
         ================================================================== */}
      <g
        className={storageSlots.length > 0 ? "cursor-pointer" : "opacity-55"}
        onClick={() => {
          if (installedSataHdds[0]) onSelectSlot(installedSataHdds[0].slot.slot);
          else if (sataSlots[0]) onSelectSlot(sataSlots[0].slot);
          else if (storageSlots[0]) onSelectSlot(storageSlots[0].slot);
        }}
        onMouseEnter={() => onHoverGroup("storage")}
        onMouseLeave={() => onHoverGroup(null)}
      >
        <rect
          fill="#121e18"
          height={cageH}
          rx="7"
          stroke={
            isHighlighted("storage")
              ? "#e8bf6f"
              : installedSataHdds.length > 0
                ? "#d9ae5b"
                : "#3b5145"
          }
          strokeWidth={isHighlighted("storage") ? 2.4 : 1.5}
          width={cageW}
          x={cageX}
          y={cageY}
        />
        <text
          fill="#9ab2a4"
          fontSize="7.5"
          fontWeight="800"
          letterSpacing="0.9"
          x={cageX + 12}
          y={cageY + 15}
        >
          BAIAS 3.5&quot; SATA / HDD
        </text>
        {[0, 1].map((bay) => {
          const hdd = installedSataHdds[bay];
          const capGb = hdd ? Number(hdd.part.specs.capacityGb ?? 0) : 0;
          const capText =
            capGb >= 1000 ? `${Math.round(capGb / 100) / 10} TB` : capGb > 0 ? `${capGb} GB` : "";
          const by = cageY + 23 + bay * 25;
          return (
            <g key={bay}>
              <rect
                fill={hdd ? "#c99b44" : "#1b2b23"}
                height="19"
                rx="3"
                stroke={hdd ? "#f5d999" : "#435c4f"}
                strokeWidth="1.2"
                width={cageW - 24}
                x={cageX + 12}
                y={by}
              />
              <circle
                cx={cageX + 21}
                cy={by + 9.5}
                fill={hdd ? "#18241d" : "#3a5145"}
                r="2.3"
              />
              <text
                fill={hdd ? "#141c17" : "#6c8778"}
                fontSize="7.5"
                fontWeight="800"
                x={cageX + 30}
                y={by + 12.5}
              >
                {hdd ? `${String(hdd.part.specs.type ?? "HD")} · ${capText}` : `Baia ${bay + 1} livre`}
              </text>
            </g>
          );
        })}
      </g>

      {/* ==================================================================
          13. OPTIONAL AIRFLOW OVERLAY (cool front intake -> warm rear/top exhaust)
         ================================================================== */}
      {showAirflow ? (
        <g className="pointer-events-none" opacity="0.82">
          {/* Cool front intake arrows */}
          {[0, 1, 2].slice(0, chassis.frontFanCount).map((idx) => {
            const y = innerY + 115 + idx * 102;
            return (
              <path
                key={`cool-${idx}`}
                d={`M${innerRight - 6} ${y} H${innerRight - 72}`}
                markerEnd="url(#airflow-cool)"
                stroke="#5da9e9"
                strokeDasharray="6 4"
                strokeWidth="2.2"
              />
            );
          })}
          {/* Warm rear exhaust arrow */}
          <path
            d={`M${cpuX - 10} ${cpuCy} H${chassis.outerX - 14}`}
            markerEnd="url(#airflow-warm)"
            stroke="#e89a5a"
            strokeDasharray="6 4"
            strokeWidth="2.2"
          />
          {/* Warm top exhaust arrows */}
          <path
            d={`M${radX + 74} ${innerY + 52} V${chassis.outerY - 10}`}
            markerEnd="url(#airflow-warm)"
            stroke="#e89a5a"
            strokeDasharray="6 4"
            strokeWidth="2.2"
          />
          <path
            d={`M${radX + radW - 74} ${innerY + 52} V${chassis.outerY - 10}`}
            markerEnd="url(#airflow-warm)"
            stroke="#e89a5a"
            strokeDasharray="6 4"
            strokeWidth="2.2"
          />
        </g>
      ) : null}

      {/* ==================================================================
          14. PRECISION FOOTER HUD INSIDE BLUEPRINT
         ================================================================== */}
      <text
        fill="#8ca898"
        fontSize="9.5"
        fontWeight="700"
        letterSpacing="0.9"
        textAnchor="middle"
        x="580"
        y="646"
      >
        {installedBoard
          ? `${chassis.label.toUpperCase()} · ${motherboardFormFactor ?? "ATX"}${boardChipset ? ` (${boardChipset})` : ""} · ${motherboardMemoryType ?? "RAM"} (${installedRamCount}/${memorySlots.length}) · ${pcieSlots.length} PCIe · ${storageSlots.length} armaz.`
          : "SELECIONE A PLACA-MÃE PARA MONTAR OS ENCAIXES REAIS DO GABINETE"}
      </text>

      {/* ==================================================================
          15. NON-CROSSING ENGINEERING LEADER LINES (Desktop full blueprint)
         ================================================================== */}
      {!compactView ? (
        <g>
          {/* LEFT RAIL (monotonically ordered top -> bottom: Case < CPU < GPU < PSU) */}
          <LeaderLine
            anchorX={chassis.outerX + 8}
            anchorY={chassis.outerY + 34}
            points={`226,112 ${chassis.outerX - 14},112 ${chassis.outerX + 8},${chassis.outerY + 34}`}
            state={nodeState("case")}
          />
          <LeaderLine
            anchorX={cpuX}
            anchorY={cpuCy}
            points={`226,250 250,250 250,${cpuCy} ${cpuX},${cpuCy}`}
            state={nodeState("cpu")}
          />
          <LeaderLine
            anchorX={innerX + 4}
            anchorY={pcieAnchorY}
            points={`226,396 254,396 ${innerX + 4},${pcieAnchorY}`}
            state={nodeState("gpu")}
          />
          <LeaderLine
            anchorX={psuX}
            anchorY={psuY + psuH / 2}
            points={`226,544 256,544 ${psuX},${psuY + psuH / 2}`}
            state={nodeState("psu")}
          />

          {/* RIGHT RAIL (zero-crossing corridors: Cooler < RAM < Motherboard < Storage) */}
          <LeaderLine
            anchorX={isLiquid ? radX + radW : cpuX + cpuW + 6}
            anchorY={isLiquid ? radY + 14 : cpuY + 10}
            points={
              isLiquid
                ? `934,112 ${radX + radW + 30},112 ${radX + radW},${radY + 14}`
                : `934,112 ${cpuX + cpuW + 34},112 ${cpuX + cpuW + 6},${cpuY + 10}`
            }
            state={nodeState("cpu_cooler")}
          />
          <LeaderLine
            anchorX={dimmRightX}
            anchorY={dimmAnchorY}
            points={`934,250 ${dimmRightX + 26},250 ${dimmRightX},${dimmAnchorY}`}
            state={nodeState("ram")}
          />
          <LeaderLine
            anchorX={board.x + board.width}
            anchorY={boardAnchorY}
            points={`934,396 ${board.x + board.width + 26},396 ${board.x + board.width},${boardAnchorY}`}
            state={nodeState("motherboard")}
          />
          <LeaderLine
            anchorX={
              storageAnchorIsM2Only && m2Target
                ? m2Target.x + m2Target.w
                : cageX + cageW
            }
            anchorY={
              storageAnchorIsM2Only && m2Target
                ? m2Target.y + 7.5
                : cageY + cageH / 2
            }
            points={
              storageAnchorIsM2Only && m2Target
                ? `934,544 ${m2Target.x + m2Target.w + 18},544 ${m2Target.x + m2Target.w + 18},${m2Target.y + 7.5} ${m2Target.x + m2Target.w},${m2Target.y + 7.5}`
                : `934,544 ${cageX + cageW + 24},544 ${cageX + cageW},${cageY + cageH / 2}`
            }
            state={nodeState("storage")}
          />
        </g>
      ) : null}
    </svg>
  );
}

export function BuildAssembly({
  buildId,
  slots,
  optionsBySlot,
  installedBySlot,
  canEdit,
  motherboardHasM2,
  motherboardFormFactor,
  motherboardMemoryType,
  initialSlot,
}: Props) {
  const firstOpenSlot = slots.find((slot) => slot.selectable && !installedBySlot[slot.slot])?.slot;
  const [selectedSlot, setSelectedSlot] = useState(
    initialSlot && slots.some((slot) => slot.slot === initialSlot)
      ? initialSlot
      : firstOpenSlot ?? slots[0]?.slot ?? "motherboard",
  );
  const [selectedOption, setSelectedOption] = useState("");
  const [hoveredGroup, setHoveredGroup] = useState<GroupKey | null>(null);
  const [showAirflow, setShowAirflow] = useState(false);
  const [showCables, setShowCables] = useState(true);

  const activeSlot = slots.find((slot) => slot.slot === selectedSlot) ?? slots[0];
  const activePart = activeSlot ? installedBySlot[activeSlot.slot] : undefined;
  const options = activeSlot ? optionsBySlot[activeSlot.slot] ?? [] : [];
  const activeGroup: GroupKey = activeSlot ? slotToGroup(activeSlot) : "motherboard";

  const nextSlot = activeSlot
    ? (() => {
        const activeIndex = slots.findIndex((slot) => slot.slot === activeSlot.slot);
        const upcoming = [...slots.slice(activeIndex + 1), ...slots.slice(0, activeIndex)];
        return (
          upcoming.find((slot) => slot.selectable && !installedBySlot[slot.slot])?.slot ??
          activeSlot.slot
        );
      })()
    : "";

  const selectSlot = (slot: string) => {
    const target = slots.find((item) => item.slot === slot);
    if (!target || (!target.selectable && !installedBySlot[slot])) return;
    setSelectedSlot(slot);
    setSelectedOption("");
  };

  const buildGroupNode = (
    key: GroupKey,
    side: "left" | "right",
    rowY: number,
    title: string,
    shortTitle: string,
    fallbackSlot: string,
  ): CalloutNode => {
    const groupSlots = slots.filter((slot) => slotToGroup(slot) === key);
    const installedSlots = groupSlots.filter((slot) => Boolean(installedBySlot[slot.slot]));
    const firstSelectable = groupSlots.find((slot) => slot.selectable && !installedBySlot[slot.slot]);
    const currentInGroup = groupSlots.find((slot) => slot.slot === selectedSlot);
    const primarySlot =
      currentInGroup?.slot ??
      firstSelectable?.slot ??
      installedSlots[0]?.slot ??
      groupSlots[0]?.slot ??
      fallbackSlot;

    const firstInstalled = installedSlots[0] ? installedBySlot[installedSlots[0].slot] : undefined;
    const summary =
      installedSlots.length > 1
        ? `${installedSlots.length} peça(s) instalada(s)`
        : firstInstalled
          ? firstInstalled.description
          : groupSlots.some((slot) => slot.selectable)
            ? "Clique para instalar"
            : "Aguardando pré-requisito";

    return {
      key,
      side,
      rowY,
      title,
      shortTitle,
      slots: groupSlots,
      installedCount: installedSlots.length,
      totalCount: groupSlots.length,
      selectable: groupSlots.some((slot) => slot.selectable),
      active: activeGroup === key,
      summary,
      primarySlot,
    };
  };

  const nodes: Record<GroupKey, CalloutNode> = {
    case: buildGroupNode("case", "left", 112, "Gabinete", "Gabinete", "case"),
    cpu: buildGroupNode("cpu", "left", 250, "Processador", "Processador", "cpu"),
    gpu: buildGroupNode("gpu", "left", 396, "Placa de vídeo (PCIe)", "GPU / PCIe", "gpu-1"),
    psu: buildGroupNode("psu", "left", 544, "Fonte de alimentação", "Fonte (PSU)", "psu"),
    cpu_cooler: buildGroupNode("cpu_cooler", "right", 112, "Cooler do processador", "Cooler CPU", "cpu_cooler"),
    ram: buildGroupNode("ram", "right", 250, "Memória RAM", "Memória RAM", "ram-1"),
    motherboard: buildGroupNode("motherboard", "right", 396, "Placa-mãe", "Placa-mãe", "motherboard"),
    storage: buildGroupNode("storage", "right", 544, "Armazenamento", "Armazenamento", "storage-1"),
  };

  const leftNodes = [nodes.case, nodes.cpu, nodes.gpu, nodes.psu];
  const rightNodes = [nodes.cpu_cooler, nodes.ram, nodes.motherboard, nodes.storage];
  const activeGroupSlots = nodes[activeGroup].slots;

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--line)] bg-[var(--surface-soft)] px-4 py-4 sm:flex-row sm:items-center sm:px-6">
        <div>
          <p className="eyebrow mb-1">BANCADA TÉCNICA · 2D</p>
          <h2 className="text-lg font-bold tracking-tight text-[var(--ink-strong)]">
            Esquema estrutural do computador
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-[var(--ink-soft)]">
            Corte lateral em escala proporcional ao formato real da placa-mãe, gabinete, GPU,
            cooler, fonte e baias de armazenamento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            aria-pressed={showCables}
            className={`leaf-chip !py-1 !text-[11px] ${showCables ? "is-active" : ""}`}
            onClick={() => setShowCables((current) => !current)}
            type="button"
          >
            Cabeamento
          </button>
          <button
            aria-pressed={showAirflow}
            className={`leaf-chip !py-1 !text-[11px] ${showAirflow ? "is-active" : ""}`}
            onClick={() => setShowAirflow((current) => !current)}
            type="button"
          >
            Fluxo de ar
          </button>
          <span className="status-pill status-success">
            <span className="status-pill-dot" />
            Instalado
          </span>
          <span className="status-pill status-warning">
            <span className="status-pill-dot" />
            Selecionado
          </span>
        </div>
      </div>

      {/* DESKTOP / TABLET TECHNICAL BLUEPRINT (md+) */}
      <div className="hidden bg-[#0c1511] p-4 md:block lg:p-6">
        <div className="relative mx-auto aspect-[1160/664] w-full max-w-[1180px] overflow-hidden rounded-2xl border border-[#2a4035] bg-[#0e1813] shadow-[inset_0_1px_0_rgba(255,255,255,.06)]">
          <TechnicalRigSvg
            activeGroup={activeGroup}
            compactView={false}
            hoveredGroup={hoveredGroup}
            installedBySlot={installedBySlot}
            motherboardFormFactor={motherboardFormFactor}
            motherboardMemoryType={motherboardMemoryType}
            nodes={nodes}
            onHoverGroup={setHoveredGroup}
            onSelectSlot={selectSlot}
            selectedSlot={selectedSlot}
            showAirflow={showAirflow}
            showCables={showCables}
            slots={slots}
          />

          {/* Left Callout Rail */}
          {leftNodes.map((node) => (
            <div
              key={node.key}
              className="absolute left-[1.2%] z-10 w-[18.4%] -translate-y-1/2"
              style={{ top: `${(node.rowY / 664) * 100}%` }}
            >
              <CalloutCard node={node} onHover={setHoveredGroup} onSelect={selectSlot} />
            </div>
          ))}

          {/* Right Callout Rail */}
          {rightNodes.map((node) => (
            <div
              key={node.key}
              className="absolute right-[1.2%] z-10 w-[18.4%] -translate-y-1/2"
              style={{ top: `${(node.rowY / 664) * 100}%` }}
            >
              <CalloutCard node={node} onHover={setHoveredGroup} onSelect={selectSlot} />
            </div>
          ))}

          <div className="pointer-events-none absolute left-[23.5%] top-2.5 rounded-md border border-white/10 bg-[#0b130f]/90 px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-[#b4ccb9] uppercase">
            Corte lateral · {motherboardFormFactor ?? "ATX"}
          </div>
          <div className="pointer-events-none absolute right-[23.5%] top-2.5 rounded-md border border-[#5ab88a]/40 bg-[#0b130f]/90 px-2.5 py-1 text-[10px] font-bold text-[#9be3be] tabular-nums">
            {Object.keys(installedBySlot).length}/{slots.length} encaixes ocupados
          </div>
        </div>
      </div>

      {/* MOBILE COMPACT BLUEPRINT + MODULE GRID (< md) */}
      <div className="bg-[#0c1511] p-3 md:hidden">
        <div className="relative mx-auto aspect-[672/616] w-full max-w-[460px] overflow-hidden rounded-xl border border-[#2a4035] bg-[#0e1813]">
          <TechnicalRigSvg
            activeGroup={activeGroup}
            compactView
            hoveredGroup={hoveredGroup}
            installedBySlot={installedBySlot}
            motherboardFormFactor={motherboardFormFactor}
            motherboardMemoryType={motherboardMemoryType}
            nodes={nodes}
            onHoverGroup={setHoveredGroup}
            onSelectSlot={selectSlot}
            selectedSlot={selectedSlot}
            showAirflow={showAirflow}
            showCables={showCables}
            slots={slots}
          />
          <div className="pointer-events-none absolute left-2.5 top-2.5 rounded border border-white/10 bg-[#0b130f]/90 px-2 py-0.5 text-[9px] font-bold tracking-wider text-[#b4ccb9] uppercase">
            {motherboardFormFactor ?? "ATX"} · {Object.keys(installedBySlot).length}/{slots.length}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[...leftNodes, ...rightNodes].map((node) => (
            <CalloutCard key={node.key} node={node} onSelect={selectSlot} />
          ))}
        </div>
      </div>

      {/* INSPECTOR + SUB-SLOTS BAR */}
      <div className="grid gap-5 border-t border-[var(--line)] bg-[var(--surface)] p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="panel-kicker">MÓDULO SELECIONADO</p>
              <h3 className="text-base font-bold text-[var(--ink-strong)]">
                {nodes[activeGroup].title}
              </h3>
            </div>
            <span className="text-xs text-[var(--muted)]">
              {motherboardHasM2 ? "Suporte M.2 ativo" : "Encaixes definidos pela placa-mãe"}
            </span>
          </div>

          {activeGroupSlots.length > 0 ? (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {activeGroupSlots.map((slot) => {
                const installed = installedBySlot[slot.slot];
                const selected = selectedSlot === slot.slot;
                return (
                  <button
                    key={slot.slot}
                    className={`min-w-0 rounded-lg border px-3.5 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      selected
                        ? "border-[var(--amber-800)] bg-[var(--amber-100)] ring-2 ring-[var(--amber-800)]/20"
                        : installed
                          ? "border-[var(--accent)]/50 bg-[var(--accent-bg)] hover:border-[var(--accent)]"
                          : "border-[var(--line)] bg-[var(--surface-soft)] hover:border-[var(--field-focus-border)]"
                    }`}
                    disabled={!slot.selectable && !installed}
                    onClick={() => selectSlot(slot.slot)}
                    type="button"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="min-w-0 break-words text-xs font-bold text-[var(--ink-strong)]">
                        {slot.label}
                      </span>
                      <span
                        className={`status-pill shrink-0 !px-2 !py-0.5 !text-[10px] ${
                          installed
                            ? "status-success"
                            : slot.selectable
                              ? "status-warning"
                              : "status-neutral"
                        }`}
                      >
                        {installed ? "INSTALADO" : slot.selectable ? "LIVRE" : "BLOQUEADO"}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-[11px] text-[var(--muted)]">
                      {installed?.description ??
                        (slot.selectable
                          ? "Pronto para escolher peça"
                          : "Aguardando pré-requisitos")}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-3.5 text-xs text-[var(--muted)]">
              Selecione a placa-mãe primeiro para habilitar os slots de{" "}
              {nodes[activeGroup].title.toLowerCase()}.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-4">
          <p className="panel-kicker">ENCAIXE ATIVO</p>
          <h3 className="break-words text-base font-bold text-[var(--ink-strong)]">
            {activeSlot?.label ?? "Selecione um encaixe"}
          </h3>

          {activePart ? (
            <div className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3.5">
              <p className="text-[10px] font-bold tracking-wide text-[var(--muted)] uppercase">
                Peça instalada
              </p>
              <p className="mt-1 break-words text-sm font-semibold text-[var(--ink-strong)] [overflow-wrap:anywhere]">
                {activePart.description}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Lote {activePart.lot || "sem identificação"} · {activePart.quantity} unidade
                reservada
              </p>
              <span
                className={`status-pill mt-2.5 ${statusPillClasses[activePart.status] ?? "status-neutral"}`}
              >
                {statusLabels[activePart.status] ?? statusLabels.unknown}
              </span>
              {canEdit ? (
                <form action={releaseBuildComponent} className="mt-3">
                  <input name="buildId" type="hidden" value={buildId} />
                  <input
                    name="buildComponentId"
                    type="hidden"
                    value={activePart.buildComponentId}
                  />
                  <button
                    className="button button-danger-subtle min-h-8 px-3 text-xs"
                    type="submit"
                  >
                    Remover peça deste encaixe
                  </button>
                </form>
              ) : (
                <p className="mt-3 text-xs text-[var(--muted)]">
                  Montagem encerrada · somente visualização
                </p>
              )}
            </div>
          ) : activeSlot ? (
            <>
              {!activeSlot.selectable ? (
                <p role="status" className="mt-2 text-xs leading-5 text-[var(--muted)]">
                  Selecione primeiro uma placa-mãe e os componentes necessários para liberar este
                  encaixe.
                </p>
              ) : null}
              {canEdit && activeSlot.selectable ? (
                <form action={addBuildComponent} className="mt-3 space-y-3">
                  <input name="buildId" type="hidden" value={buildId} />
                  <input name="slotKey" type="hidden" value={activeSlot.slot} />
                  <input name="nextSlot" type="hidden" value={nextSlot} />
                  <label className="leaf-label">
                    Peças compatíveis disponíveis
                    <select
                      className="leaf-select"
                      name="selection"
                      onChange={(event) => setSelectedOption(event.target.value)}
                      required
                      value={selectedOption}
                    >
                      <option disabled value="">
                        {options.length
                          ? "Selecione peça e lote"
                          : "Nenhuma unidade compatível disponível"}
                      </option>
                      {options.map((option) => (
                        <option key={option.selection} value={option.selection}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <ReserveButton disabled={!selectedOption} />
                </form>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
