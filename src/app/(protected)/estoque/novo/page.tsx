import type { Metadata } from "next";
import Link from "next/link";

import { requireAdminProfile } from "@/lib/auth/profile";
import { socketChoicesByManufacturer as defaultSocketChoices } from "@/lib/inventory/specs";
import { createClient } from "@/lib/supabase/server";

import { createComponent } from "../actions";
import { ComponentForm } from "../component-form";

export const metadata: Metadata = {
  title: "Cadastrar componente",
};

type Props = { searchParams: Promise<{ error?: string; created?: string }> };

const errors: Record<string, string> = {
  "invalid-input": "Confira os campos obrigatórios e os valores informados.",
  "invalid-specs":
    "Revise as especificações técnicas, selecione um socket disponível e confira se os valores numéricos e as listas estão corretos.",
  "save-failed": "Não foi possível salvar o componente. Verifique o banco e tente novamente.",
};

export default async function NewComponentPage({ searchParams }: Props) {
  await requireAdminProfile();
  const { error, created } = await searchParams;
  const supabase = await createClient();
  const [{ data: socketRows }, { count: catalogCount }] = await Promise.all([
    supabase
      .from("socket_catalog")
      .select("manufacturer, socket")
      .order("manufacturer")
      .order("sort_order"),
    supabase.from("hardware_catalog").select("id", { count: "exact", head: true }),
  ]);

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
            socketChoicesByManufacturer={socketChoices}
          />
        </>
      )}
    </div>
  );
}
