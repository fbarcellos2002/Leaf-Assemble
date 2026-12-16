"use client";

import { removeBuild } from "./actions";

export function RemoveBuildForm({
  buildId,
  buildName,
  isCompleted = false,
}: {
  buildId: string;
  buildName: string;
  isCompleted?: boolean;
}) {
  return (
    <form
      action={removeBuild}
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Confirma a remoção de “${buildName}”? As peças reservadas serão devolvidas ao estoque.`,
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input name="buildId" type="hidden" value={buildId} />
      {isCompleted ? <input name="tab" type="hidden" value="completed" /> : null}
      <button className="button button-danger-subtle min-h-8 px-3 text-xs" type="submit">
        Remover
      </button>
    </form>
  );
}
