"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";

import { Icon } from "@/components/icon";
import {
  buildSpecFormState,
  type CatalogMatch,
  type CatalogSearchResponse,
  type InventoryMatch,
  summarizeCatalogSpecs,
} from "@/lib/inventory/catalog";
import { generateComponentDescription } from "@/lib/inventory/description";
import { categoryLabels, categoryShortLabels } from "@/lib/inventory/relations";
import {
  componentCategories,
  type ComponentCategory,
  getProcessorGeneration,
  manufacturerChoices,
  socketChoicesByManufacturer as defaultSocketChoices,
  specChoices,
  specFields,
  specOptionLabels,
  storageInterfaceRequiresSsd,
} from "@/lib/inventory/specs";

import type { CreateComponentState, QuickAddStockState } from "./actions";

type SocketOptions = { Intel: readonly string[]; AMD: readonly string[] };
type Props = {
  action: (state: CreateComponentState, formData: FormData) => Promise<CreateComponentState>;
  quickAddAction: (state: QuickAddStockState, formData: FormData) => Promise<QuickAddStockState>;
  socketChoicesByManufacturer?: SocketOptions;
  catalogCount?: number;
};

const optionalLotCategories = new Set<ComponentCategory>([
  "CPU",
  "MOTHERBOARD",
  "GPU",
  "STORAGE",
]);

const categoriesWithoutModelInput = new Set<ComponentCategory>([
  "RAM",
  "STORAGE",
  "PSU",
  "CPU_COOLER",
]);

type InlineQuickAddProps = {
  action: (state: QuickAddStockState, formData: FormData) => Promise<QuickAddStockState>;
  componentId: string;
  category: ComponentCategory;
  available: number;
  initialQuantity: number;
  wasZeroRequested?: boolean;
  initialLotCode?: string | null;
  initialLotNoInformation?: boolean;
  initialNotes?: string;
  onCancel?: () => void;
};

function InlineQuickAddForm({
  action,
  componentId,
  category,
  available,
  initialQuantity,
  wasZeroRequested = false,
  initialLotCode = "",
  initialLotNoInformation = false,
  initialNotes = "",
  onCancel,
}: InlineQuickAddProps) {
  const [state, formAction, isPending] = useActionState(action, { error: null });
  const [qty, setQty] = useState(String(Math.max(1, initialQuantity)));
  const isRam = category === "RAM";
  const supportsOptionalLot = optionalLotCategories.has(category);
  const [lotNoInfo, setLotNoInfo] = useState(
    isRam ? initialLotNoInformation || !initialLotCode || initialLotCode === "Sem Informação" : false,
  );
  const [lotCode, setLotCode] = useState(
    initialLotCode && initialLotCode !== "Sem Informação" ? initialLotCode : "",
  );
  const [notes, setNotes] = useState(initialNotes);
  const [showOptionalLot, setShowOptionalLot] = useState(Boolean(initialLotCode || initialNotes));

  const parsedQty = Number.isInteger(Number(qty)) && Number(qty) > 0 ? Number(qty) : 0;

  return (
    <form
      action={formAction}
      className="mt-3 space-y-3 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-3"
    >
      <input name="componentId" type="hidden" value={componentId} />
      <input name="category" type="hidden" value={category} />

      {wasZeroRequested ? (
        <p className="text-[11px] font-medium text-[var(--amber-800)]">
          A quantidade inicial informada estava em 0. Defina quantas unidades deseja somar a esta
          peça.
        </p>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <label className="leaf-label w-36">
          Quantidade a somar
          <input
            className="leaf-input h-9"
            max="100000"
            min="1"
            name="quantity"
            onChange={(event) => setQty(event.target.value)}
            onWheel={(event) => event.currentTarget.blur()}
            required
            step="1"
            type="number"
            value={qty}
          />
        </label>

        <div className="flex flex-col justify-center pb-1.5 text-xs text-[var(--muted)] tabular-nums">
          <span>
            Disponível atual: <strong className="text-[var(--ink-strong)]">{available}</strong>
            {parsedQty > 0 ? (
              <>
                {" → "}
                <strong className="text-[var(--accent-text)]">
                  {available + parsedQty} após somar +{parsedQty}
                </strong>
              </>
            ) : null}
          </span>
        </div>
      </div>

      {isRam ? (
        <div className="grid gap-2 sm:grid-cols-2 sm:items-end">
          <input name="lotNoInformation" type="hidden" value={lotNoInfo ? "true" : "false"} />
          {lotNoInfo ? (
            <input name="lotCode" type="hidden" value="Sem Informação" />
          ) : (
            <label className="leaf-label">
              Código do lote (RAM)
              <input
                className="leaf-input h-9"
                maxLength={80}
                name="lotCode"
                onChange={(event) => setLotCode(event.target.value)}
                required
                value={lotCode}
              />
            </label>
          )}
          <label className="flex w-fit cursor-pointer items-center gap-2 pb-1.5 text-xs font-medium text-[var(--ink-soft)]">
            <input
              checked={lotNoInfo}
              className="size-4 accent-[var(--green-700)]"
              onChange={(event) => setLotNoInfo(event.target.checked)}
              type="checkbox"
            />
            Lote sem informação
          </label>
        </div>
      ) : null}

      {supportsOptionalLot ? (
        <div className="space-y-2">
          <label className="flex w-fit cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink-soft)]">
            <input
              checked={showOptionalLot}
              className="size-4 accent-[var(--green-700)]"
              onChange={(event) => setShowOptionalLot(event.target.checked)}
              type="checkbox"
            />
            Informar lote ou observações (opcional)
          </label>
          {showOptionalLot ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="leaf-label">
                Código do lote (opcional)
                <input
                  className="leaf-input h-9"
                  maxLength={80}
                  name="lotCode"
                  onChange={(event) => setLotCode(event.target.value)}
                  value={lotCode}
                />
              </label>
              <label className="leaf-label">
                Observações (opcional)
                <input
                  className="leaf-input h-9"
                  maxLength={500}
                  name="notes"
                  onChange={(event) => setNotes(event.target.value)}
                  value={notes}
                />
              </label>
            </div>
          ) : null}
        </div>
      ) : null}

      {state.error ? (
        <p role="alert" className="alert-banner alert-error !py-2 text-xs">
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          className="button button-primary min-h-9 px-4 text-xs"
          disabled={isPending || parsedQty <= 0}
          type="submit"
        >
          {isPending
            ? "Somando…"
            : parsedQty > 0
              ? `Confirmar e somar +${parsedQty} ${parsedQty === 1 ? "unidade" : "unidades"}`
              : "Confirmar soma"}
        </button>
        {onCancel ? (
          <button
            className="button button-secondary min-h-9 px-3 text-xs"
            disabled={isPending}
            onClick={onCancel}
            type="button"
          >
            Cancelar
          </button>
        ) : null}
      </div>
    </form>
  );
}

export function ComponentForm({
  action,
  quickAddAction,
  socketChoicesByManufacturer = defaultSocketChoices,
  catalogCount = 0,
}: Props) {
  const [formState, formAction, isPending] = useActionState(action, { error: null });
  const formRef = useRef<HTMLFormElement>(null);
  const duplicatePanelRef = useRef<HTMLElement>(null);
  const duplicateResolutionRef = useRef<HTMLInputElement>(null);
  const searchTimerRef = useRef<number | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const [category, setCategory] = useState<ComponentCategory>("CPU");
  const [specValues, setSpecValues] = useState<Record<string, string>>({
    integratedGraphics: "false",
    activePfc: "false",
  });
  const [manufacturer, setManufacturer] = useState("");
  const [socketPlatform, setSocketPlatform] = useState<"Intel" | "AMD" | "">("");
  const [model, setModel] = useState("");
  const [invalidFields, setInvalidFields] = useState<Set<string>>(new Set());
  const [quantity, setQuantity] = useState("");
  const [lotCode, setLotCode] = useState("");
  const [lotNoInformation, setLotNoInformation] = useState(false);
  const [lotNotes, setLotNotes] = useState("");
  const [showLotDetails, setShowLotDetails] = useState(false);
  const [showOptionalSpecs, setShowOptionalSpecs] = useState(false);

  const [catalogQuery, setCatalogQuery] = useState("");
  const [searchAllCategories, setSearchAllCategories] = useState(true);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogResults, setCatalogResults] = useState<CatalogSearchResponse>({
    inventory: [],
    catalog: [],
  });
  const [appliedTemplateLabel, setAppliedTemplateLabel] = useState<string | null>(null);
  const [quickAddTargetId, setQuickAddTargetId] = useState<string | null>(null);
  const [dismissedDuplicateKey, setDismissedDuplicateKey] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
      searchAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (formState.error === "duplicate-found" && formState.submissionKey) {
      window.requestAnimationFrame(() => {
        duplicatePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
  }, [formState.error, formState.submissionKey]);

  function scheduleCatalogSearch(
    nextQuery: string,
    allCategories: boolean,
    targetCategory: ComponentCategory,
    immediate = false,
  ) {
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    searchAbortRef.current?.abort();

    const trimmed = nextQuery.trim();
    if (!immediate && trimmed.length < 2) {
      setCatalogLoading(false);
      setCatalogError(null);
      setCatalogResults({ inventory: [], catalog: [] });
      setCatalogOpen(false);
      return;
    }

    setCatalogOpen(true);
    setCatalogLoading(true);
    setCatalogError(null);

    const execute = async () => {
      const controller = new AbortController();
      searchAbortRef.current = controller;
      const params = new URLSearchParams();
      if (trimmed) params.set("q", trimmed);
      if (!allCategories) params.set("category", targetCategory);

      try {
        const response = await fetch(`/api/catalog/search?${params.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          setCatalogError("Não foi possível consultar o catálogo agora.");
          setCatalogLoading(false);
          return;
        }
        const data = (await response.json()) as CatalogSearchResponse;
        setCatalogResults({
          inventory: Array.isArray(data.inventory) ? data.inventory : [],
          catalog: Array.isArray(data.catalog) ? data.catalog : [],
        });
        setCatalogLoading(false);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setCatalogError("Erro de conexão ao consultar o catálogo.");
        setCatalogLoading(false);
      }
    };

    if (immediate) {
      void execute();
    } else {
      searchTimerRef.current = window.setTimeout(() => void execute(), 220);
    }
  }

  function applyTemplate(
    item: Pick<CatalogMatch, "category" | "manufacturer" | "model" | "specs"> & { label: string },
  ) {
    const nextState = buildSpecFormState(
      item.category,
      item.manufacturer,
      item.specs,
      socketChoicesByManufacturer,
    );
    setCategory(item.category);
    setManufacturer(item.manufacturer);
    setModel(categoriesWithoutModelInput.has(item.category) ? "" : item.model);
    setSocketPlatform(nextState.socketPlatform);
    setSpecValues(nextState.specValues);
    setInvalidFields(new Set());
    setAppliedTemplateLabel(item.label);
    setCatalogOpen(false);
  }

  function clearFormToCategory(nextCategory: ComponentCategory) {
    setCategory(nextCategory);
    setSpecValues(
      nextCategory === "CPU"
        ? { integratedGraphics: "false" }
        : nextCategory === "PSU"
          ? { activePfc: "false" }
          : {},
    );
    setManufacturer("");
    setSocketPlatform("");
    setModel("");
    setQuantity("");
    setLotCode("");
    setLotNoInformation(false);
    setLotNotes("");
    setShowLotDetails(false);
    setShowOptionalSpecs(false);
    setInvalidFields(new Set());
    setAppliedTemplateLabel(null);
  }

  function getOptionLabel(fieldKey: string, option: string) {
    return specOptionLabels[category]?.[fieldKey]?.[option] ?? option;
  }

  function updateSpecValue(key: string, value: string) {
    setSpecValues((current) => ({ ...current, [key]: value }));
    setInvalidFields((current) => {
      const next = new Set(current);
      next.delete(`spec_${key}`);
      return next;
    });
  }

  function updateManufacturer(value: string) {
    setManufacturer(value);
    setInvalidFields((current) => {
      const next = new Set(current);
      next.delete("manufacturer");
      return next;
    });
    if (category === "CPU") {
      setSpecValues((current) => ({ ...current, socket: "", generation: "" }));
    }
  }

  function isSpecFieldRequired(field: (typeof specFields)[ComponentCategory][number]) {
    if (category !== "CPU_COOLER") return Boolean(field.required);
    if (field.key === "socketBase") return true;
    if (field.key === "socketAdapter") return specValues.socketBase !== "Genérico";
    if (field.key === "adapterSockets") {
      return specValues.socketBase !== "Genérico" && specValues.socketAdapter === "true";
    }
    return Boolean(field.required);
  }

  function missingRequiredFields() {
    const requiredNames = [
      "manufacturer",
      ...(category === "PSU" || category === "CASE" || category === "CPU_COOLER" ? [] : ["model"]),
      "quantity",
      ...(category === "RAM" && !lotNoInformation ? ["lotCode"] : []),
      ...specFields[category]
        .filter((field) => isSpecFieldRequired(field))
        .map((field) => `spec_${field.key}`),
    ];
    const missing = requiredNames.filter((name) => {
      if (name === "manufacturer") return !manufacturer.trim();
      if (name === "model") {
        return (
          category !== "MOTHERBOARD" &&
          category !== "RAM" &&
          category !== "STORAGE" &&
          category !== "PSU" &&
          category !== "CASE" &&
          category !== "CPU_COOLER" &&
          !model.trim()
        );
      }
      if (name === "quantity") {
        return quantity.trim() === "" || !Number.isInteger(Number(quantity)) || Number(quantity) < 0;
      }
      if (name === "lotCode") return !lotCode.trim();
      const field = specFields[category].find((item) => `spec_${item.key}` === name);
      const value = specValues[field?.key ?? ""]?.trim() ?? "";
      if (field?.type === "boolean") return value !== "true" && value !== "false";
      if (field?.type === "text-list") {
        return value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean).length === 0;
      }
      if (field?.type === "number") {
        const numeric = Number(value);
        const integerField = field.key === "maxMemoryGb" || field.key === "cores" || field.key === "threads";
        return (
          !value ||
          !Number.isFinite(numeric) ||
          numeric < (field.min ?? 0) ||
          (integerField && !Number.isInteger(numeric))
        );
      }
      if (field?.type === "number-list") {
        return value
          .split(",")
          .map((item) => Number(item.trim()))
          .filter((item) => Number.isFinite(item) && item > 0).length === 0;
      }
      return !value;
    });

    if (category === "CPU") {
      const cores = Number(specValues.cores);
      const threads = Number(specValues.threads);
      if (
        specValues.cores?.trim() &&
        specValues.threads?.trim() &&
        Number.isFinite(cores) &&
        Number.isFinite(threads) &&
        threads < cores &&
        !missing.includes("spec_threads")
      ) {
        missing.push("spec_threads");
      }
      const baseClock = Number(specValues.baseClockMhz);
      const boostClock = Number(specValues.boostClockMhz);
      if (
        specValues.baseClockMhz?.trim() &&
        specValues.boostClockMhz?.trim() &&
        Number.isFinite(baseClock) &&
        Number.isFinite(boostClock) &&
        boostClock < baseClock
      ) {
        missing.push("spec_boostClockMhz");
      }
    }

    return missing;
  }

  function storageInterfaceMax(option: string) {
    return option.startsWith("M.2") ? 7 : option.startsWith("PCIe") ? 7 : 12;
  }

  function showRequiredError(name: string) {
    if (!invalidFields.has(name)) return null;
    if (
      name === "spec_threads" &&
      category === "CPU" &&
      specValues.cores?.trim() &&
      specValues.threads?.trim() &&
      Number(specValues.threads) < Number(specValues.cores)
    ) {
      return (
        <span className="text-xs font-semibold text-[var(--red-800)]">
          Não pode ser menor que os núcleos
        </span>
      );
    }
    if (
      name === "spec_boostClockMhz" &&
      category === "CPU" &&
      specValues.baseClockMhz?.trim() &&
      specValues.boostClockMhz?.trim() &&
      Number(specValues.boostClockMhz) < Number(specValues.baseClockMhz)
    ) {
      return (
        <span className="text-xs font-semibold text-[var(--red-800)]">
          Deve ser maior ou igual ao clock base
        </span>
      );
    }
    return <span className="text-xs font-semibold text-[var(--red-800)]">Item obrigatório</span>;
  }

  const previewSpecs: Record<string, unknown> = {};
  for (const field of specFields[category]) {
    const value = specValues[field.key]?.trim();
    if (!value || value === "__other__") continue;
    if (field.type === "boolean") previewSpecs[field.key] = value === "true";
    else if (field.type === "number") {
      if (Number.isFinite(Number(value))) previewSpecs[field.key] = Number(value);
    } else if (field.type === "text-list") {
      previewSpecs[field.key] = value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    } else if (field.type === "number-list") {
      previewSpecs[field.key] = value.split(",").map(Number).filter(Number.isFinite);
    } else previewSpecs[field.key] = value;
  }
  const generatedDescription = generateComponentDescription(
    category,
    manufacturer,
    model,
    previewSpecs,
  );
  const allSocketChoices = [...socketChoicesByManufacturer.Intel, ...socketChoicesByManufacturer.AMD];
  const supportsOptionalLot = optionalLotCategories.has(category);

  function renderSpecField(field: (typeof specFields)[ComponentCategory][number]) {
    const value = specValues[field.key] ?? "";
    const options = specChoices[category]?.[field.key];
    const listField = field.type === "text-list" || field.type === "number-list";
    const placeholder = field.hint;
    const invalid = invalidFields.has(`spec_${field.key}`);
    const inputClass = `leaf-input ${invalid ? "!border-[var(--red-800)] ring-1 ring-[var(--red-800)]" : ""}`;
    const selectClass = `leaf-select ${invalid ? "!border-[var(--red-800)] ring-1 ring-[var(--red-800)]" : ""}`;

    if (category === "STORAGE" && field.key === "interface") {
      return (
        <select
          aria-label={field.label}
          className={selectClass}
          name="spec_interface"
          onChange={(event) => {
            updateSpecValue("interface", event.target.value);
            if (storageInterfaceRequiresSsd(event.target.value)) updateSpecValue("type", "SSD");
          }}
          required
          value={value}
        >
          <option value="">Selecione a interface</option>
          {(specChoices.STORAGE?.interface ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    }

    if (category === "STORAGE" && field.key === "type") {
      const lockedToSsd = storageInterfaceRequiresSsd(specValues.interface ?? "");
      return (
        <>
          {lockedToSsd ? <input name="spec_type" type="hidden" value="SSD" /> : null}
          <select
            aria-label={field.label}
            className={selectClass}
            disabled={lockedToSsd}
            name={lockedToSsd ? undefined : "spec_type"}
            onChange={(event) => updateSpecValue("type", event.target.value)}
            required
            value={lockedToSsd ? "SSD" : value}
          >
            <option value="">Selecione o tipo</option>
            {(specChoices.STORAGE?.type ?? []).map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </>
      );
    }

    if (category === "STORAGE" && field.key === "capacityGb") {
      return (
        <select
          aria-label={field.label}
          className={selectClass}
          name="spec_capacityGb"
          onChange={(event) => updateSpecValue("capacityGb", event.target.value)}
          required
          value={value}
        >
          <option value="">Selecione a capacidade</option>
          {(specChoices.STORAGE?.capacityGb ?? []).map((option) => (
            <option key={option} value={option}>
              {option} GB
            </option>
          ))}
        </select>
      );
    }

    if (
      (category === "CPU" && field.key === "integratedGraphics") ||
      (category === "PSU" && field.key === "activePfc")
    ) {
      const checked = value === "true";
      return (
        <>
          <input
            name={`spec_${field.key}`}
            type="hidden"
            value={checked ? "true" : value === "false" ? "false" : ""}
          />
          <label
            className={`flex min-h-[42px] cursor-pointer items-center gap-3 rounded-lg border px-3 text-sm font-normal text-[var(--field-color)] ${
              invalid ? "border-[var(--red-800)] ring-1 ring-[var(--red-800)]" : "border-[var(--field-border)] bg-[var(--field-bg)]"
            }`}
          >
            <input
              checked={checked}
              className="size-4 accent-[var(--green-700)]"
              onChange={(event) => updateSpecValue(field.key, event.target.checked ? "true" : "false")}
              type="checkbox"
            />
            <span>{category === "CPU" ? "Possui gráficos integrados" : "Possui PFC ativo"}</span>
          </label>
        </>
      );
    }

    if (category === "RAM" && field.key === "ecc") {
      const checked = value === "true";
      return (
        <>
          <input name="spec_ecc" type="hidden" value={checked ? "true" : "false"} />
          <label className="flex min-h-[42px] cursor-pointer items-center gap-3 rounded-lg border border-[var(--field-border)] bg-[var(--field-bg)] px-3 text-sm font-normal text-[var(--field-color)]">
            <input
              checked={checked}
              className="size-4 accent-[var(--green-700)]"
              onChange={(event) => updateSpecValue(field.key, event.target.checked ? "true" : "false")}
              type="checkbox"
            />
            <span>Possui ECC</span>
          </label>
        </>
      );
    }

    if (field.type === "boolean") {
      return (
        <select
          aria-label={field.label}
          className={selectClass}
          name={`spec_${field.key}`}
          onChange={(event) => updateSpecValue(field.key, event.target.value)}
          value={value}
        >
          <option value="">Não informado</option>
          <option value="true">Sim</option>
          <option value="false">Não</option>
        </select>
      );
    }

    if (category === "CPU" && field.key === "socket") {
      const socketOptions =
        manufacturer === "Intel"
          ? socketChoicesByManufacturer.Intel
          : manufacturer === "AMD"
            ? socketChoicesByManufacturer.AMD
            : [];
      return (
        <select
          aria-label={field.label}
          className={selectClass}
          disabled={!socketOptions.length}
          name={`spec_${field.key}`}
          onChange={(event) => {
            updateSpecValue(field.key, event.target.value);
            updateSpecValue("generation", getProcessorGeneration(manufacturer, event.target.value) ?? "");
          }}
          required={field.required}
          value={value}
        >
          <option value="">
            {socketOptions.length ? "Selecione o socket" : "Selecione Intel ou AMD primeiro"}
          </option>
          {socketOptions.map((socket) => (
            <option key={socket} value={socket}>
              {socket}
            </option>
          ))}
        </select>
      );
    }

    if (category === "MOTHERBOARD" && field.key === "socket") {
      const sockets = socketPlatform ? socketChoicesByManufacturer[socketPlatform] : [];
      return (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select
            aria-label="Plataforma do socket"
            className={selectClass}
            onChange={(event) => {
              const nextPlatform = event.target.value as "Intel" | "AMD" | "";
              setSocketPlatform(nextPlatform);
              updateSpecValue("socket", "");
            }}
            value={socketPlatform}
          >
            <option value="">Selecione Intel ou AMD</option>
            <option value="Intel">Intel (LGA)</option>
            <option value="AMD">AMD (AM)</option>
          </select>
          <select
            aria-label="Socket da placa-mãe"
            className={selectClass}
            disabled={!sockets.length}
            name="spec_socket"
            onChange={(event) => updateSpecValue("socket", event.target.value)}
            required={field.required}
            value={value}
          >
            <option value="">
              {sockets.length ? "Selecione o socket" : "Selecione Intel ou AMD primeiro"}
            </option>
            {sockets.map((socket) => (
              <option key={socket} value={socket}>
                {socket}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (category === "MOTHERBOARD" && field.key === "storageInterfaces") {
      const selected = value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      const interfaces = specChoices.MOTHERBOARD?.storageInterfaces ?? [];
      return (
        <>
          <input name="spec_storageInterfaces" type="hidden" value={selected.join(", ")} />
          <div
            aria-label={field.label}
            className={`grid gap-2 rounded-lg border p-3 ${
              invalid ? "border-[var(--red-800)] ring-1 ring-[var(--red-800)]" : "border-[var(--field-border)] bg-[var(--field-bg)]"
            }`}
            role="group"
          >
            {interfaces.map((option) => {
              const checked = selected.includes(option);
              const countKey = `storageInterfaceCount:${option}`;
              return (
                <div
                  key={option}
                  className="flex min-h-9 items-center gap-3 text-sm font-normal text-[var(--ink-soft)]"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      checked={checked}
                      className="size-4 shrink-0 accent-[var(--green-700)]"
                      onChange={(event) => {
                        const next = event.target.checked
                          ? [...selected, option]
                          : selected.filter((item) => item !== option);
                        updateSpecValue(field.key, next.join(", "));
                        if (!event.target.checked) updateSpecValue(countKey, "");
                        else if (!specValues[countKey]) updateSpecValue(countKey, "1");
                      }}
                      type="checkbox"
                    />
                    <span>{option}</span>
                  </label>
                  {checked ? (
                    <>
                      <span className="text-xs text-[var(--muted)]">Quantidade</span>
                      <select
                        aria-label={`Quantidade de ${option}`}
                        className="leaf-select h-9 w-20"
                        name={`spec_storageInterfaceCount_${interfaces.indexOf(option)}`}
                        onChange={(event) => updateSpecValue(countKey, event.target.value)}
                        required
                        value={specValues[countKey] ?? "1"}
                      >
                        {Array.from({ length: storageInterfaceMax(option) }, (_, index) =>
                          String(index + 1),
                        ).map((count) => (
                          <option key={count} value={count}>
                            {count}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      );
    }

    if (category === "CPU_COOLER" && field.key === "socketBase") {
      return (
        <select
          aria-label={field.label}
          className={selectClass}
          name="spec_socketBase"
          onChange={(event) => {
            const nextBase = event.target.value;
            updateSpecValue("socketBase", nextBase);
            if (nextBase === "Genérico") {
              updateSpecValue("socketAdapter", "");
              updateSpecValue("adapterSockets", "");
            } else if (specValues.socketBase === "Genérico") {
              updateSpecValue("socketAdapter", "");
            }
            if (nextBase && nextBase !== "Genérico") {
              const adapterSockets =
                specValues.adapterSockets
                  ?.split(",")
                  .map((socket) => socket.trim())
                  .filter((socket) => socket && socket !== nextBase) ?? [];
              updateSpecValue("adapterSockets", adapterSockets.join(", "));
            }
          }}
          required
          value={value}
        >
          <option value="">Selecione o socket base</option>
          <option value="Genérico">Genérico</option>
          {allSocketChoices.map((socket) => (
            <option key={socket} value={socket}>
              {socket}
            </option>
          ))}
        </select>
      );
    }

    if (category === "CPU_COOLER" && field.key === "socketAdapter") {
      const generic = specValues.socketBase === "Genérico";
      return (
        <select
          aria-label={field.label}
          className={selectClass}
          disabled={generic}
          name={generic ? undefined : "spec_socketAdapter"}
          onChange={(event) => {
            updateSpecValue("socketAdapter", event.target.value);
            if (event.target.value !== "true") updateSpecValue("adapterSockets", "");
          }}
          required={!generic}
          value={generic ? "" : value}
        >
          <option value="">
            {generic ? "Não se aplica a cooler genérico" : "Selecione sim ou não"}
          </option>
          <option value="true">Sim</option>
          <option value="false">Não</option>
        </select>
      );
    }

    if (category === "CPU_COOLER" && field.key === "adapterSockets") {
      const selected = value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      const base = specValues.socketBase;
      return (
        <>
          <input name="spec_adapterSockets" type="hidden" value={selected.join(", ")} />
          <div
            aria-label={field.label}
            className={`grid grid-cols-2 gap-2 rounded-lg border p-3 sm:grid-cols-3 ${
              invalid ? "border-[var(--red-800)] ring-1 ring-[var(--red-800)]" : "border-[var(--field-border)] bg-[var(--field-bg)]"
            }`}
            role="group"
          >
            {allSocketChoices
              .filter((socket) => socket !== base)
              .map((socket) => (
                <label
                  key={socket}
                  className="flex cursor-pointer items-center gap-2 text-sm font-normal text-[var(--ink-soft)]"
                >
                  <input
                    checked={selected.includes(socket)}
                    className="size-4 shrink-0 accent-[var(--green-700)]"
                    onChange={(event) => {
                      const next = event.target.checked
                        ? [...selected, socket]
                        : selected.filter((item) => item !== socket);
                      updateSpecValue("adapterSockets", next.join(", "));
                    }}
                    type="checkbox"
                  />
                  <span>{socket}</span>
                </label>
              ))}
          </div>
        </>
      );
    }

    if (category === "CPU_COOLER" && field.key === "coolerType") {
      return (
        <select
          aria-label={field.label}
          className={selectClass}
          name="spec_coolerType"
          onChange={(event) => updateSpecValue(field.key, event.target.value)}
          required
          value={value}
        >
          <option value="">Selecione o tipo</option>
          {(options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    }

    if (category === "MOTHERBOARD" && field.key === "supportedMemoryFrequenciesMhz") {
      const selectedValue =
        value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)[0] ?? "";
      return (
        <>
          <input name={`spec_${field.key}`} type="hidden" value={selectedValue} />
          <select
            aria-label={field.label}
            className={selectClass}
            onChange={(event) => updateSpecValue(field.key, event.target.value)}
            required={field.required}
            value={selectedValue}
          >
            <option value="">Selecione uma frequência</option>
            {(options ?? []).map((option) => (
              <option key={option} value={option}>
                {option} {field.unit}
              </option>
            ))}
          </select>
        </>
      );
    }

    if (options?.length && listField) {
      const selected = value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      return (
        <>
          <input name={`spec_${field.key}`} type="hidden" value={selected.join(", ")} />
          <div
            aria-label={field.label}
            className={`grid grid-cols-2 gap-2 rounded-lg border p-3 sm:grid-cols-3 ${
              invalid ? "border-[var(--red-800)] ring-1 ring-[var(--red-800)]" : "border-[var(--field-border)] bg-[var(--field-bg)]"
            }`}
            role="group"
          >
            {options.map((option) => (
              <label
                key={option}
                className="flex cursor-pointer items-center gap-2 text-sm font-normal text-[var(--ink-soft)]"
              >
                <input
                  checked={selected.includes(option)}
                  className="size-4 shrink-0 accent-[var(--green-700)]"
                  onChange={(event) => {
                    const next = event.target.checked
                      ? [...selected, option]
                      : selected.filter((item) => item !== option);
                    updateSpecValue(field.key, next.join(", "));
                  }}
                  type="checkbox"
                />
                <span>{getOptionLabel(field.key, option)}</span>
              </label>
            ))}
          </div>
        </>
      );
    }

    if (
      options?.length &&
      (category === "MOTHERBOARD" || category === "RAM" || category === "GPU" || category === "PSU")
    ) {
      return (
        <select
          aria-label={field.label}
          className={selectClass}
          name={`spec_${field.key}`}
          onChange={(event) => updateSpecValue(field.key, event.target.value)}
          required={field.required}
          value={value}
        >
          <option value="">Selecione uma opção</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {getOptionLabel(field.key, option)}
              {field.unit ? ` ${field.unit}` : ""}
            </option>
          ))}
        </select>
      );
    }

    const datalistId = `options-${category}-${field.key}`;
    const isIntegerNumber =
      field.key === "maxMemoryGb" ||
      field.key === "maxMemoryCapacityGb" ||
      field.key === "cores" ||
      field.key === "threads";
    return (
      <>
        <input
          aria-label={field.label}
          className={inputClass}
          inputMode={field.type === "number" || field.type === "number-list" ? "decimal" : "text"}
          list={options?.length ? datalistId : undefined}
          min={field.type === "number" ? String(field.min ?? 0) : undefined}
          name={`spec_${field.key}`}
          onChange={(event) => updateSpecValue(field.key, event.target.value)}
          onWheel={field.type === "number" ? (event) => event.currentTarget.blur() : undefined}
          placeholder={placeholder ?? (listField ? "Separe os valores por vírgula" : undefined)}
          readOnly={category === "CPU" && field.key === "generation"}
          required={field.required}
          step={field.type === "number" ? (isIntegerNumber ? "1" : "any") : undefined}
          type={field.type === "number" ? "number" : "text"}
          value={value}
        />
        {options?.length ? (
          <datalist id={datalistId}>
            {options.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        ) : null}
      </>
    );
  }

  const activeDuplicates =
    formState.error === "duplicate-found" &&
    formState.duplicates?.length &&
    formState.submissionKey !== dismissedDuplicateKey
      ? formState.duplicates
      : null;
  const hasExactDuplicate = Boolean(activeDuplicates?.some((item) => item.exactMatch));

  return (
    <div className="space-y-5">
      <section className="panel panel-padded">
        <div className="panel-heading">
          <div>
            <p className="panel-kicker">AUTOPREENCHIMENTO</p>
            <h2>Buscar peça pronta no catálogo</h2>
            <p className="panel-subtitle">
              Pesquise por modelo, socket ou especificação para preencher a ficha em 1 clique — ou
              somar quantidade direto em uma peça já cadastrada.
            </p>
          </div>
          {catalogCount > 0 ? (
            <span className="status-pill status-success tabular-nums">
              <span className="status-pill-dot" />
              {catalogCount} modelos prontos
            </span>
          ) : null}
        </div>

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <input
              aria-label="Pesquisar no catálogo de referência e no estoque"
              autoComplete="off"
              className="leaf-input pr-9"
              onChange={(event) => {
                const next = event.target.value;
                setCatalogQuery(next);
                setQuickAddTargetId(null);
                scheduleCatalogSearch(next, searchAllCategories, category);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  scheduleCatalogSearch(catalogQuery, searchAllCategories, category, true);
                } else if (event.key === "Escape") {
                  setCatalogOpen(false);
                }
              }}
              placeholder="Ex.: Ryzen 5 5600, i5 12400F, DDR3 8GB, B550M, H61, RTX 4060, NV2 1TB…"
              type="search"
              value={catalogQuery}
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]">
              <Icon name="search" size={16} />
            </span>
          </div>
          <button
            className="button button-secondary h-[40px] shrink-0 px-4 text-xs"
            onClick={() => {
              const nextScope = false;
              setSearchAllCategories(nextScope);
              scheduleCatalogSearch(catalogQuery, nextScope, category, true);
            }}
            type="button"
          >
            Ver sugestões de {categoryShortLabels[category]}
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          <button
            className={`leaf-chip !py-1 !text-[11px] ${searchAllCategories ? "is-active" : ""}`}
            onClick={() => {
              setSearchAllCategories(true);
              if (catalogQuery.trim().length >= 2 || catalogOpen) {
                scheduleCatalogSearch(catalogQuery, true, category, true);
              }
            }}
            type="button"
          >
            Todas as categorias
          </button>
          <button
            className={`leaf-chip !py-1 !text-[11px] ${!searchAllCategories ? "is-active" : ""}`}
            onClick={() => {
              setSearchAllCategories(false);
              if (catalogQuery.trim().length >= 2 || catalogOpen) {
                scheduleCatalogSearch(catalogQuery, false, category, true);
              }
            }}
            type="button"
          >
            Apenas {categoryShortLabels[category]}
          </button>
          {catalogOpen ? (
            <button
              className="ml-auto text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--ink-strong)]"
              onClick={() => {
                setCatalogOpen(false);
                setQuickAddTargetId(null);
              }}
              type="button"
            >
              Fechar resultados
            </button>
          ) : null}
        </div>

        {catalogOpen ? (
          <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-3">
            {catalogLoading ? (
              <p className="py-3 text-center text-xs text-[var(--muted)]">Buscando no catálogo…</p>
            ) : catalogError ? (
              <p className="py-2 text-xs text-[var(--red-800)]">{catalogError}</p>
            ) : catalogResults.inventory.length === 0 && catalogResults.catalog.length === 0 ? (
              <p className="py-3 text-center text-xs text-[var(--muted)]">
                Nenhum modelo encontrado para &ldquo;{catalogQuery.trim()}&rdquo;. Você pode
                preencher os campos manualmente abaixo.
              </p>
            ) : (
              <div className="space-y-3">
                {catalogResults.inventory.length > 0 ? (
                  <div>
                    <p className="mb-1.5 text-[10px] font-bold tracking-wider text-[var(--amber-800)] uppercase">
                      Já cadastrado no seu estoque ({catalogResults.inventory.length})
                    </p>
                    <div className="grid gap-2">
                      {catalogResults.inventory.map((item: InventoryMatch) => {
                        const isQuickAddOpen = quickAddTargetId === item.id;
                        return (
                          <div
                            key={item.id}
                            className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3"
                          >
                            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="status-pill status-warning !px-2 !py-0.5 !text-[10px]">
                                    {categoryShortLabels[item.category]}
                                  </span>
                                  <span className="truncate text-xs font-bold text-[var(--ink-strong)]">
                                    {item.title}
                                  </span>
                                </div>
                                <p className="mt-1 text-[11px] text-[var(--muted)] tabular-nums">
                                  {item.available} disponível(is) · {item.reserved} reservada(s) no
                                  seu estoque
                                </p>
                              </div>
                              <div className="flex shrink-0 flex-wrap items-center gap-2">
                                <button
                                  className="button button-primary min-h-8 px-3 text-xs"
                                  onClick={() =>
                                    setQuickAddTargetId(isQuickAddOpen ? null : item.id)
                                  }
                                  type="button"
                                >
                                  <Icon name="plus" size={13} />
                                  {isQuickAddOpen ? "Ocultar soma" : "Adicionar quantidade"}
                                </button>
                                <Link
                                  className="button button-secondary min-h-8 px-3 text-xs"
                                  href={`/estoque/${item.id}`}
                                >
                                  Adicionar lote →
                                </Link>
                                <button
                                  className="px-1.5 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink-strong)] hover:underline"
                                  onClick={() =>
                                    applyTemplate({
                                      category: item.category,
                                      manufacturer: item.manufacturer,
                                      model: item.model,
                                      specs: item.specs,
                                      label: item.title,
                                    })
                                  }
                                  type="button"
                                >
                                  Usar como base
                                </button>
                              </div>
                            </div>

                            {isQuickAddOpen ? (
                              <InlineQuickAddForm
                                key={`search-quick-add-${item.id}`}
                                action={quickAddAction}
                                available={item.available}
                                category={item.category}
                                componentId={item.id}
                                initialQuantity={1}
                                onCancel={() => setQuickAddTargetId(null)}
                              />
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {catalogResults.catalog.length > 0 ? (
                  <div>
                    <p className="mb-1.5 text-[10px] font-bold tracking-wider text-[var(--muted)] uppercase">
                      Catálogo de referência ({catalogResults.catalog.length} resultado
                      {catalogResults.catalog.length === 1 ? "" : "s"})
                    </p>
                    <div className="grid max-h-[340px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                      {catalogResults.catalog.map((item) => {
                        const tags = summarizeCatalogSpecs(item.category, item.specs);
                        return (
                          <button
                            key={item.id}
                            className="flex flex-col justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3 text-left transition hover:border-[var(--field-focus-border)] hover:bg-[var(--accent-hover-bg)]"
                            onClick={() =>
                              applyTemplate({
                                category: item.category,
                                manufacturer: item.manufacturer,
                                model: item.model,
                                specs: item.specs,
                                label: item.displayName,
                              })
                            }
                            type="button"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <span className="status-pill status-success !px-2 !py-0.5 !text-[10px]">
                                  {categoryShortLabels[item.category]}
                                </span>
                                <span className="text-[10.5px] font-semibold text-[var(--accent-text)]">
                                  Preencher →
                                </span>
                              </div>
                              <p className="mt-1.5 text-xs font-bold text-[var(--ink-strong)]">
                                {item.displayName}
                              </p>
                            </div>
                            {tags.length ? (
                              <div className="flex flex-wrap gap-1">
                                {tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded bg-[var(--surface-soft)] px-1.5 py-0.5 text-[10px] text-[var(--ink-soft)]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : null}

        {appliedTemplateLabel ? (
          <div
            role="status"
            className="alert-banner alert-success mt-3 flex flex-wrap items-center justify-between gap-2"
          >
            <span className="text-xs">
              Ficha preenchida com <strong>{appliedTemplateLabel}</strong>. Você pode ajustar o
              fabricante ou qualquer campo e informar a quantidade/lote abaixo.
            </span>
            <button
              className="text-xs font-bold underline hover:opacity-80"
              onClick={() => clearFormToCategory(category)}
              type="button"
            >
              Limpar
            </button>
          </div>
        ) : null}
      </section>

      {formState.error && formState.error !== "duplicate-found" ? (
        <p role="alert" className="alert-banner alert-error">
          {formState.error === "invalid-input"
            ? "Confira os campos obrigatórios e os valores informados. Os dados preenchidos foram mantidos."
            : formState.error === "invalid-specs"
              ? "Revise as especificações técnicas. Os dados preenchidos foram mantidos."
              : `Não foi possível cadastrar a peça. ${formState.detail ?? "Os dados preenchidos foram mantidos; tente novamente."}`}
        </p>
      ) : null}

      {activeDuplicates ? (
        <section
          aria-live="polite"
          className="panel panel-padded border-[var(--amber-800)] bg-[var(--amber-100)]"
          ref={duplicatePanelRef}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold tracking-wider text-[var(--amber-800)] uppercase">
                JÁ CADASTRADO NO SEU ESTOQUE
              </p>
              <h2 className="mt-1 text-base font-bold text-[var(--ink-strong)]">
                Deseja somar a quantidade na peça existente?
              </h2>
              <p className="mt-1 text-xs leading-5 text-[var(--ink-soft)]">
                {hasExactDuplicate
                  ? "Encontramos uma peça idêntica já registrada no seu estoque. Confirme abaixo para somar a quantidade nela ou abra a tela de lotes — assim evitamos cadastros duplicados."
                  : "Encontramos uma peça equivalente já registrada no seu estoque. Confirme se deseja somar a quantidade nela ou crie um novo cadastro separado."}
              </p>
            </div>
            <button
              className="text-xs font-semibold text-[var(--ink-soft)] underline hover:text-[var(--ink-strong)]"
              onClick={() => setDismissedDuplicateKey(formState.submissionKey ?? null)}
              type="button"
            >
              Voltar e editar
            </button>
          </div>

          <div className="mt-4 grid gap-3">
            {activeDuplicates.map((dup) => (
              <div
                key={dup.id}
                className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3.5"
              >
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="status-pill status-warning !px-2 !py-0.5 !text-[10px]">
                        {categoryShortLabels[dup.category]}
                      </span>
                      <span className="text-xs font-bold text-[var(--ink-strong)]">
                        {dup.title}
                      </span>
                      <span className="rounded bg-[var(--surface-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--muted)]">
                        {dup.exactMatch ? "Mesma peça" : "Modelo equivalente"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--muted)] tabular-nums">
                      {dup.available} disponível(is) · {dup.reserved} reservada(s) no seu estoque
                    </p>
                  </div>
                  <Link
                    className="button button-secondary min-h-8 shrink-0 px-3 text-xs"
                    href={`/estoque/${dup.id}`}
                  >
                    Adicionar lote →
                  </Link>
                </div>

                <InlineQuickAddForm
                  key={`dup-quick-add-${dup.id}-${formState.submissionKey ?? 0}`}
                  action={quickAddAction}
                  available={dup.available}
                  category={dup.category}
                  componentId={dup.id}
                  initialLotCode={formState.requestedLotCode ?? ""}
                  initialLotNoInformation={Boolean(formState.requestedLotNoInformation)}
                  initialNotes={formState.requestedNotes ?? ""}
                  initialQuantity={Math.max(1, formState.requestedQuantity ?? 1)}
                  wasZeroRequested={(formState.requestedQuantity ?? 0) === 0}
                />
              </div>
            ))}
          </div>

          {!hasExactDuplicate ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line-soft)] pt-3">
              <p className="text-xs text-[var(--ink-soft)]">
                Se for uma variante diferente (por exemplo, outro submodelo ou revisão), você pode
                cadastrar separadamente.
              </p>
              <button
                className="button button-secondary min-h-9 px-3.5 text-xs"
                disabled={isPending}
                onClick={() => {
                  if (!duplicateResolutionRef.current || !formRef.current) return;
                  duplicateResolutionRef.current.value = "confirm-create";
                  formRef.current.requestSubmit();
                  window.requestAnimationFrame(() => {
                    if (duplicateResolutionRef.current) {
                      duplicateResolutionRef.current.value = "";
                    }
                  });
                }}
                type="button"
              >
                Cadastrar como novo item separado
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      <form
        action={formAction}
        className="space-y-5"
        noValidate
        onSubmit={(event) => {
          const missing = missingRequiredFields();
          if (!missing.length) {
            setInvalidFields(new Set());
            return;
          }
          if (duplicateResolutionRef.current) duplicateResolutionRef.current.value = "";
          event.preventDefault();
          setInvalidFields(new Set(missing));
          const hasOptionalInvalid = specFields[category].some(
            (field) => !isSpecFieldRequired(field) && missing.includes(`spec_${field.key}`),
          );
          if (hasOptionalInvalid) setShowOptionalSpecs(true);
          window.requestAnimationFrame(() => {
            const firstInvalid = [
              ...(formRef.current?.querySelectorAll<HTMLElement>("[data-required-field]") ?? []),
            ].find((element) => element.dataset.requiredField === missing[0]);
            firstInvalid?.scrollIntoView({ behavior: "smooth", block: "center" });
            firstInvalid
              ?.querySelector<HTMLElement>("input:not([type='hidden']), select, textarea, button")
              ?.focus({ preventScroll: true });
          });
        }}
        ref={formRef}
      >
        <input defaultValue="" name="duplicateResolution" ref={duplicateResolutionRef} type="hidden" />

      <div className="max-w-md">
        <label className="leaf-label" htmlFor="component-category">
          Categoria
          <select
            className="leaf-select"
            id="component-category"
            name="category"
            onChange={(event) => {
              const nextCategory = event.target.value as ComponentCategory;
              clearFormToCategory(nextCategory);
              if (!searchAllCategories && catalogOpen) {
                scheduleCatalogSearch(catalogQuery, false, nextCategory, true);
              }
            }}
            value={category}
          >
            {componentCategories.map((item) => (
              <option key={item} value={item}>
                {categoryLabels[item]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="panel panel-padded space-y-7">
        <section>
          <p className="panel-kicker">CADASTRO</p>
          <h2 className="text-base font-bold text-[var(--ink-strong)]">Identificação</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div
              className={`grid gap-1.5 rounded-lg ${invalidFields.has("manufacturer") ? "border border-[var(--red-800)] p-3" : ""}`}
              data-required-field="manufacturer"
            >
              <label className="leaf-label" htmlFor="component-manufacturer">
                Fabricante
              </label>
              {manufacturerChoices[category] ? (
                <select
                  className={`leaf-select ${invalidFields.has("manufacturer") ? "!border-[var(--red-800)]" : ""}`}
                  id="component-manufacturer"
                  name="manufacturer"
                  onChange={(event) => updateManufacturer(event.target.value)}
                  required
                  value={manufacturer}
                >
                  <option value="">Selecione o fabricante</option>
                  {manufacturerChoices[category]?.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  autoComplete="off"
                  className={`leaf-input ${invalidFields.has("manufacturer") ? "!border-[var(--red-800)]" : ""}`}
                  id="component-manufacturer"
                  maxLength={100}
                  name="manufacturer"
                  onChange={(event) => updateManufacturer(event.target.value)}
                  placeholder="Fabricante"
                  required
                  value={manufacturer}
                />
              )}
              {showRequiredError("manufacturer")}
            </div>

            {category !== "RAM" &&
            category !== "STORAGE" &&
            category !== "PSU" &&
            category !== "CPU_COOLER" ? (
              <div
                className={`grid gap-1.5 rounded-lg ${invalidFields.has("model") ? "border border-[var(--red-800)] p-3" : ""}`}
                data-required-field="model"
              >
                <label className="leaf-label" htmlFor="component-model">
                  Modelo
                </label>
                <input
                  aria-invalid={invalidFields.has("model")}
                  autoComplete="off"
                  className={`leaf-input ${invalidFields.has("model") ? "!border-[var(--red-800)]" : ""}`}
                  id="component-model"
                  maxLength={140}
                  name="model"
                  onChange={(event) => {
                    setModel(event.target.value);
                    setInvalidFields((current) => {
                      const next = new Set(current);
                      next.delete("model");
                      return next;
                    });
                  }}
                  placeholder={
                    category === "CPU"
                      ? manufacturer === "AMD"
                        ? "Ex.: Ryzen 5 5600"
                        : "Ex.: i3-9100F"
                      : category === "GPU"
                        ? "Ex.: GeForce RTX 4060"
                        : "Ex.: modelo do componente"
                  }
                  required={category !== "MOTHERBOARD" && category !== "CASE"}
                  value={model}
                />
                {category === "CPU" && manufacturer === "Intel" ? (
                  <a
                    className="w-fit text-xs font-semibold text-[var(--green-700)] hover:underline"
                    href="https://www.intel.com/content/www/us/en/ark.html"
                    rel="noreferrer"
                    target="_blank"
                  >
                    Consultar processadores no Intel ARK ↗
                  </a>
                ) : null}
                {category === "CPU" && manufacturer === "AMD" ? (
                  <a
                    className="w-fit text-xs font-semibold text-[var(--green-700)] hover:underline"
                    href="https://www.amd.com/en/products/specifications/processors.html"
                    rel="noreferrer"
                    target="_blank"
                  >
                    Consultar lista oficial de processadores AMD ↗
                  </a>
                ) : null}
                {category !== "MOTHERBOARD" && category !== "CASE"
                  ? showRequiredError("model")
                  : null}
              </div>
            ) : null}
          </div>
        </section>

        <section className="border-t border-[var(--line-soft)] pt-6">
          <p className="panel-kicker">COMPATIBILIDADE</p>
          <h2 className="text-base font-bold text-[var(--ink-strong)]">Especificações técnicas</h2>
          <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
            {category === "CPU"
              ? "Preencha os campos principais de compatibilidade. A geração é preenchida automaticamente pelo socket."
              : "Preencha os campos principais de compatibilidade usando as opções padronizadas."}
          </p>
          {(() => {
            const visibleFields = specFields[category].filter((field) => {
              if (category !== "CPU_COOLER") return true;
              if (field.key === "socketAdapter") return specValues.socketBase !== "Genérico";
              if (field.key === "adapterSockets") {
                return specValues.socketBase !== "Genérico" && specValues.socketAdapter === "true";
              }
              return true;
            });
            const requiredSpecFields = visibleFields.filter((field) => isSpecFieldRequired(field));
            const optionalSpecFields = visibleFields.filter((field) => !isSpecFieldRequired(field));
            const filledOptionalCount = optionalSpecFields.filter((field) => {
              const raw = specValues[field.key]?.trim();
              return Boolean(raw && (field.type !== "boolean" || raw === "true"));
            }).length;

            const renderFieldCard = (field: (typeof specFields)[ComponentCategory][number]) => {
              const fullWidth =
                field.type === "text-list" ||
                (category === "MOTHERBOARD" && field.key === "socket");
              const hasError = invalidFields.has(`spec_${field.key}`);
              return (
                <div
                  key={field.key}
                  className={`grid gap-1.5 text-xs font-semibold text-[var(--field-label-color)] ${
                    fullWidth ? "sm:col-span-2" : ""
                  } ${hasError ? "rounded-lg border border-[var(--red-800)] p-3" : ""}`}
                  data-required-field={`spec_${field.key}`}
                >
                  <p className="flex items-center justify-between gap-2">
                    <span>
                      {field.label}
                      {field.unit ? ` (${field.unit})` : ""}
                    </span>
                    {showRequiredError(`spec_${field.key}`)}
                  </p>
                  {renderSpecField(field)}
                  {field.hint && field.type === "boolean" ? (
                    <span className="text-xs font-normal text-[var(--muted)]">{field.hint}</span>
                  ) : null}
                </div>
              );
            };

            return (
              <>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {requiredSpecFields.map(renderFieldCard)}
                </div>

                {optionalSpecFields.length > 0 ? (
                  <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[var(--ink-strong)]">
                          Especificações opcionais ({optionalSpecFields.length})
                        </p>
                        <p className="text-[11px] text-[var(--muted)]">
                          Dados complementares para detalhamento técnico e alertas extras
                          {filledOptionalCount > 0 ? ` · ${filledOptionalCount} preenchido(s)` : ""}
                        </p>
                      </div>
                      <button
                        className="button button-secondary min-h-8 px-3 text-xs"
                        onClick={() => setShowOptionalSpecs((current) => !current)}
                        type="button"
                      >
                        {showOptionalSpecs ? "Ocultar opcionais" : "Mostrar opcionais"}
                      </button>
                    </div>
                    <div
                      className={
                        showOptionalSpecs
                          ? "mt-4 grid grid-cols-1 gap-4 border-t border-[var(--line-soft)] pt-4 sm:grid-cols-2"
                          : "hidden"
                      }
                    >
                      {optionalSpecFields.map(renderFieldCard)}
                    </div>
                  </div>
                ) : null}
              </>
            );
          })()}
        </section>

        <section className="border-t border-[var(--line-soft)] pt-6">
          <p className="panel-kicker">PRÉ-VISUALIZAÇÃO</p>
          <h2 className="text-base font-bold text-[var(--ink-strong)]">Descrição automática</h2>
          <div className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-4">
            <p className="text-[10px] font-bold tracking-wider text-[var(--muted)] uppercase">
              Descrição gerada
            </p>
            <p className="mt-1.5 text-sm font-semibold text-[var(--ink-strong)]">
              {generatedDescription === manufacturer.trim() || !generatedDescription
                ? "Preencha as especificações principais para montar a descrição."
                : generatedDescription}
            </p>
          </div>
        </section>

        <section className="border-t border-[var(--line-soft)] pt-6">
          <p className="panel-kicker">ESTOQUE INICIAL</p>
          <h2 className="text-base font-bold text-[var(--ink-strong)]">Quantidade e lote</h2>
          <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
            Informe quantas unidades existem.
            {category === "RAM"
              ? " Informe o lote ou marque Sem Informação."
              : supportsOptionalLot
                ? " O código de lote e as observações são opcionais."
                : ""}
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div
              className={`grid gap-1.5 rounded-lg ${invalidFields.has("quantity") ? "border border-[var(--red-800)] p-3" : ""}`}
              data-required-field="quantity"
            >
              <label className="leaf-label" htmlFor="component-quantity">
                Quantidade
              </label>
              <input
                className={`leaf-input ${invalidFields.has("quantity") ? "!border-[var(--red-800)]" : ""}`}
                id="component-quantity"
                max="100000"
                min="0"
                name="quantity"
                onChange={(event) => {
                  setQuantity(event.target.value);
                  setInvalidFields((current) => {
                    const next = new Set(current);
                    next.delete("quantity");
                    return next;
                  });
                }}
                onWheel={(event) => event.currentTarget.blur()}
                required
                step="1"
                type="number"
                value={quantity}
              />
              {showRequiredError("quantity")}
            </div>

            {category === "RAM" ? (
              <div
                className={`grid gap-2.5 rounded-lg ${invalidFields.has("lotCode") ? "border border-[var(--red-800)] p-3" : ""}`}
                data-required-field="lotCode"
              >
                <label className="leaf-label" htmlFor="component-lot-code">
                  Lote
                </label>
                <input
                  name="lotNoInformation"
                  type="hidden"
                  value={lotNoInformation ? "true" : "false"}
                />
                {lotNoInformation ? (
                  <input name="lotCode" type="hidden" value="Sem Informação" />
                ) : (
                  <input
                    className={`leaf-input ${invalidFields.has("lotCode") ? "!border-[var(--red-800)]" : ""}`}
                    id="component-lot-code"
                    maxLength={80}
                    name="lotCode"
                    onChange={(event) => {
                      setLotCode(event.target.value);
                      setInvalidFields((current) => {
                        const next = new Set(current);
                        next.delete("lotCode");
                        return next;
                      });
                    }}
                    required
                    value={lotCode}
                  />
                )}
                <label className="flex w-fit cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink-soft)]">
                  <input
                    checked={lotNoInformation}
                    className="size-4 accent-[var(--green-700)]"
                    onChange={(event) => {
                      setLotNoInformation(event.target.checked);
                      setInvalidFields((current) => {
                        const next = new Set(current);
                        next.delete("lotCode");
                        return next;
                      });
                    }}
                    type="checkbox"
                  />
                  Sem Informação
                </label>
                {showRequiredError("lotCode")}
              </div>
            ) : null}

            {supportsOptionalLot ? (
              <div className="sm:col-span-2">
                <label className="flex w-fit cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink-soft)]">
                  <input
                    checked={showLotDetails}
                    className="size-4 accent-[var(--green-700)]"
                    onChange={(event) => setShowLotDetails(event.target.checked)}
                    type="checkbox"
                  />
                  Informar lote ou observações (opcional)
                </label>
                {showLotDetails ? (
                  <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="leaf-label">
                      Código do lote (opcional)
                      <input
                        className="leaf-input"
                        maxLength={80}
                        name="lotCode"
                        onChange={(event) => setLotCode(event.target.value)}
                        value={lotCode}
                      />
                    </label>
                    <label className="leaf-label">
                      Observações do lote (opcional)
                      <input
                        className="leaf-input"
                        maxLength={500}
                        name="notes"
                        onChange={(event) => setLotNotes(event.target.value)}
                        value={lotNotes}
                      />
                    </label>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        <div className="flex flex-wrap gap-3 border-t border-[var(--line-soft)] pt-5">
          <button
            className="button button-primary h-[42px] px-5"
            disabled={isPending}
            type="submit"
          >
            {isPending ? "Salvando…" : "Cadastrar componente"}
          </button>
          <Link className="button button-secondary h-[42px] px-5" href="/estoque">
            Cancelar
          </Link>
        </div>
      </div>
      </form>
    </div>
  );
}
