import { useCallback, useEffect, useState } from "react";

type Alert = { key: string; kind: string; severity: "info" | "warning" | "critical"; title: string; productId?: string };
type Task = { id: string; title: string; details: string | null; assignee_name: string | null; status: "open" | "done"; due_on: string | null };
type Payload = {
  alerts: Alert[]; tasks: Task[];
  stats: { pageViews: number; uniqueVisitors: number; products: number; available: number; unavailable: number } | null;
  salesDataAvailable: boolean; trendsAvailable: boolean;
  trends: { windowDays: number; minCount: number; topSearches: { query: string; count: number }[]; unmetSearches: { query: string; count: number }[] };
  canManageTasks: boolean;
};

const labels = {
  fr: {
    title: "Notifications et tâches", none: "Rien à signaler : tout est à jour.", confirm: "Confirmer", dismiss: "Écarter",
    tasks: "Tâches", noTasks: "Aucune tâche.", done: "Terminer", newTask: "Nouvelle tâche", taskTitle: "Titre de la tâche", add: "Ajouter",
    stats: "Statistiques (30 jours)", views: "Visites de la fiche", visitors: "Visiteurs distincts", products: "Produits actifs",
    unavailable: "En rupture déclarée", sales: "Données de ventes non disponibles : UPK n'enregistre pas les ventes.",
    top: "Produits les plus recherchés autour de vous", unmet: "Recherches sans résultat (demande à satisfaire)",
    minNote: (n: number) => `Seuls les termes recherchés au moins ${n} fois sont affichés ; aucune identité n'est enregistrée.`,
    error: "Action impossible pour le moment.",
    locked: "Les produits les plus recherchés et les zones à forte demande sont réservés aux abonnements Essentiel et Croissance.",
  },
  en: {
    title: "Notifications and tasks", none: "Nothing to report: everything is up to date.", confirm: "Confirm", dismiss: "Dismiss",
    tasks: "Tasks", noTasks: "No tasks.", done: "Done", newTask: "New task", taskTitle: "Task title", add: "Add",
    stats: "Statistics (30 days)", views: "Page views", visitors: "Unique visitors", products: "Active products",
    unavailable: "Declared out of stock", sales: "Sales data not available: UPK does not record sales.",
    top: "Most searched products nearby", unmet: "Searches with no result (unmet demand)",
    minNote: (n: number) => `Only terms searched at least ${n} times are shown; no identity is recorded.`,
    error: "Action not possible right now.",
    locked: "Most searched products and high-demand areas are available with Essentiel and Croissance plans.",
  },
} as const;

const tone = { critical: "border-red-500/60", warning: "border-amber-500/60", info: "border-sky-500/60" } as const;

export function StoreAlertsPanel({ establishmentId, locale }: { establishmentId: string; locale: string }) {
  const t = locale === "fr" ? labels.fr : labels.en;
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const base = `/api/professional-alerts?establishmentId=${encodeURIComponent(establishmentId)}`;

  const load = useCallback(async () => {
    try {
      const response = await fetch(base, { credentials: "include", cache: "no-store" });
      if (!response.ok) return;
      setData(await response.json() as Payload);
    } catch { /* connexion faible : on garde l'affichage précédent */ }
  }, [base]);
  useEffect(() => { if (establishmentId) void load(); }, [establishmentId, load]);

  async function act(body: Record<string, unknown>) {
    setError("");
    try {
      const response = await fetch("/api/professional-alerts", {
        method: "POST", credentials: "include", headers: { "content-type": "application/json" },
        body: JSON.stringify({ establishmentId, ...body }),
      });
      if (!response.ok) setError(((await response.json().catch(() => null)) as { message?: string } | null)?.message ?? t.error);
      else { setTaskTitle(""); await load(); }
    } catch { setError(t.error); }
  }

  if (!data) return null;
  return (
    <section className="grid gap-4 rounded-xl border border-[var(--upk-border)] p-4" aria-labelledby="store-alerts-title">
      <h2 id="store-alerts-title" className="text-lg font-semibold">{t.title}</h2>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {data.alerts.length === 0 ? <p className="text-sm text-[var(--upk-muted-fg)]">{t.none}</p> : (
        <ul className="grid gap-2">
          {data.alerts.map((alert) => (
            <li key={alert.key} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border-l-4 bg-[var(--upk-muted)] p-3 text-sm ${tone[alert.severity]}`}>
              <span className="min-w-0 flex-1">{alert.title}</span>
              <span className="flex gap-2">
                {alert.productId && (alert.kind === "to_confirm" || alert.kind === "reminder") && (
                  <button type="button" onClick={() => void act({ action: "confirm_product", productId: alert.productId })} className="min-h-10 rounded-lg bg-[var(--upk-primary)] px-3 font-medium text-white">{t.confirm}</button>
                )}
                <button type="button" onClick={() => void act({ action: "dismiss", alertKey: alert.key })} className="min-h-10 rounded-lg border border-[var(--upk-border)] px-3">{t.dismiss}</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-2">
        <h3 className="font-medium">{t.tasks}</h3>
        {data.tasks.length === 0 ? <p className="text-sm text-[var(--upk-muted-fg)]">{t.noTasks}</p> : (
          <ul className="grid gap-2">
            {data.tasks.map((task) => (
              <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--upk-border)] p-3 text-sm">
                <span className={task.status === "done" ? "line-through opacity-60" : ""}>{task.title}{task.assignee_name ? ` · ${task.assignee_name}` : ""}{task.due_on ? ` · ${task.due_on}` : ""}</span>
                {task.status === "open" && <button type="button" onClick={() => void act({ action: "complete_task", taskId: task.id })} className="min-h-10 rounded-lg border border-[var(--upk-border)] px-3">{t.done}</button>}
              </li>
            ))}
          </ul>
        )}
        {data.canManageTasks && (
          <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); if (taskTitle.trim().length >= 3) void act({ action: "create_task", title: taskTitle }); }}>
            <input aria-label={t.taskTitle} placeholder={t.newTask} maxLength={160} value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} className="min-h-12 min-w-0 flex-1 rounded-lg border border-[var(--upk-border)] bg-transparent px-3" />
            <button type="submit" className="min-h-12 rounded-lg bg-[var(--upk-primary)] px-4 font-medium text-white">{t.add}</button>
          </form>
        )}
      </div>
      {data.stats && (
        <div className="grid gap-2">
          <h3 className="font-medium">{t.stats}</h3>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {([[t.views, data.stats.pageViews], [t.visitors, data.stats.uniqueVisitors], [t.products, data.stats.products], [t.unavailable, data.stats.unavailable]] as const).map(([label, value]) => (
              <div key={label} className="rounded-lg bg-[var(--upk-muted)] p-3"><dt className="text-xs text-[var(--upk-muted-fg)]">{label}</dt><dd className="text-xl font-semibold">{value}</dd></div>
            ))}
          </dl>
          {!data.salesDataAvailable && <p className="text-xs text-[var(--upk-muted-fg)]">{t.sales}</p>}
          {data.trends.topSearches.length > 0 && <p className="text-sm"><strong>{t.top} :</strong> {data.trends.topSearches.map((row) => `${row.query} (${row.count})`).join(", ")}</p>}
          {data.trends.unmetSearches.length > 0 && <p className="text-sm"><strong>{t.unmet} :</strong> {data.trends.unmetSearches.map((row) => `${row.query} (${row.count})`).join(", ")}</p>}
          {data.trendsAvailable ? <p className="text-xs text-[var(--upk-muted-fg)]">{t.minNote(data.trends.minCount)}</p> : <p className="text-xs text-[var(--upk-muted-fg)]">{t.locked}</p>}
        </div>
      )}
    </section>
  );
}
