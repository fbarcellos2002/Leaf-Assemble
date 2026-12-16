import type { Metadata } from "next";
import Link from "next/link";

import { Icon, type IconName } from "@/components/icon";
import { requireActiveProfile } from "@/lib/auth/profile";
import { loadInventorySnapshot } from "@/lib/inventory/read";
import { categoryLabels } from "@/lib/inventory/relations";
import { componentCategories } from "@/lib/inventory/specs";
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

export default async function DashboardPage({ searchParams }: Props) {
  const [profile, params, inventory, supabase] = await Promise.all([
    requireActiveProfile(),
    searchParams,
    loadInventorySnapshot(),
    createClient(),
  ]);

  const { data: builds, error: buildsError } = await supabase
    .from("builds")
    .select("id, status")
    .is("removed_at", null);

  const completeBuilds = (builds ?? []).filter((build) => build.status === "COMPLETED").length;
  const incompleteBuilds = (builds ?? []).filter((build) => build.status === "INCOMPLETE").length;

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
    return {
      category,
      label: categoryLabels[category],
      models: items.length,
      available,
      reserved,
    };
  });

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
      label: "Componentes cadastrados",
      value: inventory.components.length,
      change: `${inventory.totalQuantity} em estoque`,
      trend: "up",
      color: "mint",
      icon: "box",
      href: "/estoque",
    },
    {
      label: "Unidades disponíveis",
      value: inventory.availableQuantity,
      change: "prontas para reserva",
      trend: inventory.availableQuantity > 0 ? "up" : "attention",
      color: "blue",
      icon: "cpu",
      href: "/estoque",
    },
    {
      label: "Unidades reservadas",
      value: inventory.reservedQuantity,
      change: `${inventory.usedQuantity} alocadas/usadas`,
      trend: inventory.reservedQuantity > 0 ? "attention" : "",
      color: "amber",
      icon: "clock",
      href: "/builds",
    },
    {
      label: "Builds concluídas",
      value: completeBuilds,
      change: `${incompleteBuilds} incompleta(s)`,
      trend: incompleteBuilds > 0 ? "attention" : "up",
      color: "violet",
      icon: "wrench",
      href: "/builds",
    },
  ];

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">INVENTÁRIO E MONTAGEM</p>
          <h1 className="page-title">Olá, {profile.name}</h1>
          <p className="page-description">
            Indicadores calculados em tempo real a partir do estoque físico e das montagens salvas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="status-pill status-success">
            <span className="status-pill-dot" />
            {profile.role === "ADMIN" ? "Administrador" : "Visitante"}
          </span>
          <Link className="button button-primary" href="/builds/new">
            <Icon name="plus" size={16} />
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
                <Icon name={metric.icon} size={18} />
              </span>
              <span className="text-[var(--muted)]">
                <Icon name="dots" size={16} />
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
        <section aria-labelledby="inventory-summary-heading" className="panel overflow-hidden">
          <div className="panel-heading border-b border-[var(--line-soft)] px-5 py-4">
            <div>
              <p className="panel-kicker">ESTOQUE REAL</p>
              <h2 id="inventory-summary-heading">Distribuição por categoria</h2>
              <p className="panel-subtitle">
                Modelos cadastrados, unidades livres e reservadas em montagens ativas.
              </p>
            </div>
            <Link
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--green-700)] hover:underline"
              href="/estoque"
            >
              Ver estoque <Icon name="right" size={14} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="records-table">
              <thead>
                <tr>
                  <th>Categoria</th>
                  <th className="text-right">Modelos</th>
                  <th className="text-right">Disponível</th>
                  <th className="text-right">Reservado</th>
                </tr>
              </thead>
              <tbody>
                {categorySummary.map((row) => (
                  <tr key={row.category}>
                    <td className="font-semibold text-[var(--ink-strong)]">
                      <Link className="hover:text-[var(--accent-text)] hover:underline" href={`/estoque?category=${row.category}`}>
                        {row.label}
                      </Link>
                    </td>
                    <td className="text-right tabular-nums">{row.models}</td>
                    <td className="text-right font-semibold tabular-nums text-[var(--green-800)]">
                      {row.available}
                    </td>
                    <td className="text-right tabular-nums">{row.reserved}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <section className="hero-quick-panel p-6">
            <p className="text-[10px] font-bold tracking-[0.14em] text-[#9be086] uppercase">
              ACESSO RÁPIDO
            </p>
            <h2 className="mt-1.5 text-lg font-bold text-white">Continue o trabalho</h2>
            <p className="mt-1 text-xs leading-5 text-[#c9ddd0]">
              Consulte lotes reais e monte workstations compatíveis com controle atômico de reservas.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-xs font-bold text-[#203b2c] transition hover:bg-[#edf5ef]"
                href="/estoque"
              >
                <Icon name="box" size={15} />
                Ver estoque
              </Link>
              <Link
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/25 px-4 text-xs font-semibold text-white transition hover:bg-white/10"
                href="/builds/new"
              >
                <Icon name="plus" size={15} />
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
              <Link className="quick-link" href="/builds">
                <span className="metric-icon metric-blue">
                  <Icon name="wrench" size={17} />
                </span>
                <span className="quick-link-copy">
                  <strong>Montar computadores</strong>
                  <small>
                    {incompleteBuilds} em andamento · {completeBuilds} concluída(s)
                  </small>
                </span>
                <Icon className="text-[var(--muted)]" name="right" size={16} />
              </Link>

              <Link className="quick-link" href="/estoque">
                <span className="metric-icon metric-mint">
                  <Icon name="box" size={17} />
                </span>
                <span className="quick-link-copy">
                  <strong>Consultar estoque</strong>
                  <small>
                    {inventory.availableQuantity} unidade(s) livre(s) · {inventory.reservedQuantity} reservada(s)
                  </small>
                </span>
                <Icon className="text-[var(--muted)]" name="right" size={16} />
              </Link>

              {profile.role === "ADMIN" ? (
                <Link className="quick-link" href="/estoque/novo">
                  <span className="metric-icon metric-amber">
                    <Icon name="plus" size={17} />
                  </span>
                  <span className="quick-link-copy">
                    <strong>Cadastrar componente</strong>
                    <small>Registrar nova peça e estoque inicial</small>
                  </span>
                  <Icon className="text-[var(--muted)]" name="right" size={16} />
                </Link>
              ) : null}
            </div>
          </section>
        </div>
      </div>

      <p className="helper-note">
        <Icon name="lock" size={14} />
        Painel atualizado com dados autenticados do Supabase; cada operação de estoque e reserva é
        validada no servidor e registrada na auditoria.
      </p>
    </div>
  );
}
