import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/icon";
import { requireActiveProfile } from "@/lib/auth/profile";
import { summarizeCatalogSpecs } from "@/lib/inventory/catalog";
import {
  asRecord,
  categoryLabels,
  categoryShortLabels,
  formatComponentTitle,
} from "@/lib/inventory/relations";
import { componentCategorySchema } from "@/lib/inventory/specs";
import { createClient } from "@/lib/supabase/server";

import { InventoryBrowser, type InventoryBrowserItem } from "./inventory-browser";

export const metadata: Metadata = {
  title: "Estoque",
};

type Props = {
  searchParams: Promise<{ category?: string; q?: string; error?: string; tab?: string }>;
};

type RawInventoryComponent = {
  id: string;
  category: string;
  manufacturer: string;
  name: string | null;
  model: string;
  description: string | null;
  specs: unknown;
  component_lots: Array<{
    id: string;
    quantity_total: number;
    available_quantity: number;
    reserved_quantity: number;
    used_quantity: number;
  }> | null;
};

export default async function InventoryPage({ searchParams }: Props) {
  const [profile, params, supabase] = await Promise.all([
    requireActiveProfile(),
    searchParams,
    createClient(),
  ]);

  const parsedCategory = componentCategorySchema.safeParse(params.category);
  const initialCategory = parsedCategory.success ? parsedCategory.data : null;
  const initialQuery = params.q?.replace(/[^\p{L}\p{N}\s.+/-]/gu, "").trim().slice(0, 120) ?? "";
  const initialTab =
    params.tab === "unavailable"
      ? "unavailable"
      : params.tab === "all"
        ? "all"
        : "available";

  const { data: components, error } = await supabase
    .from("components")
    .select(
      "id, category, manufacturer, name, model, description, specs, component_lots(id, quantity_total, available_quantity, reserved_quantity, used_quantity)",
    )
    .order("category")
    .order("manufacturer")
    .order("model");

  const items: InventoryBrowserItem[] = ((components ?? []) as RawInventoryComponent[]).flatMap(
    (component) => {
      const cat = componentCategorySchema.safeParse(component.category);
      if (!cat.success) return [];

      const lots = component.component_lots ?? [];
      const available = lots.reduce((sum, lot) => sum + (lot.available_quantity ?? 0), 0);
      const reserved = lots.reduce((sum, lot) => sum + (lot.reserved_quantity ?? 0), 0);
      const used = lots.reduce((sum, lot) => sum + (lot.used_quantity ?? 0), 0);
      const inStock = available + reserved;
      const title = formatComponentTitle(component);
      const specs = asRecord(component.specs);
      const specTags = summarizeCatalogSpecs(cat.data, specs);

      const searchIndex = [
        categoryLabels[cat.data],
        categoryShortLabels[cat.data],
        component.manufacturer,
        component.name ?? "",
        component.model,
        component.description ?? "",
        title,
        ...specTags,
      ]
        .join(" ")
        .toLocaleLowerCase("pt-BR");

      return [
        {
          id: component.id,
          category: cat.data,
          manufacturer: component.manufacturer,
          model: component.model,
          title,
          specTags,
          available,
          reserved,
          used,
          inStock,
          lotCount: lots.length,
          searchIndex,
          compactSearchIndex: searchIndex.replace(/\s+/g, ""),
        },
      ];
    },
  );

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">INVENTÁRIO</p>
          <h1 className="page-title">Estoque</h1>
          <p className="page-description">
            Peças reais por categoria, distribuição de saldo e rastreabilidade completa por lote.
          </p>
        </div>
        {profile.role === "ADMIN" ? (
          <Link className="button button-primary" href="/estoque/novo">
            <Icon name="plus" size={16} />
            Cadastrar peça
          </Link>
        ) : null}
      </section>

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

      <InventoryBrowser
        initialCategory={initialCategory}
        initialQuery={initialQuery}
        initialTab={initialTab}
        isAdmin={profile.role === "ADMIN"}
        items={items}
      />
    </div>
  );
}
