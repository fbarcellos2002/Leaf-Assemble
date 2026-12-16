import type { Metadata } from "next";
import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";

import { requestPasswordReset } from "./actions";

export const metadata: Metadata = {
  title: "Recuperar senha",
};

type Props = { searchParams: Promise<{ error?: string; status?: string }> };

export default async function ForgotPasswordPage({ searchParams }: Props) {
  const { error, status } = await searchParams;

  return (
    <main className="login-page">
      <section aria-labelledby="forgot-title" className="login-card">
        <BrandLogo className="login-brand" href="/login" />
        <div>
          <p className="eyebrow">RECUPERAÇÃO DE ACESSO</p>
          <h1 id="forgot-title" className="page-title">
            Recuperar senha
          </h1>
          <p className="page-description">
            Informe o e-mail da sua conta. Por segurança, não confirmamos se o endereço está
            cadastrado; confira também a pasta de spam.
          </p>
        </div>

        {status === "sent" ? (
          <p role="status" className="alert-banner alert-success mt-5">
            Se houver uma conta ativa com esse e-mail, você receberá as instruções em instantes.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="alert-banner alert-error mt-5">
            {error === "send-failed"
              ? "Não foi possível enviar o e-mail agora. Confira a configuração de e-mail do Supabase e tente novamente."
              : error === "setup"
                ? "A conexão com o Supabase ainda não está configurada neste ambiente."
                : "Informe um e-mail válido."}
          </p>
        ) : null}

        <form action={requestPasswordReset} className="mt-6 flex flex-col gap-4">
          <label className="leaf-label">
            E-mail
            <input
              autoComplete="email"
              className="leaf-input"
              maxLength={254}
              name="email"
              placeholder="nome@empresa.com.br"
              required
              type="email"
            />
          </label>
          <button className="button button-primary h-[42px] w-full" type="submit">
            Enviar instruções
          </button>
        </form>

        <p className="mt-5 text-center text-xs">
          <Link className="font-semibold text-[var(--green-800)] hover:underline" href="/login">
            Voltar ao login
          </Link>
        </p>
      </section>
    </main>
  );
}
