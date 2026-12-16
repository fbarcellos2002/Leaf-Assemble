import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireActiveProfile } from "@/lib/auth/profile";
import { asRecord, categoryLabels, formatComponentTitle } from "@/lib/inventory/relations";
import { componentCategorySchema, specFields } from "@/lib/inventory/specs";
import { createClient } from "@/lib/supabase/server";

import { receiveStock, removeStock } from "../actions";
import { RemoveStockForm } from "../remove-stock-form";

export const metadata: Metadata = {
  title: "Detalhes da peça",
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
};

const processorReference = (manufacturer: string) => {
  if (manufacturer === "Intel") {
    return { label: "Intel ARK", href: "https://www.intel.com/content/www/us/en/ark.html" };
  }
  if (manufacturer === "AMD") {
    return {
      label: "Catálogo de processadores AMD",
      href: "https://www.amd.com/en/products/specifications/processors.html",
    };
  }
  return null;
};

function formatSpec(key: string, value: unknown, specs: Record<string, unknown>) {
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (key === "storageInterfaces" && Array.isArray(value)) {
    const counts = asRecord(specs.storageInterfaceCounts);
    return value
      .map((item) => {
        const label = String(item);
        const count = counts[label];
        return typeof count === "number" ? `${label} (${count}×)` : label;
      })
      .join(", ");
  }
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}

export default async function ComponentDetailPage({ params, searchParams }: Props) {
  const profile = await requireActiveProfile();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: component, error } = await supabase
    .from("components")
    .select(
      "id, category, manufacturer, name, model, description, specs, created_at, component_lots(id, lot_code, quantity_total, available_quantity, reserved_quantity, used_quantity, notes)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error || !component) notFound();

  const lots = [...(component.component_lots ?? [])].sort((a, b) =>
    (a.lot_code ?? "").localeCompare(b.lot_code ?? ""),
  );
  const total = lots.reduce((sum, lot) => sum + lot.available_quantity + lot.reserved_quantity, 0);
  const available = lots.reduce((sum, lot) => sum + lot.available_quantity, 0);
  const reserved = lots.reduce((sum, lot) => sum + lot.reserved_quantity, 0);
  const used = lots.reduce((sum, lot) => sum + lot.used_quantity, 0);
  const specs = asRecord(component.specs);
  const categoryResult = componentCategorySchema.safeParse(component.category);
  if (!categoryResult.success) notFound();
  const category = categoryResult.data;
  const activeFields = specFields[category];
  const activeSpecKeys = new Set(activeFields.map((field) => field.key));
  const visibleSpecs = Object.entries(specs).filter(([key]) => activeSpecKeys.has(key));
  const refLink = category === "CPU" ? processorReference(component.manufacturer) : null;

  return (
    <div className="page-stack">
      <div>
        <Link className="text-xs font-semibold text-[var(--green-700)] hover:underline" href="/estoque">
          ← Voltar ao estoque
        </Link>
      </div>

      <section className="page-header">
        <div>
          <span className="status-pill status-success">{categoryLabels[category]}</span>
          <h1 className="page-title mt-3">{formatComponentTitle(component)}</h1>
          {refLink ? (
            <p className="mt-2 text-xs">
              <a
                className="font-semibold text-[var(--green-700)] hover:underline"
                href={refLink.href}
                rel="noreferrer"
                target="_blank"
              >
                Consultar {refLink.label} ↗
              </a>
            </p>
          ) : null}
        </div>
      </section>

      {query.error ? (
        <p role="alert" className="alert-banner alert-error">
          Não foi possível alterar o estoque. Confira a quantidade e as unidades disponíveis.
        </p>
      ) : null}
      {query.notice === "created" ? (
        <p role="status" className="alert-banner alert-success">
          Componente cadastrado.
        </p>
      ) : null}
      {query.notice === "stock-received" ? (
        <p role="status" className="alert-banner alert-success">
          Entrada de estoque registrada.
        </p>
      ) : null}
      {query.notice === "stock-removed" ? (
        <p role="status" className="alert-banner alert-success">
          Quantidade removida do estoque.
        </p>
      ) : null}

      <section className="metric-grid">
        {[
          ["Em estoque", total, "unidades ativas"],
          ["Disponível", available, "livres para reserva"],
          ["Reservado", reserved, "em builds abertas"],
          ["Alocado/Usado", used, "em builds concluídas"],
        ].map(([label, value, subtitle]) => (
          <div key={String(label)} className="metric-card">
            <p className="metric-label mt-0">{label}</p>
            <div className="metric-value-row mt-auto">
              <strong>{value}</strong>
              <span className="metric-change">{subtitle}</span>
            </div>
          </div>
        ))}
      </section>

      <section className="panel panel-padded">
        <div className="panel-heading">
          <div>
            <p className="panel-kicker">FICHA TÉCNICA</p>
            <h2>Especificações</h2>
          </div>
        </div>
        {visibleSpecs.length ? (
          <dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleSpecs.map(([key, value]) => {
              const field = activeFields.find((item) => item.key === key);
              return (
                <div key={key} className="border-b border-[var(--line-soft)] pb-3">
                  <dt className="text-[11px] font-semibold tracking-wide text-[var(--muted)] uppercase">
                    {field?.label ?? key}
                    {field?.unit ? ` (${field.unit})` : ""}
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-[var(--ink-strong)]">
                    {formatSpec(key, value, specs)}
                  </dd>
                </div>
              );
            })}
          </dl>
        ) : (
          <p className="mt-3 text-sm text-[var(--muted)]">
            Nenhuma especificação técnica foi registrada.
          </p>
        )}
      </section>

      <section className="panel overflow-hidden">
        <div className="panel-heading border-b border-[var(--line-soft)] px-5 py-4">
          <div>
            <p className="panel-kicker">RASTREABILIDADE</p>
            <h2>Lotes</h2>
            <p className="panel-subtitle">Unidades de compra e disponibilidade de cada lote.</p>
          </div>
        </div>

        {lots.length ? (
          <div className="overflow-x-auto">
            <table className="records-table min-w-[620px]">
              <thead>
                <tr>
                  <th>Lote</th>
                  <th>Em estoque</th>
                  <th>Disponível</th>
                  <th>Reservado</th>
                  <th>Usado</th>
                  {profile.role === "ADMIN" ? <th>Remover</th> : null}
                </tr>
              </thead>
              <tbody>
                {lots.map((lot) => (
                  <tr key={lot.id}>
                    <td>
                      <span className="font-semibold text-[var(--ink-strong)]">
                        {lot.lot_code || "Sem identificação"}
                      </span>
                      {lot.notes ? (
                        <p className="mt-1 max-w-56 whitespace-normal text-xs text-[var(--muted)]">
                          {lot.notes}
                        </p>
                      ) : null}
                    </td>
                    <td className="tabular-nums">
                      {lot.available_quantity + lot.reserved_quantity}
                    </td>
                    <td className="font-semibold tabular-nums text-[var(--green-800)]">
                      {lot.available_quantity}
                    </td>
                    <td className="tabular-nums">{lot.reserved_quantity}</td>
                    <td className="tabular-nums">{lot.used_quantity}</td>
                    {profile.role === "ADMIN" ? (
                      <td>
                        {lot.available_quantity > 0 ? (
                          <RemoveStockForm
                            action={removeStock}
                            availableQuantity={lot.available_quantity}
                            componentId={component.id}
                            lotId={lot.id}
                            lotLabel={lot.lot_code || "sem identificação"}
                          />
                        ) : (
                          <span className="text-xs text-[var(--muted)]">—</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-6 text-sm text-[var(--muted)]">Nenhum lote registrado.</p>
        )}

        {profile.role === "ADMIN" ? (
          <form
            action={receiveStock}
            className="grid grid-cols-1 gap-4 border-t border-[var(--line-soft)] bg-[var(--surface-soft)] p-5"
          >
            <input name="componentId" type="hidden" value={component.id} />
            <div className="grid gap-4 sm:grid-cols-[200px_1fr] sm:items-end">
              <label className="leaf-label">
                Quantidade recebida
                <input
                  className="leaf-input"
                  max="100000"
                  min="1"
                  name="quantity"
                  required
                  type="number"
                />
              </label>
              <button className="button button-primary h-[42px] sm:w-fit" type="submit">
                Adicionar quantidade
              </button>
            </div>
            <div className="grid gap-3">
              <input className="peer hidden" id="receive-stock-details" type="checkbox" />
              <label
                className="flex w-fit cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--green-800)] hover:underline"
                htmlFor="receive-stock-details"
              >
                + Informar lote ou observações (opcional)
              </label>
              <div className="hidden grid-cols-1 gap-4 peer-checked:grid sm:grid-cols-2">
                <label className="leaf-label">
                  Código do lote (opcional)
                  <input className="leaf-input" maxLength={80} name="lotCode" />
                </label>
                <label className="leaf-label">
                  Observações (opcional)
                  <input className="leaf-input" maxLength={500} name="notes" />
                </label>
              </div>
            </div>
          </form>
        ) : null}
      </section>
    </div>
  );
}
