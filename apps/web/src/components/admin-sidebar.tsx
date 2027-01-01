import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { Locale } from "@upk/domain";
import { t } from "@upk/i18n";
import { useState, type ReactNode } from "react";
import { getTrpcClient } from "../lib/trpc";
import { DashboardShell, type DashboardNavGroup, type DashboardRole } from "./dashboard/shell";

type AdminNavActive = "overview" | "activity" | "statistiques" | "analytique" | "delegues" | "supervision" | "professionnels" | "siteWeb" | "commercial" | "subscriptions" | "videoLibrary" | "security";

type Permissions = {
  isSuperAdmin: boolean;
  canModerate: boolean;
  canReviewReports: boolean;
  canManageProfessionals: boolean;
  canManageContent: boolean;
};

const ACTIVE_TO_KEY: Record<AdminNavActive, string> = {
  overview: "dashboard",
  activity: "journal",
  statistiques: "statistiques",
  analytique: "analytique",
  delegues: "delegues",
  supervision: "supervision",
  professionnels: "professionnels",
  siteWeb: "site-web",
  commercial: "commercial",
  subscriptions: "subscriptions",
  videoLibrary: "video-library",
  security: "security",
};

function buildGroups(locale: Locale, permissions: Permissions): DashboardNavGroup[] {
  return [
    {
      title: t(locale, "dash.group.pilotage"),
      items: [
        { key: "dashboard", to: "/$locale/admin/moderation", hash: "dashboard", icon: "dashboard", label: t(locale, "admin.overview") },
        { key: "statistiques", to: "/$locale/admin/statistiques", icon: "chart", label: t(locale, "dash.nav.statistics"), show: permissions.isSuperAdmin },
        { key: "alertes", to: "/$locale/admin/moderation", hash: "alertes", icon: "alert", label: t(locale, "dash.nav.alerts"), show: permissions.isSuperAdmin },
        { key: "security", to: "/$locale/admin/securite", icon: "shield", label: locale === "fr" ? "Sécurité et alertes" : locale === "en" ? "Security and alerts" : "الأمان والتنبيهات", show: permissions.isSuperAdmin },
        { key: "journal", to: "/$locale/admin/activites", icon: "clipboard", label: t(locale, "dash.nav.activity"), show: permissions.isSuperAdmin },
        { key: "analytique", to: "/$locale/admin/analytique", icon: "analytics", label: t(locale, "dash.nav.analytics"), show: permissions.isSuperAdmin },
      ],
    },
    {
      title: t(locale, "dash.group.places"),
      items: [
        { key: "moderation", to: "/$locale/admin/moderation", hash: "moderation", icon: "places", label: t(locale, "admin.moderationNav"), show: permissions.canModerate },
        { key: "signalements", to: "/$locale/admin/moderation", hash: "signalements", icon: "reports", label: t(locale, "admin.reportsNav"), show: permissions.canReviewReports },
        { key: "professionnels", to: "/$locale/admin/professionnels", icon: "professionals", label: t(locale, "dash.nav.professionals"), show: permissions.canManageProfessionals },
      ],
    },
    {
      title: locale === "fr" ? "Publicité et partenaires" : locale === "en" ? "Advertising and partners" : "الإعلانات والشركاء",
      items: [
        { key: "site-web", to: "/$locale/admin/publicites", icon: "dashboard", label: locale === "fr" ? "Publicité et partenaires" : locale === "en" ? "Advertising and partners" : "الإعلانات والشركاء", show: permissions.isSuperAdmin },
        { key: "video-library", to: "/$locale/admin/bibliotheque-video", icon: "ads", label: locale === "fr" ? "Bibliothèque vidéo" : locale === "en" ? "Video library" : "مكتبة الفيديو", show: permissions.isSuperAdmin },
      ],
    },
    {
      title: t(locale, "dash.group.team"),
      items: [
        { key: "delegues", to: "/$locale/admin/delegues", icon: "delegates", label: t(locale, "dash.nav.delegates"), show: permissions.isSuperAdmin },
        { key: "supervision", to: "/$locale/admin/supervision", icon: "supervision", label: t(locale, "dash.nav.supervision"), show: permissions.isSuperAdmin },
      ],
    },
    {
      title: t(locale, "dash.group.system"),
      items: [
        { key: "commercial", to: "/$locale/admin/parametres-commerciaux", icon: "settings", label: locale === "fr" ? "Paramètres commerciaux" : locale === "en" ? "Commercial settings" : "الإعدادات التجارية", show: permissions.isSuperAdmin },
        { key: "subscriptions", to: "/$locale/admin/abonnements", icon: "settings", label: locale === "fr" ? "Abonnements et boutiques" : locale === "en" ? "Subscriptions and stores" : "الاشتراكات والمتاجر", show: permissions.isSuperAdmin },
        { key: "maintenance", to: "/$locale/admin/moderation", hash: "maintenance", icon: "maintenance", label: t(locale, "dash.nav.maintenance"), show: permissions.isSuperAdmin },
      ],
    },
  ];
}

/**
 * Cadre commun des pages super admin et administrateur délégué : charge les
 * droits, affiche la navigation autorisée et gère la déconnexion. Les droits
 * suivent les mêmes règles que la page de modération.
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
  const role: DashboardRole = isSuperAdmin ? "superAdmin" : "delegated";
  const groups = buildGroups(locale, {
    isSuperAdmin,
    canModerate: permissions.includes("moderation:write"),
    canReviewReports: permissions.includes("reports:write"),
    canManageProfessionals: permissions.includes("professionals:write"),
    canManageContent: isSuperAdmin || permissions.includes("content:write"),
  });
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
    <DashboardShell
      locale={locale}
      role={role}
      activeKey={ACTIVE_TO_KEY[active]}
      groups={groups}
      onLogout={() => void handleLogout()}
      logoutError={logoutError ? t(locale, "admin.logoutError") : undefined}
    >
      {children}
    </DashboardShell>
  );
}
