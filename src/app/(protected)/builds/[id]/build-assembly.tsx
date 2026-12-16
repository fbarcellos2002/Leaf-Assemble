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

type GunsmithNode = {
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

const boardDimensions: Record<string, { width: number; height: number }> = {
  "XL-ATX": { width: 344, height: 356 },
  "E-ATX": { width: 332, height: 348 },
  ATX: { width: 314, height: 338 },
  "m-ATX": { width: 284, height: 298 },
  "Mini-DTX": { width: 256, height: 274 },
  "Mini-ITX": { width: 234, height: 244 },
};

function getBoardGeometry(formFactor?: string) {
  const size = boardDimensions[formFactor ?? "ATX"] ?? boardDimensions.ATX;
  // Real PCs anchor motherboards to the top-left rear I/O shield mount.
  return { ...size, x: 358, y: 116 };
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

function ChassisFan({
  x,
  y,
  radius,
  active = false,
}: {
  x: number;
  y: number;
  radius: number;
  active?: boolean;
}) {
  const blade = active ? "#7ed5aa" : "#4f685c";
  return (
    <g>
      <circle
        cx={x}
        cy={y}
        fill="#0f1813"
        r={radius}
        stroke={active ? "#57b387" : "#465e52"}
        strokeWidth="2.5"
      />
      <circle cx={x} cy={y} fill="#15231c" r={radius - 6} stroke="#283d32" strokeWidth="1.5" />
      {Array.from({ length: 7 }, (_, index) => (
        <path
          key={index}
          d={`M${x} ${y - 3} C${x + radius * 0.44} ${y - radius * 0.54}, ${x + radius * 0.68} ${y - radius * 0.12}, ${x + radius * 0.44} ${y + 1} Q${x + 8} ${y + 4} ${x} ${y - 3}`}
          fill={blade}
          opacity={index % 2 ? ".56" : ".32"}
          transform={`rotate(${index * 51.4} ${x} ${y})`}
        />
      ))}
      <circle cx={x} cy={y} fill="#a8bfb2" r="5" />
      <circle cx={x} cy={y} fill={active ? "#58b689" : "#6c8477"} r="2.2" />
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
  const width = state === "selected" ? 2.5 : state === "installed" ? 1.8 : 1.4;
  return (
    <g className="pointer-events-none">
      <polyline
        fill="none"
        points={points}
        stroke={stroke}
        strokeDasharray={state === "locked" ? "4 4" : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={state === "locked" ? 0.5 : 0.92}
        strokeWidth={width}
      />
      <circle
        cx={anchorX}
        cy={anchorY}
        fill={state === "selected" ? "#e8bf6f" : state === "installed" ? "#67c797" : "#182720"}
        r={state === "selected" ? 5.5 : 4.2}
        stroke={stroke}
        strokeWidth="2"
      />
    </g>
  );
}

function GunsmithCard({
  node,
  onSelect,
}: {
  node: GunsmithNode;
  onSelect: (slot: string) => void;
}) {
  const installed = node.installedCount > 0;
  const full = node.totalCount > 0 && node.installedCount >= node.totalCount;
  const locked = !node.selectable && !installed;

  return (
    <button
      aria-pressed={node.active}
      className={`group flex w-full flex-col justify-between rounded-lg border px-2.5 py-2 text-left transition ${
        node.active
          ? "border-[#e8bf6f] bg-[#2a2a1d]/95 text-[#fff7e6] shadow-[0_0_0_2px_rgba(232,191,111,0.28)]"
          : installed
            ? "border-[#58b689]/75 bg-[#162d22]/95 text-[#edf7f1] hover:border-[#7fe0b0]"
            : node.selectable
              ? "border-[#4b6758] bg-[#15221c]/95 text-[#dcebe3] hover:border-[#82ce9e] hover:bg-[#1c2e25]"
              : "border-[#2e4036] bg-[#111b16]/85 text-[#7f9789] opacity-70"
      } disabled:cursor-not-allowed`}
      disabled={locked}
      onClick={() => onSelect(node.primarySlot)}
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

function BlueprintSvg({
  slots,
  selectedSlot,
  activeGroup,
  nodes,
  motherboardFormFactor,
  motherboardMemoryType,
  installedBySlot,
  onSelectSlot,
  compactView,
}: {
  slots: AssemblySlot[];
  selectedSlot: string;
  activeGroup: GroupKey;
  nodes: Record<GroupKey, GunsmithNode>;
  motherboardFormFactor?: string;
  motherboardMemoryType?: string;
  installedBySlot: Record<string, InstalledPart>;
  onSelectSlot: (slot: string) => void;
  compactView: boolean;
}) {
  const board = getBoardGeometry(motherboardFormFactor);
  const memorySlots = slots.filter((slot) => slot.slot.startsWith("ram-"));
  const pcieSlots = slots.filter((slot) => slot.slot.startsWith("gpu-"));
  const storageSlots = slots.filter((slot) => slot.category === "STORAGE");
  const isM2Storage = (iface?: string) => {
    const lower = (iface ?? "").toLocaleLowerCase("pt-BR");
    return lower.includes("m.2") || lower.includes("nvme") || lower.includes("pcie");
  };
  const m2Slots = storageSlots.filter((slot) => isM2Storage(slot.interface));
  const sataSlots = storageSlots.filter((slot) => !isM2Storage(slot.interface));

  const installedBoard = installedBySlot.motherboard;
  const installedCpu = installedBySlot.cpu;
  const installedCase = installedBySlot.case;
  const installedPsu = installedBySlot.psu;
  const installedCooler = installedBySlot.cpu_cooler;
  const coolerTypeText = String(installedCooler?.specs.coolerType ?? "").toLocaleLowerCase("pt-BR");
  const isLiquidCooler =
    Boolean(installedCooler) &&
    (coolerTypeText.includes("aio") || coolerTypeText.includes("liquid"));

  const installedRamCount = memorySlots.filter((slot) => installedBySlot[slot.slot]).length;
  const installedSataCount = sataSlots.filter((slot) => installedBySlot[slot.slot]).length;
  const visibleM2Slots = m2Slots.slice(0, 3);

  // Anatomical coordinates on the motherboard
  const cpuX = board.x + board.width * 0.25;
  const cpuY = board.y + board.height * 0.16;
  const cpuW = Math.min(82, board.width * 0.28);
  const cpuH = Math.min(82, board.height * 0.25);
  const cpuCx = cpuX + cpuW / 2;
  const cpuCy = cpuY + cpuH / 2;

  const dimmCount = Math.max(memorySlots.length, installedBoard ? 2 : 4);
  const dimmSpacing = dimmCount > 4 ? 11 : 15;
  const dimmWidth = dimmCount > 4 ? 7 : 10;
  const dimmStartX = board.x + board.width - Math.max(18, dimmCount * dimmSpacing + 18);
  const dimmY = board.y + board.height * 0.14;
  const dimmH = board.height * 0.44;
  const dimmRightX = dimmStartX + Math.max(0, dimmCount - 1) * dimmSpacing + dimmWidth;
  const dimmCenterY = dimmY + dimmH * 0.42;

  const m2StartY = board.y + board.height * 0.47;
  const m2RowGap = visibleM2Slots.length >= 3 ? 15 : 18;
  const pcieStartY = board.y + board.height * 0.65;
  const pcieRowGap = pcieSlots.length > 4 ? 15 : 21;

  const firstActivePcieIndex = Math.max(
    0,
    pcieSlots.findIndex((slot) => slot.slot === selectedSlot),
  );
  const pcieAnchorY = pcieStartY + firstActivePcieIndex * pcieRowGap + 6;

  // Keep right-rail anchors monotonically ordered (Cooler < RAM < Motherboard < Storage) so leader lines never cross
  const boardAnchorY = board.y + board.height * 0.62;
  const storageOnCage = sataSlots.length > 0 || storageSlots.length === 0;
  const storageAnchorX = storageOnCage ? 736 : board.x + board.width;
  const storageAnchorY = storageOnCage ? 545 : board.y + board.height - 34;

  const nodeState = (key: GroupKey): "selected" | "installed" | "free" | "locked" => {
    const node = nodes[key];
    if (node.active) return "selected";
    if (node.installedCount > 0) return "installed";
    if (node.selectable) return "free";
    return "locked";
  };

  return (
    <svg
      aria-label="Diagrama 2D interativo do computador"
      className="block h-full w-full select-none"
      fill="none"
      role="img"
      viewBox={compactView ? "250 32 620 600" : "0 0 1120 660"}
    >
      <defs>
        <pattern height="24" id="gunsmith-grid" patternUnits="userSpaceOnUse" width="24">
          <path d="M24 0H0V24" fill="none" stroke="#6fa68a" strokeOpacity=".08" strokeWidth="1" />
        </pattern>
        <linearGradient id="chassis-metal" x1="262" x2="858" y1="44" y2="616" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2f4338" />
          <stop offset=".5" stopColor="#1b2922" />
          <stop offset="1" stopColor="#111a15" />
        </linearGradient>
        <linearGradient id="pcb-fill" x1={board.x} x2={board.x + board.width} y1={board.y} y2={board.y + board.height} gradientUnits="userSpaceOnUse">
          <stop stopColor="#263b30" />
          <stop offset="1" stopColor="#16241d" />
        </linearGradient>
        <linearGradient id="gpu-shroud" x1="360" x2="660" y1="360" y2="430" gradientUnits="userSpaceOnUse">
          <stop stopColor="#617d6e" />
          <stop offset=".5" stopColor="#354b40" />
          <stop offset="1" stopColor="#1e2d26" />
        </linearGradient>
      </defs>

      {/* Subtle Arena-Breakout-style blueprint grid */}
      <rect fill="url(#gunsmith-grid)" height="660" width="1120" x="0" y="0" />

      {/* CHASSIS OUTER SHELL */}
      <g
        className="cursor-pointer"
        onClick={() => {
          if (nodes.case.selectable || nodes.case.installedCount > 0) onSelectSlot("case");
        }}
      >
        <rect
          fill="url(#chassis-metal)"
          height="560"
          rx="18"
          stroke={
            activeGroup === "case"
              ? "#e8bf6f"
              : installedCase
                ? "#5ab88a"
                : "#516b5d"
          }
          strokeDasharray={installedCase ? undefined : "8 6"}
          strokeWidth={activeGroup === "case" ? 3.5 : 2.5}
          width="588"
          x="266"
          y="48"
        />
        {/* Tempered glass interior chamber */}
        <rect
          fill="#0f1813"
          fillOpacity=".76"
          height="422"
          rx="11"
          stroke="#354b40"
          strokeWidth="1.5"
          width="552"
          x="284"
          y="66"
        />
        {/* Lower PSU & drive shroud */}
        <rect
          fill="#111b16"
          height="98"
          rx="10"
          stroke="#3b5246"
          strokeWidth="1.8"
          width="552"
          x="284"
          y="496"
        />
        {/* Top mesh / radiator bay */}
        <rect
          fill="#131f19"
          height="24"
          rx="6"
          stroke="#2d4237"
          strokeWidth="1.2"
          width="390"
          x="354"
          y="72"
        />
        {/* Case feet */}
        <rect fill="#42584c" height="10" rx="4" width="66" x="306" y="608" />
        <rect fill="#42584c" height="10" rx="4" width="66" x="748" y="608" />

        {/* Rear exhaust + 3 front intake fans */}
        <ChassisFan active={Boolean(installedCase)} radius={32} x={318} y={162} />
        <ChassisFan active={Boolean(installedCase)} radius={38} x={798} y={178} />
        <ChassisFan active={Boolean(installedCase)} radius={38} x={798} y={282} />
        <ChassisFan active={Boolean(installedCase)} radius={38} x={798} y={386} />
      </g>

      {/* REAR PCIe BRACKET SLOTS ON CHASSIS */}
      {Array.from({ length: 6 }, (_, index) => (
        <rect
          key={index}
          fill="#22332a"
          height="7"
          rx="2"
          stroke="#486154"
          strokeWidth="1"
          width="14"
          x="270"
          y={336 + index * 20}
        />
      ))}

      {/* MOTHERBOARD PCB */}
      <g
        className="cursor-pointer"
        onClick={() => onSelectSlot("motherboard")}
      >
        <rect
          fill={installedBoard ? "url(#pcb-fill)" : "#131e18"}
          height={board.height}
          rx="10"
          stroke={
            activeGroup === "motherboard"
              ? "#e8bf6f"
              : installedBoard
                ? "#5ab88a"
                : "#5d7a6a"
          }
          strokeDasharray={installedBoard ? undefined : "7 5"}
          strokeWidth={activeGroup === "motherboard" ? 3 : 2}
          width={board.width}
          x={board.x}
          y={board.y}
        />

        {/* Mounting standoffs */}
        {[
          [board.x + 12, board.y + 12],
          [board.x + board.width - 12, board.y + 12],
          [board.x + 12, board.y + board.height - 12],
          [board.x + board.width - 12, board.y + board.height - 12],
        ].map(([sx, sy], idx) => (
          <circle key={idx} cx={sx} cy={sy} fill="#9eb5a8" r="3.5" stroke="#364e41" strokeWidth="1.5" />
        ))}

        {/* Rear I/O metallic cover + top VRM heatsink */}
        <rect
          fill="#1b2b23"
          height={board.height * 0.3}
          rx="4"
          stroke="#5c7869"
          strokeWidth="1.5"
          width="26"
          x={board.x - 4}
          y={board.y + 20}
        />
        <rect
          fill="#2c4337"
          height="18"
          rx="4"
          stroke="#5f7c6d"
          strokeWidth="1.2"
          width={board.width * 0.38}
          x={board.x + board.width * 0.2}
          y={board.y + 12}
        />

        {/* Chipset heatsink (bottom-right of PCB) */}
        <rect
          fill="#22362c"
          height="42"
          rx="6"
          stroke="#577565"
          strokeWidth="1.4"
          width="48"
          x={board.x + board.width - 66}
          y={board.y + board.height - 62}
        />
        <text
          fill="#8fa99b"
          fontSize="7"
          fontWeight="700"
          letterSpacing="1"
          textAnchor="middle"
          x={board.x + board.width - 42}
          y={board.y + board.height - 38}
        >
          PCH
        </text>

        {!installedBoard ? (
          <text
            fill="#9cb8a8"
            fontSize="11"
            fontWeight="700"
            letterSpacing="1"
            textAnchor="middle"
            x={board.x + board.width / 2}
            y={board.y + board.height / 2}
          >
            SELECIONE A PLACA-MÃE
          </text>
        ) : null}
      </g>

      {/* CPU SOCKET */}
      <g
        className={nodes.cpu.selectable || installedCpu ? "cursor-pointer" : "opacity-60"}
        onClick={() => {
          if (nodes.cpu.selectable || installedCpu) onSelectSlot("cpu");
        }}
      >
        <rect
          fill="#101a15"
          height={cpuH}
          rx="8"
          stroke={
            selectedSlot === "cpu"
              ? "#e8bf6f"
              : installedCpu
                ? "#5ab88a"
                : "#6d8879"
          }
          strokeWidth={selectedSlot === "cpu" ? 3 : 2}
          width={cpuW}
          x={cpuX}
          y={cpuY}
        />
        <rect
          fill={installedCpu ? "#637f70" : "#1a2820"}
          height={cpuH - 18}
          rx="5"
          stroke={installedCpu ? "#cbe3d5" : "#445c4f"}
          strokeWidth="1.5"
          width={cpuW - 18}
          x={cpuX + 9}
          y={cpuY + 9}
        />
        <text
          fill={installedCpu ? "#f4faf6" : "#89a394"}
          fontSize="11"
          fontWeight="800"
          letterSpacing="1.6"
          textAnchor="middle"
          x={cpuCx}
          y={cpuCy + 4}
        >
          CPU
        </text>
      </g>

      {/* CPU COOLER (Air Cooler tower OR AIO Liquid block + top radiator + tubes) */}
      {installedCooler ? (
        <g
          className="cursor-pointer"
          onClick={() => onSelectSlot("cpu_cooler")}
        >
          {isLiquidCooler ? (
            <>
              {/* Top-mounted AIO radiator */}
              <rect
                fill="#1e3228"
                height="24"
                rx="5"
                stroke={selectedSlot === "cpu_cooler" ? "#e8bf6f" : "#67c797"}
                strokeWidth="2"
                width="220"
                x="412"
                y="72"
              />
              <path d="M424 84h196" stroke="#67c797" strokeDasharray="8 6" strokeOpacity=".6" strokeWidth="4" />
              {/* Braided AIO coolant tubes */}
              <path
                d={`M${cpuCx + 12} ${cpuCy - 14} C${cpuCx + 42} ${cpuCy - 68}, 526 116, 568 96`}
                fill="none"
                stroke="#4a705d"
                strokeLinecap="round"
                strokeWidth="7"
              />
              <path
                d={`M${cpuCx + 20} ${cpuCy - 6} C${cpuCx + 58} ${cpuCy - 56}, 556 122, 602 96`}
                fill="none"
                stroke="#375647"
                strokeLinecap="round"
                strokeWidth="7"
              />
              {/* Circular pump block on CPU */}
              <circle
                cx={cpuCx}
                cy={cpuCy}
                fill="#15261e"
                r={Math.min(cpuW, cpuH) * 0.36}
                stroke={selectedSlot === "cpu_cooler" ? "#e8bf6f" : "#67c797"}
                strokeWidth="4"
              />
              <circle cx={cpuCx} cy={cpuCy} fill="#254234" r={Math.min(cpuW, cpuH) * 0.22} />
              <text fill="#c8f2dc" fontSize="7" fontWeight="800" textAnchor="middle" x={cpuCx} y={cpuCy + 2.5}>
                AIO
              </text>
            </>
          ) : (
            <>
              {/* Finned Air Cooler tower + circular fan ring */}
              <rect
                fill="#22362c"
                height={cpuH + 6}
                rx="10"
                stroke={selectedSlot === "cpu_cooler" ? "#e8bf6f" : "#67c797"}
                strokeWidth="2.5"
                width={cpuW + 6}
                x={cpuX - 3}
                y={cpuY - 3}
              />
              <circle
                cx={cpuCx}
                cy={cpuCy}
                fill="#14221b"
                r={Math.min(cpuW, cpuH) * 0.39}
                stroke="#5ab88a"
                strokeWidth="3.5"
              />
              <circle cx={cpuCx} cy={cpuCy} fill="#e8bf6f" r="5" />
            </>
          )}
        </g>
      ) : null}

      {/* RAM DIMM SLOTS */}
      {memorySlots.map((slot, index) => {
        const x = dimmStartX + index * dimmSpacing;
        const installed = Boolean(installedBySlot[slot.slot]);
        const selected = selectedSlot === slot.slot;
        return (
          <g
            key={slot.slot}
            className={slot.selectable || installed ? "cursor-pointer" : "opacity-50"}
            onClick={() => {
              if (slot.selectable || installed) onSelectSlot(slot.slot);
            }}
          >
            <rect
              fill={installed ? "#4fa67a" : "#0e1712"}
              height={dimmH}
              rx="2.5"
              stroke={selected ? "#e8bf6f" : installed ? "#9ef0c5" : "#607b6c"}
              strokeWidth={selected ? 2.5 : 1.4}
              width={dimmWidth}
              x={x}
              y={dimmY}
            />
            <rect fill="#7c9889" height="4" rx="1" width={dimmWidth} x={x} y={dimmY - 5} />
            <rect fill="#7c9889" height="4" rx="1" width={dimmWidth} x={x} y={dimmY + dimmH + 1} />
            {installed ? (
              <path
                d={`M${x + dimmWidth / 2} ${dimmY + 10}v${dimmH - 20}`}
                stroke="#d2f7e4"
                strokeWidth="2"
              />
            ) : null}
          </g>
        );
      })}

      {/* M.2 / NVMe SLOTS (between CPU and PCIe — capped visually to avoid PCIe overlap) */}
      {visibleM2Slots.map((slot, index) => {
        const y = m2StartY + index * m2RowGap;
        const x = board.x + board.width * 0.22;
        const w = board.width * 0.44;
        const installed = Boolean(installedBySlot[slot.slot]);
        const selected = selectedSlot === slot.slot;
        return (
          <g
            key={slot.slot}
            className="cursor-pointer"
            onClick={() => onSelectSlot(slot.slot)}
          >
            <rect
              fill={installed ? "#c99b44" : "#101b15"}
              height="12"
              rx="3"
              stroke={selected ? "#e8bf6f" : installed ? "#f4d898" : "#6c8778"}
              strokeWidth={selected ? 2.5 : 1.4}
              width={w}
              x={x}
              y={y}
            />
            <circle cx={x + w - 7} cy={y + 6} fill="#d6e5dc" r="2.2" />
            <text
              fill={installed ? "#16221b" : "#b8cfc2"}
              fontSize="6.8"
              fontWeight="800"
              textAnchor="middle"
              x={x + w * 0.45}
              y={y + 8.5}
            >
              M.2 {index + 1}
              {index === visibleM2Slots.length - 1 && m2Slots.length > visibleM2Slots.length
                ? ` (+${m2Slots.length - visibleM2Slots.length})`
                : ""}
            </text>
          </g>
        );
      })}

      {/* SATA PORTS ALONG LOWER-RIGHT PCB EDGE */}
      {sataSlots.slice(0, 6).map((slot, index) => {
        const y = board.y + board.height * 0.58 + index * 15;
        const x = board.x + board.width - 20;
        const installed = Boolean(installedBySlot[slot.slot]);
        const selected = selectedSlot === slot.slot;
        return (
          <g
            key={slot.slot}
            className="cursor-pointer"
            onClick={() => onSelectSlot(slot.slot)}
          >
            <rect
              fill={installed ? "#d9ae5b" : "#25392f"}
              height="10"
              rx="2"
              stroke={selected ? "#e8bf6f" : installed ? "#f6dca5" : "#6d8879"}
              strokeWidth={selected ? 2.2 : 1.2}
              width="18"
              x={x}
              y={y}
            />
          </g>
        );
      })}

      {/* PCIe x16 SLOTS & INSTALLED GPU(s) */}
      {pcieSlots.map((slot, index) => {
        const y = pcieStartY + index * pcieRowGap;
        const x = board.x + 14;
        const w = board.width * 0.66;
        const installed = installedBySlot[slot.slot];
        const selected = selectedSlot === slot.slot;
        return (
          <g
            key={slot.slot}
            className="cursor-pointer"
            onClick={() => onSelectSlot(slot.slot)}
          >
            <rect
              fill="#101b15"
              height="12"
              rx="3"
              stroke={selected ? "#e8bf6f" : installed ? "#67c797" : "#6a8576"}
              strokeWidth={selected ? 2.5 : 1.4}
              width={w}
              x={x}
              y={y}
            />
            <path d={`M${x + 10} ${y + 6}h${w - 20}`} stroke="#425c4f" strokeWidth="2" />
            {installed ? (
              <g>
                <rect
                  fill="url(#gpu-shroud)"
                  height="38"
                  rx="7"
                  stroke={selected ? "#e8bf6f" : "#9fe3bf"}
                  strokeWidth={selected ? 2.8 : 2}
                  width={Math.min(board.width * 0.84, 270)}
                  x={board.x - 10}
                  y={y - 6}
                />
                <circle cx={board.x + 76} cy={y + 13} fill="#14221b" r="11" stroke="#67c797" strokeWidth="2.5" />
                <circle cx={board.x + 162} cy={y + 13} fill="#14221b" r="11" stroke="#67c797" strokeWidth="2.5" />
                <text
                  fill="#eef7f2"
                  fontSize="8"
                  fontWeight="800"
                  letterSpacing="1"
                  textAnchor="middle"
                  x={board.x + 119}
                  y={y + 16}
                >
                  GPU · {String(installed.specs.vramGb ?? "?")} GB
                </text>
              </g>
            ) : null}
          </g>
        );
      })}

      {/* LOWER SHROUD: PSU BAY (bottom-left) */}
      <g
        className={nodes.psu.selectable || installedPsu ? "cursor-pointer" : "opacity-60"}
        onClick={() => {
          if (nodes.psu.selectable || installedPsu) onSelectSlot("psu");
        }}
      >
        <rect
          fill={installedPsu ? "#264234" : "#15221b"}
          height="68"
          rx="9"
          stroke={
            activeGroup === "psu"
              ? "#e8bf6f"
              : installedPsu
                ? "#5ab88a"
                : "#526c5e"
          }
          strokeDasharray={installedPsu ? undefined : "6 4"}
          strokeWidth={activeGroup === "psu" ? 3 : 2}
          width="170"
          x="298"
          y="511"
        />
        <circle cx="336" cy="545" fill="#101b15" r="20" stroke="#698676" strokeWidth="2" />
        <circle cx="336" cy="545" fill={installedPsu ? "#67c797" : "#4d6658"} r="5" />
        <text fill="#edf6f0" fontSize="11" fontWeight="800" x="368" y="541">
          {installedPsu ? `${String(installedPsu.specs.wattageW ?? "?")} W` : "FONTE"}
        </text>
        <text fill="#9eb5a8" fontSize="8.5" x="368" y="556">
          {installedPsu ? String(installedPsu.specs.formFactor ?? "ATX") : "Câmara inferior"}
        </text>
      </g>

      {/* LOWER SHROUD: STORAGE DRIVE CAGE (bottom-right) */}
      <g
        className={storageSlots.length > 0 ? "cursor-pointer" : "opacity-55"}
        onClick={() => {
          if (sataSlots[0]) onSelectSlot(sataSlots[0].slot);
          else if (storageSlots[0]) onSelectSlot(storageSlots[0].slot);
        }}
      >
        <rect
          fill="#15221b"
          height="68"
          rx="9"
          stroke={activeGroup === "storage" ? "#e8bf6f" : installedSataCount > 0 ? "#d9ae5b" : "#42584c"}
          strokeWidth={activeGroup === "storage" ? 2.5 : 1.6}
          width="176"
          x="560"
          y="511"
        />
        <text fill="#9ab2a4" fontSize="8" fontWeight="800" letterSpacing="1" x="574" y="527">
          BAIAS SATA / 2.5&quot;
        </text>
        {[0, 1].map((bay) => {
          const filled = bay < installedSataCount;
          return (
            <rect
              key={bay}
              fill={filled ? "#c99b44" : "#1f3027"}
              height="14"
              rx="3"
              stroke={filled ? "#f5d999" : "#4b6456"}
              strokeWidth="1.2"
              width="148"
              x="574"
              y={535 + bay * 19}
            />
          );
        })}
      </g>

      {/* SUBTLE FOOTER METADATA INSIDE BLUEPRINT */}
      <text fill="#8ca898" fontSize="9.5" fontWeight="700" letterSpacing="1" textAnchor="middle" x="560" y="636">
        {motherboardFormFactor
          ? `${motherboardFormFactor} · ${motherboardMemoryType ?? "RAM"} (${installedRamCount}/${memorySlots.length}) · ${pcieSlots.length} PCIe · ${storageSlots.length} armazenamento`
          : "SELECIONE A PLACA-MÃE PARA DESBLOQUEAR OS ENCAIXES"}
      </text>

      {/* ARENA BREAKOUT GUNSMITH LEADER LINES (Desktop full blueprint only) */}
      {!compactView ? (
        <g>
          {/* Left 1: Case */}
          <LeaderLine
            anchorX={276}
            anchorY={84}
            points="226,104 252,104 276,84"
            state={nodeState("case")}
          />
          {/* Left 2: CPU */}
          <LeaderLine
            anchorX={cpuX}
            anchorY={cpuCy}
            points={`226,236 334,236 ${cpuX},${cpuCy}`}
            state={nodeState("cpu")}
          />
          {/* Left 3: PCIe / GPU */}
          <LeaderLine
            anchorX={board.x + 14}
            anchorY={pcieAnchorY}
            points={`226,384 334,384 ${board.x + 14},${pcieAnchorY}`}
            state={nodeState("gpu")}
          />
          {/* Left 4: PSU */}
          <LeaderLine
            anchorX={298}
            anchorY={545}
            points="226,536 266,536 298,545"
            state={nodeState("psu")}
          />

          {/* Right 1: CPU Cooler */}
          <LeaderLine
            anchorX={isLiquidCooler ? 632 : cpuCx + 18}
            anchorY={isLiquidCooler ? 84 : cpuY - 4}
            points={
              isLiquidCooler
                ? "894,104 662,104 632,84"
                : `894,104 ${cpuCx + 42},104 ${cpuCx + 18},${cpuY - 4}`
            }
            state={nodeState("cpu_cooler")}
          />
          {/* Right 2: RAM */}
          <LeaderLine
            anchorX={dimmRightX}
            anchorY={dimmCenterY}
            points={`894,236 ${dimmRightX + 26},236 ${dimmRightX},${dimmCenterY}`}
            state={nodeState("ram")}
          />
          {/* Right 3: Motherboard */}
          <LeaderLine
            anchorX={board.x + board.width}
            anchorY={boardAnchorY}
            points={`894,384 ${board.x + board.width + 26},384 ${board.x + board.width},${boardAnchorY}`}
            state={nodeState("motherboard")}
          />
          {/* Right 4: Storage */}
          <LeaderLine
            anchorX={storageAnchorX}
            anchorY={storageAnchorY}
            points={`894,536 ${Math.max(storageAnchorX + 28, 764)},536 ${storageAnchorX},${storageAnchorY}`}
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
  ): GunsmithNode => {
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

  const nodes: Record<GroupKey, GunsmithNode> = {
    case: buildGroupNode("case", "left", 104, "Gabinete", "Gabinete", "case"),
    cpu: buildGroupNode("cpu", "left", 236, "Processador", "Processador", "cpu"),
    gpu: buildGroupNode("gpu", "left", 384, "Placa de vídeo (PCIe)", "GPU / PCIe", "gpu-1"),
    psu: buildGroupNode("psu", "left", 536, "Fonte de alimentação", "Fonte (PSU)", "psu"),
    cpu_cooler: buildGroupNode("cpu_cooler", "right", 104, "Cooler do processador", "Cooler CPU", "cpu_cooler"),
    ram: buildGroupNode("ram", "right", 236, "Memória RAM", "Memória RAM", "ram-1"),
    motherboard: buildGroupNode("motherboard", "right", 384, "Placa-mãe", "Placa-mãe", "motherboard"),
    storage: buildGroupNode("storage", "right", 536, "Armazenamento", "Armazenamento", "storage-1"),
  };

  const leftNodes = [nodes.case, nodes.cpu, nodes.gpu, nodes.psu];
  const rightNodes = [nodes.cpu_cooler, nodes.ram, nodes.motherboard, nodes.storage];
  const activeGroupSlots = nodes[activeGroup].slots;

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--line)] bg-[var(--surface-soft)] px-4 py-4 sm:flex-row sm:items-center sm:px-6">
        <div>
          <p className="eyebrow mb-1">BANCADA DE MONTAGEM · 2D</p>
          <h2 className="text-lg font-bold tracking-tight text-[var(--ink-strong)]">
            Esquema interativo do computador
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-[var(--ink-soft)]">
            Clique em qualquer ponto do esquema ou nos módulos conectados para instalar ou remover
            peças do estoque real.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="status-pill status-success">
            <span className="status-pill-dot" />
            Instalado
          </span>
          <span className="status-pill status-warning">
            <span className="status-pill-dot" />
            Selecionado
          </span>
          <span className="status-pill status-neutral">Livre / Bloqueado</span>
        </div>
      </div>

      {/* DESKTOP / TABLET GUNSMITH BLUEPRINT (md+) */}
      <div className="hidden bg-[#101a15] p-4 md:block lg:p-6">
        <div className="relative mx-auto aspect-[1120/660] w-full max-w-[1160px] overflow-hidden rounded-2xl border border-[#2d4438] bg-[#111d17] shadow-[inset_0_1px_0_rgba(255,255,255,.06)]">
          <BlueprintSvg
            activeGroup={activeGroup}
            compactView={false}
            installedBySlot={installedBySlot}
            motherboardFormFactor={motherboardFormFactor}
            motherboardMemoryType={motherboardMemoryType}
            nodes={nodes}
            onSelectSlot={selectSlot}
            selectedSlot={selectedSlot}
            slots={slots}
          />

          {/* Left Gunsmith callout rail (aligned cleanly to SVG leader endpoints) */}
          {leftNodes.map((node) => (
            <div
              key={node.key}
              className="absolute left-[1.2%] z-10 w-[19%] -translate-y-1/2"
              style={{ top: `${(node.rowY / 660) * 100}%` }}
            >
              <GunsmithCard node={node} onSelect={selectSlot} />
            </div>
          ))}

          {/* Right Gunsmith callout rail */}
          {rightNodes.map((node) => (
            <div
              key={node.key}
              className="absolute right-[1.2%] z-10 w-[19%] -translate-y-1/2"
              style={{ top: `${(node.rowY / 660) * 100}%` }}
            >
              <GunsmithCard node={node} onSelect={selectSlot} />
            </div>
          ))}

          <div className="pointer-events-none absolute left-[24%] top-2.5 rounded-md border border-white/10 bg-[#0d1611]/85 px-2.5 py-1 text-[10px] font-bold tracking-[0.14em] text-[#b4ccb9] uppercase">
            Vista lateral · {motherboardFormFactor ?? "ATX"}
          </div>
          <div className="pointer-events-none absolute right-[24%] top-2.5 rounded-md border border-[#5ab88a]/40 bg-[#0d1611]/85 px-2.5 py-1 text-[10px] font-bold text-[#9be3be] tabular-nums">
            {Object.keys(installedBySlot).length}/{slots.length} encaixes ocupados
          </div>
        </div>
      </div>

      {/* MOBILE COMPACT BLUEPRINT + TACTICAL GRID (< md) */}
      <div className="bg-[#101a15] p-3 md:hidden">
        <div className="relative mx-auto aspect-[620/600] w-full max-w-[440px] overflow-hidden rounded-xl border border-[#2d4438] bg-[#111d17]">
          <BlueprintSvg
            activeGroup={activeGroup}
            compactView
            installedBySlot={installedBySlot}
            motherboardFormFactor={motherboardFormFactor}
            motherboardMemoryType={motherboardMemoryType}
            nodes={nodes}
            onSelectSlot={selectSlot}
            selectedSlot={selectedSlot}
            slots={slots}
          />
          <div className="pointer-events-none absolute left-2.5 top-2.5 rounded border border-white/10 bg-[#0d1611]/85 px-2 py-0.5 text-[9px] font-bold tracking-wider text-[#b4ccb9] uppercase">
            {motherboardFormFactor ?? "ATX"} · {Object.keys(installedBySlot).length}/{slots.length}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[...leftNodes, ...rightNodes].map((node) => (
            <GunsmithCard key={node.key} node={node} onSelect={selectSlot} />
          ))}
        </div>
      </div>

      {/* INSPECTOR + SUB-SLOTS BAR (fully responsive on all widths) */}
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
              Selecione a placa-mãe primeiro para habilitar os slots de {nodes[activeGroup].title.toLowerCase()}.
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
              <span className={`status-pill mt-2.5 ${statusPillClasses[activePart.status] ?? "status-neutral"}`}>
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
