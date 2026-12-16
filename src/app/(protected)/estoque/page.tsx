import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/icon";
import { requireActiveProfile } from "@/lib/auth/profile";
import { categoryShortLabels, formatComponentTitle } from "@/lib/inventory/relations";
import { componentCategorySchema, type ComponentCategory } from "@/lib/inventory/specs";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Estoque",
};

type Props = { searchParams: Promise<{ category?: string; q?: string; error?: string; tab?: string }> };
type InventoryComponent = {
  id: string;
  category: string;
  manufacturer: string;
  name: string | null;
  model: string;
  description: string | null;
  component_lots: Array<{
    quantity_total: number;
    reserved_quantity: number;
    used_quantity: number;
  }> | null;
};

export default async function InventoryPage({ searchParams }: Props) {
  const profile = await requireActiveProfile();
  const params = await searchParams;
  const category = componentCategorySchema.safeParse(params.category);
  const activeTab = params.tab === "unavailable" ? "unavailable" : "available";
  const query = params.q?.replace(/[^\p{L}\p{N}\s-]/gu, "").trim().slice(0, 120) ?? "";
  const supabase = await createClient();

  let componentQuery = supabase
    .from("components")
    .select("id, category, manufacturer, name, model, description, component_lots(quantity_total, reserved_quantity, used_quantity)")
    .order("category")
    .order("manufacturer");
  if (category.success) componentQuery = componentQuery.eq("category", category.data);
  if (query) {
    componentQuery = componentQuery.or(
      `name.ilike.%${query}%,manufacturer.ilike.%${query}%,model.ilike.%${query}%,description.ilike.%${query}%`,
    );
  }
  const { data: components, error } = await componentQuery;

  const inventoryItems = ((components ?? []) as InventoryComponent[]).map((component) => {
    const lots = component.component_lots ?? [];
    const available = lots.reduce(
      (sum, lot) => sum + lot.quantity_total - lot.reserved_quantity - lot.used_quantity,
      0,
    );
    return { component, available };
  });

  const availableItems = inventoryItems.filter((item) => item.available > 0);
  const unavailableItems = inventoryItems.filter((item) => item.available <= 0);
  const visibleItems = activeTab === "available" ? availableItems : unavailableItems;

  const tabHref = (tab: "available" | "unavailable") => {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (category.success) search.set("category", category.data);
    if (tab === "unavailable") search.set("tab", tab);
    const suffix = search.toString();
    return suffix ? `/estoque?${suffix}` : "/estoque";
  };

  const categoryHref = (nextCategory: string) => {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (nextCategory) search.set("category", nextCategory);
    if (activeTab === "unavailable") search.set("tab", activeTab);
    const suffix = search.toString();
    return suffix ? `/estoque?${suffix}` : "/estoque";
  };

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">INVENTÁRIO</p>
          <h1 className="page-title">Estoque</h1>
          <p className="page-description">
            Peças reais, quantidades disponíveis e rastreabilidade completa por lote.
          </p>
        </div>
        {profile.role === "ADMIN" ? (
          <Link className="button button-primary" href="/estoque/novo">
            <Icon name="plus" size={16} />
            Cadastrar peça
          </Link>
        ) : null}
      </section>

      <form className="panel p-4">
        <input name="tab" type="hidden" value={activeTab} />
        {category.success ? <input name="category" type="hidden" value={category.data} /> : null}
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            aria-label="Buscar no estoque"
            className="leaf-input flex-1"
            defaultValue={query}
            name="q"
            placeholder="Buscar peça, fabricante ou modelo"
          />
          <button className="button button-secondary h-[42px] px-5" type="submit">
            <Icon name="search" size={15} />
            Buscar
          </button>
        </div>
      </form>

      <nav aria-label="Filtrar por categoria" className="flex flex-wrap gap-2">
        {[["", "Todas as peças"], ...Object.entries(categoryShortLabels)].map(([value, label]) => {
          const selected = value ? category.success && category.data === value : !category.success;
          return (
            <Link
              key={value || "all"}
              aria-current={selected ? "page" : undefined}
              className={`leaf-chip ${selected ? "is-active" : ""}`}
              href={categoryHref(value)}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      <nav aria-label="Disponibilidade do estoque" className="leaf-tabs">
        {(
          [
            ["available", "Disponíveis", availableItems.length],
            ["unavailable", "Indisponíveis", unavailableItems.length],
          ] as const
        ).map(([tab, label, count]) => (
          <Link
            key={tab}
            aria-current={activeTab === tab ? "page" : undefined}
            className={`leaf-tab ${activeTab === tab ? "is-active" : ""}`}
            href={tabHref(tab)}
          >
            {label} <span className="ml-1 text-xs tabular-nums opacity-75">{count}</span>
          </Link>
        ))}
      </nav>

      {error ? (
        <p role="alert" className="alert-banner alert-error">
          Não foi possível consultar o estoque.
        </p>
      ) : null}
      {params.error === "invalid-input" ? (
        <p role="alert" className="alert-banner alert-error">
          Confira os dados informados.
        </p>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visibleItems.map(({ component, available }) => {
          const lots = component.component_lots ?? [];
          const total = lots.reduce((sum, lot) => sum + lot.quantity_total - lot.used_quantity, 0);
          const reserved = lots.reduce((sum, lot) => sum + lot.reserved_quantity, 0);
          const used = lots.reduce((sum, lot) => sum + lot.used_quantity, 0);
          const categoryLabel =
            categoryShortLabels[component.category as ComponentCategory] ?? component.category;

          return (
            <Link
              key={component.id}
              className="panel group flex flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-[var(--field-focus-border)]"
              href={`/estoque/${component.id}`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className="status-pill status-success">{categoryLabel}</span>
                  <span
                    className={`status-pill ${available > 0 ? "status-info" : "status-danger"}`}
                  >
                    {available > 0 ? `${available} disponíveis` : "Sem unidades"}
                  </span>
                </div>
                <h2 className="mt-3.5 text-base font-bold text-[var(--ink-strong)] transition group-hover:text-[var(--accent-text)]">
                  {formatComponentTitle(component)}
                </h2>
              </div>

              <div className="mt-4 flex flex-wrap gap-4 border-t border-[var(--line-soft)] pt-3.5 text-xs text-[var(--muted)]">
                <span>
                  Em estoque{" "}
                  <strong className="ml-1 tabular-nums text-[var(--ink-strong)]">{total}</strong>
                </span>
                <span>
                  Reservado{" "}
                  <strong className="ml-1 tabular-nums text-[var(--ink-strong)]">{reserved}</strong>
                </span>
                <span>
                  Usado{" "}
                  <strong className="ml-1 tabular-nums text-[var(--ink-strong)]">{used}</strong>
                </span>
              </div>
            </Link>
          );
        })}
      </section>

      {!error && visibleItems.length === 0 ? (
        <div className="panel border-dashed px-6 py-12 text-center">
          <p className="text-base font-bold text-[var(--ink-strong)]">
            {activeTab === "available" ? "Nenhuma peça disponível" : "Nenhuma peça indisponível"}
          </p>
          <p className="mt-1.5 text-sm text-[var(--muted)]">
            {query || category.success
              ? "Altere os filtros ou consulte a outra aba."
              : activeTab === "available"
                ? "As peças sem unidades disponíveis aparecem na aba Indisponíveis."
                : "Peças sem estoque disponível aparecerão aqui."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
