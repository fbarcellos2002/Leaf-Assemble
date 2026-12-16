"use client";

import { useState } from "react";

import { createBuild, updateBuild } from "../actions";

type Props = { buildId?: string; initialName?: string; initialNotes?: string };

export function WorkstationForm({ buildId, initialName = "", initialNotes = "" }: Props) {
  const isEditing = Boolean(buildId);
  const [hasObservations, setHasObservations] = useState(Boolean(initialNotes));

  return (
    <form
      action={isEditing ? updateBuild : createBuild}
      className={isEditing ? "space-y-4" : "panel panel-padded space-y-5"}
    >
      {buildId ? <input name="buildId" type="hidden" value={buildId} /> : null}
      <label className="leaf-label" htmlFor="workstation-name">
        Nome da workstation
        <input
          className="leaf-input"
          defaultValue={initialName}
          id="workstation-name"
          maxLength={100}
          name="name"
          placeholder="Ex.: Workstation Engenharia 01"
          required
        />
      </label>

      <div className="space-y-3">
        <label className="flex w-fit cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink-soft)]">
          <input
            checked={hasObservations}
            className="size-4 accent-[var(--green-700)]"
            name="hasObservations"
            onChange={(event) => setHasObservations(event.target.checked)}
            type="checkbox"
          />
          Adicionar observações
        </label>
        {hasObservations ? (
          <label className="leaf-label" htmlFor="workstation-notes">
            Descrição das observações
            <textarea
              className="leaf-textarea"
              defaultValue={initialNotes}
              id="workstation-notes"
              maxLength={1000}
              name="notes"
              required
              rows={3}
            />
          </label>
        ) : null}
      </div>

      <button className="button button-primary h-[42px] px-5" type="submit">
        {isEditing ? "Salvar cadastro" : "Iniciar nova montagem"}
      </button>
    </form>
  );
}
