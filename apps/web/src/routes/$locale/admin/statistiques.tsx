import { createFileRoute, Link } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { useEffect, useState } from "react";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { AdminShell } from "../../../components/admin-sidebar";
import { Icon } from "../../../components/dashboard/icons";
import { Alert, Button, LoadingBlock, PageHeader, StatCard } from "../../../components/dashboard/ui";

type StatisticsData = {
  statistics: { places: number; professionals: number; moderators: number };
  trends: Array<{ month: string; places: number; professionals: number; moderators: number }>;
  trendMonths: number;
};

const copy = {
  fr: {
    title: "Statistiques UPK", subtitle: "Suivez l’évolution des lieux, des comptes professionnels et des modérateurs.",
    trend: "Évolution des inscriptions", period: "Période", months3: "3 mois", months6: "6 mois", months12: "12 mois",
    places: "Lieux publiés", professionals: "Professionnels", moderators: "Modérateurs",
    loading: "Chargement des statistiques…", error: "Impossible de charger les statistiques.",
    denied: "Accès réservé au Super Administrateur.", back: "Retour à la vue générale",
    description: "Nombre de fiches et de comptes créés chaque mois.", export: "Exporter CSV",
  },
  en: {
    title: "UPK Statistics", subtitle: "Track the growth of places, professional accounts and moderators.",
    trend: "Registration trends", period: "Period", months3: "3 months", months6: "6 months", months12: "12 months",
    places: "Published places", professionals: "Professionals", moderators: "Moderators",
    loading: "Loading statistics…", error: "Could not load statistics.",
    denied: "Access reserved for the Super Administrator.", back: "Back to overview",
    description: "Places and accounts created each month.", export: "Export CSV",
  },
  ar: {
    title: "إحصائيات UPK", subtitle: "تابع تطور الأماكن والحسابات المهنية والمشرفين.",
    trend: "تطور التسجيلات", period: "الفترة", months3: "3 أشهر", months6: "6 أشهر", months12: "12 شهراً",
    places: "الأماكن المنشورة", professionals: "المهنيون", moderators: "المشرفون",
    loading: "جارٍ تحميل الإحصائيات…", error: "تعذر تحميل الإحصائيات.",
    denied: "الوصول مخصص للمسؤول الأعلى فقط.", back: "العودة إلى النظرة العامة",
    description: "عدد الأماكن والحسابات المنشأة كل شهر.", export: "تصدير CSV",
  },
} as const;

export const Route = createFileRoute("/$locale/admin/statistiques")({
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    return { meta: [{ title: `${copy[locale].title} — UPK` }, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: StatisticsPage,
});

function StatisticsPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  const t = copy[locale];
  useDocumentTitle(`${t.title} — UPK`);
  const [months, setMonths] = useState<3 | 6 | 12>(6);
  const [data, setData] = useState<StatisticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setDenied(false);
    setError(false);
    void fetch(`/api/admin/overview?months=${months}`, { credentials: "include" })
      .then(async (response) => {
        if (response.status === 403) { if (active) setDenied(true); return null; }
        if (!response.ok) throw new Error("statistics");
        return await response.json() as StatisticsData;
      })
      .then((result) => { if (active && result) setData(result); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [months]);

  function exportCsv() {
    if (!data) return;
    const rows = [
      ["section", "metric", "value"],
      ["summary", "published_places", String(data.statistics.places)],
      ["summary", "professionals", String(data.statistics.professionals)],
      ["summary", "moderators", String(data.statistics.moderators)],
      ...data.trends.flatMap((item) => [
        [item.month, "places", String(item.places)],
        [item.month, "professionals", String(item.professionals)],
        [item.month, "moderators", String(item.moderators)],
      ]),
    ];
    const csv = "\uFEFF" + rows.map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `upk-statistiques-${months}m.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const maximum = Math.max(1, ...(data?.trends.flatMap((item) => [item.places, item.professionals, item.moderators]) ?? [1]));
  return (
    <AdminShell locale={locale} active="statistiques">
      <PageHeader
        eyebrow="UPK / Super Admin"
        title={t.title}
        description={t.subtitle}
        actions={
          <>
            {data && <Button variant="secondary" icon="download" onClick={exportCsv}>{t.export}</Button>}
            <Link to="/$locale/admin/moderation" params={{ locale }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--upk-border)] px-4 text-sm font-semibold hover:bg-[var(--upk-muted)]">
              <Icon name="chevronLeft" size={16} className={locale === "ar" ? "rotate-180" : undefined} />{t.back}
            </Link>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4">
        <div><h2 className="font-semibold">{t.trend}</h2><p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{t.description}</p></div>
        <label className="flex items-center gap-2 text-sm"><span className="text-[var(--upk-muted-fg)]">{t.period}</span>
          <select value={months} onChange={(event) => setMonths(Number(event.target.value) as 3 | 6 | 12)} className="min-h-10 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3">
            <option value={3}>{t.months3}</option><option value={6}>{t.months6}</option><option value={12}>{t.months12}</option>
          </select>
        </label>
      </div>
      {loading && <LoadingBlock label={t.loading} />}
      {denied && <Alert tone="danger">{t.denied}</Alert>}
      {error && <Alert tone="danger">{t.error}</Alert>}
      {data && !denied && <>
        <section className="grid gap-4 sm:grid-cols-3">
          <StatCard icon="places" tone="success" label={t.places} value={data.statistics.places.toLocaleString(locale)} />
          <StatCard icon="users" tone="info" label={t.professionals} value={data.statistics.professionals.toLocaleString(locale)} />
          <StatCard icon="shield" label={t.moderators} value={data.statistics.moderators.toLocaleString(locale)} />
        </section>
        <section className="mt-5 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
          <h2 className="text-lg font-semibold">{t.trend}</h2>
          {data.trends.length === 0 ? <p className="mt-4 text-sm text-[var(--upk-muted-fg)]">—</p> : <div className="mt-5 space-y-5">
            {data.trends.map((month) => (
              <div key={month.month} className="grid grid-cols-[4.5rem_1fr] items-center gap-3 text-xs">
                <span className="font-medium text-[var(--upk-muted-fg)]">{new Date(`${month.month}-01T00:00:00`).toLocaleDateString(locale, { month: "short", year: "2-digit" })}</span>
                <div className="space-y-2">
                  {([{ label: t.places, value: month.places, color: "bg-rose-600" }, { label: t.professionals, value: month.professionals, color: "bg-sky-600" }, { label: t.moderators, value: month.moderators, color: "bg-emerald-600" }]).map((item) => (
                    <div key={item.label} className="flex items-center gap-2">
                      <span className="w-28 shrink-0 truncate text-[var(--upk-muted-fg)]">{item.label} · {item.value.toLocaleString(locale)}</span>
                      <div className="h-2 flex-1 rounded-full bg-[var(--upk-muted)]"><div className={`h-2 rounded-full ${item.color}`} style={{ width: `${item.value / maximum * 100}%` }} /></div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>}
        </section>
      </>}
    </AdminShell>
  );
}
