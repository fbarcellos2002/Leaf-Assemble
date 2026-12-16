import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/icon";
import {
  maximumPasswordLength,
  minimumPasswordLength,
  passwordPolicyMessage,
  passwordPolicyPattern,
} from "@/lib/auth/password-policy";
import { requireActiveProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

import { createUser } from "./actions";
import { UserDirectory, type UserRecord } from "./user-directory";

export const metadata: Metadata = {
  title: "Usuários",
};

type Props = { searchParams: Promise<{ error?: string; notice?: string }> };

const errorMessages: Record<string, string> = {
  "invalid-input": `Confira os dados. ${passwordPolicyMessage}`,
  "admin-key": "Configure SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY) no ambiente da aplicação.",
  "email-exists": "Já existe uma conta com esse e-mail.",
  "auth-rate-limit": "O Supabase limitou temporariamente os cadastros. Aguarde um pouco e tente novamente.",
  "auth-database": "O Supabase Auth recusou o cadastro. Confira as migrations e os logs do servidor.",
  "create-failed": "Não foi possível cadastrar a conta. Confira a chave administrativa do Supabase.",
  "profile-failed": "A conta Auth foi iniciada, mas o perfil não foi configurado. Confira as migrations do Supabase.",
  "update-failed": "Não foi possível salvar. Verifique se o administrador protegido continua ativo.",
  "delete-self": "Você não pode remover a própria conta enquanto estiver usando o sistema.",
  "delete-protected": "O administrador principal protegido não pode ser removido.",
  "delete-last-admin": "O sistema precisa manter ao menos um administrador ativo.",
  "delete-not-found": "Essa conta já foi removida ou não existe mais.",
  "delete-migration": "A função de remoção ainda não está instalada no Supabase. Aplique a migration 20260927010000_admin_user_removal.sql.",
  "delete-failed": "Não foi possível remover a conta.",
  "password-invalid": `As senhas devem ser iguais. ${passwordPolicyMessage}`,
  "password-update-failed": "Não foi possível alterar a senha. Tente novamente.",
  "directory-unavailable": "Não foi possível carregar a lista de usuários. A migration do diretório pode ainda não ter sido aplicada.",
};

export default async function UsersPage({ searchParams }: Props) {
  const currentProfile = await requireActiveProfile();
  const isAdmin = currentProfile.role === "ADMIN";
  const { error, notice } = await searchParams;
  const supabase = await createClient();
  let users: UserRecord[] = [];
  let loadError = false;

  if (isAdmin) {
    const { data, error: queryError } = await supabase
      .from("profiles")
      .select("id, auth_user_id, email, name, role, is_active, is_protected, created_at, last_login_at")
      .order("created_at", { ascending: false });

    loadError = Boolean(queryError);
    users = (data ?? []).map((profile) => ({
      id: profile.id,
      authUserId: profile.auth_user_id,
      email: profile.email,
      name: profile.name,
      role: profile.role,
      isActive: profile.is_active,
      isProtected: profile.is_protected,
      createdAt: profile.created_at,
      lastLoginAt: profile.last_login_at,
    }));
  } else {
    const [{ data: directory, error: directoryError }, { data: ownProfile, error: ownError }] =
      await Promise.all([
        supabase.rpc("user_directory"),
        supabase
          .from("profiles")
          .select("id, auth_user_id, email, name, role, is_active, is_protected, created_at, last_login_at")
          .eq("auth_user_id", currentProfile.auth_user_id)
          .maybeSingle(),
      ]);

    loadError = Boolean(directoryError || ownError || !ownProfile);
    const directoryProfiles = (directory ?? []) as Array<Pick<UserRecord, "id" | "name" | "role">>;
    users = directoryProfiles.map((profile) => ({
      id: profile.id,
      authUserId: null,
      email: null,
      name: profile.name,
      role: profile.role,
      isActive: null,
      isProtected: false,
      createdAt: null,
      lastLoginAt: null,
    }));

    if (ownProfile) {
      users = users.map((user) =>
        user.id === ownProfile.id
          ? {
              ...user,
              authUserId: ownProfile.auth_user_id,
              email: ownProfile.email,
              isActive: ownProfile.is_active,
              isProtected: ownProfile.is_protected,
              createdAt: ownProfile.created_at,
              lastLoginAt: ownProfile.last_login_at,
            }
          : user,
      );
    }
  }

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">ADMINISTRAÇÃO</p>
          <h1 className="page-title">Usuários</h1>
          <p className="page-description">
            {isAdmin
              ? "Consulte e gerencie as contas cadastradas e suas permissões."
              : "Consulte os usuários e gerencie os dados e a senha da sua conta."}
          </p>
        </div>
        {isAdmin ? (
          <Link className="button button-secondary" href="/auditoria">
            <Icon name="clipboard" size={16} />
            Abrir auditoria
          </Link>
        ) : null}
      </section>

      {error ? (
        <p role="alert" className="alert-banner alert-error">
          {errorMessages[error] ?? "Ocorreu um erro ao processar a solicitação."}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="alert-banner alert-success">
          {notice === "created"
            ? "Conta cadastrada. Nenhum e-mail foi enviado."
            : notice === "deleted"
              ? "Conta removida e ação registrada na auditoria."
              : notice === "password-updated"
                ? "Sua senha foi alterada."
                : "Alterações salvas."}
        </p>
      ) : null}
      {loadError ? (
        <p role="alert" className="alert-banner alert-error">
          {errorMessages["directory-unavailable"]}
        </p>
      ) : null}

      {isAdmin ? (
        <details className="panel panel-padded">
          <summary className="cursor-pointer text-sm font-bold text-[var(--ink-strong)]">
            Cadastrar novo usuário
          </summary>
          <p className="mt-2.5 text-xs leading-5 text-[var(--muted)]">{passwordPolicyMessage}</p>
          <form action={createUser} className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <label className="leaf-label">
              Nome
              <input className="leaf-input" maxLength={80} minLength={2} name="name" required />
            </label>
            <label className="leaf-label">
              E-mail para login
              <input autoComplete="off" className="leaf-input" name="email" required type="email" />
            </label>
            <label className="leaf-label">
              Senha inicial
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
              Perfil
              <select className="leaf-select" defaultValue="VISITANTE" name="role">
                <option value="VISITANTE">Visitante</option>
                <option value="ADMIN">Administrador</option>
              </select>
            </label>
            <button className="button button-primary mt-auto h-[42px]" type="submit">
              Cadastrar conta
            </button>
          </form>
        </details>
      ) : null}

      <UserDirectory
        currentUserId={currentProfile.auth_user_id}
        isAdmin={isAdmin}
        users={users}
      />
    </div>
  );
}
