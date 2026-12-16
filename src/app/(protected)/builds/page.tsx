import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/icon";
import { requireActiveProfile } from "@/lib/auth/profile";
import {
  asRecord,
  formatComponentTitle,
  unwrapRelatedComponent,
} from "@/lib/inventory/relations";
import { createClient } from "@/lib/supabase/server";

import { RemoveBuildForm } from "./remove-build-form";

export const metadata: Metadata = {
  title: "Montar",
};

type Props = { searchParams: Promise<{ notice?: string; error?: string; tab?: string }> };

const statusLabels: Record<string, string> = {
  INCOMPLETE: "Incompleto",
  COMPLETED: "Montado",
  CANCELLED: "Cancelado",
};

const statusPills: Record<string, string> = {
  INCOMPLETE: "status-warning",
  COMPLETED: "status-success",
  CANCELLED: "status-danger",
};

function buildHighlights(items: Array<{ is_active: boolean; quantity?: number; components: unknown }>) {
  const active = items.filter((item) => item.is_active);
  const byCategory = (category: string) =>
    active.find((item) => unwrapRelatedComponent(item.components)?.category === category);
  const allByCategory = (category: string) =>
    active.filter((item) => unwrapRelatedComponent(item.components)?.category === category);
  const cpu = byCategory("CPU");
  const ramItems = allByCategory("RAM");
  const storageItems = allByCategory("STORAGE");

  const formatCapacity = (capacity: number) =>
    capacity >= 1000 ? `${Number((capacity / 1000).toFixed(1))} TB` : `${capacity} GB`;

  const formatRam = () => {
    if (!ramItems.length) return "Memória pendente";
    const rows = ramItems.map((item) => {
      const part = unwrapRelatedComponent(item.components);
      const specs = asRecord(part?.specs);
      return typeof specs.capacityGb === "number" ? specs.capacityGb * (item.quantity ?? 1) : null;
    });
    return rows.every((capacity): capacity is number => capacity !== null)
      ? `${formatCapacity(rows.reduce((sum, capacity) => sum + capacity, 0))} RAM`
      : ramItems
          .map((item) => {
            const part = unwrapRelatedComponent(item.components);
            return part ? formatComponentTitle(part) : null;
          })
          .filter(Boolean)
          .join(" + ");
  };

  const formatStorage = () => {
    if (!storageItems.length) return "Armazenamento pendente";
    return storageItems
      .map((item) => {
        const part = unwrapRelatedComponent(item.components);
        if (!part) return null;
        const specs = asRecord(part.specs);
        const capacity =
          typeof specs.capacityGb === "number" ? specs.capacityGb * (item.quantity ?? 1) : null;
        const kind = typeof specs.type === "string" ? specs.type : "unidade";
        return capacity ? `${formatCapacity(capacity)} ${kind}` : formatComponentTitle(part);
      })
      .filter(Boolean)
      .join(" + ");
  };

  const cpuPart = cpu ? unwrapRelatedComponent(cpu.components) : null;
  return [
    { type: "cpu" as const, text: cpuPart ? formatComponentTitle(cpuPart) : "Processador pendente" },
    { type: "ram" as const, text: formatRam() },
    { type: "storage" as const, text: formatStorage() },
  ];
}

export default async function BuildsPage({ searchParams }: Props) {
  const [{ notice, error: queryError, tab }, supabase, profile] = await Promise.all([
    searchParams,
    createClient(),
    requireActiveProfile(),
  ]);

  const [{ data: builds, error }, { data: directory }] = await Promise.all([
    supabase
      .from("builds")
      .select(
        "id, name, status, created_by, created_at, updated_at, build_components(id, is_active, quantity, components(category, manufacturer, name, model, description, specs))",
      )
      .is("removed_at", null)
      .order("updated_at", { ascending: false }),
    supabase.rpc("user_directory"),
  ]);

  const directoryRows = Array.isArray(directory)
    ? (directory as Array<{ id: string; name: string }>)
    : [];
  const creatorNames = new Map<string, string>(
    directoryRows.map((person) => [person.id, person.name]),
  );
  const allBuilds = builds ?? [];
  const incompleteBuilds = allBuilds.filter((build) => build.status !== "COMPLETED");
  const completedBuilds = allBuilds.filter((build) => build.status === "COMPLETED");
  const showingCompleted = tab === "completed";
  const visibleBuilds = showingCompleted ? completedBuilds : incompleteBuilds;

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">COMPUTADORES</p>
          <h1 className="page-title">Montar</h1>
          <p className="page-description">
            Consulte os computadores cadastrados, continue uma montagem em andamento ou inicie uma
            nova.
          </p>
        </div>
        <Link className="button button-primary" href="/builds/new">
          <Icon name="plus" size={16} />
          Iniciar nova montagem
        </Link>
      </section>

      {notice === "removed" ? (
        <p role="status" className="alert-banner alert-success">
          Computador removido. As reservas foram devolvidas ao estoque quando aplicável.
        </p>
      ) : null}
      {notice === "completed" ? (
        <p role="status" className="alert-banner alert-success">
          Montagem concluída e movida para a aba Montadas.
        </p>
      ) : null}
      {queryError === "remove-failed" ? (
        <p role="alert" className="alert-banner alert-error">
          Não foi possível remover o computador. Atualize a página e tente novamente.
        </p>
      ) : null}
      {queryError === "invalid-input" ? (
        <p role="alert" className="alert-banner alert-error">
          Confira os dados informados para a montagem.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="alert-banner alert-error">
          Não foi possível consultar os computadores.
        </p>
      ) : null}

      <nav aria-label="Filtrar montagens" className="leaf-tabs" role="tablist">
        <Link
          aria-selected={!showingCompleted}
          className={`leaf-tab ${!showingCompleted ? "is-active" : ""}`}
          href="/builds"
          role="tab"
        >
          Incompletas <span className="ml-1 text-xs tabular-nums opacity-75">{incompleteBuilds.length}</span>
        </Link>
        <Link
          aria-selected={showingCompleted}
          className={`leaf-tab ${showingCompleted ? "is-active" : ""}`}
          href="/builds?tab=completed"
          role="tab"
        >
          Montadas <span className="ml-1 text-xs tabular-nums opacity-75">{completedBuilds.length}</span>
        </Link>
      </nav>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visibleBuilds.map((build) => (
          <article key={build.id} className="panel flex flex-col justify-between p-5">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    className="block truncate text-base font-bold text-[var(--ink-strong)] hover:text-[var(--accent-text)] hover:underline"
                    href={`/builds/${build.id}`}
                  >
                    {build.name}
                  </Link>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">
                    Responsável: {creatorNames.get(build.created_by) ?? "Usuário"}
                  </p>
                </div>
                <span className={`status-pill ${statusPills[build.status] ?? "status-neutral"}`}>
                  <span className="status-pill-dot" />
                  {statusLabels[build.status] ?? build.status}
                </span>
              </div>

              <div className="mt-4 space-y-2 text-xs text-[var(--ink-soft)]">
                {buildHighlights(build.build_components ?? []).map((item) => (
                  <p key={item.type} className="flex items-center gap-2">
                    <Icon className="shrink-0 text-[var(--accent)]" name={item.type} size={15} />
                    <span className="truncate">{item.text}</span>
                  </p>
                ))}
              </div>
            </div>

            <div className="mt-4 border-t border-[var(--line-soft)] pt-3.5">
              <p className="text-[11px] text-[var(--muted)]">
                {build.build_components?.filter((item) => item.is_active).length ?? 0} componentes ·
                atualizado {new Date(build.updated_at).toLocaleDateString("pt-BR")}
              </p>
              <div className="mt-3 flex items-center justify-between gap-3">
                <Link
                  className="button button-secondary min-h-8 px-3 text-xs"
                  href={`/builds/${build.id}`}
                >
                  {build.status === "COMPLETED" || build.status === "CANCELLED"
                    ? "Visualizar"
                    : "Editar montagem"}
                </Link>
                {build.status === "COMPLETED" ? (
                  profile.role === "ADMIN" ? (
                    <RemoveBuildForm buildId={build.id} buildName={build.name} isCompleted />
                  ) : null
                ) : (
                  <RemoveBuildForm buildId={build.id} buildName={build.name} />
                )}
              </div>
            </div>
          </article>
        ))}
      </section>

      {!error && visibleBuilds.length === 0 ? (
        <div className="panel border-dashed px-6 py-12 text-center">
          <p className="text-base font-bold text-[var(--ink-strong)]">
            {showingCompleted ? "Nenhum computador montado" : "Nenhuma montagem incompleta"}
          </p>
          <p className="mt-1.5 text-sm text-[var(--muted)]">
            {showingCompleted
              ? "Os computadores concluídos aparecerão nesta aba."
              : "Inicie uma montagem para selecionar componentes reais do estoque."}
          </p>
          {!showingCompleted ? (
            <Link className="button button-primary mt-5" href="/builds/new">
              <Icon name="plus" size={16} />
              Iniciar nova montagem
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
