import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";

import { requireAdminProfile } from "@/lib/auth/profile";
import { formatComponentTitle } from "@/lib/inventory/relations";
import { socketChoicesByManufacturer as defaultSocketChoices } from "@/lib/inventory/specs";
import { createClient } from "@/lib/supabase/server";

import { createComponent, quickAddStock } from "../actions";
import { ComponentForm } from "../component-form";

export const metadata: Metadata = {
  title: "Cadastrar componente",
};

type Props = {
  searchParams: Promise<{
    error?: string;
    created?: string;
    added?: string;
    qty?: string;
    componentId?: string;
  }>;
};

const errors: Record<string, string> = {
  "invalid-input": "Confira os campos obrigatórios e os valores informados.",
  "invalid-specs":
    "Revise as especificações técnicas, selecione um socket disponível e confira se os valores numéricos e as listas estão corretos.",
  "save-failed": "Não foi possível salvar o componente. Verifique o banco e tente novamente.",
};

export default async function NewComponentPage({ searchParams }: Props) {
  await requireAdminProfile();
  const { error, created, added, qty, componentId } = await searchParams;
  const supabase = await createClient();
  const validAddedId = added === "1" && componentId && z.uuid().safeParse(componentId).success ? componentId : null;
  const parsedAddedQty = qty && /^\d+$/.test(qty) ? Number(qty) : null;

  const [{ data: socketRows }, { count: catalogCount }, addedComponentResult] = await Promise.all([
    supabase
      .from("socket_catalog")
      .select("manufacturer, socket")
      .order("manufacturer")
      .order("sort_order"),
    supabase.from("hardware_catalog").select("id", { count: "exact", head: true }),
    validAddedId
      ? supabase
          .from("components")
          .select("id, category, manufacturer, name, model, description")
          .eq("id", validAddedId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const addedComponentTitle = addedComponentResult.data
    ? formatComponentTitle(addedComponentResult.data)
    : null;

  const socketChoices: { Intel: string[]; AMD: string[] } = { Intel: [], AMD: [] };
  for (const row of (socketRows ?? []) as Array<{ manufacturer: string; socket: string }>) {
    if (
      (row.manufacturer === "Intel" || row.manufacturer === "AMD") &&
      !socketChoices[row.manufacturer].includes(row.socket)
    ) {
      socketChoices[row.manufacturer].push(row.socket);
    }
  }
  if (!socketChoices.Intel.length || !socketChoices.AMD.length) {
    socketChoices.Intel = [...defaultSocketChoices.Intel];
    socketChoices.AMD = [...defaultSocketChoices.AMD];
  }

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">INVENTÁRIO</p>
          <h1 className="page-title">Cadastrar componente</h1>
          <p className="page-description">
            Registre os dados conhecidos. A compatibilidade tratará informações ausentes como
            desconhecidas, sem presumir que a peça funciona.
          </p>
        </div>
        <Link className="button button-secondary" href="/estoque">
          Voltar ao estoque
        </Link>
      </section>

      {created === "1" ? (
        <section className="panel panel-padded border-[var(--accent)] bg-[var(--accent-bg)]">
          <p role="status" className="text-base font-bold text-[var(--accent-text)]">
            Componente cadastrado com sucesso. Deseja cadastrar mais algum?
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link className="button button-primary" href="/estoque/novo">
              Cadastrar outro componente
            </Link>
            <Link className="button button-secondary" href="/estoque">
              Retornar ao estoque
            </Link>
          </div>
        </section>
      ) : added === "1" ? (
        <section className="panel panel-padded border-[var(--accent)] bg-[var(--accent-bg)]">
          <p role="status" className="text-base font-bold text-[var(--accent-text)]">
            {parsedAddedQty
              ? `Soma confirmada: +${parsedAddedQty} ${parsedAddedQty === 1 ? "unidade adicionada" : "unidades adicionadas"}`
              : "Quantidade adicionada com sucesso"}
            {addedComponentTitle ? ` em ${addedComponentTitle}.` : " à peça existente."}
          </p>
          <p className="mt-1 text-xs text-[var(--ink-soft)]">
            O estoque e o registro de auditoria foram atualizados sem duplicar o cadastro.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {validAddedId ? (
              <Link className="button button-primary" href={`/estoque/${validAddedId}`}>
                Ver peça e lotes
              </Link>
            ) : null}
            <Link className="button button-secondary" href="/estoque/novo">
              Cadastrar ou somar outra peça
            </Link>
            <Link className="button button-secondary" href="/estoque">
              Retornar ao estoque
            </Link>
          </div>
        </section>
      ) : (
        <>
          {error ? (
            <p role="alert" className="alert-banner alert-error">
              {errors[error] ?? "Não foi possível cadastrar o componente."}
            </p>
          ) : null}
          <ComponentForm
            action={createComponent}
            catalogCount={catalogCount ?? 0}
            quickAddAction={quickAddStock}
            socketChoicesByManufacturer={socketChoices}
          />
        </>
      )}
    </div>
  );
}
