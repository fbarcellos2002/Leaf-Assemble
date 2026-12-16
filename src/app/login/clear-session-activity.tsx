"use client";

import { useEffect } from "react";

import { sessionActivityKeyPrefix } from "@/lib/auth/session-policy";

export function ClearSessionActivity() {
  useEffect(() => {
    try {
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith(sessionActivityKeyPrefix) || key.startsWith("leaf-assemble:tab-exit:")) {
          window.localStorage.removeItem(key);
        }
      }
      window.sessionStorage.removeItem("leaf-assemble:tab-session");
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
  }, []);

  return null;
}
