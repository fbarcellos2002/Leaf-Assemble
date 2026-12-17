"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";

import { Icon, type IconName } from "@/components/icon";
import { categoryLabels, categoryShortLabels } from "@/lib/inventory/relations";
import { componentCategories, type ComponentCategory } from "@/lib/inventory/specs";

export type InventoryBrowserItem = {
  id: string;
  category: ComponentCategory;
  manufacturer: string;
  model: string;
  title: string;
  specTags: string[];
  available: number;
  reserved: number;
  used: number;
  inStock: number;
  lotCount: number;
  searchIndex: string;
  compactSearchIndex: string;
};

type AvailabilityTab = "available" | "unavailable" | "all";

type Props = {
  items: InventoryBrowserItem[];
  isAdmin: boolean;
  initialCategory: ComponentCategory | null;
  initialQuery: string;
  initialTab: AvailabilityTab;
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

function tokenize(raw: string): string[] {
  return raw
    .replace(/[^\p{L}\p{N}\s.+/-]/gu, " ")
    .trim()
    .slice(0, 120)
    .toLocaleLowerCase("pt-BR")
    .split(/\s+/)
    .filter(Boolean);
}

function syncUrl(category: ComponentCategory | null, query: string, tab: AvailabilityTab) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams();
  const cleanQuery = query.trim();
  if (cleanQuery) {
    params.set("q", cleanQuery);
  } else if (category) {
    params.set("category", category);
    if (tab !== "available") params.set("tab", tab);
  }
  const suffix = params.toString();
  const nextUrl = suffix ? `/estoque?${suffix}` : "/estoque";
  window.history.replaceState(null, "", nextUrl);
}

export function InventoryBrowser({
  items,
  isAdmin,
  initialCategory,
  initialQuery,
  initialTab,
}: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState<ComponentCategory | null>(
    initialCategory,
  );
  const [activeTab, setActiveTab] = useState<AvailabilityTab>(() => {
    if (initialTab !== "available" || !initialCategory) return initialTab;
    const catItems = items.filter((item) => item.category === initialCategory);
    if (catItems.length > 0 && !catItems.some((item) => item.available > 0)) {
      return "unavailable";
    }
    return "available";
  });
  const detailRef = useRef<HTMLElement>(null);

  const trimmedQuery = query.trim();
  const isSearching = trimmedQuery.length > 0;

  const categorySummary = useMemo(() => {
    return componentCategories.map((category) => {
      const catItems = items.filter((item) => item.category === category);
      const available = catItems.reduce((sum, item) => sum + item.available, 0);
      const reserved = catItems.reduce((sum, item) => sum + item.reserved, 0);
      const used = catItems.reduce((sum, item) => sum + item.used, 0);
      const inStock = available + reserved;
      return {
        category,
        label: categoryLabels[category],
        shortLabel: categoryShortLabels[category],
        icon: categoryIcons[category],
        models: catItems.length,
        available,
        reserved,
        used,
        inStock,
      };
    });
  }, [items]);

  const maxCategoryStock = useMemo(
    () => Math.max(1, ...categorySummary.map((row) => row.inStock)),
    [categorySummary],
  );
  const stockedCategories = useMemo(
    () => categorySummary.filter((row) => row.available > 0).length,
    [categorySummary],
  );
  const totalInStock = useMemo(
    () => items.reduce((sum, item) => sum + item.inStock, 0),
    [items],
  );

  const searchResults = useMemo(() => {
    const tokens = tokenize(trimmedQuery);
    if (!tokens.length) return [];
    return items
      .filter((item) =>
        tokens.every(
          (token) => item.searchIndex.includes(token) || item.compactSearchIndex.includes(token),
        ),
      )
      .sort((a, b) => {
        if (b.available !== a.available) return b.available - a.available;
        if (b.inStock !== a.inStock) return b.inStock - a.inStock;
        return a.title.localeCompare(b.title, "pt-BR");
      });
  }, [items, trimmedQuery]);

  const selectedCategoryMeta = useMemo(
    () => categorySummary.find((row) => row.category === selectedCategory) ?? null,
    [categorySummary, selectedCategory],
  );

  const selectedCategoryItems = useMemo(() => {
    if (!selectedCategory) return [];
    return items
      .filter((item) => item.category === selectedCategory)
      .sort((a, b) => {
        if (b.inStock !== a.inStock) return b.inStock - a.inStock;
        if (b.available !== a.available) return b.available - a.available;
        return a.title.localeCompare(b.title, "pt-BR");
      });
  }, [items, selectedCategory]);

  const categoryAvailableItems = useMemo(
    () => selectedCategoryItems.filter((item) => item.available > 0),
    [selectedCategoryItems],
  );
  const categoryUnavailableItems = useMemo(
    () => selectedCategoryItems.filter((item) => item.available <= 0),
    [selectedCategoryItems],
  );

  const visibleCategoryItems = useMemo(() => {
    if (activeTab === "available") return categoryAvailableItems;
    if (activeTab === "unavailable") return categoryUnavailableItems;
    return selectedCategoryItems;
  }, [activeTab, categoryAvailableItems, categoryUnavailableItems, selectedCategoryItems]);

  const chartData = useMemo(() => {
    const stocked = selectedCategoryItems.filter((item) => item.inStock > 0);
    const total = stocked.reduce((sum, item) => sum + item.inStock, 0);
    const top = stocked.slice(0, 7);
    const rest = stocked.slice(7);
    const restAvailable = rest.reduce((sum, item) => sum + item.available, 0);
    const restReserved = rest.reduce((sum, item) => sum + item.reserved, 0);
    const restInStock = restAvailable + restReserved;
    const maxUnits = Math.max(1, ...top.map((item) => item.inStock), restInStock);
    return {
      total,
      stockedCount: stocked.length,
      leader: stocked[0] ?? null,
      top,
      restCount: rest.length,
      restAvailable,
      restReserved,
      restInStock,
      maxUnits,
    };
  }, [selectedCategoryItems]);

  function handleSelectCategory(nextCategory: ComponentCategory) {
    if (selectedCategory === nextCategory) {
      setSelectedCategory(null);
      syncUrl(null, "", "available");
      return;
    }
    const nextCatItems = items.filter((item) => item.category === nextCategory);
    const hasAvailable = nextCatItems.some((item) => item.available > 0);
    const nextTab: AvailabilityTab =
      hasAvailable || nextCatItems.length === 0 ? "available" : "unavailable";
    setSelectedCategory(nextCategory);
    setActiveTab(nextTab);
    syncUrl(nextCategory, "", nextTab);
    window.requestAnimationFrame(() => {
      detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function handleQueryChange(nextQuery: string) {
    setQuery(nextQuery);
    syncUrl(selectedCategory, nextQuery, activeTab);
  }

  function handleTabChange(nextTab: AvailabilityTab) {
    setActiveTab(nextTab);
    syncUrl(selectedCategory, "", nextTab);
  }

  // Donut chart geometry for selected category (Available vs Reserved)
  const donutRadius = 38;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutTotal = selectedCategoryMeta?.inStock ?? 0;
  const donutAvailableLen =
    donutTotal > 0
      ? ((selectedCategoryMeta?.available ?? 0) / donutTotal) * donutCircumference
      : 0;
  const donutReservedLen =
    donutTotal > 0
      ? ((selectedCategoryMeta?.reserved ?? 0) / donutTotal) * donutCircumference
      : 0;

  return (
    <div className="space-y-5">
      {/* Barra de pesquisa */}
      <section aria-label="Pesquisar no estoque" className="panel p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]">
              <Icon name="search" size={16} />
            </span>
            <input
              aria-label="Pesquisar peça no estoque"
              autoComplete="off"
              className="leaf-input !pl-10 !pr-9"
              enterKeyHint="search"
              onChange={(event) => handleQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  handleQueryChange("");
                }
              }}
              placeholder="Pesquisar peça no estoque (ex.: Ryzen 5600, DDR3 8GB, B550M, RTX 4060, Kingston…)"
              role="searchbox"
              type="text"
              value={query}
            />
            {query ? (
              <button
                aria-label="Limpar pesquisa"
                className="absolute right-2.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-[var(--muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]"
                onClick={() => handleQueryChange("")}
                type="button"
              >
                <Icon name="close" size={14} />
              </button>
            ) : null}
          </div>
          {isSearching ? (
            <button
              className="button button-secondary h-[40px] shrink-0 px-3.5 text-xs"
              onClick={() => handleQueryChange("")}
              type="button"
            >
              Voltar às categorias
            </button>
          ) : null}
        </div>
        <p className="mt-2 text-[11.5px] text-[var(--muted)]">
          {isSearching
            ? "Clique em qualquer item da lista abaixo para abrir as especificações técnicas e lotes."
            : "Pesquise por modelo, marca ou especificação — ou clique em uma categoria abaixo para ver o gráfico de saldo e as peças."}
        </p>
      </section>

      {/* Modo pesquisa: lista limpa de resultados */}
      {isSearching ? (
        <section aria-label="Resultados da pesquisa no estoque" className="panel overflow-hidden">
          <div className="panel-heading border-b border-[var(--line-soft)] px-5 py-3.5">
            <div>
              <p className="panel-kicker">PESQUISA NO ESTOQUE</p>
              <h2>
                {searchResults.length}{" "}
                {searchResults.length === 1 ? "peça encontrada" : "peças encontradas"} para &ldquo;
                {trimmedQuery}&rdquo;
              </h2>
            </div>
            <button
              className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
              onClick={() => handleQueryChange("")}
              type="button"
            >
              Limpar pesquisa
            </button>
          </div>

          {searchResults.length > 0 ? (
            <div className="inventory-list" role="list">
              {searchResults.map((item) => (
                <Link
                  key={item.id}
                  className="inventory-list-row"
                  href={`/estoque/${item.id}`}
                  role="listitem"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--accent-bg)] text-[var(--accent-text)]">
                      <Icon name={categoryIcons[item.category]} size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="status-pill status-success !px-2 !py-0.5 !text-[10px]">
                          {categoryShortLabels[item.category]}
                        </span>
                        <span className="truncate text-sm font-bold text-[var(--ink-strong)]">
                          {item.title}
                        </span>
                      </div>
                      {item.specTags.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {item.specTags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded bg-[var(--surface-soft)] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-soft)]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 sm:justify-end">
                    <div className="flex flex-col items-start sm:items-end">
                      <span
                        className={`status-pill !px-2.5 !py-0.5 !text-[11px] tabular-nums ${
                          item.available > 0 ? "status-info" : "status-danger"
                        }`}
                      >
                        {item.available > 0
                          ? `${item.available} ${item.available === 1 ? "disponível" : "disponíveis"}`
                          : "Sem saldo"}
                      </span>
                      <span className="mt-1 text-[11px] text-[var(--muted)] tabular-nums">
                        Em estoque {item.inStock} · Reserv. {item.reserved} · Usado {item.used}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)]">
                      Especificações
                      <Icon name="right" size={14} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-bold text-[var(--ink-strong)]">
                Nenhuma peça encontrada para &ldquo;{trimmedQuery}&rdquo;
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Confira o termo pesquisado ou cadastre essa peça usando o catálogo de referência.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                <button
                  className="button button-secondary min-h-9 px-3.5 text-xs"
                  onClick={() => handleQueryChange("")}
                  type="button"
                >
                  Ver todas as categorias
                </button>
                {isAdmin ? (
                  <Link className="button button-primary min-h-9 px-3.5 text-xs" href="/estoque/novo">
                    <Icon name="plus" size={14} />
                    Cadastrar peça
                  </Link>
                ) : null}
              </div>
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Grade de categorias no padrão do Dashboard */}
          <section aria-labelledby="stock-categories-heading" className="panel panel-padded">
            <div className="panel-heading">
              <div>
                <p className="panel-kicker">CATEGORIAS DO ESTOQUE</p>
                <h2 id="stock-categories-heading">Escolha uma categoria</h2>
                <p className="panel-subtitle">
                  Clique em uma categoria para abrir as peças cadastradas e o gráfico de quais
                  modelos têm mais unidades em estoque.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`status-pill tabular-nums ${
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
                <span className="status-pill status-neutral tabular-nums">
                  {totalInStock} {totalInStock === 1 ? "unidade ativa" : "unidades ativas"}
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
              {categorySummary.map((row) => {
                const availPct = Math.round((row.available / maxCategoryStock) * 100);
                const reservedPct = Math.round((row.reserved / maxCategoryStock) * 100);
                const isSelected = selectedCategory === row.category;

                return (
                  <button
                    key={row.category}
                    aria-expanded={isSelected}
                    className={`stock-category-card text-left ${isSelected ? "is-selected" : ""}`}
                    onClick={() => handleSelectCategory(row.category)}
                    type="button"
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
                      <span className="inline-flex items-center gap-1">
                        {row.reserved} reserv.
                        <span
                          className={`transition-transform ${isSelected ? "rotate-90 text-[var(--accent-text)]" : ""}`}
                        >
                          <Icon name="right" size={12} />
                        </span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line-soft)] pt-3 text-[11px] text-[var(--muted)]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[var(--accent)]" />
                  Disponível para reserva
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[var(--amber-800)]" />
                  Reservado em builds abertas
                </span>
              </div>
              {selectedCategoryMeta ? (
                <span className="font-semibold text-[var(--accent-text)]">
                  Exibindo: {selectedCategoryMeta.label}
                </span>
              ) : (
                <span>Selecione uma categoria para explorar</span>
              )}
            </div>
          </section>

          {/* Detalhe da categoria selecionada: Gráfico + Opções */}
          {selectedCategoryMeta ? (
            <section
              aria-labelledby="selected-category-heading"
              className="space-y-4 scroll-mt-4"
              ref={detailRef}
            >
              {/* Gráfico: quais peças temos mais em estoque */}
              <div className="panel panel-padded">
                <div className="panel-heading">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--accent-bg)] text-[var(--accent-text)]">
                      <Icon name={selectedCategoryMeta.icon} size={18} />
                    </span>
                    <div>
                      <p className="panel-kicker">DISTRIBUIÇÃO EM ESTOQUE</p>
                      <h2 id="selected-category-heading">
                        {selectedCategoryMeta.label} — mais em estoque
                      </h2>
                      <p className="panel-subtitle">
                        Comparativo das peças com maior saldo ativo nesta categoria. Clique em uma
                        barra para abrir as especificações.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isAdmin ? (
                      <Link
                        className="button button-secondary min-h-8 px-3 text-xs"
                        href="/estoque/novo"
                      >
                        <Icon name="plus" size={13} />
                        Nova peça
                      </Link>
                    ) : null}
                    <button
                      className="button button-secondary min-h-8 px-3 text-xs"
                      onClick={() => {
                        setSelectedCategory(null);
                        syncUrl(null, "", "available");
                      }}
                      type="button"
                    >
                      Fechar
                    </button>
                  </div>
                </div>

                {chartData.stockedCount > 0 ? (
                  <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_235px] lg:items-start">
                    {/* Barras ranqueadas */}
                    <div className="space-y-2.5">
                      {chartData.top.map((item, index) => {
                        const availWidth = (item.available / chartData.maxUnits) * 100;
                        const reservedWidth = (item.reserved / chartData.maxUnits) * 100;
                        const sharePct =
                          chartData.total > 0
                            ? Math.round((item.inStock / chartData.total) * 100)
                            : 0;

                        return (
                          <Link
                            key={item.id}
                            className="stock-chart-row"
                            href={`/estoque/${item.id}`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className={`grid size-5 shrink-0 place-items-center rounded-md text-[10px] font-bold tabular-nums ${
                                    index === 0
                                      ? "bg-[var(--accent)] text-white"
                                      : "bg-[var(--surface-soft)] text-[var(--muted)]"
                                  }`}
                                >
                                  {index + 1}
                                </span>
                                <span className="truncate font-semibold text-[var(--ink-strong)]">
                                  {item.title}
                                </span>
                              </div>
                              <span className="shrink-0 text-[11.5px] font-bold text-[var(--ink-strong)] tabular-nums">
                                {item.inStock} un.{" "}
                                <span className="font-normal text-[var(--muted)]">
                                  ({sharePct}%)
                                </span>
                              </span>
                            </div>

                            <div aria-hidden="true" className="stock-chart-track">
                              {item.available > 0 ? (
                                <span
                                  className="h-full bg-[var(--accent)]"
                                  style={{ width: `${Math.max(3, availWidth)}%` }}
                                />
                              ) : null}
                              {item.reserved > 0 ? (
                                <span
                                  className="h-full bg-[var(--amber-800)]"
                                  style={{ width: `${Math.max(2, reservedWidth)}%` }}
                                />
                              ) : null}
                            </div>

                            <div className="flex items-center justify-between text-[10.5px] text-[var(--muted)] tabular-nums">
                              <span>
                                {item.available} disp. · {item.reserved} reserv.
                                {item.used > 0 ? ` · ${item.used} usada(s)` : ""}
                              </span>
                              <span className="text-[var(--accent-text)] opacity-80">
                                Abrir ficha →
                              </span>
                            </div>
                          </Link>
                        );
                      })}

                      {chartData.restCount > 0 ? (
                        <div className="rounded-lg border border-dashed border-[var(--line)] bg-[var(--surface-soft)] px-3 py-2.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[var(--ink-soft)]">
                              Outros {chartData.restCount}{" "}
                              {chartData.restCount === 1 ? "modelo" : "modelos"} em estoque
                            </span>
                            <span className="text-[11.5px] font-bold text-[var(--ink-strong)] tabular-nums">
                              {chartData.restInStock} un. (
                              {Math.round((chartData.restInStock / chartData.total) * 100)}%)
                            </span>
                          </div>
                          <div aria-hidden="true" className="stock-chart-track mt-1.5">
                            {chartData.restAvailable > 0 ? (
                              <span
                                className="h-full bg-[var(--accent)] opacity-75"
                                style={{
                                  width: `${Math.max(3, (chartData.restAvailable / chartData.maxUnits) * 100)}%`,
                                }}
                              />
                            ) : null}
                            {chartData.restReserved > 0 ? (
                              <span
                                className="h-full bg-[var(--amber-800)] opacity-75"
                                style={{
                                  width: `${Math.max(2, (chartData.restReserved / chartData.maxUnits) * 100)}%`,
                                }}
                              />
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </div>

                    {/* Resumo visual (Anel SVG + destaque do líder) */}
                    <aside className="stock-donut-card">
                      <div className="relative mx-auto size-[104px]">
                        <svg
                          aria-label={`Distribuição da categoria ${selectedCategoryMeta.label}: ${selectedCategoryMeta.available} disponíveis e ${selectedCategoryMeta.reserved} reservadas`}
                          className="size-full -rotate-90"
                          role="img"
                          viewBox="0 0 100 100"
                        >
                          <circle
                            cx="50"
                            cy="50"
                            fill="none"
                            r={donutRadius}
                            stroke="var(--line)"
                            strokeWidth="11"
                          />
                          {donutAvailableLen > 0 ? (
                            <circle
                              cx="50"
                              cy="50"
                              fill="none"
                              r={donutRadius}
                              stroke="var(--accent)"
                              strokeDasharray={`${donutAvailableLen} ${donutCircumference}`}
                              strokeDashoffset="0"
                              strokeLinecap="butt"
                              strokeWidth="11"
                            />
                          ) : null}
                          {donutReservedLen > 0 ? (
                            <circle
                              cx="50"
                              cy="50"
                              fill="none"
                              r={donutRadius}
                              stroke="var(--amber-800)"
                              strokeDasharray={`${donutReservedLen} ${donutCircumference}`}
                              strokeDashoffset={-donutAvailableLen}
                              strokeLinecap="butt"
                              strokeWidth="11"
                            />
                          ) : null}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <strong className="text-xl font-bold leading-none text-[var(--ink-strong)] tabular-nums">
                            {donutTotal}
                          </strong>
                          <span className="mt-1 text-[10px] font-semibold text-[var(--muted)]">
                            em estoque
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1.5 border-t border-[var(--line-soft)] pt-3 text-[11.5px] tabular-nums">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-[var(--ink-soft)]">
                            <span className="size-2 rounded-full bg-[var(--accent)]" />
                            Disponíveis
                          </span>
                          <strong className="text-[var(--ink-strong)]">
                            {selectedCategoryMeta.available}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-[var(--ink-soft)]">
                            <span className="size-2 rounded-full bg-[var(--amber-800)]" />
                            Reservadas
                          </span>
                          <strong className="text-[var(--ink-strong)]">
                            {selectedCategoryMeta.reserved}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--muted)]">Usadas em builds</span>
                          <span className="font-semibold text-[var(--ink-soft)]">
                            {selectedCategoryMeta.used}
                          </span>
                        </div>
                      </div>

                      {chartData.leader ? (
                        <div className="mt-3 rounded-lg border border-[var(--line-soft)] bg-[var(--surface)] p-2.5">
                          <p className="text-[10px] font-bold tracking-wider text-[var(--accent-text)] uppercase">
                            Maior saldo
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs font-bold text-[var(--ink-strong)]">
                            {chartData.leader.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--muted)] tabular-nums">
                            {chartData.leader.inStock} un. (
                            {Math.round((chartData.leader.inStock / chartData.total) * 100)}% da
                            categoria)
                          </p>
                        </div>
                      ) : null}
                    </aside>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-dashed border-[var(--line)] bg-[var(--surface-soft)] px-5 py-8 text-center">
                    <p className="text-sm font-bold text-[var(--ink-strong)]">
                      Sem unidades ativas em {selectedCategoryMeta.label}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {selectedCategoryItems.length > 0
                        ? "Os modelos cadastrados nesta categoria estão sem saldo disponível no momento."
                        : "Cadastre a primeira peça desta categoria para acompanhar o gráfico de estoque."}
                    </p>
                    {isAdmin ? (
                      <Link
                        className="button button-primary mt-4 min-h-9 px-4 text-xs"
                        href="/estoque/novo"
                      >
                        <Icon name="plus" size={14} />
                        Cadastrar {selectedCategoryMeta.shortLabel}
                      </Link>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Lista de opções da categoria */}
              <div className="panel overflow-hidden">
                <div className="flex flex-col justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-3.5 sm:flex-row sm:items-center">
                  <div>
                    <p className="panel-kicker">OPÇÕES EM {selectedCategoryMeta.shortLabel.toUpperCase()}</p>
                    <h2>
                      Peças cadastradas ({selectedCategoryItems.length})
                    </h2>
                  </div>

                  <div aria-label="Filtrar disponibilidade da categoria" className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ["available", "Disponíveis", categoryAvailableItems.length],
                        ["unavailable", "Indisponíveis", categoryUnavailableItems.length],
                        ["all", "Todas", selectedCategoryItems.length],
                      ] as const
                    ).map(([tab, label, count]) => (
                      <button
                        key={tab}
                        aria-pressed={activeTab === tab}
                        className={`leaf-chip !py-1 !text-xs ${activeTab === tab ? "is-active" : ""}`}
                        onClick={() => handleTabChange(tab)}
                        type="button"
                      >
                        {label}{" "}
                        <span className="ml-1 text-[11px] tabular-nums opacity-75">{count}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {visibleCategoryItems.length > 0 ? (
                  <div className="inventory-list" role="list">
                    {visibleCategoryItems.map((item) => (
                      <Link
                        key={item.id}
                        className="inventory-list-row"
                        href={`/estoque/${item.id}`}
                        role="listitem"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-bold text-[var(--ink-strong)]">
                              {item.title}
                            </span>
                          </div>
                          {item.specTags.length > 0 ? (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {item.specTags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded bg-[var(--surface-soft)] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-soft)]"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 sm:justify-end">
                          <div className="flex flex-col items-start sm:items-end">
                            <span
                              className={`status-pill !px-2.5 !py-0.5 !text-[11px] tabular-nums ${
                                item.available > 0 ? "status-info" : "status-danger"
                              }`}
                            >
                              {item.available > 0
                                ? `${item.available} ${item.available === 1 ? "disponível" : "disponíveis"}`
                                : "Sem saldo"}
                            </span>
                            <span className="mt-1 text-[11px] text-[var(--muted)] tabular-nums">
                              Em estoque {item.inStock} · Reserv. {item.reserved} · Usado{" "}
                              {item.used} · {item.lotCount}{" "}
                              {item.lotCount === 1 ? "lote" : "lotes"}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)]">
                            Especificações
                            <Icon name="right" size={14} />
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="px-6 py-10 text-center">
                    <p className="text-sm font-bold text-[var(--ink-strong)]">
                      {activeTab === "available"
                        ? `Nenhuma peça disponível em ${selectedCategoryMeta.label}`
                        : activeTab === "unavailable"
                          ? `Nenhuma peça indisponível em ${selectedCategoryMeta.label}`
                          : `Nenhuma peça cadastrada em ${selectedCategoryMeta.label}`}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {selectedCategoryItems.length > 0
                        ? "Troque o filtro de disponibilidade acima para visualizar os demais registros."
                        : "Use o botão Cadastrar peça para incluir o primeiro item desta categoria."}
                    </p>
                  </div>
                )}
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
