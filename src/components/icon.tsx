import type { ReactNode } from "react";

export type IconName =
  | "grid"
  | "box"
  | "cpu"
  | "ram"
  | "storage"
  | "wrench"
  | "compass"
  | "people"
  | "clipboard"
  | "search"
  | "plus"
  | "arrow"
  | "clock"
  | "check"
  | "alert"
  | "dots"
  | "leaf"
  | "menu"
  | "close"
  | "chevron"
  | "logout"
  | "lock"
  | "right"
  | "sun"
  | "moon"
  | "database"
  | "sidebar";

const glyphs: Record<IconName, ReactNode> = {
  grid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  box: (
    <>
      <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" />
      <path d="M4 7.5 12 12l8-4.5M12 12v9" />
    </>
  ),
  cpu: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <path d="M9 2.5V6m6-3.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5M10 10h4v4h-4z" />
    </>
  ),
  ram: (
    <>
      <rect x="3" y="7" width="18" height="10" rx="1.5" />
      <path d="M7 10h2m3 0h2m3 0h1m-11 7v3m4-3v3m4-3v3m4-3v3" />
    </>
  ),
  storage: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 8h8v8H8zM10 10h4v4h-4z" />
    </>
  ),
  wrench: (
    <>
      <path d="M14.7 6.3a4.5 4.5 0 0 0-5.8 5.8l-5 5a1.8 1.8 0 0 0 2.6 2.6l5-5a4.5 4.5 0 0 0 5.8-5.8l-2.3 2.3-2.5-.5-.5-2.5 2.7-1.9Z" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4 5.4-2.2Z" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19v-1.1a5.5 5.5 0 0 1 11 0V19zM16 5.2a3.2 3.2 0 0 1 0 6.1M17.2 14.8a4.5 4.5 0 0 1 3.3 4.2" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="5" width="14" height="16" rx="2" />
      <path d="M9 5.5h6a1.5 1.5 0 0 0-1.5-2h-3A1.5 1.5 0 0 0 9 5.5ZM8.5 11h7M8.5 14.5h7M8.5 18h4" />
    </>
  ),
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="m15.5 15.5 4.2 4.2" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  arrow: <path d="M7 17 17 7M7 7h10v10" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7v5l3.2 2" />
    </>
  ),
  check: <path d="m5 12.5 4.2 4.2L19 7" />,
  alert: (
    <>
      <path d="m10.3 4.9-7 12.1A1.8 1.8 0 0 0 4.9 19.7h14.2a1.8 1.8 0 0 0 1.6-2.7l-7-12.1a1.9 1.9 0 0 0-3.4 0Z" />
      <path d="M12 9v4.5M12 16.5h.01" />
    </>
  ),
  dots: (
    <>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </>
  ),
  leaf: (
    <>
      <path d="M20.5 3.5c-8.8 0-14.8 2.4-14.8 9 0 3.2 2.1 5.5 5.1 5.5 6.7 0 9.7-6.4 9.7-14.5Z" />
      <path d="M3.5 21c2.4-5.4 6.4-8.8 12.4-11.4" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  chevron: <path d="m7 10 5 5 5-5" />,
  logout: (
    <>
      <path d="M10 5H5.5A1.5 1.5 0 0 0 4 6.5v11A1.5 1.5 0 0 0 5.5 19H10M14 8l4 4-4 4M8 12h10" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
    </>
  ),
  right: <path d="M5 12h14M13 6l6 6-6 6" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" />,
  database: (
    <>
      <ellipse cx="12" cy="5.5" rx="7.5" ry="2.5" />
      <path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5" />
    </>
  ),
  sidebar: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M9.5 4.5v15" />
    </>
  ),
};

export function Icon({
  name,
  size = 18,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
      width={size}
    >
      {glyphs[name]}
    </svg>
  );
}
