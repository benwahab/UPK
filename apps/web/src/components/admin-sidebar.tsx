import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { Locale } from "@upk/domain";
import { t } from "@upk/i18n";
import { useState, type ReactNode } from "react";
import { getTrpcClient } from "../lib/trpc";

export type AdminNavActive = "overview" | "analytique" | "delegues" | "supervision" | "professionnels";

type Props = {
  locale: Locale;
  /** Page courante : `overview` = page de modération (ancres locales). */
  active: AdminNavActive;
  isSuperAdmin: boolean;
  canModerate: boolean;
  canReviewReports: boolean;
  canManageProfessionals: boolean;
  /** Réservé au super admin tant que la règle des délégués n'est pas tranchée. */
  canManageContent: boolean;
  onLogout: () => void;
  logoutError?: boolean;
};

type Label = { fr: string; en: string; ar: string };
type Item =
  | { kind: "anchor"; hash: string; icon: string; label: Label | string; show: boolean }
  | { kind: "page"; to: "/$locale/admin/analytique" | "/$locale/admin/delegues" | "/$locale/admin/supervision" | "/$locale/admin/professionnels" | "/$locale/mon-compte"; key?: AdminNavActive; icon: string; label: Label; show: boolean };

const ITEM_BASE = "rounded-xl px-3 py-3 text-sm";
const ITEM_IDLE = `${ITEM_BASE} font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]`;
const ITEM_ACTIVE = `${ITEM_BASE} bg-[var(--upk-primary)] font-semibold text-white shadow-sm`;
const GROUP = "px-2 pb-1 pt-4 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 col-span-2 sm:col-span-4 lg:col-span-1";

function pick(locale: Locale, l: Label): string {
  return l[locale] ?? l.fr;
}

/**
 * Menu latéral commun du tableau de bord super admin (4 familles).
 * Sur la page de modération les entrées « ancre » défilent sur place ; depuis
 * une autre page elles ramènent à la modération à l'ancre voulue.
 */
export function AdminSidebar({ locale, active, isSuperAdmin, canModerate, canReviewReports, canManageProfessionals, canManageContent, onLogout, logoutError }: Props) {
  const onOverview = active === "overview";
  const groups: { title: Label; items: Item[] }[] = [
    {
      title: { fr: "Pilotage", en: "Overview", ar: "نظرة عامة" },
      items: [
        { kind: "anchor", hash: "dashboard", icon: "▦", label: t(locale, "admin.overview"), show: true },
        { kind: "anchor", hash: "statistiques", icon: "▥", label: { fr: "Statistiques", en: "Statistics", ar: "الإحصائيات" }, show: isSuperAdmin },
        { kind: "anchor", hash: "alertes", icon: "⚑", label: { fr: "Alertes", en: "Alerts", ar: "التنبيهات" }, show: isSuperAdmin },
        { kind: "anchor", hash: "journal", icon: "≡", label: { fr: "Journal d’activité", en: "Activity log", ar: "سجل النشاط" }, show: isSuperAdmin },
        { kind: "page", to: "/$locale/admin/analytique", key: "analytique", icon: "▥", label: { fr: "UPK Analytique", en: "UPK Analytics", ar: "تحليلات UPK" }, show: isSuperAdmin },
      ],
    },
    {
      title: { fr: "Lieux et contenu", en: "Places and content", ar: "الأماكن والمحتوى" },
      items: [
        { kind: "anchor", hash: "moderation", icon: "◷", label: t(locale, "admin.moderationNav"), show: canModerate },
        { kind: "anchor", hash: "signalements", icon: "⚑", label: t(locale, "admin.reportsNav"), show: canReviewReports },
        { kind: "anchor", hash: "contenu", icon: "▤", label: t(locale, "admin.contentNav"), show: canManageContent },
        { kind: "page", to: "/$locale/admin/professionnels", key: "professionnels", icon: "♙", label: { fr: "Comptes professionnels", en: "Professional accounts", ar: "الحسابات المهنية" }, show: canManageProfessionals },
        { kind: "anchor", hash: "publicites", icon: "▤", label: { fr: "Publicités", en: "Advertising", ar: "الإعلانات" }, show: canManageContent },
      ],
    },
    {
      title: { fr: "Équipe et accès", en: "Team and access", ar: "الفريق والصلاحيات" },
      items: [
        { kind: "page", to: "/$locale/admin/delegues", key: "delegues", icon: "♙", label: { fr: "Administrateurs délégués", en: "Delegated admins", ar: "المسؤولون المفوضون" }, show: isSuperAdmin },
        { kind: "page", to: "/$locale/admin/supervision", key: "supervision", icon: "♙", label: { fr: "Supervision des modérateurs", en: "Moderator supervision", ar: "إشراف المشرفين" }, show: isSuperAdmin },
        { kind: "anchor", hash: "permissions", icon: "♙", label: { fr: "Rôles et permissions", en: "Roles & permissions", ar: "الأدوار والصلاحيات" }, show: isSuperAdmin },
      ],
    },
    {
      title: { fr: "Système et compte", en: "System and account", ar: "النظام والحساب" },
      items: [
        { kind: "anchor", hash: "maintenance", icon: "⚙", label: { fr: "Mode maintenance", en: "Maintenance mode", ar: "وضع الصيانة" }, show: isSuperAdmin },
        { kind: "page", to: "/$locale/mon-compte", icon: "♙", label: { fr: "Mon compte", en: "My account", ar: "حسابي" }, show: isSuperAdmin },
      ],
    },
  ];

  return (
    <aside className="w-full shrink-0 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)] lg:w-64 lg:overflow-y-auto">
      <div className="flex items-center gap-3 border-b border-[var(--upk-border)] px-2 pb-5">
        <div className="grid size-11 place-items-center rounded-xl bg-[#ffe5eb] text-xl font-bold text-[var(--upk-primary-text)]">U</div>
        <div><p className="font-bold tracking-tight">UPK</p><p className="text-xs text-[var(--upk-muted-fg)]">{t(locale, "admin.title")}</p></div>
      </div>
      <p className="px-2 pb-2 pt-5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">{t(locale, "admin.area")}</p>
      <nav aria-label={t(locale, "admin.navLabel")} className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-1">
        {groups.map((group) => {
          const visible = group.items.filter((item) => item.show);
          if (visible.length === 0) return null;
          return (
            <div key={group.title.fr} className="contents">
              <p className={GROUP}>{pick(locale, group.title)}</p>
              {visible.map((item) => {
                if (item.kind === "page") {
                  const isActive = item.key !== undefined && item.key === active;
                  return (
                    <Link key={item.to} to={item.to} params={{ locale }} aria-current={isActive ? "page" : undefined} className={isActive ? ITEM_ACTIVE : ITEM_IDLE}>
                      {item.icon} {pick(locale, item.label)}
                    </Link>
                  );
                }
                const text = typeof item.label === "string" ? item.label : pick(locale, item.label);
                const isActive = onOverview && item.hash === "dashboard";
                const className = isActive ? ITEM_ACTIVE : ITEM_IDLE;
                if (onOverview) {
                  return (
                    <a key={item.hash} href={`#${item.hash}`} aria-current={isActive ? "page" : undefined} className={className}>
                      {item.icon} {text}
                    </a>
                  );
                }
                return (
                  <Link key={item.hash} to="/$locale/admin/moderation" params={{ locale }} hash={item.hash} className={className}>
                    {item.icon} {text}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="mt-6 hidden rounded-xl bg-[#fff1f4] p-4 lg:block">
        <p className="text-sm font-semibold text-slate-800">{t(locale, "admin.securityNoteTitle")}</p>
        <p className="mt-1 text-xs leading-5 text-[var(--upk-muted-fg)]">{t(locale, "admin.securityNote")}</p>
      </div>
      <button type="button" onClick={onLogout} className="mt-5 block w-full rounded-xl border border-slate-200 px-3 py-3 text-center text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">{t(locale, "admin.logout")}</button>
      {logoutError && <p role="alert" className="mt-2 text-xs text-red-700">{t(locale, "admin.logoutError")}</p>}
    </aside>
  );
}

/**
 * Cadre commun des pages super admin (hors modération) : charge les droits,
 * affiche le menu latéral et gère la déconnexion. Les droits suivent les mêmes
 * règles que la page de modération.
 */
export function AdminShell({ locale, active, children }: { locale: Locale; active: AdminNavActive; children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState(false);
  const me = useQuery({
    queryKey: ["moderation", "me"],
    queryFn: () => getTrpcClient().moderation.me.query(),
    enabled: typeof window !== "undefined",
    retry: false,
  });
  const permissions = me.data?.permissions ?? [];
  const isSuperAdmin = me.data?.isSuperAdmin === true;
  async function handleLogout() {
    setLogoutError(false);
    try {
      const response = await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
      if (!response.ok) throw new Error("sign-out");
      queryClient.clear();
      await navigate({ to: "/$locale/connexion", params: { locale }, replace: true });
    } catch {
      setLogoutError(true);
    }
  }
  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 p-4 sm:p-6 lg:flex-row lg:gap-8 lg:p-8">
      <AdminSidebar
        locale={locale}
        active={active}
        isSuperAdmin={isSuperAdmin}
        canModerate={permissions.includes("moderation:write")}
        canReviewReports={permissions.includes("reports:write")}
        canManageProfessionals={permissions.includes("professionals:write")}
        canManageContent={isSuperAdmin || permissions.includes("content:write")}
        onLogout={() => void handleLogout()}
        logoutError={logoutError}
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
