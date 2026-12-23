import { createFileRoute } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { useEffect, useMemo, useState } from "react";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { AdminShell } from "../../../components/admin-sidebar";
import { Icon } from "../../../components/dashboard/icons";
import { Alert, Button, LoadingBlock, PageHeader } from "../../../components/dashboard/ui";

type ActivityEntry = {
  id: string;
  actor_role: string | null;
  action: string;
  section: string;
  cible_type: string | null;
  cible_id: string | null;
  resultat: string | null;
  created_at: string;
  actor_name: string | null;
};

const copy = {
  fr: {
    title: "Activités récentes", subtitle: "Consultez l’historique des actions réalisées dans l’administration UPK.",
    search: "Rechercher par acteur, action, section ou résultat…", export: "Exporter CSV",
    date: "Date", actor: "Acteur", action: "Action", section: "Section", target: "Élément concerné", result: "Résultat",
    loading: "Chargement du journal…", error: "Impossible de charger le journal d’activités.",
    denied: "Accès réservé au Super Administrateur.", empty: "Aucune activité enregistrée pour le moment.", count: "activité(s)",
  },
  en: {
    title: "Recent activity", subtitle: "Review the history of actions performed in UPK administration.",
    search: "Search by actor, action, section or result…", export: "Export CSV",
    date: "Date", actor: "Actor", action: "Action", section: "Section", target: "Target", result: "Result",
    loading: "Loading activity log…", error: "Could not load the activity log.",
    denied: "Access reserved for the Super Administrator.", empty: "No activity recorded yet.", count: "activity item(s)",
  },
  ar: {
    title: "الأنشطة الأخيرة", subtitle: "راجع سجل الإجراءات المنفذة في إدارة UPK.",
    search: "ابحث حسب الفاعل أو الإجراء أو القسم أو النتيجة…", export: "تصدير CSV",
    date: "التاريخ", actor: "الفاعل", action: "الإجراء", section: "القسم", target: "العنصر المعني", result: "النتيجة",
    loading: "جارٍ تحميل سجل الأنشطة…", error: "تعذر تحميل سجل الأنشطة.",
    denied: "الوصول مخصص للمسؤول الأعلى فقط.", empty: "لا توجد أنشطة مسجلة بعد.", count: "نشاط",
  },
} as const;

export const Route = createFileRoute("/$locale/admin/activites")({
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    return { meta: [{ title: `${copy[locale].title} — UPK` }, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: RecentActivityPage,
});

function RecentActivityPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  const t = copy[locale];
  useDocumentTitle(`${t.title} — UPK`);
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch("/api/admin/overview?months=12", { credentials: "include" })
      .then(async (response) => {
        if (response.status === 403) { if (active) setDenied(true); return null; }
        if (!response.ok) throw new Error("activity");
        return await response.json() as { activity: ActivityEntry[] };
      })
      .then((data) => { if (active && data) setEntries(data.activity ?? []); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return entries;
    return entries.filter((entry) =>
      [entry.actor_name, entry.actor_role, entry.action, entry.section, entry.cible_type, entry.cible_id, entry.resultat]
        .some((value) => value?.toLocaleLowerCase().includes(query)),
    );
  }, [entries, search]);

  function exportCsv() {
    const rows = filtered.map((entry) => [entry.created_at, entry.actor_name ?? entry.actor_role ?? "", entry.action, entry.section, entry.cible_type ?? "", entry.cible_id ?? "", entry.resultat ?? ""]);
    const escapeCsv = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const csv = [["Date", "Acteur", "Action", "Section", "Type cible", "Identifiant cible", "Résultat"], ...rows]
      .map((row) => row.map((value) => escapeCsv(String(value))).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `upk-journal-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AdminShell locale={locale} active="activity">
      <div className="space-y-6">
        <PageHeader title={t.title} description={t.subtitle} />
        {denied ? <Alert tone="danger">{t.denied}</Alert> : error ? <Alert tone="danger">{t.error}</Alert> : (
          <section className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">{t.search}</span>
                <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--upk-muted-fg)]" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} className="min-h-11 w-full rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] py-2 pl-10 pr-3 text-sm" />
              </label>
              <Button icon="download" variant="secondary" onClick={exportCsv} disabled={loading || filtered.length === 0}>{t.export}</Button>
            </div>
            <div className="mt-4 flex items-center justify-between text-sm text-[var(--upk-muted-fg)]">
              <span>{filtered.length.toLocaleString(locale)} {t.count}</span>
            </div>
            {loading ? <LoadingBlock label={t.loading} /> : filtered.length === 0 ? (
              <p className="py-12 text-center text-sm text-[var(--upk-muted-fg)]">{t.empty}</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead><tr className="border-b border-[var(--upk-border)] text-xs text-[var(--upk-muted-fg)]">
                    <th className="px-3 py-3">{t.date}</th><th className="px-3 py-3">{t.actor}</th><th className="px-3 py-3">{t.action}</th><th className="px-3 py-3">{t.section}</th><th className="px-3 py-3">{t.target}</th><th className="px-3 py-3">{t.result}</th>
                  </tr></thead>
                  <tbody>{filtered.map((entry) => (
                    <tr key={entry.id} className="border-b border-[var(--upk-border)] last:border-0 hover:bg-[var(--upk-muted)]/40">
                      <td className="whitespace-nowrap px-3 py-3 text-[var(--upk-muted-fg)]">{new Date(entry.created_at).toLocaleString(locale)}</td>
                      <td className="px-3 py-3 font-medium">{entry.actor_name ?? entry.actor_role ?? "—"}</td>
                      <td className="px-3 py-3">{entry.action}</td>
                      <td className="px-3 py-3">{entry.section}</td>
                      <td className="px-3 py-3">{[entry.cible_type, entry.cible_id].filter(Boolean).join(" · ") || "—"}</td>
                      <td className="px-3 py-3">{entry.resultat ?? "—"}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </AdminShell>
  );
}
