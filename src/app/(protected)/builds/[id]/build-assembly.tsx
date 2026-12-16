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

type Point = { x: number; y: number; width?: number };

const statusLabels: Record<string, string> = {
  compatible: "Compatível",
  warning: "Alerta",
  incompatible: "Incompatível",
  unknown: "Dados insuficientes",
};

const boardDimensions: Record<string, { width: number; height: number }> = {
  "XL-ATX": { width: 390, height: 414 },
  "E-ATX": { width: 370, height: 400 },
  ATX: { width: 350, height: 380 },
  "m-ATX": { width: 310, height: 340 },
  "Mini-DTX": { width: 280, height: 315 },
  "Mini-ITX": { width: 258, height: 290 },
};

function getBoardGeometry(formFactor?: string) {
  const size = boardDimensions[formFactor ?? "ATX"] ?? boardDimensions.ATX;
  return { ...size, x: 457 - size.width / 2, y: 115 + (380 - size.height) * 0.28 };
}

function getSlotPoint(slot: AssemblySlot, slots: AssemblySlot[], formFactor?: string): Point {
  const board = getBoardGeometry(formFactor);
  const slotIndex = Number(slot.slot.match(/-(\d+)$/)?.[1] ?? 1) - 1;
  if (slot.slot === "motherboard") return { x: board.x + 6, y: board.y + 8, width: 150 };
  if (slot.slot === "cpu") {
    return { x: board.x + board.width * 0.28, y: board.y + board.height * 0.22, width: 95 };
  }
  if (slot.slot === "cpu_cooler") {
    return { x: board.x + board.width * 0.28, y: board.y + board.height * 0.32, width: 108 };
  }
  if (slot.slot.startsWith("ram-")) {
    return {
      x: board.x + board.width * 0.69 + slotIndex * 18,
      y: board.y + board.height * 0.18,
      width: 78,
    };
  }
  if (slot.slot.startsWith("gpu-")) {
    return {
      x: board.x + board.width * 0.2,
      y: board.y + board.height * 0.69 + slotIndex * 20,
      width: 100,
    };
  }
  if (slot.category === "STORAGE") {
    const sata = (slot.interface ?? "").toLocaleLowerCase("pt-BR").includes("sata");
    const similarSlots = slots.filter(
      (candidate) =>
        candidate.category === "STORAGE" &&
        (candidate.interface ?? "").toLocaleLowerCase("pt-BR").includes("sata") === sata,
    );
    const index = Math.max(0, similarSlots.findIndex((candidate) => candidate.slot === slot.slot));
    return sata
      ? { x: board.x + board.width * 0.75, y: board.y + board.height * 0.57 + index * 19, width: 80 }
      : {
          x: board.x + board.width * 0.37,
          y: board.y + board.height * 0.43 + index * 23,
          width: 96,
        };
  }
  if (slot.slot === "psu") return { x: 128, y: 491, width: 116 };
  if (slot.slot === "case") return { x: 753, y: 554, width: 112 };
  return { x: 756, y: 96, width: 110 };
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

function Fan({ x, y, radius, active = false }: { x: number; y: number; radius: number; active?: boolean }) {
  const blade = active ? "#7ed5aa" : "#5e7569";
  return (
    <g>
      <circle cx={x} cy={y} r={radius} fill="#101a15" stroke={active ? "#57b387" : "#5e7569"} strokeWidth="4" />
      <circle cx={x} cy={y} r={radius - 7} fill="#17261f" stroke="#2d4338" strokeWidth="2" />
      {Array.from({ length: 7 }, (_, index) => (
        <path
          key={index}
          d={`M${x} ${y - 4} C${x + radius * 0.48} ${y - radius * 0.56}, ${x + radius * 0.72} ${y - radius * 0.12}, ${x + radius * 0.48} ${y + 1} Q${x + 10} ${y + 5} ${x} ${y - 4}`}
          fill={blade}
          opacity={index % 2 ? ".65" : ".38"}
          transform={`rotate(${index * 51.4} ${x} ${y})`}
        />
      ))}
      <circle cx={x} cy={y} r="7" fill="#b7cabf" />
      <circle cx={x} cy={y} r="3" fill="#4a9872" />
    </g>
  );
}

function CaseIllustration({
  slots,
  selectedSlot,
  motherboardFormFactor,
  motherboardMemoryType,
  installedBySlot,
  onSelect,
}: Pick<Props, "slots" | "motherboardFormFactor" | "motherboardMemoryType"> & {
  selectedSlot: string;
  installedBySlot: Record<string, InstalledPart>;
  onSelect: (slot: string) => void;
}) {
  const board = getBoardGeometry(motherboardFormFactor);
  const memorySlots = slots.filter((slot) => slot.slot.startsWith("ram-"));
  const pcieSlots = slots.filter((slot) => slot.slot.startsWith("gpu-"));
  const storageSlots = slots.filter((slot) => slot.category === "STORAGE");
  const m2Slots = storageSlots.filter(
    (slot) => !(slot.interface ?? "").toLocaleLowerCase("pt-BR").includes("sata"),
  );
  const sataSlots = storageSlots.filter((slot) =>
    (slot.interface ?? "").toLocaleLowerCase("pt-BR").includes("sata"),
  );
  const installedCase = installedBySlot.case;
  const installedPsu = installedBySlot.psu;
  const installedCooler = installedBySlot.cpu_cooler;
  const installedGpu = Object.entries(installedBySlot).some(
    ([key, part]) => key.startsWith("gpu-") && part.category === "GPU",
  );
  const installedRamCount = memorySlots.filter((slot) => installedBySlot[slot.slot]).length;
  const caseBoardFormats = Array.isArray(installedCase?.specs.formFactorSupport)
    ? installedCase.specs.formFactorSupport.join(" · ")
    : "Gabinete não selecionado";
  const casePsuFormats = Array.isArray(installedCase?.specs.psuFormFactors)
    ? installedCase.specs.psuFormFactors.join(" · ")
    : "—";
  const overlaySlots: AssemblySlot[] = slots.filter(
    (slot) => slot.selectable || installedBySlot[slot.slot],
  );
  const isInstalled = (slot: AssemblySlot) => Boolean(installedBySlot[slot.slot]);
  const labelFor = (slot: AssemblySlot) => {
    if (slot.slot.startsWith("gpu-")) return `PCIe ${slot.slot.split("-")[1]}`;
    if (slot.category === "STORAGE") {
      const index = Number(slot.slot.split("-")[1]);
      const family = (slot.interface ?? "").toLocaleLowerCase("pt-BR").includes("sata")
        ? "SATA"
        : "M.2";
      return `${family} ${index}`;
    }
    if (slot.slot.startsWith("ram-")) return `RAM ${slot.slot.split("-")[1]}`;
    return slot.slot === "cpu_cooler" ? "Cooler" : slot.label;
  };

  return (
    <div className="relative aspect-[900/640] w-full overflow-hidden rounded-2xl border border-[#354b40] bg-[radial-gradient(ellipse_at_48%_44%,#273c32_0%,#17241e_58%,#101814_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,.1),0_18px_40px_rgba(8,18,13,.32)]">
      <svg aria-hidden="true" className="absolute inset-0 h-full w-full" fill="none" viewBox="0 0 900 640">
        <defs>
          <linearGradient id="chassis" x1="97" x2="790" y1="44" y2="605" gradientUnits="userSpaceOnUse">
            <stop stopColor="#859a8e" />
            <stop offset=".18" stopColor="#2e4137" />
            <stop offset="1" stopColor="#141e19" />
          </linearGradient>
          <linearGradient id="tempered-glass" x1="160" x2="720" y1="58" y2="548" gradientUnits="userSpaceOnUse">
            <stop stopColor="#c9ecd9" stopOpacity=".18" />
            <stop offset=".42" stopColor="#5b826d" stopOpacity=".12" />
            <stop offset="1" stopColor="#0d1712" stopOpacity=".54" />
          </linearGradient>
          <linearGradient id="motherboard-pcb" x1={board.x} x2={board.x + board.width} y1={board.y} y2={board.y + board.height} gradientUnits="userSpaceOnUse">
            <stop stopColor="#2d4338" />
            <stop offset="1" stopColor="#1a2921" />
          </linearGradient>
          <linearGradient id="gpu-metal" x1="300" x2="680" y1="400" y2="510" gradientUnits="userSpaceOnUse">
            <stop stopColor="#9fb3a7" />
            <stop offset=".5" stopColor="#4f695b" />
            <stop offset="1" stopColor="#26362e" />
          </linearGradient>
          <filter id="soft-shadow" height="150%" width="140%" x="-20%" y="-20%">
            <feDropShadow dx="0" dy="14" floodColor="#040b07" floodOpacity=".52" stdDeviation="13" />
          </filter>
        </defs>

        <path d="M112 43 740 35 807 83v470l-50 53H123l-44-43V88l33-45Z" fill="url(#chassis)" filter="url(#soft-shadow)" stroke="#b3c7bc" strokeOpacity=".68" strokeWidth="5" />
        <path d="m138 70 584-7 38 27v414l-39 45H143l-33-35V102l28-32Z" fill="url(#tempered-glass)" stroke="#c7dad0" strokeOpacity=".62" strokeWidth="3" />
        <path d="M113 502h642v45l-45 42H125l-40-39v-48Z" fill="#101915" fillOpacity=".9" stroke="#5d7468" strokeWidth="3" />
        <path d="M82 88h28v411H82m679-408h46v414h-46" stroke="#a6bab0" strokeOpacity=".45" strokeWidth="5" />
        <path d="M163 601h90m392 0h90" stroke="#92a89c" strokeLinecap="round" strokeWidth="12" />
        <path d="M130 75h580" stroke="#e8f5ee" strokeOpacity=".5" strokeWidth="3" />
        <circle cx="766" cy="91" fill="#e5f2eb" r="5" />
        <circle cx="766" cy="117" fill="#58b689" r="5" />
        <text fill="#e2efe8" fontSize="11" fontWeight="700" letterSpacing="1.4" x="784" y="99">
          AIRFLOW
        </text>

        <Fan active radius={45} x={785} y={203} />
        <Fan active radius={45} x={785} y={316} />
        <Fan active radius={45} x={785} y={429} />
        <Fan radius={34} x={159} y={139} />

        <rect
          fill="#15221c"
          height={board.height + 24}
          rx="13"
          stroke={selectedSlot === "motherboard" ? "#e5be75" : "#7e9689"}
          strokeWidth={selectedSlot === "motherboard" ? "5" : "3"}
          width={board.width + 24}
          x={board.x - 12}
          y={board.y - 12}
        />
        <rect
          fill="url(#motherboard-pcb)"
          height={board.height}
          rx="9"
          stroke="#7c9889"
          strokeWidth="2"
          width={board.width}
          x={board.x}
          y={board.y}
        />
        <path
          d={`M${board.x + 16} ${board.y + 22}h${board.width - 32}v${board.height - 44}h-${board.width - 32}z`}
          stroke="#98b5a6"
          strokeOpacity=".22"
          strokeWidth="2"
        />
        {[
          [board.x + 13, board.y + 13],
          [board.x + board.width - 13, board.y + 13],
          [board.x + 13, board.y + board.height - 13],
          [board.x + board.width - 13, board.y + board.height - 13],
        ].map(([x, y], index) => (
          <circle key={index} cx={x} cy={y} fill="#cde0d6" r="5" stroke="#476154" strokeWidth="2" />
        ))}

        <rect fill="#16231c" height={board.height * 0.33} rx="4" stroke="#859d90" strokeWidth="2" width="31" x={board.x - 2} y={board.y + 28} />
        {Array.from({ length: 5 }, (_, index) => (
          <path key={index} d={`M${board.x + 4} ${board.y + 42 + index * 18}h18`} stroke="#d9ae5b" strokeLinecap="round" strokeWidth="4" />
        ))}
        <rect fill="#476154" height="27" rx="5" stroke="#93ab9e" strokeWidth="2" width={board.width * 0.42} x={board.x + board.width * 0.23} y={board.y + 26} />
        <path d={`M${board.x + board.width * 0.25} ${board.y + 34}h${board.width * 0.38}`} stroke="#d9ae5b" strokeDasharray="6 5" strokeOpacity=".75" strokeWidth="3" />

        <rect fill="#111d17" height={board.height * 0.26} rx="9" stroke="#a2b8ac" strokeWidth="3" width={board.width * 0.32} x={board.x + board.width * 0.25} y={board.y + board.height * 0.18} />
        <rect fill="#577163" height={board.height * 0.26 - 24} rx="5" stroke="#cbddd3" strokeWidth="2" width={board.width * 0.32 - 24} x={board.x + board.width * 0.25 + 12} y={board.y + board.height * 0.18 + 12} />
        <text fill="#f0f6f2" fontSize="13" fontWeight="800" letterSpacing="2" textAnchor="middle" x={board.x + board.width * 0.41} y={board.y + board.height * 0.325}>
          CPU
        </text>
        {installedCooler ? (
          <g>
            <circle cx={board.x + board.width * 0.41} cy={board.y + board.height * 0.31} fill="#182b22" r={Math.min(board.width, board.height) * 0.14} stroke="#58b689" strokeWidth="6" />
            <circle cx={board.x + board.width * 0.41} cy={board.y + board.height * 0.31} fill="#243e31" r={Math.min(board.width, board.height) * 0.105} stroke="#93b3a2" strokeWidth="2" />
            <circle cx={board.x + board.width * 0.41} cy={board.y + board.height * 0.31} fill="#e5be75" r="8" />
            <text fill="#102018" fontSize="5" fontWeight="900" textAnchor="middle" x={board.x + board.width * 0.41} y={board.y + board.height * 0.31 + 4}>
              FAN
            </text>
          </g>
        ) : (
          <rect fill="none" height={board.height * 0.26} rx="9" stroke="#e5be75" strokeDasharray="9 7" strokeWidth="3" width={board.width * 0.32} x={board.x + board.width * 0.25} y={board.y + board.height * 0.18} />
        )}

        {memorySlots.map((slot, index) => {
          const x = board.x + board.width * 0.69 + index * 17;
          const y = board.y + board.height * 0.18;
          const height = board.height * 0.48;
          const installed = Boolean(installedBySlot[slot.slot]);
          return (
            <g key={slot.slot}>
              <rect
                fill={installed ? "#4fa67a" : "#0f1914"}
                height={height}
                rx="3"
                stroke={selectedSlot === slot.slot ? "#e5be75" : "#9db3a7"}
                strokeWidth={selectedSlot === slot.slot ? "3" : "2"}
                width="12"
                x={x}
                y={y}
              />
              <path d={`M${x + 3} ${y + 12}v${height - 24}`} stroke={installed ? "#c9f3dc" : "#3e574a"} strokeWidth="3" />
              {installed ? <path d={`M${x + 3} ${y + 8}h6`} stroke="#f0c878" strokeWidth="3" /> : null}
            </g>
          );
        })}

        {m2Slots.map((slot, index) => {
          const x = board.x + board.width * 0.35;
          const y = board.y + board.height * 0.48 + index * 22;
          const installed = Boolean(installedBySlot[slot.slot]);
          return (
            <g key={slot.slot}>
              <rect
                fill={installed ? "#d9ae5b" : "#111c16"}
                height="13"
                rx="4"
                stroke={selectedSlot === slot.slot ? "#e5be75" : "#8ea79a"}
                strokeWidth={selectedSlot === slot.slot ? "3" : "2"}
                width={board.width * 0.36}
                x={x}
                y={y}
              />
              <circle cx={x + board.width * 0.36 - 8} cy={y + 6.5} fill="#d6e5dc" r="3" />
              <text fill={installed ? "#16241d" : "#dcebe2"} fontSize="7" fontWeight="800" textAnchor="middle" x={x + board.width * 0.18} y={y + 9}>
                M.2 · NVMe
              </text>
            </g>
          );
        })}

        {sataSlots.map((slot, index) => {
          const x = board.x + board.width * 0.8;
          const y = board.y + board.height * 0.55 + index * 19;
          const installed = Boolean(installedBySlot[slot.slot]);
          return (
            <g key={slot.slot}>
              <path
                d={`M${x} ${y}h22v12h-22z`}
                fill={installed ? "#d9ae5b" : "#567062"}
                stroke={selectedSlot === slot.slot ? "#e5be75" : "#c5d6cc"}
                strokeWidth={selectedSlot === slot.slot ? "3" : "1.5"}
              />
              <path d={`M${x + 5} ${y + 4}h12v4H${x + 5}`} stroke="#14231b" strokeWidth="2" />
            </g>
          );
        })}

        {pcieSlots.map((slot, index) => {
          const x = board.x + board.width * 0.1;
          const y = board.y + board.height * 0.7 + index * 19;
          const installed = Boolean(installedBySlot[slot.slot]);
          return (
            <g key={slot.slot}>
              <rect
                fill={installed ? "url(#gpu-metal)" : "#101b15"}
                height="13"
                rx="3"
                stroke={selectedSlot === slot.slot ? "#e5be75" : "#9db3a7"}
                strokeWidth={selectedSlot === slot.slot ? "3" : "1.5"}
                width={board.width * 0.72}
                x={x}
                y={y}
              />
              <path d={`M${x + 14} ${y + 5}h${board.width * 0.62}`} stroke={installed ? "#dce9e1" : "#4b6457"} strokeWidth="2" />
              {installed ? (
                <>
                  <circle cx={x + board.width * 0.33} cy={y + 6.5} fill="#68c99a" r="4" />
                  <circle cx={x + board.width * 0.55} cy={y + 6.5} fill="#68c99a" r="4" />
                </>
              ) : null}
            </g>
          );
        })}

        {installedGpu ? (
          <g>
            <rect fill="url(#gpu-metal)" height="56" rx="8" stroke="#d5e5dc" strokeWidth="3" width={board.width * 0.7} x={board.x + 25} y={board.y + board.height * 0.71 - 4} />
            <rect fill="#23362c" height="34" rx="5" stroke="#7c9889" strokeWidth="1.5" width={board.width * 0.7 - 36} x={board.x + 43} y={board.y + board.height * 0.71 + 7} />
            <circle cx={board.x + board.width * 0.36} cy={board.y + board.height * 0.71 + 24} fill="#14231b" r="12" stroke="#58b689" strokeWidth="3" />
            <circle cx={board.x + board.width * 0.58} cy={board.y + board.height * 0.71 + 24} fill="#14231b" r="12" stroke="#58b689" strokeWidth="3" />
            <text fill="#f0f6f2" fontSize="7" fontWeight="800" textAnchor="middle" x={board.x + board.width * 0.48} y={board.y + board.height * 0.71 + 28}>
              PLACA DE VÍDEO
            </text>
          </g>
        ) : null}

        <rect fill="#182920" height="133" rx="7" stroke="#7d9689" strokeWidth="2" width="81" x="140" y="279" />
        <text fill="#c3d4ca" fontSize="8" fontWeight="800" letterSpacing="1" textAnchor="middle" x="180" y="297">
          BAIAS
        </text>
        {[0, 1].map((index) => (
          <g key={index}>
            <rect fill="#24382d" height="34" rx="4" stroke="#789284" width="58" x="151" y={309 + index * 45} />
            <path d={`M159 ${326 + index * 45}h42`} stroke="#d9ae5b" strokeWidth="2" />
            <circle cx="199" cy={316 + index * 45} fill="#dceae2" r="2" />
          </g>
        ))}

        <rect
          fill={installedPsu ? "#2d493b" : "#1b2a22"}
          height="56"
          rx="9"
          stroke={selectedSlot === "psu" ? "#e5be75" : "#7c9488"}
          strokeWidth="3"
          width="148"
          x="132"
          y="514"
        />
        <circle cx="166" cy="542" fill="#13211a" r="20" stroke="#698576" strokeWidth="2" />
        <circle cx="166" cy="542" fill="#58b689" r="5" />
        <text fill="#ebf4ee" fontSize="9" fontWeight="800" textAnchor="middle" x="215" y="538">
          {installedPsu ? `${String(installedPsu.specs.wattageW ?? "?")} W PSU` : "FONTE"}
        </text>
        <text fill="#adc2b6" fontSize="7" textAnchor="middle" x="215" y="554">
          {installedPsu ? String(installedPsu.specs.formFactor ?? "") : casePsuFormats}
        </text>

        <text fill="#e2efe8" fontSize="12" fontWeight="800" letterSpacing="2" textAnchor="middle" x="470" y="569">
          {motherboardFormFactor ?? "ENCAIXE DA PLACA-MÃE"}
        </text>
        <text fill="#a8bfb2" fontSize="9" textAnchor="middle" x="470" y="586">
          {motherboardMemoryType
            ? `${motherboardMemoryType} · ${installedRamCount}/${memorySlots.length} DIMMs · ${pcieSlots.length} PCIe`
            : "A placa-mãe define o tamanho e os encaixes"}
        </text>
        <text fill="#b3c7bc" fontSize="9" textAnchor="middle" x="470" y="621">
          {installedCase ? installedCase.description : "GABINETE"} · {caseBoardFormats}
        </text>
        <text fill="#d9ae5b" fontSize="8" textAnchor="middle" x="470" y="638">
          {installedCooler ? "COOLER INSTALADO" : "POSIÇÃO DO COOLER"} · {storageSlots.length} ENCAIXES DE ARMAZENAMENTO
        </text>
      </svg>

      {overlaySlots.map((slot) => {
        const point = getSlotPoint(slot, slots, motherboardFormFactor);
        const installed = isInstalled(slot);
        const selected = selectedSlot === slot.slot;
        const label = labelFor(slot);
        return (
          <button
            key={slot.slot}
            aria-label={`${slot.label}${installed ? `: ${installedBySlot[slot.slot].description}` : ": vazio"}`}
            aria-pressed={selected}
            className={`absolute z-10 -translate-y-1/2 whitespace-normal break-words rounded-md border px-1.5 py-1 text-center text-[7px] font-bold leading-tight shadow-lg transition sm:px-2 sm:py-1.5 sm:text-[10px] xl:px-2.5 xl:text-xs ${
              selected
                ? "border-[#fff4df] bg-[#c99539] text-[#141f18] ring-2 ring-[#f3d494]/70"
                : installed
                  ? "border-[#8fe0b5] bg-[#2e7c58]/95 text-white hover:bg-[#389469]"
                  : "border-[#a5bcb0] bg-[#1b2c23]/95 text-[#eef6f1] hover:border-[#7ed5aa] hover:bg-[#284235]"
            } disabled:cursor-not-allowed disabled:opacity-45`}
            disabled={!slot.selectable && !installed}
            onClick={() => onSelect(slot.slot)}
            style={{
              left: `${(point.x / 900) * 100}%`,
              top: `${(point.y / 640) * 100}%`,
              width: `${((point.width ?? 90) / 900) * 100}%`,
            }}
            title={installedBySlot[slot.slot]?.description ?? slot.label}
            type="button"
          >
            {installed ? `✓ ${label}` : `+ ${label}`}
          </button>
        );
      })}

      <div className="absolute left-[3%] top-[4%] rounded-full border border-white/20 bg-[#0f1914]/75 px-2.5 py-1 text-[8px] font-bold tracking-[.14em] text-white/90 backdrop-blur sm:text-[10px]">
        VISTA LATERAL
      </div>
      <div className="absolute right-[3%] top-[4%] rounded-full border border-[#68b68e]/50 bg-[#0f1914]/80 px-2.5 py-1 text-[8px] font-bold text-[#a9e6c4] backdrop-blur sm:text-[10px]">
        {slots.filter((slot) => slot.selectable).length} SLOTS ATIVOS
      </div>
    </div>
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
  const selectedComponents = slots.filter((slot) => !slot.slot.startsWith("ram-"));
  const memorySlots = slots.filter((slot) => slot.slot.startsWith("ram-"));
  const nextSlot = activeSlot
    ? (() => {
        const activeIndex = slots.findIndex((slot) => slot.slot === activeSlot.slot);
        const upcoming = [...slots.slice(activeIndex + 1), ...slots.slice(0, activeIndex)];
        return upcoming.find((slot) => slot.selectable && !installedBySlot[slot.slot])?.slot ?? activeSlot.slot;
      })()
    : "";

  const selectSlot = (slot: string) => {
    const target = slots.find((item) => item.slot === slot);
    if (!target || (!target.selectable && !installedBySlot[slot])) return;
    setSelectedSlot(slot);
    setSelectedOption("");
  };

  const groupedSlots = [
    {
      title: "Placa e processador",
      slots: slots.filter((slot) => ["motherboard", "cpu", "cpu_cooler"].includes(slot.slot)),
    },
    { title: "Memória", slots: memorySlots },
    { title: "Armazenamento", slots: slots.filter((slot) => slot.category === "STORAGE") },
    { title: "Expansão PCIe", slots: slots.filter((slot) => slot.slot.startsWith("gpu-")) },
    {
      title: "Gabinete e energia",
      slots: slots.filter((slot) => ["case", "psu"].includes(slot.slot)),
    },
  ].filter((group) => group.slots.length > 0);

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--line)] bg-[var(--surface-soft)] px-5 py-4 sm:flex-row sm:items-center sm:px-6">
        <div>
          <p className="eyebrow mb-1">BANCADA INTERATIVA</p>
          <h2 className="text-lg font-bold tracking-tight text-[var(--ink-strong)]">
            Montagem visual em 2D
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-[var(--ink-soft)]">
            A vista lateral mostra os encaixes reais liberados pela placa-mãe. Clique em um marcador
            ou slot para reservar uma peça do estoque.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="status-pill status-success">
            <span className="status-pill-dot" />
            Instalado
          </span>
          <span className="status-pill status-warning">
            <span className="status-pill-dot" />
            Livre
          </span>
          <span className="status-pill status-neutral">Bloqueado</span>
        </div>
      </div>

      <div className="grid min-w-0 xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,1fr)]">
        <div className="min-w-0 border-b border-[var(--line)] bg-[#14201a] p-3 sm:p-5 xl:border-r xl:border-b-0">
          <CaseIllustration
            installedBySlot={installedBySlot}
            motherboardFormFactor={motherboardFormFactor}
            motherboardMemoryType={motherboardMemoryType}
            onSelect={selectSlot}
            selectedSlot={selectedSlot}
            slots={slots}
          />
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#aec4b7]">
            <span>
              {motherboardFormFactor
                ? `Placa ${motherboardFormFactor} · ${motherboardMemoryType ?? "memória não informada"}`
                : "Selecione a placa-mãe para exibir os encaixes"}
            </span>
            <span>{motherboardHasM2 ? "M.2 habilitado" : "Encaixes definidos pelo inventário"}</span>
          </div>
        </div>

        <div className="min-w-0 p-5 sm:p-6">
          {activeSlot ? (
            <div className="mb-5 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-4">
              <p className="panel-kicker">ENCAIXE SELECIONADO</p>
              <h3 className="break-words text-base font-bold text-[var(--ink-strong)]">
                {activeSlot.label}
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
                  <span className="status-pill status-success mt-2.5">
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
              ) : (
                <>
                  {!activeSlot.selectable ? (
                    <p role="status" className="mt-2 text-xs leading-5 text-[var(--muted)]">
                      Selecione primeiro uma placa-mãe e os componentes necessários para liberar
                      este encaixe.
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
              )}
            </div>
          ) : (
            <p className="mb-5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-4 text-xs text-[var(--muted)]">
              Selecione um slot no desenho ou na lista.
            </p>
          )}

          <p className="panel-kicker">SLOTS DO SISTEMA</p>
          <div className="mt-3 space-y-4">
            {groupedSlots.map((group) => (
              <div key={group.title}>
                <p className="mb-2 text-xs font-bold text-[var(--ink-soft)]">{group.title}</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
                  {group.slots.map((slot) => {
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
                              : "border-[var(--line)] bg-[var(--surface)] hover:border-[var(--field-focus-border)]"
                        }`}
                        disabled={!slot.selectable && !installed}
                        onClick={() => selectSlot(slot.slot)}
                        type="button"
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="min-w-0 break-words text-xs font-bold leading-5 text-[var(--ink-strong)]">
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
                        <span className="mt-1 block break-words text-[11px] leading-4 text-[var(--muted)]">
                          {installed?.description ??
                            (slot.selectable
                              ? "Clique para selecionar peça e lote"
                              : "Aguardando placa-mãe / plataforma")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {selectedComponents.length ? (
        <div className="border-t border-[var(--line)] bg-[var(--surface-soft)] px-5 py-3.5">
          <p className="panel-kicker mb-2">ATALHO DOS SLOTS · CLIQUE PARA SELECIONAR</p>
          <div className="flex flex-wrap gap-2">
            {selectedComponents.map((slot) => {
              const installed = installedBySlot[slot.slot];
              const selected = selectedSlot === slot.slot;
              return (
                <button
                  key={slot.slot}
                  className={`leaf-chip !py-1.5 !text-xs disabled:cursor-not-allowed disabled:opacity-45 ${
                    selected
                      ? "!border-[var(--amber-800)] !bg-[var(--amber-100)] !font-bold !text-[var(--amber-800)]"
                      : installed
                        ? "is-active"
                        : ""
                  }`}
                  disabled={!slot.selectable && !installed}
                  onClick={() => selectSlot(slot.slot)}
                  type="button"
                >
                  {installed ? "✓ " : "+ "}
                  {slot.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
