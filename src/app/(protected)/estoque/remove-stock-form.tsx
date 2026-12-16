"use client";

import type { FormEvent } from "react";

type Props = {
  action: (formData: FormData) => Promise<void>;
  componentId: string;
  lotId: string;
  lotLabel: string;
  availableQuantity: number;
};

export function RemoveStockForm({
  action,
  componentId,
  lotId,
  lotLabel,
  availableQuantity,
}: Props) {
  function confirmFullRemoval(event: FormEvent<HTMLFormElement>) {
    const quantity = Number(new FormData(event.currentTarget).get("quantity"));
    if (quantity !== availableQuantity) return;

    const confirmed = window.confirm(
      `Tem certeza de que quer remover todas as ${availableQuantity} unidades disponíveis do lote ${lotLabel}? Depois da remoção, esta peça ficará na aba Indisponíveis.`,
    );
    if (!confirmed) event.preventDefault();
  }

  return (
    <form action={action} className="flex items-center gap-2" onSubmit={confirmFullRemoval}>
      <input name="componentId" type="hidden" value={componentId} />
      <input name="lotId" type="hidden" value={lotId} />
      <input
        aria-label={`Quantidade a remover de ${lotLabel}`}
        className="leaf-input h-9 w-20 px-2"
        max={availableQuantity}
        min="1"
        name="quantity"
        required
        type="number"
      />
      <button className="button button-danger-subtle min-h-9 px-3 text-xs" type="submit">
        Remover
      </button>
    </form>
  );
}
