import type { CookieOptions } from "@supabase/ssr";

export function sessionCookieOptions(options: CookieOptions = {}): CookieOptions {
  const { maxAge, expires, ...sessionOptions } = options;
  return {
    ...sessionOptions,
    secure: sessionOptions.secure || process.env.NODE_ENV === "production",
    ...(maxAge !== undefined && maxAge <= 0 ? { maxAge } : {}),
    ...(expires && expires.getTime() <= Date.now() ? { expires } : {}),
  };
}

export function writeSessionCookie(name: string, value: string, options: CookieOptions = {}) {
  const sessionOptions = sessionCookieOptions(options);
  const parts = [`${name}=${value}`];

  if (sessionOptions.path) parts.push(`Path=${sessionOptions.path}`);
  if (sessionOptions.domain) parts.push(`Domain=${sessionOptions.domain}`);
  if (sessionOptions.maxAge !== undefined) parts.push(`Max-Age=${sessionOptions.maxAge}`);
  if (sessionOptions.expires) parts.push(`Expires=${sessionOptions.expires.toUTCString()}`);
  if (sessionOptions.secure) parts.push("Secure");
  if (sessionOptions.sameSite) {
    const sameSite = sessionOptions.sameSite === true ? "Strict" : sessionOptions.sameSite;
    parts.push(`SameSite=${sameSite.charAt(0).toUpperCase()}${sameSite.slice(1)}`);
  }
  if (sessionOptions.priority) {
    parts.push(`Priority=${sessionOptions.priority}`);
  }

  document.cookie = parts.join("; ");
}
