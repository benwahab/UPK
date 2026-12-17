import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import type { ModerationPlace, ReportRow } from "@upk/api";
import { localeSchema } from "@upk/domain";
import { formatDate, t, type TranslationKey } from "@upk/i18n";
import { useState } from "react";
import { getTrpcClient } from "../../../lib/trpc";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { SiteContentAdmin } from "../../../components/site-content-admin";
import { AdsAdmin } from "../../../components/ads-admin";
import { MaintenanceAdmin } from "../../../components/maintenance-admin";
import { AdminSidebar } from "../../../components/admin-sidebar";

const REPORT_TYPE_KEYS: Record<string, TranslationKey> = {
  ferme: "report.types.ferme",
  adresse: "report.types.adresse",
  telephone: "report.types.telephone",
  horaire: "report.types.horaire",
  autre: "report.types.autre",
};

export const Route = createFileRoute("/$locale/admin/moderation")({
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    return {
      meta: [
        { title: `${t(locale, "admin.title")} — ${t(locale, "app.name")}` },
        { name: "robots", content: "noindex,nofollow" },
      ],
    };
  },
  component: ModerationPage,
});

function ModerationPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle(`${t(locale, "admin.title")} — ${t(locale, "app.name")}`);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [forceGps, setForceGps] = useState<Record<string, boolean>>({});
  const [pendingPage, setPendingPage] = useState(1);
  const [pendingSource, setPendingSource] = useState<"all" | "openstreetmap" | "soumission_utilisateur">("all");
  const [motifs, setMotifs] = useState<Record<string, string>>({});
  const [reportMotifs, setReportMotifs] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [logoutError, setLogoutError] = useState(false);
  const [activitySearch, setActivitySearch] = useState("");
  const [trendMonths, setTrendMonths] = useState<3 | 6 | 12>(6);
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

  const me = useQuery({
    queryKey: ["moderation", "me"],
    queryFn: () => getTrpcClient().moderation.me.query(),
    enabled: typeof window !== "undefined",
    retry: false,
  });
  const isAdmin = me.data?.isAdmin === true;
  const permissions = me.data?.permissions ?? [];
  const isSuperAdmin = me.data?.isSuperAdmin === true;
  const canModerate = permissions.includes("moderation:write");
  const canReviewReports = permissions.includes("reports:write");
  const canManageContent = isSuperAdmin || permissions.includes("content:write");
  const isSupervisor = me.data?.isSupervisor === true;
  const canDecideReviews = isSuperAdmin || isSupervisor;

  const pending = useQuery({
    queryKey: ["moderation", "pending", pendingPage, pendingSource],
    queryFn: () => getTrpcClient().moderation.pendingPage.query({ page: pendingPage, pageSize: 50, source: pendingSource }),
    enabled: typeof window !== "undefined" && canModerate,
    refetchInterval: 30_000,
  });
  const reviews = useQuery({
    queryKey: ["moderation", "reviews"],
    queryFn: () => getTrpcClient().moderation.reviews.query(),
    enabled: typeof window !== "undefined" && canModerate && canDecideReviews,
    refetchInterval: 30_000,
  });
  const reports = useQuery({
    queryKey: ["moderation", "reports"],
    queryFn: () => getTrpcClient().moderation.reports.query(),
    enabled: typeof window !== "undefined" && canReviewReports,
    refetchInterval: 30_000,
  });

  const overview = useQuery({
    queryKey: ["admin", "overview", trendMonths],
    queryFn: async () => {
      const response = await fetch(`/api/admin/overview?months=${trendMonths}`, { credentials: "include" });
      if (!response.ok) throw new Error("overview");
      return response.json() as Promise<{
        statistics: { places: number; professionals: number; moderators: number };
        alerts: { pendingPlaces: number; pendingReports: number; pendingApplications: number };
        activity: Array<{ id: string; actor_role: string | null; action: string; section: string; cible_type: string | null; cible_id: string | null; resultat: string | null; created_at: string; actor_name: string | null }>;
        trends: Array<{ month: string; places: number; professionals: number; moderators: number }>;
        trendMonths: number;
      }>;
    },
    enabled: typeof window !== "undefined" && isSuperAdmin,
    refetchInterval: 60_000,
    retry: false,
  });

  const filteredActivity = (overview.data?.activity ?? []).filter((entry) => {
    const query = activitySearch.trim().toLocaleLowerCase();
    if (!query) return true;
    return [entry.actor_name, entry.actor_role, entry.action, entry.section, entry.cible_type, entry.cible_id, entry.resultat]
      .some((value) => value?.toLocaleLowerCase().includes(query));
  });

  function exportActivityCsv() {
    const rows = filteredActivity.map((entry) => [entry.created_at, entry.actor_name ?? entry.actor_role ?? "", entry.action, entry.section, entry.cible_type ?? "", entry.cible_id ?? "", entry.resultat ?? ""]);
    const escapeCsv = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const csv = [
      ["Date", "Acteur", "Action", "Section", "Type cible", "Identifiant cible", "Résultat"],
      ...rows,
    ].map((row) => row.map((value) => escapeCsv(String(value))).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `upk-journal-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["moderation"] });
  };
  const refreshPendingAfterDecision = () => {
    // Offset pages shift when a pending record leaves the queue.
    // Restart at page one so unreviewed records cannot be skipped.
    setPendingPage(1);
    invalidate();
  };
  const approve = useMutation({
    mutationFn: (input: { id: string; forceGps: boolean }) =>
      getTrpcClient().moderation.approve.mutate(input),
    onSuccess: (result) => {
      setNotice(result.status === "submitted"
        ? (locale === "ar" ? "أُرسل المكان إلى المشرف للمراجعة." : locale === "en" ? "Sent to your supervisor for review." : "Envoyé à votre superviseur pour validation.")
        : null);
      refreshPendingAfterDecision();
    },
    onError: () => setActionError(t(locale, "admin.error")),
  });
  const reviewDecide = useMutation({
    mutationFn: (input: { id: string; decision: "approve" | "reject"; note?: string }) =>
      getTrpcClient().moderation.reviewDecide.mutate(input),
    onSuccess: refreshPendingAfterDecision,
    onError: () => setActionError(t(locale, "admin.error")),
  });
  const reject = useMutation({
    mutationFn: (input: { id: string; motif: string }) =>
      getTrpcClient().moderation.reject.mutate(input),
    onSuccess: refreshPendingAfterDecision,
    onError: () => setActionError(t(locale, "admin.error")),
  });
  const resolveReport = useMutation({
    mutationFn: (input: { id: string; statut: "traite" | "refuse"; motif?: string }) =>
      getTrpcClient().moderation.resolveReport.mutate(input),
    onSuccess: invalidate,
    onError: () => setActionError(t(locale, "admin.error")),
  });

  if (typeof window !== "undefined" && me.isPending) {
    return <p className="mx-auto max-w-3xl px-6 py-16">{t(locale, "common.loading")}</p>;
  }

  if (me.error || (me.data && !isAdmin)) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="text-3xl font-bold">{t(locale, "admin.unauthorized")}</h1>
        <p className="mt-3 text-[var(--upk-muted-fg)]">{t(locale, "admin.loginRequired")}</p>
        <Link
          to="/$locale/connexion"
          params={{ locale }}
          className="mt-6 inline-block rounded-lg bg-[var(--upk-primary)] px-5 py-3 font-medium text-[var(--upk-primary-fg)]"
        >
          {t(locale, "nav.login")}
        </Link>
      </main>
    );
  }

  return (
    <main dir={locale === "ar" ? "rtl" : "ltr"} className="upk-dashboard upk-super-admin min-h-screen bg-[var(--upk-bg)] text-[var(--upk-fg)]">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 p-4 sm:p-6 lg:flex-row lg:gap-8 lg:p-8">
        <AdminSidebar locale={locale} active="overview" canManageProfessionals={permissions.includes("professionals:write")} isSuperAdmin={isSuperAdmin} canModerate={canModerate} canReviewReports={canReviewReports} canManageContent={canManageContent} onLogout={() => void handleLogout()} logoutError={logoutError} />
        <div className="min-w-0 flex-1" id="dashboard">
          <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div><p className="text-sm font-medium text-[var(--upk-primary-text)]">UPK / {t(locale, "admin.title")}</p><h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{t(locale, "admin.overview")}</h1><p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{t(locale, "admin.subtitle")}</p></div>
            <div className="flex flex-wrap items-center gap-2"><Link to="/$locale/mon-compte" params={{ locale }} className="rounded-lg border border-[var(--upk-border)] px-4 py-2 text-sm font-semibold">{locale === "en" ? "My account" : locale === "ar" ? "حسابي" : "Mon compte"}</Link><div className="rounded-full border border-[var(--upk-border)] bg-[var(--upk-card)] px-4 py-2 text-sm font-medium text-[var(--upk-muted-fg)]">{t(locale, "admin.secure")}</div></div>
          </header>

          <section aria-label={t(locale, "admin.overview")} className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <div className="flex items-center justify-between"><p className="text-sm font-medium text-[var(--upk-muted-fg)]">{locale === "ar" ? "أماكن بانتظار المراجعة" : locale === "en" ? "Places awaiting review" : "Lieux à modérer"}</p><span className="grid size-10 place-items-center rounded-xl bg-[#ffe5eb] text-xl text-[var(--upk-primary-text)]">◷</span></div>
              <p className="mt-4 text-3xl font-bold tabular-nums">{isSuperAdmin ? overview.data?.alerts.pendingPlaces ?? "—" : pending.data?.total ?? "—"}</p>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "تحتاج إلى مراجعة" : locale === "en" ? "Require review" : "En attente de validation"}</p>
            </article>
            <article className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <div className="flex items-center justify-between"><p className="text-sm font-medium text-[var(--upk-muted-fg)]">{locale === "ar" ? "بلاغات مفتوحة" : locale === "en" ? "Open reports" : "Signalements ouverts"}</p><span className="grid size-10 place-items-center rounded-xl bg-[#ffe5eb] text-xl text-[var(--upk-primary-text)]">⚑</span></div>
              <p className="mt-4 text-3xl font-bold tabular-nums">{isSuperAdmin ? overview.data?.alerts.pendingReports ?? "—" : reports.data?.length ?? "—"}</p>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "تحتاج إلى معالجة" : locale === "en" ? "Need attention" : "À traiter"}</p>
            </article>
            <article className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <div className="flex items-center justify-between"><p className="text-sm font-medium text-[var(--upk-muted-fg)]">{locale === "ar" ? "أماكن منشورة" : locale === "en" ? "Published places" : "Lieux publiés"}</p><span className="grid size-10 place-items-center rounded-xl bg-[#ffe5eb] text-xl text-[var(--upk-primary-text)]">⌖</span></div>
              <p className="mt-4 text-3xl font-bold tabular-nums">{isSuperAdmin ? overview.data?.statistics.places ?? "—" : "—"}</p>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "أماكن معتمدة ونشطة" : locale === "en" ? "Approved and active" : "Validés et actifs"}</p>
            </article>
            <article className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <div className="flex items-center justify-between"><p className="text-sm font-medium text-[var(--upk-muted-fg)]">{locale === "ar" ? "الحسابات المهنية والإشرافية" : locale === "en" ? "Professional & moderator accounts" : "Comptes pros et modérateurs"}</p><span className="grid size-10 place-items-center rounded-xl bg-[#ffe5eb] text-xl text-[var(--upk-primary-text)]">♙</span></div>
              <p className="mt-4 text-3xl font-bold tabular-nums">{isSuperAdmin && overview.data ? overview.data.statistics.professionals + overview.data.statistics.moderators : "—"}</p>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "الحسابات المعتمدة" : locale === "en" ? "Approved accounts" : "Comptes approuvés"}</p>
            </article>
          </section>
          {isSuperAdmin && <section className="mb-6 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2"><span className="text-xl text-[var(--upk-primary-text)]">↗</span><h2 className="text-lg font-semibold">{locale === "ar" ? "وصول سريع" : locale === "en" ? "Quick access" : "Accès rapides"}</h2></div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { href: "#moderation", label: locale === "ar" ? "مراجعة الأماكن" : locale === "en" ? "Moderate places" : "Modérer les lieux" },
                { href: "#signalements", label: locale === "ar" ? "معالجة البلاغات" : locale === "en" ? "Handle reports" : "Traiter les signalements" },
                { href: "#contenu", label: locale === "ar" ? "محتوى الصفحة الرئيسية" : locale === "en" ? "Homepage content" : "Contenu de l’accueil" },
                { href: "/"+locale+"/admin/delegues", label: locale === "ar" ? "المسؤولون المفوضون" : locale === "en" ? "Delegated administrators" : "Administrateurs délégués" },
              ].map((item) => <a key={item.href} href={item.href} className="flex min-h-14 items-center justify-between gap-3 rounded-xl bg-[#fff1f4] px-4 py-3 text-sm font-semibold text-[var(--upk-primary-text)] transition hover:bg-[#ffe5eb]"><span>{item.label}</span><span aria-hidden="true">→</span></a>)}
            </div>
          </section>}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm">
            <div><p className="font-semibold">{t(locale, "admin.activity")}</p><p className="text-xs text-[var(--upk-muted-fg)]">{t(locale, "admin.refreshHint")}</p></div>
            <button type="button" onClick={() => { if (canModerate) void pending.refetch(); if (canReviewReports) void reports.refetch(); if (isSuperAdmin) void overview.refetch(); }} className="rounded-xl bg-[var(--upk-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:brightness-95">↻ {t(locale, "admin.refresh")}</button>
          </div>
          {isSuperAdmin && <div id="maintenance"><MaintenanceAdmin locale={locale} /></div>}
          {canManageContent && <div id="contenu"><SiteContentAdmin locale={locale} /><div id="publicites"><AdsAdmin locale={locale} /></div></div>}

          {isSuperAdmin && <div className="mt-6 grid gap-4 xl:grid-cols-2">
            <section id="permissions" className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "ar" ? "الأدوار والصلاحيات" : locale === "en" ? "Roles & permissions" : "Rôles et permissions"}</h2>
              <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{locale === "ar" ? "إدارة صلاحيات المشرفين المفوضين ومراجعة طلبات المشرفين." : locale === "en" ? "Manage delegated moderator permissions and review moderator applications." : "Gérer les droits des modérateurs délégués et examiner leurs demandes."}</p>
              <Link to="/$locale/admin/delegues" params={{ locale }} className="mt-4 inline-flex rounded-xl bg-[var(--upk-primary)] px-4 py-2.5 text-sm font-semibold text-white">{locale === "ar" ? "إدارة الصلاحيات" : locale === "en" ? "Manage permissions" : "Gérer les permissions"}</Link>
            </section>
            <section id="statistiques" className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "ar" ? "الإحصائيات" : locale === "en" ? "Statistics" : "Statistiques"}</h2>
              {overview.isLoading ? <p className="mt-3 text-sm text-[var(--upk-muted-fg)]">…</p> : overview.isError ? <p role="alert" className="mt-3 text-sm text-red-600">{locale === "ar" ? "تعذر تحميل الإحصائيات." : locale === "en" ? "Could not load statistics." : "Impossible de charger les statistiques."}</p> : <div className="mt-4 grid grid-cols-3 gap-3">
                <div><p className="text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "أماكن منشورة" : locale === "en" ? "Published places" : "Fiches publiées"}</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview.data?.statistics.places ?? "—"}</p></div>
                <div><p className="text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "محترفون" : locale === "en" ? "Professionals" : "Professionnels"}</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview.data?.statistics.professionals ?? "—"}</p></div>
                <div><p className="text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "مشرفون" : locale === "en" ? "Moderators" : "Modérateurs"}</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview.data?.statistics.moderators ?? "—"}</p></div>
              </div>}
            </section>
            <section className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{locale === "ar" ? "تطور التسجيلات" : locale === "en" ? "Registration trends" : "Évolution des inscriptions"}</h2><label className="flex items-center gap-2 text-sm text-[var(--upk-muted-fg)]"><span>{locale === "ar" ? "الفترة" : locale === "en" ? "Period" : "Période"}</span><select value={trendMonths} onChange={(event) => setTrendMonths(Number(event.target.value) as 3 | 6 | 12)} className="min-h-9 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 text-sm text-[var(--upk-fg)]"><option value={3}>{locale === "ar" ? "3 أشهر" : locale === "en" ? "3 months" : "3 mois"}</option><option value={6}>{locale === "ar" ? "6 أشهر" : locale === "en" ? "6 months" : "6 mois"}</option><option value={12}>{locale === "ar" ? "12 شهراً" : locale === "en" ? "12 months" : "12 mois"}</option></select></label></div>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "عدد السجلات حسب تاريخ الإنشاء" : locale === "en" ? "Records grouped by creation date" : "Nombre de fiches et de demandes créées chaque mois"}</p>
              {overview.isLoading ? <p className="mt-4 text-sm">…</p> : overview.isError ? <p className="mt-4 text-sm text-red-600">{locale === "ar" ? "تعذر تحميل البيانات." : locale === "en" ? "Unable to load data." : "Données indisponibles."}</p> : <div className="mt-4 space-y-4">{(overview.data?.trends ?? []).map((month) => {
                const maximum = Math.max(1, ...(overview.data?.trends ?? []).flatMap((item) => [item.places, item.professionals, item.moderators]));
                return <div key={month.month} className="grid grid-cols-[4.5rem_1fr] items-center gap-3 text-xs"><span className="font-medium text-[var(--upk-muted-fg)]">{new Date(`${month.month}-01T00:00:00`).toLocaleDateString(locale, { month: "short", year: "2-digit" })}</span><div className="space-y-1"><div className="flex items-center gap-2"><span className="w-20 shrink-0 text-[var(--upk-muted-fg)]">{locale === "ar" ? "الأماكن" : locale === "en" ? "Places" : "Lieux"} · {month.places}</span><div className="h-2 flex-1 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-rose-600" style={{ width: `${month.places / maximum * 100}%` }} /></div></div><div className="flex items-center gap-2"><span className="w-20 shrink-0 text-[var(--upk-muted-fg)]">{locale === "ar" ? "محترفون" : locale === "en" ? "Pros" : "Pros"} · {month.professionals}</span><div className="h-2 flex-1 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-sky-600" style={{ width: `${month.professionals / maximum * 100}%` }} /></div></div><div className="flex items-center gap-2"><span className="w-20 shrink-0 text-[var(--upk-muted-fg)]">{locale === "ar" ? "مشرفون" : locale === "en" ? "Moderators" : "Modérateurs"} · {month.moderators}</span><div className="h-2 flex-1 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-emerald-600" style={{ width: `${month.moderators / maximum * 100}%` }} /></div></div></div></div>;
              })}</div>}
            </section>
            <section id="alertes" className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "ar" ? "التنبيهات" : locale === "en" ? "Alerts" : "Alertes"}</h2>
              <div className="mt-3 flex flex-wrap gap-3 text-sm">
                <a href="#moderation" className="rounded-lg bg-[#fff1f4] px-3 py-2 text-slate-700 hover:underline">{locale === "ar" ? "أماكن تنتظر المراجعة" : locale === "en" ? "Places awaiting review" : "Fiches à valider"}: <strong>{overview.data?.alerts.pendingPlaces ?? "—"}</strong></a>
                <a href="#signalements" className="rounded-lg bg-amber-50 px-3 py-2 text-slate-700 hover:underline">{locale === "ar" ? "بلاغات مفتوحة" : locale === "en" ? "Open reports" : "Signalements ouverts"}: <strong>{overview.data?.alerts.pendingReports ?? "—"}</strong></a>
                <a href={"/"+locale+"/admin/delegues"} className="rounded-lg bg-sky-50 px-3 py-2 text-slate-700 hover:underline">{locale === "ar" ? "طلبات حسابات" : locale === "en" ? "Account applications" : "Demandes de compte"}: <strong>{overview.data?.alerts.pendingApplications ?? "—"}</strong></a>
              </div>
            </section>
            <section id="journal" className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "ar" ? "النشاط الأخير" : locale === "en" ? "Recent activity" : "Activité récente"}</h2>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row"><input value={activitySearch} onChange={(event) => setActivitySearch(event.target.value)} placeholder={locale === "ar" ? "ابحث في سجل النشاط" : locale === "en" ? "Search activity log" : "Rechercher dans le journal"} aria-label={locale === "ar" ? "بحث في سجل النشاط" : locale === "en" ? "Search activity log" : "Rechercher dans le journal"} className="min-h-10 min-w-0 flex-1 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 text-sm"/><button type="button" onClick={exportActivityCsv} disabled={filteredActivity.length === 0} className="rounded-lg border border-[var(--upk-border)] px-3 py-2 text-sm font-semibold disabled:opacity-50">{locale === "ar" ? "تصدير CSV" : locale === "en" ? "Export CSV" : "Exporter CSV"}</button></div>
              {overview.isLoading ? <p className="mt-3 text-sm text-[var(--upk-muted-fg)]">…</p> : overview.isError ? <p role="alert" className="mt-3 text-sm text-red-600">{locale === "ar" ? "تعذر تحميل سجل النشاط." : locale === "en" ? "Could not load activity log." : "Impossible de charger le journal."}</p> : <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-200 text-[var(--upk-muted-fg)]"><th className="py-2 pr-3">{locale === "ar" ? "الوقت" : locale === "en" ? "When" : "Date"}</th><th className="py-2 pr-3">{locale === "ar" ? "الفاعل" : locale === "en" ? "Actor" : "Acteur"}</th><th className="py-2 pr-3">{locale === "ar" ? "الإجراء" : locale === "en" ? "Action" : "Action"}</th><th className="py-2">{locale === "ar" ? "النتيجة" : locale === "en" ? "Result" : "Résultat"}</th></tr></thead><tbody>{filteredActivity.map((entry) => <tr key={entry.id} className="border-b border-[var(--upk-border)]"><td className="py-2 pr-3 whitespace-nowrap">{new Date(entry.created_at).toLocaleString(locale)}</td><td className="py-2 pr-3">{entry.actor_name ?? entry.actor_role ?? "—"}</td><td className="py-2 pr-3">{entry.action}</td><td className="py-2">{entry.resultat ?? "—"}</td></tr>)}</tbody></table>{filteredActivity.length === 0 && <p className="py-3 text-sm text-[var(--upk-muted-fg)]">{locale === "ar" ? "لا توجد أنشطة مسجلة بعد." : locale === "en" ? "No activity recorded yet." : "Aucune activité enregistrée pour le moment."}</p>}</div>}
            </section>
          </div>}
      {actionError && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {actionError}
        </p>
      )}
      {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      {canModerate && canDecideReviews && <section id="revues" className="mt-8 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
        <h2 className="text-xl font-semibold">
          {locale === "ar" ? "عمليات التحقق للمراجعة" : locale === "en" ? "Validations to review" : "Validations à revoir"} ({reviews.data?.length ?? 0})
        </h2>
        <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{locale === "ar" ? "عند الموافقة يظهر المكان. عند الرفض يعيد المشرف مراجعته مع ملاحظتك." : locale === "en" ? "If you approve, the place is shown. If you reject, the moderator must redo it with your note." : "Si vous validez, le lieu est affiché. Si vous refusez, le modérateur doit le reprendre avec votre note."}</p>
        {reviews.data?.length === 0 ? (
          <p className="mt-3 text-[var(--upk-muted-fg)]">{t(locale, "admin.empty")}</p>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            {reviews.data?.map((review) => (
              <div key={review.place.id}>
                <p className="mb-1 text-xs font-semibold text-[var(--upk-primary-text)]">{locale === "ar" ? "تم التحقق بواسطة" : locale === "en" ? "Validated by" : "Validé par"} {review.moderatorName}</p>
                <ul>
                  <PendingCard
                    place={review.place}
                    locale={locale}
                    forceGps={review.forceGps}
                    onForceGps={() => undefined}
                    motif={reviewNotes[review.place.id] ?? ""}
                    onMotif={(value) => setReviewNotes((current) => ({ ...current, [review.place.id]: value }))}
                    onApprove={() => reviewDecide.mutate({ id: review.place.id, decision: "approve" })}
                    onReject={() => reviewDecide.mutate({ id: review.place.id, decision: "reject", note: reviewNotes[review.place.id] ?? "" })}
                    busy={reviewDecide.isPending}
                  />
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>}

      {canModerate && <section id="moderation" className="mt-8 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
        <h2 className="text-xl font-semibold">
          {t(locale, "admin.pending")} ({pending.data?.total ?? 0})
        </h2>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="text-sm font-medium" htmlFor="pending-source">
            {locale === "ar" ? "مصدر الأماكن" : locale === "en" ? "Place source" : "Source des lieux"}
          </label>
          <select
            id="pending-source"
            value={pendingSource}
            onChange={(event) => { setPendingSource(event.target.value as typeof pendingSource); setPendingPage(1); }}
            className="rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 py-2 text-sm"
          >
            <option value="all">{locale === "ar" ? "كل المصادر" : locale === "en" ? "All sources" : "Toutes les sources"}</option>
            <option value="openstreetmap">OpenStreetMap</option>
            <option value="soumission_utilisateur">{locale === "ar" ? "مساهمات المواطنين" : locale === "en" ? "Citizen submissions" : "Soumissions citoyennes"}</option>
          </select>
        </div>
        {pending.data?.items.length === 0 ? (
          <p className="mt-3 text-[var(--upk-muted-fg)]">{t(locale, "admin.empty")}</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {pending.data?.items.map((place) => (
              <PendingCard
                key={place.id}
                place={place}
                locale={locale}
                forceGps={Boolean(forceGps[place.id])}
                onForceGps={(value) =>
                  setForceGps((current) => ({ ...current, [place.id]: value }))
                }
                motif={motifs[place.id] ?? ""}
                onMotif={(value) =>
                  setMotifs((current) => ({ ...current, [place.id]: value }))
                }
                onApprove={() =>
                  approve.mutate({ id: place.id, forceGps: Boolean(forceGps[place.id]) })
                }
                onReject={() => reject.mutate({ id: place.id, motif: motifs[place.id] ?? "" })}
                busy={approve.isPending || reject.isPending}
              />
            ))}
          </ul>
        )}
        {pending.data && pending.data.total > pending.data.pageSize && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--upk-border)] pt-4">
            <p className="text-sm text-[var(--upk-muted-fg)]">
              {locale === "ar" ? `الصفحة ${pending.data.page} من ${Math.ceil(pending.data.total / pending.data.pageSize)}` : locale === "en" ? `Page ${pending.data.page} of ${Math.ceil(pending.data.total / pending.data.pageSize)}` : `Page ${pending.data.page} sur ${Math.ceil(pending.data.total / pending.data.pageSize)} — ${pending.data.total} lieux`}
            </p>
            <div className="flex gap-2">
              <button type="button" disabled={pendingPage <= 1} onClick={() => setPendingPage((page) => Math.max(1, page - 1))} className="rounded-xl border border-[var(--upk-border)] px-4 py-2 text-sm disabled:opacity-40">
                {locale === "ar" ? "السابق" : locale === "en" ? "Previous" : "Précédent"}
              </button>
              <button type="button" disabled={pendingPage >= Math.ceil(pending.data.total / pending.data.pageSize)} onClick={() => setPendingPage((page) => page + 1)} className="rounded-xl border border-[var(--upk-border)] px-4 py-2 text-sm disabled:opacity-40">
                {locale === "ar" ? "التالي" : locale === "en" ? "Next" : "Suivant"}
              </button>
            </div>
          </div>
        )}
      </section>}

      {canReviewReports && <section id="signalements" className="mt-6 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
        <h2 className="text-xl font-semibold">
          {t(locale, "admin.reports")} ({reports.data?.length ?? 0})
        </h2>
        {reports.data?.length === 0 ? (
          <p className="mt-3 text-[var(--upk-muted-fg)]">{t(locale, "admin.empty")}</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {reports.data?.map((report) => (
              <ReportCard
                key={report.id}
                report={report}
                locale={locale}
                motif={reportMotifs[report.id] ?? ""}
                onMotif={(value) =>
                  setReportMotifs((current) => ({ ...current, [report.id]: value }))
                }
                onResolve={(statut) =>
                  resolveReport.mutate({
                    id: report.id,
                    statut,
                    motif: reportMotifs[report.id] || undefined,
                  })
                }
                busy={resolveReport.isPending}
              />
            ))}
          </ul>
        )}
      </section>}
        </div>
      </div>
    </main>
  );
}

function PendingCard({
  place,
  locale,
  forceGps,
  onForceGps,
  motif,
  onMotif,
  onApprove,
  onReject,
  busy,
}: {
  place: ModerationPlace;
  locale: "fr" | "en" | "ar";
  forceGps: boolean;
  onForceGps: (value: boolean) => void;
  motif: string;
  onMotif: (value: string) => void;
  onApprove: () => void;
  onReject: () => void;
  busy: boolean;
}) {
  const gpsWarning = place.gpsPrecisionM !== null && place.gpsPrecisionM > 20;
  return (
    <li className="rounded-xl border border-[var(--upk-border)] p-4">
      <h3 className="text-lg font-semibold">{place.nom}</h3>
      <p className="text-sm text-[var(--upk-muted-fg)]">
        {place.categorieNom}
        {place.quartier ? ` · ${place.quartier}` : ""}
        {place.ville ? ` · ${place.ville}` : ""}
      </p>
      {place.supervisorNote && (
        <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <strong>{locale === "ar" ? "للإعادة:" : locale === "en" ? "To redo:" : "À reprendre :"}</strong> {place.supervisorNote}
        </p>
      )}
      {place.description && <p className="mt-2">{place.description}</p>}
      <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-medium">{t(locale, "contribute.latitude")}</dt>
          <dd>{place.latitude}</dd>
        </div>
        <div>
          <dt className="font-medium">{t(locale, "contribute.longitude")}</dt>
          <dd>{place.longitude}</dd>
        </div>
        {place.telephone && (
          <div>
            <dt className="font-medium">{t(locale, "contribute.phone")}</dt>
            <dd>{place.telephone}</dd>
          </div>
        )}
        {place.contactEmail && (
          <div>
            <dt className="font-medium">{t(locale, "admin.contact")}</dt>
            <dd className="break-all">{place.contactEmail}</dd>
          </div>
        )}
        <div>
          <dt className="font-medium">{t(locale, "admin.created")}</dt>
          <dd>{formatDate(locale, new Date(place.createdAt))}</dd>
        </div>
        {place.admin && (
          <div>
            <dt className="font-medium">{t(locale, "admin.adminArea")}</dt>
            <dd>
              {[
                place.admin.country.name,
                place.admin.adm1?.name,
                place.admin.adm2?.name,
                place.admin.adm3?.name,
              ]
                .filter(Boolean)
                .join(" · ")}
            </dd>
          </div>
        )}
      </dl>
      {place.gpsPrecisionM !== null && (
        <p className={gpsWarning ? "mt-2 text-sm text-red-700" : "mt-2 text-sm"}>
          {gpsWarning
            ? t(locale, "admin.gpsWarning").replace("{value}", String(place.gpsPrecisionM))
            : t(locale, "contribute.locationAccuracy").replace(
                "{value}",
                String(place.gpsPrecisionM),
              )}
        </p>
      )}
      {place.photos.length > 0 && (
        <div className="mt-3">
          <p className="text-sm font-medium">{t(locale, "admin.photos")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {place.photos.map((photo) => (
              <img
                key={photo.key}
                src={photo.url}
                alt={photo.alt ?? place.nom}
                loading="lazy"
                className="h-24 w-24 rounded-lg object-cover"
              />
            ))}
          </div>
        </div>
      )}
      {gpsWarning && (
        <label className="mt-3 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={forceGps}
            onChange={(event) => onForceGps(event.target.checked)}
            className="mt-1"
          />
          <span>{t(locale, "admin.forceGps")}</span>
        </label>
      )}
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <button
          type="button"
          onClick={onApprove}
          disabled={busy || (gpsWarning && !forceGps)}
          className="rounded-lg bg-[var(--upk-primary)] px-4 py-2 text-sm font-medium text-[var(--upk-primary-fg)] disabled:opacity-60"
        >
          {t(locale, "admin.approve")}
        </button>
        <label className="min-w-[200px] flex-1">
          <span className="text-xs font-medium">{t(locale, "admin.reason")}</span>
          <input
            value={motif}
            onChange={(event) => onMotif(event.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 py-2 text-sm"
          />
        </label>
        <button
          type="button"
          onClick={onReject}
          disabled={busy || motif.trim().length < 5}
          className="rounded-lg border border-[var(--upk-border)] px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {t(locale, "admin.rejectConfirm")}
        </button>
      </div>
    </li>
  );
}

function ReportCard({
  report,
  locale,
  motif,
  onMotif,
  onResolve,
  busy,
}: {
  report: ReportRow;
  locale: "fr" | "en" | "ar";
  motif: string;
  onMotif: (value: string) => void;
  onResolve: (statut: "traite" | "refuse") => void;
  busy: boolean;
}) {
  const typeKey = REPORT_TYPE_KEYS[report.typeProbleme];
  return (
    <li className="rounded-xl border border-[var(--upk-border)] p-4">
      <h3 className="font-semibold">{report.placeNom}</h3>
      <p className="text-sm text-[var(--upk-muted-fg)]">
        {typeKey ? t(locale, typeKey) : report.typeProbleme}
        {" · "}
        {formatDate(locale, new Date(report.createdAt))}
      </p>
      {report.description && <p className="mt-2">{report.description}</p>}
      {report.email && <p className="mt-2 text-sm break-all">{report.email}</p>}
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="min-w-[200px] flex-1">
          <span className="text-xs font-medium">{t(locale, "admin.reason")}</span>
          <input
            value={motif}
            onChange={(event) => onMotif(event.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 py-2 text-sm"
          />
        </label>
        <button
          type="button"
          onClick={() => onResolve("traite")}
          disabled={busy}
          className="rounded-lg bg-[var(--upk-primary)] px-4 py-2 text-sm font-medium text-[var(--upk-primary-fg)] disabled:opacity-60"
        >
          {t(locale, "admin.resolve")}
        </button>
        <button
          type="button"
          onClick={() => onResolve("refuse")}
          disabled={busy || motif.trim().length < 5}
          className="rounded-lg border border-[var(--upk-border)] px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {t(locale, "admin.reject")}
        </button>
      </div>
    </li>
  );
}
