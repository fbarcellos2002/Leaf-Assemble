import type { Metadata } from "next";

import { BrandLogo } from "@/components/brand-logo";
import { appVersion } from "@/lib/app-version";

import { signIn } from "./actions";
import { ClearSessionActivity } from "./clear-session-activity";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Acessar",
};

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

const messages: Record<string, string> = {
  credentials: "E-mail ou senha inválidos. Confira os dados e tente novamente.",
  "invalid-input": "Informe um e-mail válido e a sua senha.",
  setup: "A conexão com o Supabase ainda não foi configurada neste ambiente.",
  inactive: "Esta conta está inativa. Peça ajuda a um administrador.",
  "session-timeout": "Você foi desconectado após 30 minutos sem atividade.",
  "session-closed": "Sua sessão foi encerrada. Entre novamente para continuar.",
  forbidden: "Seu perfil não tem permissão para acessar essa área.",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;

  return (
    <main className="login-page">
      <ClearSessionActivity />
      <section aria-labelledby="login-title" className="login-card">
        <div className="flex flex-col items-center text-center">
          <BrandLogo className="login-brand !mb-5" />
          <p className="eyebrow">INVENTÁRIO E MONTAGEM DE PCS</p>
          <h1 id="login-title" className="page-title">
            Entrar na sua conta
          </h1>
          <p className="page-description">
            Acesse com seu e-mail e senha para gerenciar o estoque e montar workstations.
          </p>
        </div>

        {error ? (
          <p role="alert" className="alert-banner alert-error mt-5">
            {messages[error] ?? "Não foi possível entrar. Tente novamente."}
          </p>
        ) : null}

        <LoginForm action={signIn} version={appVersion} />

        <p className="login-footnote">
          Acesso protegido. Toda atividade de estoque, reservas e gestão de contas é registrada na
          trilha de auditoria.
        </p>
      </section>
    </main>
  );
}
