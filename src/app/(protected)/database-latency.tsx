"use client";

import { useCallback, useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";

type Props = { authUserId: string; compact?: boolean };
type PingState =
  | { status: "checking" }
  | { status: "ok"; latencyMs: number }
  | { status: "error" };

export function DatabaseLatency({ authUserId, compact = false }: Props) {
  const [ping, setPing] = useState<PingState>({ status: "checking" });

  const measureLatency = useCallback(async () => {
    setPing({ status: "checking" });
    const startedAt = performance.now();

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("profiles")
        .select("id")
        .eq("auth_user_id", authUserId)
        .maybeSingle();
      const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));

      if (error || !data) {
        setPing({ status: "error" });
        return;
      }

      setPing({ status: "ok", latencyMs });
    } catch {
      setPing({ status: "error" });
    }
  }, [authUserId]);

  useEffect(() => {
    const initialPingId = window.setTimeout(() => void measureLatency(), 0);
    const intervalId = window.setInterval(() => void measureLatency(), 30_000);
    return () => {
      window.clearTimeout(initialPingId);
      window.clearInterval(intervalId);
    };
  }, [measureLatency]);

  const label =
    ping.status === "checking"
      ? "Banco: medindo…"
      : ping.status === "ok"
        ? `Banco: ${ping.latencyMs} ms`
        : "Banco indisponível";

  const dotColor =
    ping.status === "ok"
      ? "bg-[#4a9872]"
      : ping.status === "error"
        ? "bg-[#cf6958]"
        : "bg-[#d9ae5b]";

  return (
    <button
      aria-label={`${label}. Clique para medir novamente.`}
      className="sidebar-utility-btn disabled:cursor-wait disabled:opacity-70"
      disabled={ping.status === "checking"}
      onClick={() => void measureLatency()}
      title="Tempo de ida e volta de uma consulta autenticada ao Supabase, medido no navegador. Atualiza a cada 30 segundos."
      type="button"
    >
      <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dotColor}`} />
      <span aria-live="polite" className={`tabular-nums ${compact ? "lg:hidden" : ""}`}>
        {label}
      </span>
    </button>
  );
}
