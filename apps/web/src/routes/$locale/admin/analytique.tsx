import { createFileRoute, Link } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { useEffect, useState } from "react";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { AdminShell } from "../../../components/admin-sidebar";

type Row = { label: string; total: number };
type TrendRow = { day: string; page_views: number; visitors: number };
type AnalyticsData = {
  periodDays: number;
  summary: { pageViews: number; visitors: number; sessions: number; activeNow: number };
  comparison: { visitors: number; sessions: number; visitorChange: number | null };
  funnel: { visitors: number; searchers: number; converters: number };
  retention: { cohort_day: string; new_visitors: number; returned_7d: number }[];
  audience: { newVisitors: number; returningVisitors: number; engagedSessions: number; engagementRate: number; averageEngagementSeconds: number };
  behavior: { clicks: number; searches: number; topClicks: Row[] };
  conversions: { total: number; actions: Row[] };
  campaigns: { source: string; medium: string; campaign: string; total: number }[];
  trend: TrendRow[];
  pages: Row[];
  sources: Row[];
  devices: Row[];
  countries: Row[];
  collectedSince: string;
};

const copy = {
  fr: {
    title: "UPK Analytique", subtitle: "Comprenez comment les visiteurs découvrent et utilisent UPK.",
    overview: "Vue analytique", back: "Retour au dashboard", period: "Période",
    days7: "7 derniers jours", days28: "28 derniers jours", days90: "90 derniers jours", days365: "12 derniers mois",
    visitors: "Visiteurs", pageViews: "Pages vues", sessions: "Sessions", active: "Actifs maintenant",
    trend: "Fréquentation", pages: "Pages les plus consultées", sources: "Sources de trafic",
    devices: "Appareils", countries: "Pays", noData: "Aucune donnée pour cette période.",
    loading: "Chargement des statistiques…", error: "Impossible de charger les statistiques. Vérifiez que la migration analytique est appliquée.",
    denied: "Accès réservé au Super Administrateur.", collected: "Collecte activée à partir du déploiement de cette fonctionnalité.",
    mobile: "Mobile", desktop: "Ordinateur", tablet: "Tablette", unknown: "Inconnu",
    direct: "Accès direct", noCountry: "Non déterminé", pageViewsLabel: "Pages vues",
  },
  en: {
    title: "UPK Analytics", subtitle: "Understand how visitors discover and use UPK.",
    overview: "Analytics overview", back: "Back to dashboard", period: "Period",
    days7: "Last 7 days", days28: "Last 28 days", days90: "Last 90 days", days365: "Last 12 months",
    visitors: "Visitors", pageViews: "Page views", sessions: "Sessions", active: "Active now",
    trend: "Traffic", pages: "Top pages", sources: "Traffic sources",
    devices: "Devices", countries: "Countries", noData: "No data for this period.",
    loading: "Loading analytics…", error: "Could not load analytics. Check that the analytics migration has been applied.",
    denied: "Access reserved for the Super Administrator.", collected: "Data collection starts when this feature is deployed.",
    mobile: "Mobile", desktop: "Desktop", tablet: "Tablet", unknown: "Unknown",
    direct: "Direct", noCountry: "Undetermined", pageViewsLabel: "Page views",
  },
  ar: {
    title: "تحليلات UPK", subtitle: "افهم كيف يكتشف الزوار UPK ويستخدمونه.",
    overview: "نظرة عامة على التحليلات", back: "العودة إلى لوحة الإدارة", period: "الفترة",
    days7: "آخر 7 أيام", days28: "آخر 28 يوماً", days90: "آخر 90 يوماً", days365: "آخر 12 شهراً",
    visitors: "الزوار", pageViews: "مشاهدات الصفحات", sessions: "الجلسات", active: "نشطون الآن",
    trend: "حركة الزيارات", pages: "الصفحات الأكثر زيارة", sources: "مصادر الزيارات",
    devices: "الأجهزة", countries: "البلدان", noData: "لا توجد بيانات لهذه الفترة.",
    loading: "جارٍ تحميل التحليلات…", error: "تعذر تحميل التحليلات. تحقق من تطبيق ترحيل قاعدة البيانات.",
    denied: "الوصول مخصص للمسؤول الأعلى فقط.", collected: "يبدأ جمع البيانات عند نشر هذه الميزة.",
    mobile: "هاتف", desktop: "حاسوب", tablet: "جهاز لوحي", unknown: "غير معروف",
    direct: "دخول مباشر", noCountry: "غير محدد", pageViewsLabel: "مشاهدات الصفحات",
  },
} as const;

export const Route = createFileRoute("/$locale/admin/analytique")({
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    return { meta: [{ title: `${copy[locale].title} — UPK` }, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  const t = copy[locale];
  useDocumentTitle(`${t.title} — UPK`);
  const [days, setDays] = useState<7 | 28 | 90 | 365>(28);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setDenied(false);
    setError(false);
    void fetch(`/api/admin/analytics?days=${days}`, { credentials: "include" })
      .then(async (response) => {
        if (response.status === 403) { if (active) setDenied(true); return null; }
        if (!response.ok) throw new Error("analytics");
        return await response.json() as AnalyticsData;
      })
      .then((result) => { if (active && result) setData(result); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [days]);

  function exportCsv() {
    if (!data) return;
    const rows: string[][] = [
      ["section", "metric", "value"],
      ["summary", "visitors", String(data.summary.visitors)],
      ["summary", "page_views", String(data.summary.pageViews)],
      ["summary", "sessions", String(data.summary.sessions)],
      ["audience", "new_visitors", String(data.audience.newVisitors)],
      ["audience", "returning_visitors", String(data.audience.returningVisitors)],
      ["audience", "engagement_rate", String(data.audience.engagementRate)],
      ["behavior", "clicks", String(data.behavior.clicks)],
      ["behavior", "searches", String(data.behavior.searches)],
      ["conversions", "total", String(data.conversions.total)],
      ...data.pages.map((item) => ["pages", item.label, String(item.total)]),
      ...data.sources.map((item) => ["sources", item.label, String(item.total)]),
      ...data.campaigns.map((item) => ["campaigns", `${item.source}/${item.medium}/${item.campaign}`, String(item.total)]),
      ...data.trend.map((item) => ["daily", item.day, String(item.page_views)]),
    ];
    const csv = "\\uFEFF" + rows.map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(",")).join("\\r\\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `upk-analytics-${days}d.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const maxViews = Math.max(1, ...(data?.trend.map((item) => Number(item.page_views)) ?? [1]));
  const deviceLabel = (value: string) => value === "mobile" ? t.mobile : value === "desktop" ? t.desktop : value === "tablet" ? t.tablet : t.unknown;

  return (
    <main dir={locale === "ar" ? "rtl" : "ltr"} className="upk-dashboard upk-super-admin min-h-screen bg-[var(--upk-bg)] px-4 py-6 text-[var(--upk-fg)] sm:px-6 lg:px-8">
      <AdminShell locale={locale} active="analytique">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--upk-primary-text)]">UPK / Super Admin</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">{t.title}</h1>
            <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{t.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {data && <button type="button" onClick={exportCsv} className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] px-4 py-3 text-sm font-semibold hover:bg-[var(--upk-muted)]">{locale === "fr" ? "Exporter CSV" : locale === "ar" ? "تصدير CSV" : "Export CSV"}</button>}
            <Link to="/$locale/admin/moderation" params={{ locale }} className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] px-4 py-3 text-sm font-semibold hover:bg-[var(--upk-muted)]">← {t.back}</Link>
          </div>
        </header>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4">
          <div><h2 className="font-semibold">{t.overview}</h2><p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{t.collected}</p></div>
          <label className="flex items-center gap-2 text-sm"><span className="text-[var(--upk-muted-fg)]">{t.period}</span>
            <select value={days} onChange={(event) => setDays(Number(event.target.value) as 7 | 28 | 90 | 365)} className="min-h-10 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3">
              <option value={7}>{t.days7}</option><option value={28}>{t.days28}</option><option value={90}>{t.days90}</option><option value={365}>{t.days365}</option>
            </select>
          </label>
        </div>

        {loading && <p className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 text-sm text-[var(--upk-muted-fg)]">{t.loading}</p>}
        {denied && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{t.denied}</p>}
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{t.error}</p>}

        {data && !denied && <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: t.visitors, value: data.summary.visitors, icon: "◉" },
              { label: t.pageViews, value: data.summary.pageViews, icon: "▤" },
              { label: t.sessions, value: data.summary.sessions, icon: "↗" },
              { label: t.active, value: data.summary.activeNow, icon: "●" },
            ].map((item) => <article key={item.label} className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <div className="flex items-center justify-between"><p className="text-sm text-[var(--upk-muted-fg)]">{item.label}</p><span className="grid size-10 place-items-center rounded-xl bg-[#fff1f4] text-lg text-[var(--upk-primary-text)]">{item.icon}</span></div>
              <p className="mt-4 text-3xl font-bold tabular-nums">{item.value.toLocaleString(locale)}</p>
            </article>)}
          </section>

          <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: locale === "fr" ? "Nouveaux visiteurs" : locale === "ar" ? "زوار جدد" : "New visitors", value: data.audience.newVisitors },
              { label: locale === "fr" ? "Visiteurs de retour" : locale === "ar" ? "زوار عائدون" : "Returning visitors", value: data.audience.returningVisitors },
              { label: locale === "fr" ? "Sessions engagées" : locale === "ar" ? "جلسات نشطة" : "Engaged sessions", value: data.audience.engagedSessions },
              { label: locale === "fr" ? "Taux d'engagement" : locale === "ar" ? "معدل التفاعل" : "Engagement rate", value: `${data.audience.engagementRate}%` },
            ].map((item) => <article key={item.label} className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <p className="text-sm text-[var(--upk-muted-fg)]">{item.label}</p>
              <p className="mt-3 text-2xl font-bold tabular-nums">{item.value}</p>
            </article>)}
          </section>

          <section className="mt-5 grid gap-5 xl:grid-cols-2">
            <div className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "fr" ? "Comportement" : locale === "ar" ? "السلوك" : "Behavior"}</h2>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div><p className="text-sm text-[var(--upk-muted-fg)]">{locale === "fr" ? "Clics" : locale === "ar" ? "النقرات" : "Clicks"}</p><p className="text-2xl font-bold">{data.behavior.clicks.toLocaleString(locale)}</p></div>
                <div><p className="text-sm text-[var(--upk-muted-fg)]">{locale === "fr" ? "Recherches" : locale === "ar" ? "عمليات البحث" : "Searches"}</p><p className="text-2xl font-bold">{data.behavior.searches.toLocaleString(locale)}</p></div>
              </div>
              <p className="mt-4 text-sm text-[var(--upk-muted-fg)]">{locale === "fr" ? "Types de clics" : locale === "ar" ? "أنواع النقرات" : "Click types"}</p>
              <AnalyticsList title="" rows={data.behavior.topClicks} empty={t.noData} format={(value) => value} />
              <p className="mt-3 text-xs text-[var(--upk-muted-fg)]">{locale === "fr" ? "Durée moyenne mesurée" : locale === "ar" ? "متوسط مدة التفاعل" : "Average measured engagement"} : {Math.floor(data.audience.averageEngagementSeconds / 60)} min {data.audience.averageEngagementSeconds % 60} s</p>
            </div>
            <div className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "fr" ? "Conversions suivies" : locale === "ar" ? "التحويلات المتعقبة" : "Tracked conversions"}</h2>
              <p className="mt-3 text-3xl font-bold">{data.conversions.total.toLocaleString(locale)}</p>
              <AnalyticsList title="" rows={data.conversions.actions} empty={t.noData} format={(value) => value} />
              <p className="mt-3 text-xs text-[var(--upk-muted-fg)]">{locale === "fr" ? "Les conversions personnalisées nécessitent l'attribut data-analytics-event sur l'action concernée." : locale === "ar" ? "تتطلب التحويلات المخصصة إضافة data-analytics-event إلى الإجراء المعني." : "Custom conversions require data-analytics-event on the relevant action."}</p>
            </div>
            <div className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm xl:col-span-2">
              <h2 className="text-lg font-semibold">{locale === "fr" ? "Campagnes d'acquisition (UTM)" : locale === "ar" ? "حملات الاستحواذ (UTM)" : "Acquisition campaigns (UTM)"}</h2>
              {data.campaigns.length === 0 ? <p className="mt-4 text-sm text-[var(--upk-muted-fg)]">{t.noData}</p> : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-[var(--upk-border)] text-[var(--upk-muted-fg)]"><th className="p-2">Source</th><th className="p-2">Medium</th><th className="p-2">Campaign</th><th className="p-2">Visits</th></tr></thead><tbody>{data.campaigns.map((item, index) => <tr key={index} className="border-b border-[var(--upk-border)]"><td className="p-2">{item.source}</td><td className="p-2">{item.medium}</td><td className="p-2">{item.campaign}</td><td className="p-2 tabular-nums">{item.total}</td></tr>)}</tbody></table></div>}
            </div>
          </section>

          <section className="mt-5 grid gap-5 xl:grid-cols-2">
            <div className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "fr" ? "Parcours de conversion" : locale === "ar" ? "مسار التحويل" : "Conversion funnel"}</h2>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "fr" ? "Visiteurs → recherches → conversions suivies. Un visiteur peut apparaître à plusieurs étapes." : locale === "ar" ? "الزوار ← عمليات البحث ← التحويلات المتعقبة." : "Visitors → searches → tracked conversions. A visitor may appear at multiple stages."}</p>
              {[
                { label: locale === "fr" ? "Visiteurs" : locale === "ar" ? "الزوار" : "Visitors", value: data.funnel.visitors },
                { label: locale === "fr" ? "Ont recherché" : locale === "ar" ? "بحثوا" : "Searched", value: data.funnel.searchers },
                { label: locale === "fr" ? "Ont converti" : locale === "ar" ? "أكملوا التحويل" : "Converted", value: data.funnel.converters },
              ].map((item) => <div key={item.label} className="mt-4">
                <div className="mb-1 flex justify-between gap-3 text-sm"><span>{item.label}</span><strong>{item.value.toLocaleString(locale)}</strong></div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--upk-muted)]"><div className="h-full rounded-full bg-[var(--upk-primary)]" style={{ width: `${data.funnel.visitors ? item.value / data.funnel.visitors * 100 : 0}%` }} /></div>
              </div>)}
            </div>
            <div className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "fr" ? "Fidélisation par cohorte" : locale === "ar" ? "الاحتفاظ حسب المجموعة" : "Cohort retention"}</h2>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "fr" ? "Part des nouveaux visiteurs revenus après leur première visite, entre J+1 et J+7." : locale === "ar" ? "الزوار الجدد الذين عادوا بين اليوم الأول واليوم السابع." : "New visitors who returned between day 1 and day 7 after their first visit."}</p>
              {data.retention.length === 0 ? <p className="mt-4 text-sm text-[var(--upk-muted-fg)]">{t.noData}</p> : <div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-[var(--upk-border)] text-[var(--upk-muted-fg)]"><th className="p-2 text-start">{locale === "fr" ? "Cohorte" : locale === "ar" ? "المجموعة" : "Cohort"}</th><th className="p-2 text-end">{locale === "fr" ? "Nouveaux" : locale === "ar" ? "جدد" : "New"}</th><th className="p-2 text-end">J+7</th></tr></thead><tbody>{data.retention.map((item) => <tr key={item.cohort_day} className="border-b border-[var(--upk-border)]"><td className="p-2">{item.cohort_day}</td><td className="p-2 text-end">{item.new_visitors}</td><td className="p-2 text-end">{item.new_visitors ? Math.round(item.returned_7d / item.new_visitors * 100) : 0}%</td></tr>)}</tbody></table></div>}
            </div>
          </section>

          <section className="mt-5 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
            <h2 className="text-lg font-semibold">{locale === "fr" ? "Comparaison avec la période précédente" : locale === "ar" ? "مقارنة بالفترة السابقة" : "Previous period comparison"}</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div><p className="text-sm text-[var(--upk-muted-fg)]">{locale === "fr" ? "Visiteurs précédents" : locale === "ar" ? "الزوار السابقون" : "Previous visitors"}</p><p className="text-xl font-bold">{data.comparison.visitors.toLocaleString(locale)}</p></div>
              <div><p className="text-sm text-[var(--upk-muted-fg)]">{locale === "fr" ? "Sessions précédentes" : locale === "ar" ? "الجلسات السابقة" : "Previous sessions"}</p><p className="text-xl font-bold">{data.comparison.sessions.toLocaleString(locale)}</p></div>
              <div><p className="text-sm text-[var(--upk-muted-fg)]">{locale === "fr" ? "Évolution visiteurs" : locale === "ar" ? "تغير الزوار" : "Visitor change"}</p><p className="text-xl font-bold">{data.comparison.visitorChange === null ? "—" : `${data.comparison.visitorChange > 0 ? "+" : ""}${data.comparison.visitorChange}%`}</p></div>
            </div>
          </section>

          <section className="mt-5 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
            <h2 className="text-lg font-semibold">{t.trend}</h2>
            {data.trend.length === 0 ? <p className="mt-5 text-sm text-[var(--upk-muted-fg)]">{t.noData}</p> : <div className="mt-5 flex h-52 items-end gap-1 overflow-x-auto border-b border-[var(--upk-border)] pb-2">
              {data.trend.map((item) => <div key={item.day} className="flex h-full min-w-5 flex-1 flex-col items-center justify-end gap-2">
                <div title={`${item.page_views} ${t.pageViewsLabel}`} className="w-full max-w-8 rounded-t-md bg-[var(--upk-primary)]" style={{ height: `${Math.max(3, Number(item.page_views) / maxViews * 100)}%` }} />
                <span className="text-[9px] text-[var(--upk-muted-fg)]">{item.day.slice(5)}</span>
              </div>)}
            </div>}
          </section>

          <section className="mt-5 grid gap-5 xl:grid-cols-2">
            <AnalyticsList title={t.pages} rows={data.pages} empty={t.noData} format={(value) => value} />
            <AnalyticsList title={t.sources} rows={data.sources} empty={t.noData} format={(value) => value === "direct" ? t.direct : value} />
            <AnalyticsList title={t.devices} rows={data.devices} empty={t.noData} format={deviceLabel} />
            <AnalyticsList title={t.countries} rows={data.countries} empty={t.noData} format={(value) => value === "—" ? t.noCountry : value} />
          </section>
        </>}
      </AdminShell>
    </main>
  );
}

function AnalyticsList({ title, rows, empty, format }: { title: string; rows: Row[]; empty: string; format: (value: string) => string }) {
  const maximum = Math.max(1, ...rows.map((row) => Number(row.total)));
  return (
    <section className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
      <h2 className="text-lg font-semibold">{title}</h2>
      {rows.length === 0 ? <p className="mt-4 text-sm text-[var(--upk-muted-fg)]">{empty}</p> : <ul className="mt-4 space-y-4">
        {rows.map((row) => <li key={row.label}>
          <div className="mb-1 flex items-center justify-between gap-3 text-sm"><span className="min-w-0 truncate">{format(row.label)}</span><strong className="tabular-nums">{Number(row.total).toLocaleString()}</strong></div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--upk-muted)]"><div className="h-full rounded-full bg-[var(--upk-primary)]" style={{ width: `${Number(row.total) / maximum * 100}%` }} /></div>
        </li>)}
      </ul>}
    </section>
  );
}
