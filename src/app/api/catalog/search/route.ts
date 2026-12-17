import { NextResponse, type NextRequest } from "next/server";

import type { CatalogMatch, CatalogSearchResponse, InventoryMatch } from "@/lib/inventory/catalog";
import { asRecord, formatComponentTitle } from "@/lib/inventory/relations";
import { componentCategorySchema } from "@/lib/inventory/specs";
import { createClient } from "@/lib/supabase/server";

type CatalogRow = {
  id: string;
  category: string;
  manufacturer: string;
  model: string;
  display_name: string;
  specs: unknown;
};

type InventoryRow = {
  id: string;
  category: string;
  manufacturer: string;
  name: string | null;
  model: string;
  description: string | null;
  specs: unknown;
  component_lots: Array<{
    available_quantity: number;
    reserved_quantity: number;
  }> | null;
};

function tokenizeQuery(raw: string): string[] {
  return raw
    .replace(/[^\p{L}\p{N}\s.+/-]/gu, " ")
    .trim()
    .slice(0, 100)
    .toLocaleLowerCase("pt-BR")
    .split(/\s+/)
    .filter((token) => token.length > 0)
    .slice(0, 5);
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!profile?.is_active) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  const categoryParam = request.nextUrl.searchParams.get("category") ?? "";
  const parsedCategory = componentCategorySchema.safeParse(categoryParam);
  const tokens = tokenizeQuery(rawQuery);

  let catalogQuery = supabase
    .from("hardware_catalog")
    .select("id, category, manufacturer, model, display_name, specs")
    .order("category")
    .order("manufacturer")
    .order("model")
    .limit(tokens.length ? 16 : 8);

  if (parsedCategory.success) {
    catalogQuery = catalogQuery.eq("category", parsedCategory.data);
  }
  for (const token of tokens) {
    catalogQuery = catalogQuery.ilike("search_text", `%${token}%`);
  }

  const inventoryPromise = (async (): Promise<InventoryMatch[]> => {
    if (tokens.length === 0) return [];
    let invQuery = supabase
      .from("components")
      .select(
        "id, category, manufacturer, name, model, description, specs, component_lots(available_quantity, reserved_quantity)",
      )
      .order("manufacturer")
      .limit(30);

    if (parsedCategory.success) {
      invQuery = invQuery.eq("category", parsedCategory.data);
    }

    const primaryToken = tokens[0].replace(/[%_,()]/g, "");
    if (primaryToken) {
      invQuery = invQuery.or(
        `name.ilike.%${primaryToken}%,manufacturer.ilike.%${primaryToken}%,model.ilike.%${primaryToken}%,description.ilike.%${primaryToken}%`,
      );
    }

    const { data } = await invQuery;
    const rows = (data ?? []) as InventoryRow[];

    return rows
      .filter((row) => {
        const haystack = [row.manufacturer, row.name ?? "", row.model, row.description ?? ""]
          .join(" ")
          .toLocaleLowerCase("pt-BR");
        const compactHaystack = haystack.replace(/\s+/g, "");
        return tokens.every((token) => haystack.includes(token) || compactHaystack.includes(token));
      })
      .slice(0, 6)
      .flatMap((row) => {
        const cat = componentCategorySchema.safeParse(row.category);
        if (!cat.success) return [];
        const lots = row.component_lots ?? [];
        const available = lots.reduce((sum, lot) => sum + (lot.available_quantity ?? 0), 0);
        const reserved = lots.reduce((sum, lot) => sum + (lot.reserved_quantity ?? 0), 0);
        return [
          {
            id: row.id,
            category: cat.data,
            manufacturer: row.manufacturer,
            model: row.model,
            title: formatComponentTitle(row),
            available,
            reserved,
            specs: asRecord(row.specs),
          },
        ];
      });
  })();

  const [{ data: catalogRows }, inventory] = await Promise.all([catalogQuery, inventoryPromise]);

  const catalog: CatalogMatch[] = ((catalogRows ?? []) as CatalogRow[]).flatMap((row) => {
    const cat = componentCategorySchema.safeParse(row.category);
    if (!cat.success) return [];
    return [
      {
        id: row.id,
        category: cat.data,
        manufacturer: row.manufacturer,
        model: row.model,
        displayName: row.display_name,
        specs: asRecord(row.specs),
      },
    ];
  });

  const payload: CatalogSearchResponse = { inventory, catalog };
  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
