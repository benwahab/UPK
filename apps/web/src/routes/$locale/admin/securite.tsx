import { createFileRoute } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { useCallback, useEffect, useState } from "react";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { AdminShell } from "../../../components/admin-sidebar";
import { Alert, Button, LoadingBlock, PageHeader, StatCard } from "../../../components/dashboard/ui";

type Row = { id: string; action: string; section: string; resultat: string | null; created_at: string; actor_name: string | null };
type Data = {
  generatedAt: string;
  cloudflare: { status: "available" | "partial"; alerts: Record<string, unknown>[]; workerIssues: Record<string, unknown>[]; workerSummary: Record<string, unknown> | null; sources: Record<string, string> };
  rateLimits: { scope: string; hits: number; windows: number }[];
  securityAudit: Row[];
  recentAdminActivity: Row[];
  coverage: { rateLimits: string; securityAudit: string; cloudflare: string };
};
const words = {
  fr: { title:"Sécurité et alertes", subtitle:"Signaux de sécurité disponibles dans UPK et alertes Cloudflare.", refresh:"Actualiser", loading:"Chargement…", denied:"Accès réservé au Super Administrateur.", error:"Impossible de charger les données de sécurité.", scopes:"Périmètres avec limitation active", hits:"Requêtes comptabilisées", events:"Événements sécurité journalisés", cloud:"Alertes Cloudflare", cfStatus:"État de la connexion Cloudflare", cfUnavailable:"Données Cloudflare indisponibles", noCloudEvents:"Aucune alerte retournée par Cloudflare.", noWorkerIssues:"Aucun incident Worker actif retourné.", workerSummary:"Résumé des incidents Worker", alertsList:"Historique des alertes Cloudflare", workerList:"Incidents Workers", ddos:"Attaque DDoS HTTP", worker:"Incidents Workers Cloudflare", active:"Alerte activée", email:"Notification e-mail configurée", limits:"Limitation des requêtes", none:"Aucun compteur actif.", audit:"Journal de sécurité", noAudit:"Aucun événement correspondant dans le journal sur les 7 derniers jours.", activity:"Activité administrative récente", noActivity:"Aucune activité enregistrée.", actor:"Acteur", note:"Les compteurs de limitation ne prouvent pas à eux seuls une attaque. Cette page ne remplace pas les journaux Cloudflare.", updated:"Données actualisées" },
  en: { title:"Security and alerts", subtitle:"Available UPK security signals and Cloudflare alerts.", refresh:"Refresh", loading:"Loading…", denied:"Access reserved for the Super Administrator.", error:"Could not load security data.", scopes:"Scopes with active rate limiting", hits:"Counted requests", events:"Logged security events", cloud:"Cloudflare alerts", cfStatus:"Cloudflare connection status", cfUnavailable:"Cloudflare data unavailable", noCloudEvents:"Cloudflare returned no alerts.", noWorkerIssues:"No active Worker issue returned.", workerSummary:"Worker incident summary", alertsList:"Cloudflare alert history", workerList:"Workers incidents", ddos:"HTTP DDoS attack", worker:"Cloudflare Workers incidents", active:"Alert enabled", email:"Email notification configured", limits:"Request limiting", none:"No active counters.", audit:"Security log", noAudit:"No matching events in the last 7 days.", activity:"Recent administrative activity", noActivity:"No activity recorded.", actor:"Actor", note:"Rate-limit counters do not alone prove an attack. This page does not replace Cloudflare logs.", updated:"Data refreshed" },
  ar: { title:"الأمان والتنبيهات", subtitle:"مؤشرات الأمان المتاحة في UPK وتنبيهات Cloudflare.", refresh:"تحديث", loading:"جارٍ التحميل…", denied:"الوصول مخصص للمسؤول الأعلى فقط.", error:"تعذر تحميل بيانات الأمان.", scopes:"النطاقات ذات التحديد النشط", hits:"الطلبات المسجلة", events:"أحداث الأمان المسجلة", cloud:"تنبيهات Cloudflare", cfStatus:"حالة اتصال Cloudflare", cfUnavailable:"بيانات Cloudflare غير متاحة", noCloudEvents:"لم تُرجع Cloudflare أي تنبيهات.", noWorkerIssues:"لم يتم إرجاع أي حادث نشط للـ Worker.", workerSummary:"ملخص حوادث Worker", alertsList:"سجل تنبيهات Cloudflare", workerList:"حوادث Workers", ddos:"هجوم HTTP DDoS", worker:"حوادث Cloudflare Workers", active:"التنبيه مفعل", email:"إشعار البريد الإلكتروني مُعدّ", limits:"تحديد الطلبات", none:"لا توجد عدادات نشطة.", audit:"سجل الأمان", noAudit:"لا توجد أحداث مطابقة خلال الأيام السبعة الماضية.", activity:"النشاط الإداري الأخير", noActivity:"لا يوجد نشاط مسجل.", actor:"المنفذ", note:"عدادات تحديد الطلبات لا تثبت وحدها وقوع هجوم، وهذه الصفحة لا تحل محل سجلات Cloudflare.", updated:"آخر تحديث" },
} as const;

export const Route = createFileRoute("/$locale/admin/securite")({
  head: ({ params }) => { const locale = localeSchema.parse(params.locale); return { meta: [{ title: `${words[locale].title} — UPK` }, { name:"robots", content:"noindex,nofollow" }] }; },
  component: SecurityPage,
});

function SecurityPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  const t = words[locale];
  useDocumentTitle(`${t.title} — UPK`);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setDenied(false); setError(false);
    try {
      const response = await fetch("/api/admin/security", { credentials:"include", cache:"no-store" });
      if (response.status === 401 || response.status === 403) { setDenied(true); return; }
      if (!response.ok) throw new Error("security");
      setData(await response.json() as Data);
    } catch { setError(true); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const totalHits = data?.rateLimits.reduce((sum, row) => sum + Number(row.hits || 0), 0) ?? 0;
  const dateLocale = locale === "fr" ? "fr-FR" : locale === "ar" ? "ar" : "en";
  return <AdminShell locale={locale} active="security">
    <main className="min-w-0 space-y-6">
      <PageHeader eyebrow="UPK / Super Admin" title={t.title} description={t.subtitle} actions={<Button variant="secondary" icon="refresh" onClick={() => void load()} disabled={loading}>{t.refresh}</Button>} />
      {denied && <Alert tone="danger">{t.denied}</Alert>}
      {error && <Alert tone="danger">{t.error}</Alert>}
      {loading && !data && <LoadingBlock label={t.loading} />}
      {data && <>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard icon="shield" tone="success" label={t.scopes} value={data.rateLimits.length} />
          <StatCard icon="clock" tone="info" label={t.hits} value={totalHits.toLocaleString(dateLocale)} />
          <StatCard icon="alert" tone="warning" label={t.events} value={data.securityAudit.length} />
        </section>
        <section className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
          <h2 className="text-lg font-semibold">{t.cloud}</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {[t.ddos,t.worker].map((name) => <div key={name} className="rounded-xl border border-[var(--upk-border)] p-4"><p className="font-medium">{name}</p><p className="mt-1 text-sm text-amber-700 dark:text-amber-300">{t.active}</p><p className="mt-2 text-xs text-[var(--upk-muted-fg)]">{t.email}</p></div>)}
          </div>
          <p className="mt-3 text-xs text-[var(--upk-muted-fg)]">{data.coverage.cloudflare}</p>
          <p className="mt-2 text-xs font-medium">{t.cfStatus}: {data.cloudflare.status === "available" ? "API Cloudflare connectée" : t.cfUnavailable}</p>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div><h3 className="font-medium">{t.alertsList}</h3>
              {data.cloudflare.alerts.length === 0 ? <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{t.noCloudEvents}</p> : <div className="mt-2 space-y-2">{data.cloudflare.alerts.map((item, index) => <div key={String(item.id ?? item.alert_id ?? index)} className="rounded-lg border border-[var(--upk-border)] p-3 text-sm"><p className="font-medium">{String(item.alert_type ?? item.name ?? item.type ?? "Alerte Cloudflare")}</p><p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{String(item.status ?? item.description ?? "")}</p><p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{String(item.created_at ?? item.timestamp ?? item.started_at ?? "")}</p></div>)}</div>}
            </div>
            <div><h3 className="font-medium">{t.workerList}</h3>
              {data.cloudflare.workerIssues.length === 0 ? <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{t.noWorkerIssues}</p> : <div className="mt-2 space-y-2">{data.cloudflare.workerIssues.map((item, index) => <div key={String(item.id ?? index)} className="rounded-lg border border-[var(--upk-border)] p-3 text-sm"><p className="font-medium">{String(item.title ?? item.name ?? item.issueType ?? "Incident Worker")}</p><p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{String(item.status ?? item.description ?? "")}</p><p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{String(item.lastObserved ?? item.last_observed ?? "")}</p></div>)}</div>}
            </div>
          </div>
          {data.cloudflare.workerSummary && <p className="mt-3 text-xs text-[var(--upk-muted-fg)]">{t.workerSummary}: {Object.entries(data.cloudflare.workerSummary).map(([key, value]) => `${key}: ${String(value)}`).join(" · ")}</p>}
          {Object.entries(data.cloudflare.sources).filter(([, status]) => status !== "available").length > 0 && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{Object.entries(data.cloudflare.sources).filter(([, status]) => status !== "available").map(([key, status]) => `${key}: ${status}`).join(" · ")}</p>}
        </section>
        <section className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
          <h2 className="text-lg font-semibold">{t.limits}</h2><p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{data.coverage.rateLimits}</p>
          {data.rateLimits.length === 0 ? <p className="mt-4 text-sm text-[var(--upk-muted-fg)]">{t.none}</p> : <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[400px] text-left text-sm"><thead><tr className="border-b border-[var(--upk-border)] text-[var(--upk-muted-fg)]"><th className="py-2 pr-3">Scope</th><th className="py-2 pr-3">{t.hits}</th><th className="py-2">Fenêtres</th></tr></thead><tbody>{data.rateLimits.map(row => <tr key={row.scope} className="border-b border-[var(--upk-border)] last:border-0"><td className="py-3 pr-3 font-medium">{row.scope}</td><td className="py-3 pr-3 tabular-nums">{Number(row.hits).toLocaleString(dateLocale)}</td><td className="py-3 tabular-nums">{row.windows}</td></tr>)}</tbody></table></div>}
        </section>
        <section className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
          <h2 className="text-lg font-semibold">{t.audit}</h2><p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{data.coverage.securityAudit}</p>
          {data.securityAudit.length === 0 ? <p className="mt-4 text-sm text-[var(--upk-muted-fg)]">{t.noAudit}</p> : <div className="mt-4 space-y-3">{data.securityAudit.map(row => <div key={row.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--upk-border)] pb-3 last:border-0"><div><p className="font-medium">{row.action}</p><p className="text-xs text-[var(--upk-muted-fg)]">{row.section} · {row.actor_name ?? "—"}</p></div><time className="text-xs text-[var(--upk-muted-fg)]">{new Date(row.created_at).toLocaleString(dateLocale)}</time></div>)}</div>}
        </section>
        <section className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
          <h2 className="text-lg font-semibold">{t.activity}</h2>
          {data.recentAdminActivity.length === 0 ? <p className="mt-4 text-sm text-[var(--upk-muted-fg)]">{t.noActivity}</p> : <div className="mt-4 space-y-3">{data.recentAdminActivity.map(row => <div key={row.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--upk-border)] pb-3 last:border-0"><div><p className="font-medium">{row.action}</p><p className="text-xs text-[var(--upk-muted-fg)]">{row.section} · {row.actor_name ?? "—"}</p></div><time className="text-xs text-[var(--upk-muted-fg)]">{new Date(row.created_at).toLocaleString(dateLocale)}</time></div>)}</div>}
        </section>
        <p className="text-xs text-[var(--upk-muted-fg)]">{t.note} · {t.updated}: {new Date(data.generatedAt).toLocaleString(dateLocale)}</p>
      </>}
    </main>
  </AdminShell>;
}
