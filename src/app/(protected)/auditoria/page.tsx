import type { Metadata } from "next";

import { requireAdminProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Auditoria",
};

type Props = { searchParams: Promise<{ action?: string; entity?: string }> };

const actionLabels: Record<string, string> = {
  "auth.login": "Login",
  "user.created": "Usuário cadastrado",
  "user.updated": "Usuário atualizado",
  "user.activated": "Usuário ativado",
  "user.deactivated": "Usuário desativado",
  "user.role_changed": "Perfil alterado",
  "user.deleted": "Usuário removido",
  "component.created": "Componente cadastrado",
  "inventory.received": "Entrada de estoque",
  "inventory.removed": "Estoque removido",
  "inventory.reserved": "Estoque reservado",
  "inventory.released": "Reserva liberada",
  "build.created": "Build criado",
  "build.updated": "Computador atualizado",
  "build.removed": "Computador removido",
  "build.cancelled": "Build cancelado",
  "build.completed": "Build concluído",
};

function summarize(value: unknown) {
  if (!value) return "—";
  const json = JSON.stringify(value);
  return json.length > 180 ? `${json.slice(0, 177)}…` : json;
}

export default async function AuditPage({ searchParams }: Props) {
  await requireAdminProfile();
  const params = await searchParams;
  const action = params.action?.slice(0, 80) ?? "";
  const entity = params.entity?.slice(0, 40) ?? "";
  const supabase = await createClient();

  let query = supabase
    .from("audit_logs")
    .select("id, user_id, action, entity_type, entity_id, old_data, new_data, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (action) query = query.eq("action", action);
  if (entity) query = query.eq("entity_type", entity);
  const { data: logs, error } = await query;

  const actorIds = [...new Set((logs ?? []).flatMap((log) => (log.user_id ? [log.user_id] : [])))];
  const { data: actors } = actorIds.length
    ? await supabase.from("profiles").select("id, name, email").in("id", actorIds)
    : { data: [] };
  const actorRows = (actors ?? []) as Array<{ id: string; name: string; email: string }>;
  const actorById = new Map<string, { id: string; name: string; email: string }>(
    actorRows.map((actor) => [actor.id, actor]),
  );

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">ADMINISTRAÇÃO</p>
          <h1 className="page-title">Auditoria</h1>
          <p className="page-description">
            Trilha de ações administrativas, movimentações de estoque e eventos de montagem.
            Exibindo até 100 registros mais recentes.
          </p>
        </div>
      </section>

      <form className="panel flex flex-col gap-3 p-4 sm:flex-row">
        <select
          aria-label="Filtrar por entidade"
          className="leaf-select sm:w-52"
          defaultValue={entity}
          name="entity"
        >
          <option value="">Todas as entidades</option>
          <option value="profile">Usuários</option>
          <option value="component">Componentes</option>
          <option value="component_lot">Lotes</option>
          <option value="build">Builds</option>
          <option value="build_component">Reservas</option>
        </select>
        <input
          aria-label="Filtrar por ação exata"
          className="leaf-input flex-1"
          defaultValue={action}
          name="action"
          placeholder="Ação exata (ex.: inventory.received)"
        />
        <button className="button button-secondary h-[42px] px-5" type="submit">
          Filtrar
        </button>
      </form>

      {error ? (
        <p role="alert" className="alert-banner alert-error">
          Não foi possível consultar a auditoria.
        </p>
      ) : null}

      <section className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="records-table min-w-[900px]">
            <thead>
              <tr>
                <th>Data</th>
                <th>Usuário</th>
                <th>Ação</th>
                <th>Entidade</th>
                <th>Identificador</th>
                <th>Dados registrados</th>
              </tr>
            </thead>
            <tbody>
              {(logs ?? []).map((log) => {
                const actor = log.user_id ? actorById.get(log.user_id) : undefined;
                return (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap text-xs tabular-nums">
                      {new Date(log.created_at).toLocaleString("pt-BR")}
                    </td>
                    <td>
                      <span className="font-semibold text-[var(--ink-strong)]">
                        {actor?.name ?? "Usuário removido"}
                      </span>
                      <span className="mt-0.5 block text-xs text-[var(--muted)]">
                        {actor?.email ?? "—"}
                      </span>
                    </td>
                    <td>
                      <span className="status-pill status-neutral">
                        {actionLabels[log.action] ?? log.action}
                      </span>
                    </td>
                    <td className="text-xs">{log.entity_type}</td>
                    <td className="font-mono text-xs text-[var(--muted)]">
                      {log.entity_id ?? "—"}
                    </td>
                    <td
                      className="max-w-xs truncate text-xs text-[var(--muted)]"
                      title={summarize(log.new_data ?? log.old_data)}
                    >
                      {summarize(log.new_data ?? log.old_data)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!error && logs?.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-[var(--muted)]">
            Nenhum evento registrado.
          </p>
        ) : null}
      </section>
    </div>
  );
}
