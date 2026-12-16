"use client";

import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseEnv } from "./env";
import { writeSessionCookie } from "./session-cookies";

export function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  return createBrowserClient(url, publishableKey, {
    cookies: {
      getAll() {
        return document.cookie
          .split(";")
          .map((cookie) => cookie.trim())
          .filter(Boolean)
          .map((cookie) => {
            const separator = cookie.indexOf("=");
            if (separator === -1) return { name: cookie, value: "" };
            return {
              name: cookie.slice(0, separator),
              value: cookie.slice(separator + 1),
            };
          });
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          writeSessionCookie(name, value, options);
        });
      },
    },
  });
}
