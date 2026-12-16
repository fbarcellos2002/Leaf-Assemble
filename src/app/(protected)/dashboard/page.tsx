import type { Metadata } from "next";
import Link from "next/link";

import { Icon, type IconName } from "@/components/icon";
import { requireActiveProfile } from "@/lib/auth/profile";
import { loadInventorySnapshot } from "@/lib/inventory/read";
import { categoryLabels } from "@/lib/inventory/relations";
import { componentCategories, type ComponentCategory } from "@/lib/inventory/specs";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Visão geral",
};

type Props = {
  searchParams: Promise<{ error?: string; notice?: string }>;
};

const errorMessages: Record<string, string> = {
  forbidden: "Seu perfil não tem permissão para acessar essa área.",
};

const noticeMessages: Record<string, string> = {
  "password-updated": "Sua senha foi atualizada com sucesso.",
};

const categoryIcons: Record<ComponentCategory, IconName> = {
  CPU: "cpu",
  MOTHERBOARD: "grid",
  RAM: "ram",
  GPU: "box",
  STORAGE: "storage",
  PSU: "database",
  CASE: "sidebar",
  CPU_COOLER: "sun",
};

const buildStatusMeta: Record<string, { label: string; pill: string }> = {
  COMPLETED: { label: "Concluída", pill: "status-success" },
  INCOMPLETE: { label: "Em andamento", pill: "status-warning" },
  CANCELLED: { label: "Cancelada", pill: "status-danger" },
};

export default async function DashboardPage({ searchParams }: Props) {
  const [profile, params, inventory, supabase] = await Promise.all([
    requireActiveProfile(),
    searchParams,
    loadInventorySnapshot(),
    createClient(),
  ]);

  const { data: builds, error: buildsError } = await supabase
    .from("builds")
    .select("id, name, status, updated_at")
    .is("removed_at", null)
    .order("updated_at", { ascending: false });

  const activeBuilds = builds ?? [];
  const completeBuilds = activeBuilds.filter((build) => build.status === "COMPLETED").length;
  const incompleteBuilds = activeBuilds.filter((build) => build.status === "INCOMPLETE").length;
  const recentBuilds = activeBuilds.slice(0, 4);

  const categorySummary = componentCategories.map((category) => {
    const items = inventory.components.filter((component) => component.category === category);
    const available = items.reduce(
      (sum, item) => sum + item.lots.reduce((lotSum, lot) => lotSum + lot.available, 0),
      0,
    );
    const reserved = items.reduce(
      (sum, item) => sum + item.lots.reduce((lotSum, lot) => lotSum + lot.reserved, 0),
      0,
    );
    const used = items.reduce(
      (sum, item) => sum + item.lots.reduce((lotSum, lot) => lotSum + lot.used, 0),
      0,
    );
    return {
      category,
      label: categoryLabels[category],
      icon: categoryIcons[category],
      models: items.length,
      available,
      reserved,
      used,
      total: available + reserved,
    };
  });

  const stockedCategories = categorySummary.filter((row) => row.available > 0).length;
  const maxCategoryStock = Math.max(1, ...categorySummary.map((row) => row.total));

  const metrics: Array<{
    label: string;
    value: number;
    change: string;
    trend: "up" | "attention" | "";
    color: "mint" | "amber" | "blue" | "violet";
    icon: IconName;
    href: string;
  }> = [
    {
      label: "Em estoque",
      value: inventory.totalQuantity,
      change: `${inventory.components.length} modelo(s)`,
      trend: inventory.totalQuantity > 0 ? "up" : "",
      color: "mint",
      icon: "box",
      href: "/estoque",
    },
    {
      label: "Disponíveis",
      value: inventory.availableQuantity,
      change: "livres p/ uso",
      trend: inventory.availableQuantity > 0 ? "up" : "attention",
      color: "blue",
      icon: "cpu",
      href: "/estoque",
    },
    {
      label: "Reservadas",
      value: inventory.reservedQuantity,
      change: `${inventory.usedQuantity} usada(s)`,
      trend: inventory.reservedQuantity > 0 ? "attention" : "",
      color: "amber",
      icon: "clock",
      href: "/builds",
    },
    {
      label: "Montagens",
      value: completeBuilds,
      change: `${incompleteBuilds} em andamento`,
      trend: incompleteBuilds > 0 ? "attention" : completeBuilds > 0 ? "up" : "",
      color: "violet",
      icon: "wrench",
      href: "/builds",
    },
  ];

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">VISÃO GERAL</p>
          <h1 className="page-title">Olá, {profile.name}</h1>
          <p className="page-description">
            Resumo em tempo real do estoque físico por categoria e das montagens registradas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {profile.role === "ADMIN" ? (
            <Link className="button button-secondary" href="/estoque/novo">
              <Icon name="plus" size={15} />
              Cadastrar peça
            </Link>
          ) : null}
          <Link className="button button-primary" href="/builds/new">
            <Icon name="wrench" size={15} />
            Nova montagem
          </Link>
        </div>
      </section>

      {params.error && errorMessages[params.error] ? (
        <p role="alert" className="alert-banner alert-error">
          {errorMessages[params.error]}
        </p>
      ) : null}
      {params.notice && noticeMessages[params.notice] ? (
        <p role="status" className="alert-banner alert-success">
          {noticeMessages[params.notice]}
        </p>
      ) : null}
      {inventory.error || buildsError ? (
        <p role="alert" className="alert-banner alert-error">
          Alguns dados do painel não puderam ser carregados.
        </p>
      ) : null}

      <section aria-label="Indicadores resumidos" className="metric-grid">
        {metrics.map((metric) => (
          <Link key={metric.label} className="metric-card" href={metric.href}>
            <div className="metric-top">
              <span className={`metric-icon metric-${metric.color}`}>
                <Icon name={metric.icon} size={16} />
              </span>
              <span className="text-[var(--muted)]">
                <Icon name="right" size={14} />
              </span>
            </div>
            <p className="metric-label">{metric.label}</p>
            <div className="metric-value-row">
              <strong>{metric.value}</strong>
              <span className={`metric-change ${metric.trend}`}>{metric.change}</span>
            </div>
          </Link>
        ))}
      </section>

      <div className="dashboard-grid">
        <div className="flex min-w-0 flex-col gap-4">
          <section aria-labelledby="inventory-summary-heading" className="panel panel-padded">
            <div className="panel-heading">
              <div>
                <p className="panel-kicker">ESTOQUE REAL</p>
                <h2 id="inventory-summary-heading">Panorama por categoria</h2>
                <p className="panel-subtitle">
                  Clique em qualquer categoria para filtrar os lotes no estoque.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`status-pill ${
                    stockedCategories === componentCategories.length
                      ? "status-success"
                      : stockedCategories > 0
                        ? "status-info"
                        : "status-neutral"
                  }`}
                >
                  <span className="status-pill-dot" />
                  {stockedCategories}/{componentCategories.length} com saldo
                </span>
                <Link
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--green-700)] hover:underline"
                  href="/estoque"
                >
                  Ver tudo <Icon name="right" size={14} />
                </Link>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {categorySummary.map((row) => {
                const availPct = Math.round((row.available / maxCategoryStock) * 100);
                const reservedPct = Math.round((row.reserved / maxCategoryStock) * 100);
                return (
                  <Link
                    key={row.category}
                    className="stock-category-card"
                    href={`/estoque?category=${row.category}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-[var(--accent-bg)] text-[var(--accent-text)]">
                          <Icon name={row.icon} size={14} />
                        </span>
                        <span className="truncate text-xs font-bold text-[var(--ink-strong)]">
                          {row.label}
                        </span>
                      </span>
                      <span
                        className={`status-pill !px-2 !py-0.5 !text-[10.5px] tabular-nums ${
                          row.available > 0 ? "status-success" : "status-neutral"
                        }`}
                      >
                        {row.available > 0 ? `${row.available} disp.` : "Sem saldo"}
                      </span>
                    </div>

                    <div aria-hidden="true" className="stock-bar-track">
                      {row.available > 0 ? (
                        <span
                          className="h-full bg-[var(--accent)]"
                          style={{ width: `${Math.max(6, availPct)}%` }}
                        />
                      ) : null}
                      {row.reserved > 0 ? (
                        <span
                          className="h-full bg-[var(--amber-800)]"
                          style={{ width: `${Math.max(4, reservedPct)}%` }}
                        />
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[var(--muted)] tabular-nums">
                      <span>
                        {row.models} {row.models === 1 ? "modelo" : "modelos"}
                      </span>
                      <span>
                        {row.reserved} reserv. · {row.used} usada(s)
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-4 border-t border-[var(--line-soft)] pt-3 text-[11px] text-[var(--muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[var(--accent)]" />
                Disponível para reserva
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[var(--amber-800)]" />
                Reservado em builds abertas
              </span>
            </div>
          </section>

          <section aria-labelledby="recent-builds-heading" className="panel panel-padded">
            <div className="panel-heading">
              <div>
                <p className="panel-kicker">MONTAGENS</p>
                <h2 id="recent-builds-heading">Atividade recente</h2>
              </div>
              <Link
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--green-700)] hover:underline"
                href="/builds"
              >
                Ver montagens <Icon name="right" size={14} />
              </Link>
            </div>

            {recentBuilds.length > 0 ? (
              <div className="mt-3 divide-y divide-[var(--line-soft)]">
                {recentBuilds.map((build) => {
                  const meta = buildStatusMeta[build.status] ?? {
                    label: build.status,
                    pill: "status-neutral",
                  };
                  return (
                    <Link
                      key={build.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm transition hover:text-[var(--accent-text)]"
                      href={`/builds/${build.id}`}
                    >
                      <span className="min-w-0 truncate font-semibold text-[var(--ink-strong)]">
                        {build.name}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className={`status-pill !px-2 !py-0.5 !text-[10.5px] ${meta.pill}`}>
                          <span className="status-pill-dot" />
                          {meta.label}
                        </span>
                        <Icon className="text-[var(--muted)]" name="right" size={14} />
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-[var(--line)] bg-[var(--surface-soft)] px-4 py-3.5">
                <p className="text-xs text-[var(--muted)]">
                  Nenhuma montagem registrada ainda. Cadastre suas peças e inicie um novo PC.
                </p>
                <Link className="button button-secondary min-h-8 px-3 text-xs" href="/builds/new">
                  Iniciar montagem
                </Link>
              </div>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section className="hero-quick-panel p-5">
            <p className="text-[10px] font-bold tracking-[0.14em] text-[#9be086] uppercase">
              ACESSO RÁPIDO
            </p>
            <h2 className="mt-1 text-base font-bold text-white">Continue o trabalho</h2>
            <p className="mt-1 text-xs leading-5 text-[#c9ddd0]">
              Consulte lotes reais ou monte workstations compatíveis com reserva atômica no banco.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link className="hero-btn-primary" href="/estoque">
                <Icon name="box" size={14} />
                Ver estoque
              </Link>
              <Link className="hero-btn-secondary" href="/builds/new">
                <Icon name="plus" size={14} />
                Novo build
              </Link>
            </div>
          </section>

          <section className="panel panel-padded">
            <div className="panel-heading">
              <div>
                <p className="panel-kicker">ATALHOS</p>
                <h2>Fluxos principais</h2>
              </div>
            </div>

            <div className="quick-link-list">
              <Link className="quick-link" href="/estoque">
                <span className="metric-icon metric-mint">
                  <Icon name="box" size={16} />
                </span>
                <span className="quick-link-copy">
                  <strong>Consultar estoque</strong>
                  <small>
                    {inventory.availableQuantity} livre(s) · {inventory.reservedQuantity} reservada(s)
                  </small>
                </span>
                <Icon className="text-[var(--muted)]" name="right" size={15} />
              </Link>

              <Link className="quick-link" href="/builds">
                <span className="metric-icon metric-blue">
                  <Icon name="wrench" size={16} />
                </span>
                <span className="quick-link-copy">
                  <strong>Montar computadores</strong>
                  <small>
                    {incompleteBuilds} em andamento · {completeBuilds} concluída(s)
                  </small>
                </span>
                <Icon className="text-[var(--muted)]" name="right" size={15} />
              </Link>

              {profile.role === "ADMIN" ? (
                <Link className="quick-link" href="/estoque/novo">
                  <span className="metric-icon metric-amber">
                    <Icon name="plus" size={16} />
                  </span>
                  <span className="quick-link-copy">
                    <strong>Cadastrar componente</strong>
                    <small>Registrar nova peça e estoque inicial</small>
                  </span>
                  <Icon className="text-[var(--muted)]" name="right" size={15} />
                </Link>
              ) : null}

              <Link className="quick-link" href="/usuarios">
                <span className="metric-icon metric-violet">
                  <Icon name="people" size={16} />
                </span>
                <span className="quick-link-copy">
                  <strong>{profile.role === "ADMIN" ? "Usuários e acessos" : "Minha conta"}</strong>
                  <small>
                    {profile.role === "ADMIN"
                      ? "Perfis, senhas e permissões"
                      : "Alterar senha e dados do perfil"}
                  </small>
                </span>
                <Icon className="text-[var(--muted)]" name="right" size={15} />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
