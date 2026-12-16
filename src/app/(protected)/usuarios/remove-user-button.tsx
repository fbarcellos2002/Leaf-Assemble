"use client";

import { deleteUser } from "./actions";

type Props = { name: string };

export function RemoveUserButton({ name }: Props) {
  return (
    <button
      className="button button-danger-subtle min-h-9 px-3.5 text-xs"
      formAction={deleteUser}
      formNoValidate
      onClick={(event) => {
        if (!window.confirm(`Remover a conta de ${name}? Esta ação não pode ser desfeita.`)) {
          event.preventDefault();
        }
      }}
      type="submit"
    >
      Remover conta
    </button>
  );
}
