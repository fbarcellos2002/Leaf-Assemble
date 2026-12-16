"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { signOut } from "@/app/login/actions";
import { BrandLogo } from "@/components/brand-logo";
import { Icon, type IconName } from "@/components/icon";
import { appVersion } from "@/lib/app-version";

import { DatabaseLatency } from "./database-latency";

type Props = {
  authUserId: string;
  name: string;
  role: "ADMIN" | "VISITANTE";
  children: React.ReactNode;
};

type NavItem = {
  href: string;
  label: string;
  icon: IconName;
};

const workspaceNavigation: NavItem[] = [
  { href: "/dashboard", label: "Visão geral", icon: "grid" },
];

const operationsNavigation: NavItem[] = [
  { href: "/estoque", label: "Estoque", icon: "box" },
  { href: "/builds", label: "Montar", icon: "wrench" },
];

const preferencesChangedEvent = "leaf-preferences-change";

function subscribeToPreferences(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(preferencesChangedEvent, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(preferencesChangedEvent, callback);
  };
}

function getSidebarSnapshot() {
  try {
    return window.localStorage.getItem("leaf-sidebar-collapsed") === "true";
  } catch {
    return false;
  }
}

function getThemeSnapshot(): "light" | "dark" {
  try {
    return window.localStorage.getItem("leaf-theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function resolveSectionTitle(pathname: string) {
  if (pathname === "/dashboard") return "Visão geral";
  if (pathname.startsWith("/estoque/novo")) return "Cadastrar peça";
  if (pathname.startsWith("/estoque/")) return "Detalhes da peça";
  if (pathname.startsWith("/estoque")) return "Estoque";
  if (pathname.startsWith("/builds/new")) return "Nova montagem";
  if (pathname.startsWith("/builds/")) return "Montagem";
  if (pathname.startsWith("/builds")) return "Montar";
  if (pathname.startsWith("/usuarios")) return "Usuários";
  if (pathname.startsWith("/auditoria")) return "Auditoria";
  return "Leaf Assemble";
}

function getInitials(name: string) {
  return (
    name
      .split(/[\s.@_-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toLocaleUpperCase("pt-BR"))
      .join("") || "LA"
  );
}

export function AppShell({ authUserId, name, role, children }: Props) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDetailsElement>(null);
  const collapsed = useSyncExternalStore(subscribeToPreferences, getSidebarSnapshot, () => false);
  const theme = useSyncExternalStore(subscribeToPreferences, getThemeSnapshot, () => "light");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    function handleOutsideClick(event: PointerEvent) {
      const menu = accountMenuRef.current;
      if (!menu?.open) return;
      if (!menu.contains(event.target as Node)) {
        menu.removeAttribute("open");
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        accountMenuRef.current?.removeAttribute("open");
      }
    }
    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  function toggleCollapsed() {
    try {
      window.localStorage.setItem("leaf-sidebar-collapsed", String(!collapsed));
    } catch {
      return;
    }
    window.dispatchEvent(new Event(preferencesChangedEvent));
  }

  function toggleTheme() {
    try {
      window.localStorage.setItem("leaf-theme", theme === "dark" ? "light" : "dark");
    } catch {
      return;
    }
    window.dispatchEvent(new Event(preferencesChangedEvent));
  }

  function closeAccountMenu() {
    accountMenuRef.current?.removeAttribute("open");
    setMobileOpen(false);
  }

  const adminNavigation: NavItem[] = [
    { href: "/usuarios", label: "Usuários", icon: "people" },
    ...(role === "ADMIN" ? [{ href: "/auditoria", label: "Auditoria", icon: "clipboard" as const }] : []),
  ];

  const renderNavLink = (item: NavItem) => {
    const active =
      pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
    return (
      <Link
        key={item.href}
        aria-current={active ? "page" : undefined}
        aria-label={collapsed ? item.label : undefined}
        className={`nav-link ${active ? "is-active" : ""}`}
        href={item.href}
        onClick={() => setMobileOpen(false)}
        title={collapsed ? item.label : undefined}
      >
        <Icon name={item.icon} size={17} />
        <span className={collapsed ? "lg:hidden" : ""}>{item.label}</span>
      </Link>
    );
  };

  const sectionTitle = resolveSectionTitle(pathname);
  const roleLabel = role === "ADMIN" ? "Administrador" : "Visitante";

  return (
    <div className={`workspace ${collapsed ? "is-sidebar-collapsed" : ""}`}>
      <a className="skip-link" href="#main-content">
        Pular para o conteúdo principal
      </a>

      <button
        aria-label="Fechar menu"
        className={`sidebar-backdrop ${mobileOpen ? "is-visible" : ""}`}
        onClick={() => setMobileOpen(false)}
        tabIndex={mobileOpen ? 0 : -1}
        type="button"
      />

      <aside className={`sidebar ${collapsed ? "is-collapsed" : ""} ${mobileOpen ? "is-open" : ""}`}>
        <div className="sidebar-top">
          <BrandLogo
            className={collapsed ? "lg:hidden" : ""}
            href="/dashboard"
            inverse
            onClick={() => setMobileOpen(false)}
          />
          {collapsed ? (
            <BrandLogo
              className="hidden lg:inline-flex"
              compact
              href="/dashboard"
              inverse
              onClick={() => setMobileOpen(false)}
            />
          ) : null}
          <button
            aria-label="Fechar menu"
            className="rounded-lg p-1.5 text-[var(--sidebar-ink-soft)] hover:bg-[var(--sidebar-hover)] lg:hidden"
            onClick={() => setMobileOpen(false)}
            type="button"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <nav aria-label="Navegação principal" className="sidebar-nav">
          <p className={`nav-caption ${collapsed ? "lg:hidden" : ""}`}>INÍCIO</p>
          {workspaceNavigation.map(renderNavLink)}

          <p className={`nav-caption nav-caption-spaced ${collapsed ? "lg:hidden" : ""}`}>
            OPERAÇÃO
          </p>
          {operationsNavigation.map(renderNavLink)}

          <p className={`nav-caption nav-caption-spaced ${collapsed ? "lg:hidden" : ""}`}>
            SISTEMA
          </p>
          {adminNavigation.map(renderNavLink)}
        </nav>

        <div className="sidebar-bottom">
          <DatabaseLatency authUserId={authUserId} compact={collapsed} />

          <details className="sidebar-account" ref={accountMenuRef}>
            <summary
              aria-label={`Conta de ${name}`}
              className="sidebar-account-trigger"
              title={collapsed ? `${name} (${roleLabel})` : "Abrir opções da conta"}
            >
              <span aria-hidden="true" className="sidebar-user-avatar">
                {getInitials(name)}
              </span>
              <span className={`min-w-0 flex-1 text-left ${collapsed ? "lg:hidden" : ""}`}>
                <span className="block truncate text-xs font-semibold text-[var(--sidebar-ink)]">
                  {name}
                </span>
                <span className="block truncate text-[10.5px] text-[var(--sidebar-muted)]">
                  {roleLabel}
                </span>
              </span>
              <Icon
                className={`shrink-0 text-[var(--sidebar-muted)] ${collapsed ? "lg:hidden" : ""}`}
                name="dots"
                size={15}
              />
            </summary>

            <div className="sidebar-account-popover">
              <div className="account-popover-user">
                <strong>{name}</strong>
                <small>{roleLabel}</small>
              </div>
              <Link href="/usuarios" onClick={closeAccountMenu}>
                <Icon name="lock" size={14} /> Minha conta e senha
              </Link>
              {role === "ADMIN" ? (
                <Link href="/auditoria" onClick={closeAccountMenu}>
                  <Icon name="clipboard" size={14} /> Trilha de auditoria
                </Link>
              ) : null}
              <form action={signOut}>
                <button className="sidebar-account-logout" type="submit">
                  <Icon name="logout" size={14} /> Sair
                </button>
              </form>
            </div>
          </details>

          <div className={`sidebar-footer ${collapsed ? "lg:hidden" : ""}`}>
            <span>Leaf Assemble</span>
            <span>v{appVersion}</span>
          </div>
        </div>
      </aside>

      <div className="workspace-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              aria-label="Abrir menu"
              className="icon-button mobile-menu-button"
              onClick={() => setMobileOpen(true)}
              type="button"
            >
              <Icon name="menu" size={20} />
            </button>
            <button
              aria-label={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
              className="icon-button desktop-collapse-button"
              onClick={toggleCollapsed}
              title={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
              type="button"
            >
              <Icon name="sidebar" size={18} />
            </button>
            <div className="breadcrumbs">
              <span>Leaf Assemble</span>
              <span className="breadcrumb-divider">/</span>
              <strong>{sectionTitle}</strong>
            </div>
          </div>

          <div className="topbar-actions">
            <Link
              aria-label="Pesquisar no estoque"
              className="icon-button"
              href="/estoque"
              title="Consultar estoque"
            >
              <Icon name="search" size={18} />
            </Link>
            <button
              aria-label={theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}
              className="icon-button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"}
              type="button"
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
            </button>
          </div>
        </header>

        <main className="main-content" id="main-content">
          {children}
        </main>
      </div>
    </div>
  );
}
