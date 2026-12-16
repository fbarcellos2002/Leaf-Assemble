import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireActiveProfile } from "@/lib/auth/profile";
import {
  evaluateCompatibility,
  storageInterfaceSupported,
  type CompatibilityPart,
  type CompatibilityStatus,
} from "@/lib/compatibility/engine";
import {
  asRecord,
  formatComponentTitle,
  toCompatibilityPart,
  unwrapRelatedComponent,
} from "@/lib/inventory/relations";
import { componentCategorySchema, type ComponentCategory } from "@/lib/inventory/specs";
import { createClient } from "@/lib/supabase/server";

import { cancelBuild, completeBuild, saveBuildDraft } from "../actions";
import { WorkstationForm } from "../new/new-build-form";
import { BuildAssembly, type AssemblyOption, type InstalledPart } from "./build-assembly";

export const metadata: Metadata = {
  title: "Montagem",
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string; missing?: string; slot?: string }>;
};

const categories = [
  { slot: "motherboard", category: "MOTHERBOARD", label: "Placa-mãe" },
  { slot: "cpu", category: "CPU", label: "Processador" },
  { slot: "cpu_cooler", category: "CPU_COOLER", label: "Cooler do processador" },
  { slot: "psu", category: "PSU", label: "Fonte" },
  { slot: "case", category: "CASE", label: "Gabinete" },
];

const statusLabels: Record<CompatibilityStatus, string> = {
  compatible: "Compatível",
  warning: "Compatível com alerta",
  incompatible: "Incompatível",
  unknown: "Informação insuficiente",
};

const statusClasses: Record<CompatibilityStatus, string> = {
  compatible: "border border-[var(--line)] bg-[var(--green-100)] text-[var(--green-800)]",
  warning: "border border-[rgba(154,103,29,0.2)] bg-[var(--amber-100)] text-[var(--amber-800)]",
  incompatible: "border border-[var(--red-border)] bg-[var(--red-100)] text-[var(--red-800)]",
  unknown: "border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink-soft)]",
};

const errorMessages: Record<string, string> = {
  "invalid-input": "Confira a peça, o lote e o slot selecionados.",
  "selection-unavailable": "A peça ou o lote não está mais disponível. Atualize a página.",
  incompatible: "A combinação informa uma incompatibilidade. O componente não foi reservado.",
  "slot-filled": "Esse slot foi preenchido em outra atualização. Recarregue o build.",
  "reserve-failed": "Não foi possível reservar a peça. Confira o estoque disponível.",
  "release-failed": "Não foi possível liberar essa reserva.",
  "cancel-failed": "Não foi possível cancelar o build.",
  "complete-failed": "O build ainda está incompleto, incompatível ou sem confirmação.",
  "missing-prerequisite":
    "Escolha primeiro uma placa-mãe compatível e, para RAM ou cooler, um processador compatível.",
  "missing-components":
    "Não foi possível concluir. Confira as categorias obrigatórias que ainda faltam.",
  "draft-save-failed": "Não foi possível salvar o rascunho.",
  "update-failed": "Não foi possível salvar o nome e as observações do computador.",
  "name-taken": "Já existe uma montagem com esse nome. Escolha outro nome.",
  "motherboard-first": "Selecione a placa-mãe antes de adicionar outras peças.",
  "ram-limit": "A quantidade de memória excede o limite da placa-mãe ou do processador.",
  "slot-limit": "A placa-mãe não possui esse encaixe disponível.",
};

export default async function BuildDetailPage({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  await requireActiveProfile();

  const supabase = await createClient();
  const [{ data: build }, { data: buildItems, error: itemsError }, { data: inventory }, { data: directory }] =
    await Promise.all([
      supabase
        .from("builds")
        .select("id, name, status, notes, created_by, created_at, updated_at, removed_at")
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("build_components")
        .select(
          "id, component_id, lot_id, slot_key, quantity, is_active, compatibility_status, compatibility_confirmed, created_at, components(id, category, manufacturer, name, model, description, specs)",
        )
        .eq("build_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("components")
        .select(
          "id, category, manufacturer, name, model, description, specs, component_lots(id, lot_code, available_quantity)",
        )
        .order("manufacturer"),
      supabase.rpc("user_directory"),
    ]);

  if (!build || build.removed_at) notFound();
  const directoryRows = Array.isArray(directory)
    ? (directory as Array<{ id: string; name: string }>)
    : [];
  const builderName =
    directoryRows.find((person) => person.id === build.created_by)?.name ?? "Usuário";

  const allBuildItems = buildItems ?? [];
  const activeBuildItems = allBuildItems.filter((item) => item.is_active);
  const lotIds = allBuildItems.map((item) => item.lot_id);
  const { data: selectedLots } = lotIds.length
    ? await supabase.from("component_lots").select("id, lot_code").in("id", lotIds)
    : { data: [] };
  const lotById = new Map<string, string | null>(
    (selectedLots ?? []).map((lot) => [lot.id as string, (lot.lot_code as string | null) ?? null]),
  );

  const selectedParts = activeBuildItems.flatMap((item) => {
    const component = unwrapRelatedComponent(item.components);
    if (!component || !component.id) return [];
    const part = toCompatibilityPart({ ...component, id: component.id }, item.lot_id);
    return part ? [part] : [];
  });

  const compatibility = evaluateCompatibility(selectedParts);
  const cpuPart = selectedParts.find((part) => part.category === "CPU");
  const motherboardPart = selectedParts.find((part) => part.category === "MOTHERBOARD");
  const platformReady =
    Boolean(cpuPart && motherboardPart) &&
    evaluateCompatibility([cpuPart!, motherboardPart!]).status !== "incompatible";
  const boardSpecs = asRecord(motherboardPart?.specs);
  const boardStorageInterfaces = Array.isArray(boardSpecs.storageInterfaces)
    ? boardSpecs.storageInterfaces.filter((value): value is string => typeof value === "string")
    : [];
  const boardStorageCounts = asRecord(boardSpecs.storageInterfaceCounts);
  const motherboardHasM2 = boardStorageInterfaces.some((item) => {
    const lower = item.toLocaleLowerCase("pt-BR");
    return lower.includes("m.2") || lower.includes("nvme") || lower.includes("pcie");
  });
  const memorySlotCount = typeof boardSpecs.memorySlots === "number" ? boardSpecs.memorySlots : 0;
  const pcieSlotCount = typeof boardSpecs.pcieSlots === "number" ? boardSpecs.pcieSlots : 0;

  const storageSlots: Array<{
    slot: string;
    category: string;
    label: string;
    interface: string;
    selectable: boolean;
  }> = [];
  let storageSlotIndex = 1;
  if (motherboardPart) {
    for (const storageInterface of boardStorageInterfaces) {
      const quantity =
        typeof boardStorageCounts[storageInterface] === "number"
          ? (boardStorageCounts[storageInterface] as number)
          : 0;
      for (let index = 1; index <= quantity; index += 1) {
        storageSlots.push({
          slot: `storage-${storageSlotIndex}`,
          category: "STORAGE",
          label: `${storageInterface} · slot ${index}`,
          interface: storageInterface,
          selectable: true,
        });
        storageSlotIndex += 1;
      }
    }
  }

  const gpuRequired = Boolean(cpuPart && cpuPart.specs.integratedGraphics !== true);
  const gpuCount = selectedParts.filter((part) => part.category === "GPU").length;
  const caseSelected = selectedParts.some((part) => part.category === "CASE");
  const boardMaxMemory = typeof boardSpecs.maxMemoryGb === "number" ? boardSpecs.maxMemoryGb : undefined;
  const cpuMaxMemory =
    typeof cpuPart?.specs.maxMemoryCapacityGb === "number"
      ? cpuPart.specs.maxMemoryCapacityGb
      : undefined;
  const ramLimitMessage =
    boardMaxMemory !== undefined || cpuMaxMemory !== undefined
      ? boardMaxMemory === undefined || (cpuMaxMemory !== undefined && cpuMaxMemory < boardMaxMemory)
        ? `O processador suporta até ${cpuMaxMemory} GB de RAM.`
        : `A placa-mãe suporta até ${boardMaxMemory} GB de RAM.`
      : null;

  const buildSlots: Array<{
    slot: string;
    category: string;
    label: string;
    interface?: string;
    selectable: boolean;
  }> = [{ ...categories[0], selectable: true }];

  if (motherboardPart) {
    buildSlots.push({ ...categories[1], selectable: true });
    buildSlots.push(
      ...Array.from({ length: memorySlotCount }, (_, index) => ({
        slot: `ram-${index + 1}`,
        category: "RAM",
        label: `Memória ${index + 1} · ${String(boardSpecs.memoryType ?? "RAM")}`,
        selectable: platformReady,
      })),
    );
    buildSlots.push(...storageSlots);
    buildSlots.push(
      ...Array.from({ length: pcieSlotCount }, (_, index) => ({
        slot: `gpu-${index + 1}`,
        category: "GPU",
        label: `PCIe ${index + 1}${gpuRequired ? " · GPU obrigatória" : " · GPU opcional"}`,
        selectable: true,
      })),
    );
    if (platformReady) {
      buildSlots.push({
        slot: categories[2].slot,
        category: categories[2].category,
        label: categories[2].label,
        selectable: true,
      });
    }
    buildSlots.push({
      slot: categories[4].slot,
      category: categories[4].category,
      label: categories[4].label,
      selectable: true,
    });
    if (cpuPart && caseSelected && (!gpuRequired || gpuCount > 0)) {
      buildSlots.push({
        slot: categories[3].slot,
        category: categories[3].category,
        label: categories[3].label,
        selectable: true,
      });
    }
  }

  for (const item of activeBuildItems) {
    if (buildSlots.some((slot) => slot.slot === item.slot_key)) continue;
    const component = unwrapRelatedComponent(item.components);
    if (!component) continue;
    buildSlots.push({
      slot: item.slot_key,
      category: component.category,
      label: item.slot_key,
      selectable: false,
    });
  }

  const canEdit = build.status !== "COMPLETED" && build.status !== "CANCELLED";
  const requiredCategoryLabels: Array<[ComponentCategory, string]> = [
    ["MOTHERBOARD", "placa-mãe"],
    ["CPU", "processador"],
    ["CPU_COOLER", "cooler do processador"],
    ["RAM", "memória RAM"],
    ["STORAGE", "armazenamento"],
    ["PSU", "fonte de alimentação"],
    ["CASE", "gabinete"],
    ...(gpuRequired ? [["GPU", "placa de vídeo"] as [ComponentCategory, string]] : []),
  ];
  const presentCategories = new Set(selectedParts.map((part) => part.category));
  const missingRequiredLabels = requiredCategoryLabels
    .filter(([category]) => !presentCategories.has(category))
    .map(([, label]) => label);
  const requiredSlotCount = requiredCategoryLabels.length;
  const requiredFilled = requiredSlotCount - missingRequiredLabels.length;
  const hasUnconfirmedOrIncompatiblePart = activeBuildItems.some(
    (item) => item.compatibility_status === "incompatible" || !item.compatibility_confirmed,
  );
  const completeReady = missingRequiredLabels.length === 0 && !hasUnconfirmedOrIncompatiblePart;
  const statusLabel =
    build.status === "INCOMPLETE"
      ? "Incompleto"
      : build.status === "COMPLETED"
        ? "Concluído"
        : "Cancelado";
  const statusPillClass =
    build.status === "COMPLETED"
      ? "status-success"
      : build.status === "CANCELLED"
        ? "status-danger"
        : "status-warning";

  const optionsBySlot: Record<string, AssemblyOption[]> = Object.fromEntries(
    buildSlots.map((slotConfig) => [
      slotConfig.slot,
      (inventory ?? [])
        .filter((part) => part.category === slotConfig.category)
        .flatMap((part) => {
          const partCategory = componentCategorySchema.safeParse(part.category);
          if (!partCategory.success) return [];
          const specs = asRecord(part.specs);
          if (slotConfig.category === "STORAGE") {
            const storageInterface =
              typeof specs.interface === "string"
                ? specs.interface.toLocaleLowerCase("pt-BR")
                : "";
            const requiredInterface = slotConfig.interface ?? "";
            if (!storageInterfaceSupported(storageInterface, [requiredInterface])) return [];
          }
          const candidate = {
            id: part.id,
            category: partCategory.data,
            manufacturer: part.manufacturer,
            name: part.name,
            model: part.model,
            description: part.description,
            specs,
          } satisfies CompatibilityPart;
          if (
            slotConfig.slot === "cpu" &&
            motherboardPart &&
            evaluateCompatibility([candidate, motherboardPart]).status === "incompatible"
          ) {
            return [];
          }
          if (evaluateCompatibility([...selectedParts, candidate]).status === "incompatible") {
            return [];
          }
          const lots = Array.isArray(part.component_lots) ? part.component_lots : [];
          return lots
            .filter((lot) => lot.available_quantity > 0)
            .map((lot) => ({
              selection: `${part.id}~${lot.id}`,
              label: `${formatComponentTitle(part)} · lote ${lot.lot_code || "sem identificação"} · ${lot.available_quantity} disponíveis`,
            }));
        }),
    ]),
  );

  const installedBySlot: Record<string, InstalledPart> = {};
  for (const item of activeBuildItems) {
    const component = unwrapRelatedComponent(item.components);
    if (!component) continue;
    installedBySlot[item.slot_key] = {
      buildComponentId: item.id,
      description: formatComponentTitle(component),
      lot: lotById.get(item.lot_id) ?? "",
      quantity: item.quantity,
      status: item.compatibility_status,
      category: component.category,
      specs: asRecord(component.specs),
    };
  }

  return (
    <div className="page-stack">
      <div>
        <Link className="text-xs font-semibold text-[var(--green-700)] hover:underline" href="/builds">
          ← Voltar para Montar
        </Link>
      </div>

      <section className="page-header">
        <div>
          <p className="eyebrow">MONTAGEM</p>
          <h1 className="page-title">
            {build.name} · {builderName}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Responsável pela montagem: {builderName}
          </p>
          {build.notes ? <p className="page-description">{build.notes}</p> : null}
        </div>
        <span className={`status-pill ${statusPillClass}`}>
          <span className="status-pill-dot" />
          {statusLabel}
        </span>
      </section>

      {query.error ? (
        <div role="alert" className="alert-banner alert-error">
          <p>{errorMessages[query.error] ?? "Não foi possível atualizar o build."}</p>
          {query.error === "missing-components" && query.missing ? (
            <p className="mt-1">
              <strong>Faltam:</strong> {query.missing}.
            </p>
          ) : null}
        </div>
      ) : null}
      {query.notice ? (
        <p role="status" className="alert-banner alert-success">
          {query.notice === "reserved"
            ? "Peça reservada no estoque."
            : query.notice === "released"
              ? "Reserva liberada."
              : query.notice === "dependencies-released"
                ? "Peça e componentes dependentes removidos; todas as reservas foram liberadas."
                : query.notice === "cancelled"
                  ? "Build cancelado e reservas liberadas."
                  : query.notice === "completed"
                    ? "Build concluído; peças marcadas como usadas."
                    : query.notice === "updated"
                      ? "Cadastro do computador atualizado."
                      : query.notice === "draft-saved"
                        ? "Alterações salvas. A build continua incompleta até você concluí-la."
                        : "Atualizado."}
        </p>
      ) : null}
      {itemsError ? (
        <p role="alert" className="alert-banner alert-error">
          Não foi possível carregar os componentes do build.
        </p>
      ) : null}

      {canEdit ? (
        <details className="panel panel-padded">
          <summary className="cursor-pointer text-sm font-bold text-[var(--ink-strong)]">
            Editar nome e observações
          </summary>
          <div className="mt-4">
            <WorkstationForm
              buildId={id}
              initialName={build.name}
              initialNotes={build.notes ?? ""}
            />
          </div>
        </details>
      ) : (
        <p className="alert-banner alert-success">
          Esta montagem está encerrada e disponível somente para visualização.
        </p>
      )}

      <BuildAssembly
        buildId={id}
        canEdit={canEdit}
        initialSlot={query.slot}
        installedBySlot={installedBySlot}
        motherboardFormFactor={motherboardPart ? String(boardSpecs.formFactor ?? "") : undefined}
        motherboardHasM2={motherboardHasM2}
        motherboardMemoryType={motherboardPart ? String(boardSpecs.memoryType ?? "") : undefined}
        optionsBySlot={optionsBySlot}
        slots={buildSlots}
      />

      {canEdit ? (
        <div className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--ink-soft)]">
            <span className="status-pill status-warning">
              <span className="status-pill-dot" />
              Incompleto
            </span>
            <span>
              {completeReady
                ? "Todas as peças estão prontas. Salve a build ou conclua para alocar o estoque."
                : `${requiredFilled}/${requiredSlotCount} categorias obrigatórias preenchidas.`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {completeReady ? (
              <form action={completeBuild}>
                <input name="buildId" type="hidden" value={id} />
                <button className="button button-primary" type="submit">
                  Concluir build
                </button>
              </form>
            ) : null}
            <form action={saveBuildDraft}>
              <input name="buildId" type="hidden" value={id} />
              <input name="name" type="hidden" value={build.name} />
              <input name="notes" type="hidden" value={build.notes ?? ""} />
              <button className="button button-secondary" type="submit">
                Salvar rascunho
              </button>
            </form>
            <form action={cancelBuild}>
              <input name="buildId" type="hidden" value={id} />
              <button className="button button-danger-subtle" type="submit">
                Cancelar build
              </button>
            </form>
          </div>
        </div>
      ) : null}

      <section className="panel panel-padded">
        <div className="panel-heading">
          <div>
            <p className="panel-kicker">MOTOR DE REGRAS</p>
            <h2>Verificação de compatibilidade</h2>
          </div>
        </div>
        {compatibility.checks.length ? (
          <div className="mt-4 space-y-2.5">
            {compatibility.checks.map((check, index) => (
              <div
                key={`${check.reason}-${index}`}
                className={`rounded-lg px-4 py-3 text-sm ${statusClasses[check.status]}`}
              >
                <p className="font-semibold">
                  {statusLabels[check.status]} · {check.reason}
                </p>
                {check.details ? <p className="mt-0.5 text-xs opacity-85">{check.details}</p> : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            Adicione peças relacionadas para verificar a compatibilidade. Dados ausentes não serão
            tratados como compatíveis.
          </p>
        )}
        {ramLimitMessage ? (
          <p className="alert-banner alert-success mt-4">
            {ramLimitMessage} Vale o menor limite entre processador e placa-mãe.
          </p>
        ) : null}
        {missingRequiredLabels.length ? (
          <p role="status" className="alert-banner alert-warning mt-4">
            <strong>Para concluir, ainda faltam:</strong> {missingRequiredLabels.join(", ")}.
          </p>
        ) : completeReady ? (
          <p role="status" className="alert-banner alert-success mt-4">
            Todos os componentes obrigatórios estão instalados e compatíveis.
          </p>
        ) : null}
      </section>

      <section aria-label="Resumo da montagem" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          ["Peças instaladas", activeBuildItems.length],
          ["Status geral", statusLabel],
          ["Categorias obrigatórias", `${requiredFilled}/${requiredSlotCount}`],
        ].map(([label, value]) => (
          <div key={String(label)} className="panel px-4 py-3.5">
            <p className="text-xs text-[var(--muted)]">{label}</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-[var(--ink-strong)]">{value}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
