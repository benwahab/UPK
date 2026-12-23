import { Link, useRouterState } from "@tanstack/react-router";
import { localeCookieString, type Locale } from "@upk/domain";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { ThemeToggle } from "../theme-toggle";
import { WeatherPanel } from "../weather-panel";
import { cx } from "./ui";

export type DashboardRoute =
  | "/$locale/admin/moderation"
  | "/$locale/admin/analytique"
  | "/$locale/admin/statistiques"
  | "/$locale/admin/activites"
  | "/$locale/admin/delegues"
  | "/$locale/admin/supervision"
  | "/$locale/admin/professionnels"
  | "/$locale/admin/publicites"
  | "/$locale/admin/accueil-site"
  | "/$locale/admin/partenaires"
  | "/$locale/admin/delegue"
  | "/$locale/espace-moderateur"
  | "/$locale/espace-pro"
  | "/$locale/mon-compte"
  | "/$locale";

export type DashboardNavItem = {
  key: string;
  label: string;
  icon: IconName;
  to: DashboardRoute;
  hash?: string;
  show?: boolean;
  badge?: number;
};

export type DashboardNavGroup = {
  title: string;
  items: DashboardNavItem[];
};

export type DashboardRole = "superAdmin" | "supervisor" | "moderator" | "delegated" | "professional";

type ShellCopy = {
  navLabel: string;
  collapse: string;
  expand: string;
  openMenu: string;
  closeMenu: string;
  account: string;
  language: string;
  logout: string;
  securityTitle: string;
  securityNote: string;
  role: Record<DashboardRole, string>;
};

const COPY: Record<Locale, ShellCopy> = {
  fr: {
    navLabel: "Navigation du tableau de bord",
    collapse: "Réduire le menu",
    expand: "Déployer le menu",
    openMenu: "Ouvrir le menu",
    closeMenu: "Fermer le menu",
    account: "Mon compte",
    language: "Langue",
    logout: "Déconnexion",
    securityTitle: "Espace sécurisé",
    securityNote: "Vos accès sont limités à votre rôle. Chaque action est journalisée.",
    role: { superAdmin: "Super administrateur", supervisor: "Superviseur", moderator: "Modérateur", delegated: "Administrateur délégué", professional: "Espace professionnel" },
  },
  en: {
    navLabel: "Dashboard navigation",
    collapse: "Collapse menu",
    expand: "Expand menu",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    account: "My account",
    language: "Language",
    logout: "Sign out",
    securityTitle: "Secure workspace",
    securityNote: "Your access is limited to your role. Every action is logged.",
    role: { superAdmin: "Super administrator", supervisor: "Supervisor", moderator: "Moderator", delegated: "Delegated administrator", professional: "Professional workspace" },
  },
  ar: {
    navLabel: "التنقل في لوحة التحكم",
    collapse: "تصغير القائمة",
    expand: "توسيع القائمة",
    openMenu: "فتح القائمة",
    closeMenu: "إغلاق القائمة",
    account: "حسابي",
    language: "اللغة",
    logout: "تسجيل الخروج",
    securityTitle: "مساحة آمنة",
    securityNote: "صلاحياتك محدودة بدورك، ويُسجَّل كل إجراء.",
    role: { superAdmin: "المسؤول الأعلى", supervisor: "المشرف العام", moderator: "المشرف", delegated: "مسؤول مفوّض", professional: "المساحة المهنية" },
  },
};

const ITEM_BASE = "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--upk-primary)]";
const ITEM_IDLE = "text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)] hover:text-[var(--upk-fg)]";
const ITEM_ACTIVE = "bg-[var(--upk-primary)] text-white shadow-sm";

function Brand({ locale, collapsed }: { locale: Locale; collapsed: boolean }) {
  return (
    <Link to="/$locale" params={{ locale }} className="flex items-center gap-3 rounded-xl px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--upk-primary)]" aria-label="UPK">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--upk-primary)] text-lg font-black text-white shadow-sm">U</span>
      {!collapsed && <span className="text-base font-bold tracking-tight text-[var(--upk-fg)]">UPK</span>}
    </Link>
  );
}

function NavList({
  locale,
  groups,
  activeKey,
  collapsed,
  onNavigate,
}: {
  locale: Locale;
  groups: DashboardNavGroup[];
  activeKey: string;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const copy = COPY[locale];
  return (
    <nav aria-label={copy.navLabel} className="flex flex-col gap-1">
      {groups.map((group) => {
        const items = group.items.filter((item) => item.show !== false);
        if (items.length === 0) return null;
        return (
          <div key={group.title} className="mt-4 first:mt-0">
            {!collapsed && <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--upk-muted-fg)]/80">{group.title}</p>}
            <div className="flex flex-col gap-1">
              {items.map((item) => {
                const active = item.key === activeKey;
                const content = (
                  <>
                    <Icon name={item.icon} size={19} className="shrink-0" />
                    {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
                    {!collapsed && typeof item.badge === "number" && item.badge > 0 && (
                      <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums", active ? "bg-white/20 text-white" : "bg-[var(--upk-primary)]/10 text-[var(--upk-primary-text)]")}>{item.badge}</span>
                    )}
                  </>
                );
                return (
                  <Link
                    key={item.key}
                    to={item.to}
                    params={{ locale }}
                    hash={item.hash}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                    className={cx(ITEM_BASE, active ? ITEM_ACTIVE : ITEM_IDLE, collapsed && "justify-center px-0")}
                  >
                    {content}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function SidebarFooter({ locale, collapsed, onLogout, logoutError }: { locale: Locale; collapsed: boolean; onLogout: () => void; logoutError?: string }) {
  const copy = COPY[locale];
  return (
    <div className="mt-auto flex flex-col gap-2 border-t border-[var(--upk-border)] pt-4">
      {!collapsed && (
        <div className="rounded-xl bg-[var(--upk-muted)] p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--upk-fg)]">
            <Icon name="shield" size={14} className="text-[var(--upk-primary-text)]" />
            {copy.securityTitle}
          </p>
          <p className="mt-1 text-[11px] leading-4 text-[var(--upk-muted-fg)]">{copy.securityNote}</p>
        </div>
      )}
      <Link
        to="/$locale/mon-compte"
        params={{ locale }}
        className={cx(ITEM_BASE, ITEM_IDLE, collapsed && "justify-center px-0")}
        title={collapsed ? copy.account : undefined}
      >
        <Icon name="account" size={19} className="shrink-0" />
        {!collapsed && <span className="truncate">{copy.account}</span>}
      </Link>
      <button
        type="button"
        onClick={onLogout}
        className={cx(ITEM_BASE, ITEM_IDLE, "w-full text-start", collapsed && "justify-center px-0")}
        title={collapsed ? copy.logout : undefined}
      >
        <Icon name="logout" size={19} className="shrink-0" />
        {!collapsed && <span className="truncate">{copy.logout}</span>}
      </button>
      {logoutError && <p role="alert" className="px-2 text-xs text-red-700">{logoutError}</p>}
    </div>
  );
}

/**
 * Cadre commun des tableaux de bord : barre latérale repliable, navigation
 * mobile en tiroir, en-tête compact et contenu. Le jeu d'entrées est fourni par
 * le rôle appelant : aucun utilisateur ne voit une fonction non autorisée.
 */
/**
 * Retour visuel sur tous les boutons d'un tableau de bord : impulsion au toucher, puis petit
 * indicateur de chargement tant que le bouton cliqué reste désactivé (action en cours).
 * Les styles sont dans styles.css (`.upk-dashboard [data-upk-tap]`, `[data-upk-working]`).
 */
function useButtonFeedback(root: { current: HTMLElement | null }) {
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const timers = new Set<number>();
    function onClick(event: MouseEvent) {
      const button = (event.target as Element | null)?.closest?.("button");
      if (!button || !element!.contains(button) || (button as HTMLButtonElement).disabled) return;
      if (button.hasAttribute("data-upk-silent")) return;
      button.setAttribute("data-upk-tap", "");
      timers.add(window.setTimeout(() => button.removeAttribute("data-upk-tap"), 500));
      // Si l'action désactive le bouton (envoi en cours), on l'indique jusqu'à sa réactivation.
      timers.add(window.setTimeout(() => {
        if (!(button as HTMLButtonElement).isConnected || !(button as HTMLButtonElement).disabled) return;
        button.setAttribute("data-upk-working", "");
        const observer = new MutationObserver(() => {
          if (!(button as HTMLButtonElement).isConnected || !(button as HTMLButtonElement).disabled) {
            button.removeAttribute("data-upk-working");
            observer.disconnect();
          }
        });
        observer.observe(button, { attributes: true, attributeFilter: ["disabled"] });
        timers.add(window.setTimeout(() => { button.removeAttribute("data-upk-working"); observer.disconnect(); }, 30_000));
      }, 60));
    }
    element.addEventListener("click", onClick);
    return () => {
      element.removeEventListener("click", onClick);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [root]);
}

export function DashboardShell({
  locale,
  role,
  activeKey,
  groups,
  children,
  onLogout,
  logoutError,
}: {
  locale: Locale;
  role: DashboardRole;
  activeKey: string;
  groups: DashboardNavGroup[];
  children: ReactNode;
  onLogout: () => void;
  logoutError?: string;
}) {
  const copy = COPY[locale];
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const rootRef = useRef<HTMLDivElement>(null);
  useButtonFeedback(rootRef);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem("upk-dash-collapsed") === "1");
    } catch {
      /* préférence facultative */
    }
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem("upk-dash-collapsed", next ? "1" : "0");
      } catch {
        /* préférence facultative */
      }
      return next;
    });
  }

  return (
    <div ref={rootRef} dir={locale === "ar" ? "rtl" : "ltr"} className="upk-dashboard min-h-screen w-full overflow-x-hidden bg-[var(--upk-bg)] text-[var(--upk-fg)]">
      <div className="mx-auto flex w-full max-w-[1680px]">
        <aside className={cx("sticky top-0 hidden h-screen shrink-0 flex-col border-e border-[var(--upk-border)] bg-[var(--upk-card)] px-3 py-4 lg:flex", collapsed ? "w-[5.25rem]" : "w-64")}>
          <div className={cx("flex items-center", collapsed ? "justify-center" : "justify-between")}>
            <Brand locale={locale} collapsed={collapsed} />
            {!collapsed && (
              <button type="button" onClick={toggleCollapsed} className="grid size-8 place-items-center rounded-lg text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--upk-primary)]" aria-label={copy.collapse}>
                <Icon name="chevronLeft" size={16} className={locale === "ar" ? "rotate-180" : undefined} />
              </button>
            )}
          </div>
          {collapsed && (
            <button type="button" onClick={toggleCollapsed} className="mx-auto mt-3 grid size-8 place-items-center rounded-lg text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]" aria-label={copy.expand}>
              <Icon name="chevronRight" size={16} className={locale === "ar" ? "rotate-180" : undefined} />
            </button>
          )}
          {!collapsed && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-[var(--upk-muted)] px-3 py-2">
              <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              <span className="truncate text-xs font-semibold text-[var(--upk-fg)]">{copy.role[role]}</span>
            </div>
          )}
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto pb-4">
            <NavList locale={locale} groups={groups} activeKey={activeKey} collapsed={collapsed} />
          </div>
          <SidebarFooter locale={locale} collapsed={collapsed} onLogout={onLogout} logoutError={logoutError} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--upk-border)] bg-[var(--upk-card)]/90 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="grid size-10 place-items-center rounded-xl border border-[var(--upk-border)] text-[var(--upk-fg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--upk-primary)] lg:hidden"
                aria-label={copy.openMenu}
                aria-expanded={mobileOpen}
              >
                <Icon name="menu" size={20} />
              </button>
              <span className="lg:hidden"><Brand locale={locale} collapsed /></span>
              <div className="hidden min-w-0 items-center gap-2 lg:flex">
                <span className="text-sm font-semibold text-[var(--upk-muted-fg)]">UPK</span>
                <Icon name="chevronRight" size={14} className={cx("text-[var(--upk-muted-fg)]", locale === "ar" && "rotate-180")} />
                <span className="truncate text-sm font-semibold text-[var(--upk-fg)]">{copy.role[role]}</span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <nav
                aria-label={copy.language}
                dir="ltr"
                className="flex h-11 items-center rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] px-1 shadow-sm"
              >
                {(["fr", "en", "ar"] as const).map((code) => (
                  <a
                    key={code}
                    href={window.location.pathname.replace(/^\/(fr|en|ar)(?=\/|$)/, `/${code}`) + window.location.search + window.location.hash}
                    lang={code}
                    aria-current={locale === code ? "page" : undefined}
                    onClick={() => {
                      try {
                        document.cookie = localeCookieString(code);
                      } catch {
                        // La navigation par URL reste disponible si les cookies sont bloqués.
                      }
                    }}
                    className={cx(
                      "flex h-9 min-w-8 items-center justify-center rounded-lg px-1.5 text-xs font-bold transition-colors",
                      locale === code
                        ? "bg-[var(--upk-primary)] text-[var(--upk-primary-fg)]"
                        : "text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)] hover:text-[var(--upk-fg)]"
                    )}
                  >
                    {code.toUpperCase()}
                  </a>
                ))}
              </nav>
              <WeatherPanel locale={locale} placement="toolbar" />
              <ThemeToggle locale={locale} />
              <Link to="/$locale/mon-compte" params={{ locale }} className="hidden items-center gap-2 rounded-xl border border-[var(--upk-border)] px-3 py-2 text-sm font-semibold text-[var(--upk-fg)] hover:bg-[var(--upk-muted)] sm:inline-flex">
                <Icon name="account" size={16} />
                {copy.account}
              </Link>
              <button type="button" onClick={onLogout} className="inline-flex items-center gap-2 rounded-xl px-2 sm:px-3 py-2 text-sm font-semibold text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)] hover:text-[var(--upk-fg)]" aria-label={copy.logout}>
                <Icon name="logout" size={16} />
                <span className="hidden sm:inline">{copy.logout}</span>
              </button>
            </div>
          </header>
          <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label={copy.navLabel} className="absolute inset-y-0 start-0 flex w-[86vw] max-w-xs flex-col border-e border-[var(--upk-border)] bg-[var(--upk-card)] px-3 py-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <Brand locale={locale} collapsed={false} />
              <button type="button" autoFocus onClick={() => setMobileOpen(false)} className="grid size-10 place-items-center rounded-xl text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]" aria-label={copy.closeMenu}>
                <Icon name="close" size={20} />
              </button>
            </div>
            <div className="mt-4 min-h-0 flex-1 overflow-y-auto pb-4">
              <NavList locale={locale} groups={groups} activeKey={activeKey} collapsed={false} onNavigate={() => setMobileOpen(false)} />
            </div>
            <SidebarFooter locale={locale} collapsed={false} onLogout={onLogout} logoutError={logoutError} />
          </div>
        </div>
      )}
    </div>
  );
}
