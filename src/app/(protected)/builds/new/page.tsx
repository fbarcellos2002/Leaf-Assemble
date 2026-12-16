import type { Metadata } from "next";
import Link from "next/link";

import { WorkstationForm } from "./new-build-form";

export const metadata: Metadata = {
  title: "Nova montagem",
};

type Props = { searchParams: Promise<{ error?: string }> };

export default async function NewBuildPage({ searchParams }: Props) {
  const { error } = await searchParams;
  return (
    <div className="page-stack mx-auto max-w-2xl">
      <div>
        <Link className="text-xs font-semibold text-[var(--green-700)] hover:underline" href="/builds">
          ← Voltar para Montar
        </Link>
      </div>

      <section className="page-header">
        <div>
          <p className="eyebrow">COMPUTADORES</p>
          <h1 className="page-title">Iniciar nova montagem</h1>
          <p className="page-description">
            Dê um nome à workstation e depois escolha os componentes disponíveis no estoque.
          </p>
        </div>
      </section>

      {error === "name-taken" ? (
        <p role="alert" className="alert-banner alert-error">
          Já existe uma montagem com esse nome. Escolha outro nome.
        </p>
      ) : null}
      {error && error !== "name-taken" ? (
        <p role="alert" className="alert-banner alert-error">
          Informe um nome válido e, se marcar observações, preencha a descrição.
        </p>
      ) : null}

      <WorkstationForm />
    </div>
  );
}
