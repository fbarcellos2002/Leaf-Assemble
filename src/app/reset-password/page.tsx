import type { Metadata } from "next";
import Link from "next/link";

import { BrandLogo } from "@/components/brand-logo";
import {
  maximumPasswordLength,
  minimumPasswordLength,
  passwordPolicyMessage,
  passwordPolicyPattern,
} from "@/lib/auth/password-policy";

import { updatePassword } from "./actions";

export const metadata: Metadata = {
  title: "Nova senha",
};

type Props = { searchParams: Promise<{ error?: string }> };

export default async function ResetPasswordPage({ searchParams }: Props) {
  const { error } = await searchParams;

  return (
    <main className="login-page">
      <section aria-labelledby="reset-title" className="login-card">
        <BrandLogo className="login-brand" href="/login" />
        <div>
          <p className="eyebrow">REDEFINIÇÃO DE SENHA</p>
          <h1 id="reset-title" className="page-title">
            Defina uma nova senha
          </h1>
          <p className="page-description">{passwordPolicyMessage}</p>
        </div>

        {error ? (
          <p role="alert" className="alert-banner alert-error mt-5">
            {error === "invalid-password"
              ? `As senhas devem ser iguais. ${passwordPolicyMessage}`
              : "Não foi possível atualizar a senha. Solicite um novo link."}
          </p>
        ) : null}

        <form action={updatePassword} className="mt-6 flex flex-col gap-4">
          <label className="leaf-label">
            Nova senha
            <input
              autoComplete="new-password"
              className="leaf-input"
              maxLength={maximumPasswordLength}
              minLength={minimumPasswordLength}
              name="password"
              pattern={passwordPolicyPattern}
              required
              title={passwordPolicyMessage}
              type="password"
            />
          </label>
          <label className="leaf-label">
            Confirmar nova senha
            <input
              autoComplete="new-password"
              className="leaf-input"
              maxLength={maximumPasswordLength}
              minLength={minimumPasswordLength}
              name="confirmation"
              required
              type="password"
            />
          </label>
          <button className="button button-primary h-[42px] w-full" type="submit">
            Salvar nova senha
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
