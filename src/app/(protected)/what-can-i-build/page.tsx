import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/icon";
import { requireActiveProfile } from "@/lib/auth/profile";
import { calculateBuildCapacity, type InProgressBuild } from "@/lib/inventory/capacity";
import { loadInventorySnapshot } from "@/lib/inventory/read";
import {
  categoryLabels,
  formatComponentTitle,
  toCompatibilityPart,
  unwrapRelatedComponent,
} from "@/lib/inventory/relations";
import type { ComponentCategory } from "@/lib/inventory/specs";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Planejar builds",
};

export default async function WhatCanIBuildPage() {
  const [profile, inventory, supabase] = await Promise.all([
    requireActiveProfile(),
    loadInventorySnapshot(),
    createClient(),
  ]);

  const { data: activeBuildRows, error: activeBuildsError } = await supabase
    .from("builds")
    .select("status, build_components(is_active, components(id, category, manufacturer, name, model, description, specs))")
    .is("removed_at", null)
    .eq("status", "INCOMPLETE");

  const inProgressBuilds: InProgressBuild[] = (activeBuildRows ?? []).map((build) => ({
    parts: (build.build_components ?? [])
      .filter((item) => item.is_active)
      .flatMap((item) => {
        const related = unwrapRelatedComponent(item.components);
        if (!related || !related.id) return [];
        const part = toCompatibilityPart({ ...related, id: related.id });
        return part ? [part] : [];
      }),
  }));

  const capacity = calculateBuildCapacity(inventory.components, inProgressBuilds);
  const shortages = Object.entries(capacity.onePartAwayByCategory)
    .filter((entry): entry is [ComponentCategory, number] => Boolean(entry[1]))
    .sort((a, b) => b[1] - a[1]);

  const displayedShortages = shortages.slice(0, 4).map(([category, count]) => {
    const candidates = inventory.components
      .filter((part) => part.category === category)
      .map((part) => ({
        label: formatComponentTitle(part),
        available: part.lots.reduce((sum, lot) => sum + Math.max(0, lot.available), 0),
      }))
      .sort((a, b) => b.available - a.available);
    return { category, count, candidates };
  });

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">PLANEJAMENTO DE BUILDS</p>
          <h1 className="page-title">O que posso montar?</h1>
          <p className="page-description">
            Veja quantos computadores completos o estoque atual permite montar e quais combinações
            estão a uma peça de ficarem prontas.
          </p>
        </div>
        {profile.role === "ADMIN" ? (
          <Link className="button button-primary" href="/estoque/novo">
            <Icon name="plus" size={16} />
            Cadastrar componente
          </Link>
        ) : null}
      </section>

      {inventory.error ? (
        <p role="alert" className="alert-banner alert-error">
          Não foi possível ler o estoque. Confira a conexão e as permissões do Supabase.
        </p>
      ) : null}
      {activeBuildsError ? (
        <p role="alert" className="alert-banner alert-error">
          Não foi possível considerar os computadores em andamento nesta contagem.
        </p>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2">
        <article className="metric-card">
          <div className="metric-top">
            <span className="metric-icon metric-mint">
              <Icon name="check" size={18} />
            </span>
            <span className="status-pill status-success">Validado</span>
          </div>
          <p className="metric-label">Computadores completos e compatíveis</p>
          <div className="metric-value-row">
            <strong>{capacity.compatibleBuilds}</strong>
            <span className="metric-change up">sem incompatibilidades</span>
          </div>
          <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
            Combinações validadas com os dados técnicos cadastrados no inventário.
          </p>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <span className="metric-icon metric-amber">
              <Icon name="compass" size={18} />
            </span>
            <span className="status-pill status-warning">Quase prontos</span>
          </div>
          <p className="metric-label">A uma peça de completar</p>
          <div className="metric-value-row">
            <strong>{capacity.onePartAwayBuilds}</strong>
            <span className="metric-change attention">falta 1 categoria essencial</span>
          </div>
          <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
            Conjuntos compatíveis que já têm todas as outras peças necessárias.
          </p>
        </article>
      </section>

      <section className="panel panel-padded">
        <div className="panel-heading">
          <div>
            <p className="panel-kicker">LEITURA DO ESTOQUE</p>
            <h2>Gargalo de montagem</h2>
          </div>
          {capacity.bottleneck ? (
            <span className="status-pill status-warning">
              <span className="status-pill-dot" />
              {categoryLabels[capacity.bottleneck]}
            </span>
          ) : (
            <span className="status-pill status-success">
              <span className="status-pill-dot" />
              Equilibrado
            </span>
          )}
        </div>
        {capacity.bottleneck ? (
          <p className="mt-3 text-sm leading-6 text-[var(--ink-soft)]">
            A categoria que mais limita novas montagens neste momento é{" "}
            <strong className="text-[var(--ink-strong)]">
              {categoryLabels[capacity.bottleneck]}
            </strong>
            .
          </p>
        ) : (
          <p className="mt-3 text-sm leading-6 text-[var(--ink-soft)]">
            Até o momento, não há um gargalo significativo entre as categorias obrigatórias. As
            quantidades estão relativamente equilibradas.
          </p>
        )}
      </section>

      <section className="panel panel-padded">
        <div className="panel-heading">
          <div>
            <p className="panel-kicker">PEÇAS QUE MAIS FALTAM</p>
            <h2>O que falta para completar mais computadores</h2>
          </div>
          <span className="status-pill status-neutral">
            {inventory.availableQuantity} unidades disponíveis no estoque
          </span>
        </div>

        {displayedShortages.length ? (
          <ol className="mt-4 divide-y divide-[var(--line-soft)]">
            {displayedShortages.map(({ category, count, candidates }) => (
              <li
                key={category}
                className="grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"
              >
                <div>
                  <p className="text-sm font-semibold text-[var(--ink-strong)]">
                    {categoryLabels[category]}{" "}
                    <span className="font-normal text-[var(--muted)]">
                      · falta 1 em {count} montagem(ns)
                    </span>
                  </p>
                  {candidates.length ? (
                    <ul className="mt-2 space-y-1 text-xs text-[var(--ink-soft)]">
                      {candidates.slice(0, 3).map((candidate, index) => (
                        <li key={`${candidate.label}-${index}`}>
                          {candidate.label} · {candidate.available} disponível(is)
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-xs text-[var(--red-800)]">
                      Nenhuma peça desta categoria está cadastrada no catálogo.
                    </p>
                  )}
                </div>
                <span className="status-pill status-success w-fit">{count} PC(s)</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-4 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-4 text-sm leading-6 text-[var(--ink-soft)]">
            Não há conjuntos compatíveis a uma peça de completar. Verifique as quantidades
            disponíveis, os dados técnicos das peças ou cadastre componentes das categorias
            essenciais.
          </p>
        )}

        {capacity.missingCatalogCategories.length ? (
          <p className="mt-4 border-t border-[var(--line-soft)] pt-4 text-xs leading-6 text-[var(--red-800)]">
            Categorias essenciais ainda sem peças cadastradas:{" "}
            {capacity.missingCatalogCategories.map((category) => categoryLabels[category]).join(", ")}
            .
          </p>
        ) : null}
      </section>

      <aside className="alert-banner alert-warning">
        <h2 className="text-sm font-bold">Como o cálculo funciona</h2>
        <p className="mt-1.5 text-xs leading-6">
          Cada unidade física é contada uma única vez. Primeiro, o cálculo separa as peças usadas
          nos computadores completos; depois, procura conjuntos restantes que precisem de exatamente
          uma peça essencial. Compatibilidades impossíveis são descartadas. Dados ausentes são
          tratados como não confirmados e não entram na contagem de computadores completos.
        </p>
        {capacity.uncertainCombinations > 0 ? (
          <p className="mt-1.5 text-xs">
            {capacity.uncertainCombinations} combinação(ões) candidata(s) completa(s) não puderam
            ser confirmadas por falta de especificações.
          </p>
        ) : null}
        {capacity.searchLimitReached ? (
          <p className="mt-1.5 text-xs">
            O catálogo ultrapassou o limite de combinações analisadas; os valores podem estar abaixo
            do máximo real.
          </p>
        ) : null}
        {!capacity.searchExact && !capacity.searchLimitReached ? (
          <p className="mt-1.5 text-xs">
            A busca encontrou combinações viáveis, mas não conseguiu provar que esse é o máximo
            possível.
          </p>
        ) : null}
      </aside>
    </div>
  );
}
