"use client";

import { useEffect, useState } from "react";

import { Icon } from "@/components/icon";
import {
  maximumPasswordLength,
  minimumPasswordLength,
  passwordPolicyMessage,
  passwordPolicyPattern,
} from "@/lib/auth/password-policy";

import { deleteUser, updateOwnPassword, updateUser } from "./actions";
import { RemoveUserButton } from "./remove-user-button";

export type UserRecord = {
  id: string;
  authUserId: string | null;
  email: string | null;
  name: string;
  role: "ADMIN" | "VISITANTE";
  isActive: boolean | null;
  isProtected: boolean;
  createdAt: string | null;
  lastLoginAt: string | null;
};

type Props = {
  users: UserRecord[];
  currentUserId: string;
  isAdmin: boolean;
};

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

function formatDate(value: string | null) {
  return value ? dateFormatter.format(new Date(value)) : "Nunca acessou";
}

function roleLabel(role: UserRecord["role"]) {
  return role === "ADMIN" ? "Administrador" : "Visitante";
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold tracking-wide text-[var(--muted)] uppercase">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-[var(--ink-strong)]">{value}</dd>
    </div>
  );
}

export function UserDirectory({ users, currentUserId, isAdmin }: Props) {
  const [viewing, setViewing] = useState<UserRecord | null>(null);
  const [editing, setEditing] = useState<UserRecord | null>(null);
  const isModalOpen = Boolean(viewing || editing);

  useEffect(() => {
    if (!isModalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setViewing(null);
        setEditing(null);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [isModalOpen]);

  return (
    <section className="panel overflow-hidden">
      <div className="panel-heading border-b border-[var(--line-soft)] px-5 py-4">
        <div>
          <p className="panel-kicker">CONTAS</p>
          <h2>Contas cadastradas</h2>
        </div>
        <span className="status-pill status-neutral">{users.length} usuário(s)</span>
      </div>

      <ul className="divide-y divide-[var(--line-soft)]">
        {users.map((user) => {
          const isSelf = user.authUserId === currentUserId;
          const canView = isAdmin || isSelf;

          return (
            <li
              key={user.id}
              className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="break-words text-sm font-semibold text-[var(--ink-strong)]">
                    {user.name}
                  </p>
                  {isSelf ? <span className="status-pill status-info">Você</span> : null}
                  {user.isActive === false ? (
                    <span className="status-pill status-danger">Inativo</span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {roleLabel(user.role)}
                  {user.email ? ` · ${user.email}` : ""}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {canView ? (
                  <button
                    className="button button-secondary min-h-9 px-3 text-xs"
                    onClick={() => {
                      setEditing(null);
                      setViewing(user);
                    }}
                    type="button"
                  >
                    Visualizar
                  </button>
                ) : (
                  <span className="px-2 text-xs text-[var(--muted)]">Dados privados</span>
                )}
                {isAdmin ? (
                  <button
                    className="button button-primary min-h-9 px-3 text-xs"
                    onClick={() => {
                      setViewing(null);
                      setEditing(user);
                    }}
                    type="button"
                  >
                    Editar
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
        {users.length === 0 ? (
          <li className="px-5 py-8 text-sm text-[var(--muted)]">Nenhuma conta cadastrada.</li>
        ) : null}
      </ul>

      {viewing ? (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewing(null);
          }}
        >
          <section
            aria-labelledby="user-details-title"
            aria-modal="true"
            className="create-modal"
            role="dialog"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">DADOS DA CONTA</p>
                <h2
                  className="break-words text-xl font-bold text-[var(--ink-strong)]"
                  id="user-details-title"
                >
                  {viewing.name}
                </h2>
              </div>
              <button
                aria-label="Fechar"
                className="icon-button"
                onClick={() => setViewing(null)}
                type="button"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field label="Perfil" value={roleLabel(viewing.role)} />
              {viewing.email ? <Field label="E-mail de login" value={viewing.email} /> : null}
              {viewing.isActive !== null ? (
                <Field label="Acesso" value={viewing.isActive ? "Ativo" : "Inativo"} />
              ) : null}
              {viewing.isProtected ? (
                <Field label="Proteção" value="Administrador protegido" />
              ) : null}
              {viewing.createdAt ? (
                <Field
                  label="Cadastrado em"
                  value={dateFormatter.format(new Date(viewing.createdAt))}
                />
              ) : null}
              {viewing.authUserId ? (
                <Field label="Último acesso" value={formatDate(viewing.lastLoginAt)} />
              ) : null}
            </dl>

            {viewing.authUserId === currentUserId ? (
              <form
                action={updateOwnPassword}
                className="mt-6 border-t border-[var(--line-soft)] pt-5"
              >
                <h3 className="text-sm font-bold text-[var(--ink-strong)]">Alterar minha senha</h3>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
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
                    Confirmar senha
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
                </div>
                <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                  {passwordPolicyMessage}
                </p>
                <button className="button button-primary mt-4" type="submit">
                  Salvar nova senha
                </button>
              </form>
            ) : null}
          </section>
        </div>
      ) : null}

      {editing ? (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setEditing(null);
          }}
        >
          <section
            aria-labelledby="edit-user-title"
            aria-modal="true"
            className="create-modal"
            role="dialog"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">GERENCIAR CONTA</p>
                <h2
                  className="break-words text-xl font-bold text-[var(--ink-strong)]"
                  id="edit-user-title"
                >
                  {editing.name}
                </h2>
              </div>
              <button
                aria-label="Fechar"
                className="icon-button"
                onClick={() => setEditing(null)}
                type="button"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form action={updateUser} className="mt-5 grid gap-4 sm:grid-cols-2">
              <input name="authUserId" type="hidden" value={editing.authUserId ?? ""} />
              <label className="leaf-label">
                Nome
                <input
                  className="leaf-input"
                  defaultValue={editing.name}
                  maxLength={80}
                  minLength={2}
                  name="name"
                  required
                />
              </label>
              <div className="leaf-label">
                <span>E-mail de login</span>
                <p className="flex min-h-[42px] items-center break-all rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 text-xs font-normal text-[var(--ink-soft)]">
                  {editing.email}
                </p>
              </div>
              {editing.isProtected ? (
                <>
                  <input name="role" type="hidden" value={editing.role} />
                  <input name="isActive" type="hidden" value={String(editing.isActive)} />
                  <p className="self-end pb-2 text-xs font-semibold text-[var(--green-800)] sm:col-span-2">
                    Administrador protegido (não pode ter papel alterado nem ser desativado).
                  </p>
                </>
              ) : (
                <>
                  <label className="leaf-label">
                    Perfil
                    <select className="leaf-select" defaultValue={editing.role} name="role">
                      <option value="VISITANTE">Visitante</option>
                      <option value="ADMIN">Administrador</option>
                    </select>
                  </label>
                  <label className="leaf-label">
                    Acesso
                    <select
                      className="leaf-select"
                      defaultValue={String(editing.isActive)}
                      name="isActive"
                    >
                      <option value="true">Ativo</option>
                      <option value="false">Inativo</option>
                    </select>
                  </label>
                </>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line-soft)] pt-4 sm:col-span-2">
                <p className="text-xs text-[var(--muted)]">
                  Último acesso: {formatDate(editing.lastLoginAt)}
                </p>
                <button className="button button-primary" type="submit">
                  Salvar alterações
                </button>
              </div>
            </form>

            {!editing.isProtected ? (
              <form
                action={deleteUser}
                className="mt-4 flex justify-end border-t border-[var(--line-soft)] pt-4"
              >
                <input name="authUserId" type="hidden" value={editing.authUserId ?? ""} />
                <RemoveUserButton name={editing.name} />
              </form>
            ) : null}
          </section>
        </div>
      ) : null}
    </section>
  );
}
