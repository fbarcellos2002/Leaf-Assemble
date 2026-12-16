"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  sessionActivityKeyPrefix,
  sessionActivityWriteIntervalMs,
  sessionInactivityTimeoutMs,
  sessionInactivityWarningMs,
} from "@/lib/auth/session-policy";

const warningDurationSeconds = Math.ceil(
  (sessionInactivityTimeoutMs - sessionInactivityWarningMs) / 1000,
);

export function SessionInactivityTimeout({ authUserId }: { authUserId: string }) {
  const router = useRouter();
  const signingOutRef = useRef(false);
  const dialogRef = useRef<HTMLElement | null>(null);
  const [showWarning, setShowWarning] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(warningDurationSeconds);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const signOutNow = useCallback(
    (reason: "idle" | "manual") => {
      if (signingOutRef.current) return;
      signingOutRef.current = true;
      setIsSigningOut(true);
      try {
        window.localStorage.removeItem(`${sessionActivityKeyPrefix}${authUserId}`);
      } catch {
        // Private browsing may disable storage; the server route still clears cookies.
      }
      router.replace(reason === "idle" ? "/auth/signout?reason=idle" : "/auth/signout");
    },
    [authUserId, router],
  );

  useEffect(() => {
    const key = `${sessionActivityKeyPrefix}${authUserId}`;
    let fallbackLastActivity = Date.now();
    let lastWriteAt = 0;

    function readLastActivity() {
      try {
        const stored = Number(window.localStorage.getItem(key));
        if (Number.isFinite(stored) && stored > 0) {
          fallbackLastActivity = stored;
          return stored;
        }
      } catch {
        // In-memory timestamp still protects this tab.
      }
      return fallbackLastActivity;
    }

    function writeLastActivity(now: number) {
      fallbackLastActivity = now;
      lastWriteAt = now;
      try {
        window.localStorage.setItem(key, String(now));
      } catch {
        // Ignore storage write errors in restricted browsing modes.
      }
    }

    let hasStoredActivity = false;
    try {
      const stored = Number(window.localStorage.getItem(key));
      hasStoredActivity = Number.isFinite(stored) && stored > 0;
    } catch {
      hasStoredActivity = false;
    }
    if (!hasStoredActivity) {
      writeLastActivity(Date.now());
    }

    function checkInactivity() {
      if (signingOutRef.current) return;
      const idleFor = Math.max(0, Date.now() - readLastActivity());
      if (idleFor >= sessionInactivityTimeoutMs) {
        signOutNow("idle");
        return;
      }

      const shouldWarn = idleFor >= sessionInactivityWarningMs;
      setShowWarning(shouldWarn);
      if (shouldWarn) {
        setRemainingSeconds(Math.max(1, Math.ceil((sessionInactivityTimeoutMs - idleFor) / 1000)));
      }
    }

    function recordActivity() {
      const now = Date.now();
      if (now - lastWriteAt < sessionActivityWriteIntervalMs) return;
      writeLastActivity(now);
      setShowWarning(false);
    }

    function continueWorking() {
      writeLastActivity(Date.now());
      setRemainingSeconds(warningDurationSeconds);
      setShowWarning(false);
    }

    function syncActivity(event: StorageEvent) {
      if (event.key !== key) return;
      if (event.newValue === null) {
        router.replace("/login");
        return;
      }
      const nextValue = Number(event.newValue);
      if (Number.isFinite(nextValue) && nextValue > 0) {
        fallbackLastActivity = nextValue;
        setShowWarning(false);
      }
    }

    const activityEvents: Array<keyof WindowEventMap> = [
      "pointerdown",
      "pointermove",
      "keydown",
      "scroll",
      "touchstart",
      "wheel",
    ];
    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, recordActivity, { passive: true });
    });
    window.addEventListener("storage", syncActivity);
    window.addEventListener("focus", checkInactivity);
    window.addEventListener("leaf-session-continue", continueWorking);
    document.addEventListener("visibilitychange", checkInactivity);

    const initialCheck = window.setTimeout(checkInactivity, 0);
    const intervalId = window.setInterval(checkInactivity, 1000);

    return () => {
      window.clearTimeout(initialCheck);
      window.clearInterval(intervalId);
      activityEvents.forEach((eventName) => {
        window.removeEventListener(eventName, recordActivity);
      });
      window.removeEventListener("storage", syncActivity);
      window.removeEventListener("focus", checkInactivity);
      window.removeEventListener("leaf-session-continue", continueWorking);
      document.removeEventListener("visibilitychange", checkInactivity);
    };
  }, [authUserId, router, signOutNow]);

  useEffect(() => {
    if (!showWarning) return;

    const dialog = dialogRef.current;
    const buttons = dialog?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
    buttons?.[buttons.length - 1]?.focus();

    const keepFocusInDialog = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !buttons?.length) return;
      const firstButton = buttons[0];
      const lastButton = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === firstButton) {
        event.preventDefault();
        lastButton.focus();
      } else if (!event.shiftKey && document.activeElement === lastButton) {
        event.preventDefault();
        firstButton.focus();
      }
    };

    window.addEventListener("keydown", keepFocusInDialog);
    return () => window.removeEventListener("keydown", keepFocusInDialog);
  }, [showWarning]);

  if (!showWarning) return null;

  return (
    <div className="session-warning-backdrop">
      <section
        aria-labelledby="session-warning-title"
        aria-modal="true"
        className="session-warning-dialog"
        ref={dialogRef}
        role="alertdialog"
      >
        <p className="eyebrow">SESSÃO POR INATIVIDADE</p>
        <h2 id="session-warning-title">Você será desconectado por inatividade.</h2>
        <p>Deseja continuar trabalhando no Leaf Assemble?</p>
        <p aria-live="polite" className="session-warning-countdown">
          Desconexão em {Math.floor(remainingSeconds / 60)}:
          {String(remainingSeconds % 60).padStart(2, "0")}.
        </p>
        <div className="session-warning-actions">
          <button
            className="button button-secondary"
            disabled={isSigningOut}
            onClick={() => signOutNow("manual")}
            type="button"
          >
            Sair agora
          </button>
          <button
            className="button button-primary"
            disabled={isSigningOut}
            onClick={() => window.dispatchEvent(new Event("leaf-session-continue"))}
            type="button"
          >
            Continuar trabalhando
          </button>
        </div>
      </section>
    </div>
  );
}
