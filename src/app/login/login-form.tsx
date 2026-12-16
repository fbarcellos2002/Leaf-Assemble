"use client";

import Link from "next/link";
import { useFormStatus } from "react-dom";

type Props = { action: (formData: FormData) => Promise<void>; version: string };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      className="button button-primary h-[42px] w-full"
      disabled={pending}
      type="submit"
    >
      {pending ? "Entrando…" : "Entrar"}
    </button>
  );
}

export function LoginForm({ action, version }: Props) {
  return (
    <>
      <form action={action} autoComplete="on" className="mt-6 flex flex-col gap-4">
        <label className="leaf-label">
          E-mail
          <input
            autoComplete="username"
            className="leaf-input"
            maxLength={254}
            name="email"
            placeholder="nome@empresa.com.br"
            required
            type="email"
          />
        </label>
        <label className="leaf-label">
          Senha
          <input
            autoComplete="current-password"
            className="leaf-input"
            maxLength={128}
            name="password"
            placeholder="Digite sua senha"
            required
            type="password"
          />
        </label>
        <div className="-mt-1 flex justify-end">
          <Link
            className="text-xs font-semibold text-[var(--green-800)] hover:underline"
            href="/forgot-password"
          >
            Esqueci minha senha
          </Link>
        </div>
        <SubmitButton />
      </form>
      <p className="mt-4 text-center text-[11px] text-[var(--muted)] tabular-nums">
        Leaf Assemble · v{version}
      </p>
    </>
  );
}
