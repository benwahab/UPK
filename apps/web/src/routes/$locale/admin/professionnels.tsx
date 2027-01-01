import { createFileRoute } from "@tanstack/react-router";
import { localeSchema, type Locale } from "@upk/domain";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminShell } from "../../../components/admin-sidebar";
import { Alert, Badge, EmptyState, LoadingBlock, PageHeader } from "../../../components/dashboard/ui";
import { useDocumentTitle } from "../../../lib/use-document-title";

type Status = "pending" | "approved" | "alert" | "rejected" | "suspended";
type DeletionRequest = { id: string; targetUserId: string; targetName: string; targetEmail: string; requestedById: string; requestedByRole: string; reason: string; status: "pending" | "approved" | "rejected"; createdAt: string };
type CleanupSummary = { pending: number; done: number; failedAttempts: number };
type CleanupTask = { id: string; status: "pending" | "done"; attempts: number; createdAt: string; updatedAt: string; deletedAt: string | null };
type SharedCleanupSummary = { pending: number; done: number; failedAttempts: number; staged: number };
type SharedCleanupTask = { id: string; scope: "partners" | "ads"; status: "pending" | "done"; attempts: number; createdAt: string; updatedAt: string; deletedAt: string | null };

type Account = {
  userId: string;
  name: string;
  email: string;
  organizationName: string | null;
  displayName: string | null;
  category: string | null;
  phone: string;
  city: string;
  commune: string;
  neighborhood: string;
  latitude: number | null;
  longitude: number | null;
  gpsAccuracy: number | null;
  status: Status;
  suspensionMessage: string | null;
  alertMessage: string | null;
  reportCount: number;
  reportTypes: string | null;
  reportDetails: { id: string; placeName: string; type: string; description: string | null; status: string; reason: string | null; createdAt: string; responses: { id: string; message: string; createdAt: string; responseType: string; reviewStatus: string | null; adminReply: string | null; reviewedAt: string | null }[] }[];
  suspendedAt: string | null;
  createdAt: string;
  reviewedAt: string | null;
  placeCount: number;
  adminHistory: { action: string; actorId: string; actorRole: string; result: string; createdAt: string; before: string | null; after: string | null }[];
};

export const Route = createFileRoute("/$locale/admin/professionnels")({
  head: () => ({
    meta: [
      { title: "UPK — Comptes professionnels" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: ProfessionalAccountsPage,
});

const T = (locale: Locale, fr: string, en: string, ar: string) => (locale === "ar" ? ar : locale === "en" ? en : fr);
const DELETE_WORD = "SUPPRIMER";

function ProfessionalAccountsPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle(T(locale, "UPK — Comptes professionnels", "UPK — Professional accounts", "UPK — الحسابات المهنية"));
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [deletionRequests, setDeletionRequests] = useState<DeletionRequest[]>([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [deleteReasons, setDeleteReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | Status>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [confirmations, setConfirmations] = useState<Record<string, string>>({});
  const [cleanupSummary, setCleanupSummary] = useState<CleanupSummary | null>(null);
  const [cleanupTasks, setCleanupTasks] = useState<CleanupTask[]>([]);
  const [cleanupError, setCleanupError] = useState("");
  const [sharedCleanupSummary, setSharedCleanupSummary] = useState<SharedCleanupSummary | null>(null);
  const [sharedCleanupTasks, setSharedCleanupTasks] = useState<SharedCleanupTask[]>([]);
  const [sharedCleanupError, setSharedCleanupError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/professionals", { credentials: "include" });
      if (!response.ok) throw new Error(response.status === 403 || response.status === 401 ? "forbidden" : "load");
      const data = (await response.json()) as { accounts: Account[]; requests?: DeletionRequest[]; isSuperAdmin?: boolean };
      setAccounts(data.accounts);
      setDeletionRequests(data.requests ?? []);
      setIsSuperAdmin(data.isSuperAdmin === true);
    } catch (cause) {
      setError(cause instanceof Error && cause.message === "forbidden"
        ? T(locale, "Vous n'avez pas accès à cet espace.", "You do not have access to this workspace.", "ليس لديك صلاحية الوصول إلى هذه المساحة.")
        : T(locale, "Impossible de charger les comptes.", "Could not load the accounts.", "تعذر تحميل الحسابات."));
    } finally {
      setLoading(false);
    }
  }, [locale]);

  const loadCleanup = useCallback(async () => {
    setCleanupError("");
    try {
      const response = await fetch("/api/admin/professional-r2-cleanup", { credentials: "include" });
      if (!response.ok) throw new Error("cleanup");
      const data = (await response.json()) as { summary: CleanupSummary; tasks: CleanupTask[] };
      setCleanupSummary(data.summary);
      setCleanupTasks(data.tasks);
    } catch {
      setCleanupError(T(locale, "État de la file R2 indisponible.", "R2 queue status unavailable.", "حالة قائمة R2 غير متاحة."));
    }
  }, [locale]);

  const loadSharedCleanup = useCallback(async () => {
    setSharedCleanupError("");
    try {
      const response = await fetch("/api/admin/r2-object-cleanup", { credentials: "include" });
      if (!response.ok) throw new Error("shared-cleanup");
      const data = (await response.json()) as { summary: SharedCleanupSummary; tasks: SharedCleanupTask[] };
      setSharedCleanupSummary(data.summary);
      setSharedCleanupTasks(data.tasks);
    } catch {
      setSharedCleanupError(T(locale, "État du nettoyage partenaires/publicités indisponible.", "Partner/ad cleanup status unavailable.", "حالة تنظيف الشركاء والإعلانات غير متاحة."));
    }
  }, [locale]);

  useEffect(() => { void load(); void loadCleanup(); void loadSharedCleanup(); }, [load, loadCleanup, loadSharedCleanup]);

  async function act(account: Account, payload: Record<string, unknown>, success: string) {
    setBusyId(account.userId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/professionals", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: account.userId, ...payload }),
      });
      const result = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) throw new Error(result?.message || "action");
      setNotice(success);
      await load();
      if (payload.action === "delete") await loadCleanup();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : T(locale, "Une erreur est survenue.", "An error occurred.", "حدث خطأ."));
    } finally {
      setBusyId("");
    }
  }

  const categories = useMemo(
    () => [...new Set(accounts.map((account) => account.category).filter((value): value is string => Boolean(value)))].sort(),
    [accounts],
  );
  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return accounts.filter((account) => {
      if (statusFilter !== "all" && account.status !== statusFilter) return false;
      if (categoryFilter !== "all" && account.category !== categoryFilter) return false;
      if (!needle) return true;
      return [account.name, account.email, account.organizationName, account.displayName, account.phone, account.city, account.commune, account.neighborhood]
        .some((value) => value?.toLowerCase().includes(needle));
    });
  }, [accounts, search, statusFilter, categoryFilter]);

  const statusLabel: Record<Status, string> = {
    pending: T(locale, "En attente", "Pending", "قيد الانتظار"),
    approved: T(locale, "Actif", "Active", "نشط"),
    alert: T(locale, "En alerte", "Alert", "تنبيه"),
    rejected: T(locale, "Refusé", "Rejected", "مرفوض"),
    suspended: T(locale, "Suspendu", "Suspended", "موقوف"),
  };
  const counts = (status: Status) => accounts.filter((account) => account.status === status).length;
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  return (
      <AdminShell locale={locale} active="professionnels">
        <PageHeader
          eyebrow={`UPK / ${T(locale, "Administration", "Administration", "الإدارة")}`}
          title={T(locale, "Comptes professionnels", "Professional accounts", "الحسابات المهنية")}
          description={T(locale, "Acceptez les demandes, suspendez un compte avec un message clair, ou supprimez-le définitivement. Chaque action est enregistrée dans le journal.", "Accept requests, suspend an account with a clear message, or delete it permanently. Every action is recorded in the log.", "اقبل الطلبات، أو أوقف حسابًا مع رسالة واضحة، أو احذفه نهائيًا. كل إجراء يُسجَّل في السجل.")}
        />

        {deletionRequests.length > 0 && <section className="mb-5 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm">
          <h2 className="font-semibold">{T(locale, isSuperAdmin ? "Demandes de suppression à traiter" : "Mes demandes de suppression", isSuperAdmin ? "Deletion requests to review" : "My deletion requests", isSuperAdmin ? "طلبات الحذف للمراجعة" : "طلباتي")}</h2>
          <ul className="mt-3 grid gap-3">{deletionRequests.map((item) => <li key={item.id} className="rounded-xl border border-[var(--upk-border)] p-3">
            <div className="flex flex-wrap justify-between gap-2"><strong>{item.targetName} · {item.targetEmail}</strong><Badge tone={item.status === "pending" ? "warning" : item.status === "approved" ? "success" : "neutral"}>{item.status}</Badge></div>
            <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{T(locale, "Demandeur :", "Requested by:", "مقدم الطلب:")} {item.requestedById} · {new Date(item.createdAt).toLocaleString(locale)}</p><p className="mt-2 whitespace-pre-wrap text-sm">{item.reason}</p>
            {isSuperAdmin && item.status === "pending" && <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busyId === item.id} onClick={async () => { setBusyId(item.id); try { const response = await fetch("/api/admin/professionals", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "approve_deletion", requestId: item.id }) }); const result = await response.json().catch(() => null) as { message?: string } | null; if (!response.ok) throw new Error(result?.message || "action"); setNotice(T(locale, "Suppression approuvée et exécutée. Nettoyage R2 programmé.", "Deletion approved and executed. R2 cleanup queued.", "تمت الموافقة على الحذف وتنفيذه.")); await load(); await loadCleanup(); } catch (cause) { setError(cause instanceof Error ? cause.message : "action"); } finally { setBusyId(""); } }} className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white">{T(locale, "Approuver et supprimer", "Approve and delete", "الموافقة والحذف")}</button>
              <button type="button" disabled={busyId === item.id} onClick={async () => { setBusyId(item.id); try { const response = await fetch("/api/admin/professionals", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "reject_deletion", requestId: item.id }) }); const result = await response.json().catch(() => null) as { message?: string } | null; if (!response.ok) throw new Error(result?.message || "action"); setNotice(T(locale, "Demande refusée. Le compte est conservé.", "Request rejected. Account retained.", "تم رفض الطلب والاحتفاظ بالحساب.")); await load(); } catch (cause) { setError(cause instanceof Error ? cause.message : "action"); } finally { setBusyId(""); } }} className="rounded-lg border border-[var(--upk-border)] px-3 py-2 text-sm font-semibold">{T(locale, "Refuser", "Reject", "رفض")}</button>
            </div>}
            {isSuperAdmin && item.status === "approved" && <div className="mt-3">
              <p className="mb-2 text-xs text-[var(--upk-muted-fg)]">{T(locale, "Approbation déjà enregistrée. Si l’exécution a été interrompue, vous pouvez reprendre la suppression.", "Approval is recorded. If execution was interrupted, you can resume deletion.", "تم تسجيل الموافقة. إذا توقف التنفيذ، يمكنك استئناف الحذف.")}</p>
              <button type="button" disabled={busyId === item.id} onClick={async () => { setBusyId(item.id); try { const response = await fetch("/api/admin/professionals", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "resume_deletion", requestId: item.id }) }); const result = await response.json().catch(() => null) as { message?: string; alreadyDeleted?: boolean } | null; if (!response.ok) throw new Error(result?.message || "action"); setNotice(result?.alreadyDeleted ? T(locale, "Le compte est déjà absent. Aucune nouvelle suppression effectuée.", "The account is already absent. No additional deletion was performed.", "الحساب غير موجود بالفعل.") : T(locale, "Suppression reprise et exécutée. Nettoyage R2 programmé.", "Deletion resumed and completed. R2 cleanup queued.", "تم استئناف الحذف وجدولة تنظيف R2.")); await load(); await loadCleanup(); } catch (cause) { setError(cause instanceof Error ? cause.message : "action"); } finally { setBusyId(""); } }} className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white">{T(locale, "Reprendre la suppression", "Resume deletion", "استئناف الحذف")}</button>
            </div>}
          </li>)}</ul>
        </section>}
        <section className="mb-5 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">{T(locale, "Nettoyage des photos R2", "R2 photo cleanup", "تنظيف صور R2")}</h2>
              <p className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Suivi des suppressions différées après suppression d’un compte professionnel.", "Track deferred deletions after a professional account is removed.", "متابعة عمليات الحذف المؤجلة بعد حذف حساب مهني.")}</p>
            </div>
            <button type="button" onClick={() => void loadCleanup()} className="min-h-10 rounded-xl border border-[var(--upk-border)] px-3 text-sm font-semibold">↻ {T(locale, "Actualiser", "Refresh", "تحديث")}</button>
          </div>
          {cleanupError && <p role="status" className="mt-3 text-sm text-amber-700">{cleanupError}</p>}
          {cleanupSummary && <>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-[var(--upk-muted)] p-3"><p className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "En attente", "Pending", "قيد الانتظار")}</p><p className="text-xl font-bold tabular-nums">{cleanupSummary.pending}</p></div>
              <div className="rounded-xl bg-[var(--upk-muted)] p-3"><p className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Terminées", "Completed", "مكتملة")}</p><p className="text-xl font-bold tabular-nums">{cleanupSummary.done}</p></div>
              <div className="rounded-xl bg-[var(--upk-muted)] p-3"><p className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Tentatives échouées", "Failed attempts", "محاولات فاشلة")}</p><p className="text-xl font-bold tabular-nums">{cleanupSummary.failedAttempts}</p></div>
            </div>
            {cleanupTasks.length > 0 && <div className="mt-3">
              <h3 className="text-sm font-semibold">{T(locale, "Tâches en attente ou à retenter", "Pending or retrying tasks", "المهام المعلقة أو المعاد محاولتها")}</h3>
              <ul className="mt-2 grid gap-2">
                {cleanupTasks.map((task) => <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--upk-border)] p-3 text-sm">
                  <div><p className="font-medium">{task.status === "pending" ? T(locale, "En attente", "Pending", "قيد الانتظار") : T(locale, "Terminée", "Completed", "مكتملة")}</p><p className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Dernière mise à jour :", "Last updated:", "آخر تحديث:")} {new Date(task.updatedAt).toLocaleString(locale)}</p></div>
                  <div className="text-end"><p className="font-semibold tabular-nums">{task.attempts} {T(locale, "échec(s)", "failure(s)", "فشل")}</p>{task.attempts > 0 && <p className="text-xs text-amber-700">{task.status === "pending" ? T(locale, "Suppression R2 échouée — nouvelle tentative prévue", "R2 deletion failed — retry scheduled", "فشل حذف R2 — ستتم إعادة المحاولة") : T(locale, "Échec précédent — suppression terminée", "Previous failure — deletion completed", "فشل سابق — اكتمل الحذف")}</p>}</div>
                </li>)}
              </ul>
            </div>}
          </>}
        </section>

        <section className="mb-5 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">{T(locale, "Nettoyage R2 — partenaires et publicités", "R2 cleanup — partners and ads", "تنظيف R2 — الشركاء والإعلانات")}</h2>
              <p className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "File distincte, avec reprise automatique et suivi des transferts non finalisés.", "Separate queue with automatic retries and abandoned upload tracking.", "قائمة منفصلة مع إعادة المحاولة التلقائية وتتبع التحميلات غير المكتملة.")}</p>
            </div>
            <button type="button" onClick={() => void loadSharedCleanup()} className="min-h-10 rounded-xl border border-[var(--upk-border)] px-3 text-sm font-semibold">↻ {T(locale, "Actualiser", "Refresh", "تحديث")}</button>
          </div>
          {sharedCleanupError && <p role="status" className="mt-3 text-sm text-amber-700">{sharedCleanupError}</p>}
          {sharedCleanupSummary && <>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl bg-[var(--upk-muted)] p-3"><p className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "En attente", "Pending", "قيد الانتظار")}</p><p className="text-xl font-bold tabular-nums">{sharedCleanupSummary.pending}</p></div>
              <div className="rounded-xl bg-[var(--upk-muted)] p-3"><p className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Terminées", "Completed", "مكتملة")}</p><p className="text-xl font-bold tabular-nums">{sharedCleanupSummary.done}</p></div>
              <div className="rounded-xl bg-[var(--upk-muted)] p-3"><p className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Tentatives échouées", "Failed attempts", "محاولات فاشلة")}</p><p className="text-xl font-bold tabular-nums">{sharedCleanupSummary.failedAttempts}</p></div>
              <div className="rounded-xl bg-[var(--upk-muted)] p-3"><p className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Uploads à finaliser", "Uploads to finalize", "تحميلات بانتظار الإنهاء")}</p><p className="text-xl font-bold tabular-nums">{sharedCleanupSummary.staged}</p></div>
            </div>
            {sharedCleanupTasks.length > 0 && <ul className="mt-3 grid gap-2">
              {sharedCleanupTasks.map((task) => <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--upk-border)] p-3 text-sm">
                <div><p className="font-medium">{task.scope === "ads" ? T(locale, "Publicité", "Advertisement", "إعلان") : T(locale, "Partenaire", "Partner", "شريك")} · {task.status === "pending" ? T(locale, "En attente", "Pending", "قيد الانتظار") : T(locale, "Terminée", "Completed", "مكتملة")}</p><p className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Dernière mise à jour :", "Last updated:", "آخر تحديث:")} {new Date(task.updatedAt).toLocaleString(locale)}</p></div>
                <div className="text-end"><p className="font-semibold tabular-nums">{task.attempts} {T(locale, "échec(s)", "failure(s)", "فشل")}</p>{task.attempts > 0 && <p className="text-xs text-amber-700">{T(locale, "Nouvelle tentative automatique prévue", "Automatic retry scheduled", "تمت جدولة إعادة المحاولة تلقائيًا")}</p>}</div>
              </li>)}
            </ul>}
          </>}
        </section>

        <section className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(["pending", "approved", "alert", "suspended", "rejected"] as Status[]).map((status) => (
            <button key={status} type="button" onClick={() => setStatusFilter(statusFilter === status ? "all" : status)}
              className={`rounded-2xl border p-4 text-start shadow-sm ${statusFilter === status ? "border-[var(--upk-primary)]" : "border-[var(--upk-border)]"} bg-[var(--upk-card)]`}>
              <p className="text-xs text-[var(--upk-muted-fg)]">{statusLabel[status]}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{counts(status)}</p>
            </button>
          ))}
        </section>

        <section className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4">
          <input value={search} onChange={(event) => setSearch(event.target.value)} type="search"
            placeholder={T(locale, "Nom, e-mail, téléphone, quartier…", "Name, email, phone, area…", "الاسم، البريد، الهاتف، الحي…")}
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" />
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "all" | Status)} className="min-h-11 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3">
            <option value="all">{T(locale, "Tous les statuts", "All statuses", "كل الحالات")}</option>
            {(Object.keys(statusLabel) as Status[]).map((status) => <option key={status} value={status}>{statusLabel[status]}</option>)}
          </select>
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="min-h-11 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3">
            <option value="all">{T(locale, "Toutes les catégories", "All categories", "كل الفئات")}</option>
            {categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-xl bg-[var(--upk-primary)] px-4 text-sm font-semibold text-white">↻ {T(locale, "Actualiser", "Refresh", "تحديث")}</button>
        </section>

        {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
        {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}

        {loading ? (
          <LoadingBlock label={T(locale, "Chargement…", "Loading…", "جار التحميل…")} />
        ) : visible.length === 0 ? (
          <EmptyState icon="search" title={T(locale, "Aucun compte ne correspond.", "No matching account.", "لا يوجد حساب مطابق.")} description={T(locale, "Modifiez la recherche ou les filtres.", "Change the search or filters.", "غيّر البحث أو الفلاتر.")} />
        ) : (
          <ul className="grid gap-4">
            {visible.map((account) => {
              const busy = busyId === account.userId;
              const title = account.displayName || account.organizationName || account.name;
              const position = [account.neighborhood, account.commune, account.city].filter(Boolean).join(", ");
              return (
                <li key={account.userId} className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="break-words text-lg font-bold">{title}</h2>
                      <p className="break-all text-sm text-[var(--upk-muted-fg)]">{account.name} · {account.email}</p>
                    </div>
                    <Badge tone={account.status === "approved" ? "success" : account.status === "pending" || account.status === "alert" ? "warning" : account.status === "suspended" ? "danger" : "neutral"} dot>{statusLabel[account.status]}</Badge>
                  </div>
                  <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    <div><dt className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Catégorie", "Category", "الفئة")}</dt><dd>{account.category ?? "—"}</dd></div>
                    <div><dt className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Créé le", "Created", "تاريخ الإنشاء")}</dt><dd>{dateFormat.format(new Date(account.createdAt))}</dd></div>
                    <div><dt className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Téléphone", "Phone", "الهاتف")}</dt><dd dir="ltr">{account.phone}</dd></div>
                    <div><dt className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Lieux publiés", "Places", "الأماكن")}</dt><dd>{account.placeCount}</dd></div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-[var(--upk-muted-fg)]">{T(locale, "Position", "Position", "الموقع")}</dt>
                      <dd>{position}{account.latitude !== null && account.longitude !== null ? <span dir="ltr" className="text-[var(--upk-muted-fg)]"> · {account.latitude.toFixed(5)}, {account.longitude.toFixed(5)}{account.gpsAccuracy !== null ? ` (±${Math.round(account.gpsAccuracy)} m)` : ""}</span> : null}</dd>
                    </div>
                  </dl>

                  <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{T(locale, "Signalements liés aux lieux :", "Reports linked to places:", "البلاغات المرتبطة بالأماكن:")} {account.reportCount}{account.reportTypes ? ` · ${T(locale, "Types :", "Types:", "الأنواع:")} ${account.reportTypes}` : ""}</p>
                  {account.reportDetails.length > 0 && <div className="mt-3 grid gap-2">{account.reportDetails.map((report) => <div key={report.id} className="rounded-lg border border-[var(--upk-border)] p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>{report.placeName} · {report.type}</strong><span className="text-xs text-[var(--upk-muted-fg)]">{report.status} · {new Date(report.createdAt).toLocaleDateString(locale)}</span></div>{report.description && <p className="mt-1">{report.description}</p>}{report.reason && <p className="mt-1 text-[var(--upk-muted-fg)]">{T(locale, "Motif de traitement :", "Review note:", "سبب المعالجة:")} {report.reason}</p>}{report.responses.map((response, index) => <div key={`${report.id}-${index}`} className="mt-2 rounded-md bg-[var(--upk-muted)] p-2"><p className="text-xs font-semibold">{response.responseType === "review_request" ? T(locale, "Demande de réexamen du professionnel", "Professional review request", "طلب مراجعة من المهني") : T(locale, "Réponse du professionnel", "Professional response", "رد المهني")}</p><p className="mt-1">{response.message}</p><p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{new Date(response.createdAt).toLocaleString(locale)}</p>{response.responseType === "review_request" && <><p className="mt-2 text-xs font-semibold">{T(locale, "État du réexamen :", "Review status:", "حالة المراجعة:")} {({ pending: T(locale, "À examiner", "Pending", "قيد المراجعة"), examined: T(locale, "Examinée", "Examined", "تمت المراجعة"), accepted: T(locale, "Acceptée", "Accepted", "مقبولة"), rejected: T(locale, "Refusée", "Rejected", "مرفوضة") } as Record<string, string>)[response.reviewStatus ?? "pending"] ?? "—"}</p>{response.adminReply && <p className="mt-1 rounded-md border border-[var(--upk-border)] p-2"><strong>{T(locale, "Réponse administrative :", "Administrative reply:", "رد الإدارة:")}</strong> {response.adminReply}</p>}{response.reviewStatus !== "accepted" && response.reviewStatus !== "rejected" && <div className="mt-2 grid gap-2"><textarea value={messages[`review-${response.id}`] ?? ""} onChange={(event) => setMessages((current) => ({ ...current, [`review-${response.id}`]: event.target.value }))} maxLength={2000} rows={2} placeholder={T(locale, "Réponse officielle au professionnel (5 caractères minimum)", "Formal reply to the professional (at least 5 characters)", "رد رسمي للمهني (5 أحرف على الأقل)")} className="w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] p-2" /><div className="flex flex-wrap gap-2">{(["examined", "accepted", "rejected"] as const).map((decision) => <button key={decision} type="button" disabled={busy || (messages[`review-${response.id}`] ?? "").trim().length < 5} onClick={() => void act(account, { action: "review_request", responseId: response.id, decision, reply: messages[`review-${response.id}`] }, decision === "examined" ? T(locale, "Demande marquée comme examinée.", "Request marked as examined.", "تم وضع الطلب كتمت مراجعته.") : decision === "accepted" ? T(locale, "Demande acceptée. Le compte reste suspendu jusqu’à réactivation explicite.", "Request accepted. The account remains suspended until explicitly reactivated.", "تم قبول الطلب. يظل الحساب موقوفًا حتى إعادة تفعيله صراحةً.") : T(locale, "Demande refusée et réponse envoyée.", "Request rejected and reply sent.", "تم رفض الطلب وإرسال الرد."))} className="rounded-lg border border-[var(--upk-border)] px-3 py-2 text-xs font-semibold disabled:opacity-50">{decision === "examined" ? T(locale, "Marquer examinée", "Mark examined", "وضع علامة تمت المراجعة") : decision === "accepted" ? T(locale, "Accepter le réexamen", "Accept review", "قبول المراجعة") : T(locale, "Refuser le réexamen", "Reject review", "رفض المراجعة")}</button>)}</div></div>}</>}</div>)}</div>)}</div>}
                  {account.adminHistory.length > 0 && (
                    <details className="mt-3 rounded-xl border border-[var(--upk-border)] p-3">
                      <summary className="cursor-pointer text-sm font-semibold">
                        {T(locale, "Historique administratif", "Administrative history", "السجل الإداري")} ({account.adminHistory.length})
                      </summary>
                      <ol className="mt-3 grid gap-2">
                        {account.adminHistory.map((entry, index) => (
                          <li key={`${entry.createdAt}-${entry.action}-${index}`} className="rounded-lg bg-[var(--upk-muted)] p-3 text-sm">
                            <p className="font-semibold">{entry.action}</p>
                            <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">
                              {new Date(entry.createdAt).toLocaleString(locale)} · {entry.actorRole} · {entry.actorId}
                            </p>
                            {entry.result && <p className="mt-1">{T(locale, "Résultat :", "Result:", "النتيجة:")} {entry.result}</p>}
                            {entry.before && <div className="mt-2"><p className="text-xs font-semibold text-[var(--upk-muted-fg)]">{T(locale, "Avant", "Before", "قبل")}</p><pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-words text-xs">{entry.before}</pre></div>}
                            {entry.after && <div className="mt-2"><p className="text-xs font-semibold text-[var(--upk-muted-fg)]">{T(locale, "Après", "After", "بعد")}</p><pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-words text-xs">{entry.after}</pre></div>}
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                  {account.status === "alert" && account.alertMessage && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950"><strong>{T(locale, "Motif de l’alerte :", "Alert reason:", "سبب التنبيه:")}</strong> {account.alertMessage}</p>}
                  {account.status === "suspended" && account.suspensionMessage && (
                    <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-900">
                      <strong>{T(locale, "Message affiché au compte :", "Message shown to the account:", "الرسالة المعروضة للحساب:")}</strong> {account.suspensionMessage}
                    </p>
                  )}

                  <div className="mt-4 flex flex-col gap-3">
                    {account.status === "pending" && (
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={busy} onClick={() => void act(account, { action: "approve" }, T(locale, "Compte accepté.", "Account accepted.", "تم قبول الحساب."))} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{T(locale, "Accepter", "Accept", "قبول")}</button>
                        <button type="button" disabled={busy} onClick={() => void act(account, { action: "reject" }, T(locale, "Demande refusée.", "Request rejected.", "تم رفض الطلب."))} className="rounded-xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-50">{T(locale, "Refuser", "Reject", "رفض")}</button>
                      </div>
                    )}
                    {account.status === "approved" && (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input value={messages[account.userId] ?? ""} onChange={(event) => setMessages((current) => ({ ...current, [account.userId]: event.target.value }))} placeholder={T(locale, "Motif de mise en alerte (obligatoire)", "Reason for alert (required)", "سبب التنبيه (إلزامي)")} className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" />
                        <button type="button" disabled={busy || (messages[account.userId] ?? "").trim().length < 5} onClick={() => void act(account, { action: "alert", message: messages[account.userId] }, T(locale, "Compte placé en alerte.", "Account flagged.", "تم وضع الحساب في حالة تنبيه."))} className="rounded-xl border border-amber-300 px-4 py-2.5 text-sm font-semibold text-amber-800 disabled:opacity-50">{T(locale, "Mettre en alerte", "Flag account", "وضع علامة تنبيه")}</button>
                      </div>
                    )}
                    {account.status === "alert" && <button type="button" disabled={busy} onClick={() => void act(account, { action: "clear_alert" }, T(locale, "Alerte levée.", "Alert cleared.", "تم رفع التنبيه."))} className="self-start rounded-xl border border-emerald-300 px-4 py-2.5 text-sm font-semibold text-emerald-700 disabled:opacity-50">{T(locale, "Lever l’alerte", "Clear alert", "رفع التنبيه")}</button>}
                    {(account.status === "approved" || account.status === "alert") && (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input value={messages[account.userId] ?? ""} onChange={(event) => setMessages((current) => ({ ...current, [account.userId]: event.target.value }))}
                          placeholder={T(locale, "Motif à communiquer (obligatoire)", "Reason to communicate (required)", "السبب الواجب توضيحه (إلزامي)") }
                          className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" />
                        <button type="button" disabled={busy || (messages[account.userId] ?? "").trim().length < 5}
                          onClick={() => void act(account, { action: "suspend", message: messages[account.userId] }, T(locale, "Compte suspendu.", "Account suspended.", "تم إيقاف الحساب."))}
                          className="rounded-xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-50">{T(locale, "Suspendre", "Suspend", "إيقاف")}</button>
                      </div>
                    )}
                    {account.status === "suspended" && (
                      <div>
                        <button type="button" disabled={busy} onClick={() => void act(account, { action: "reactivate" }, T(locale, "Compte réactivé.", "Account reactivated.", "تمت إعادة تفعيل الحساب."))} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{T(locale, "Réactiver", "Reactivate", "إعادة التفعيل")}</button>
                      </div>
                    )}
                    <details className="rounded-xl border border-red-200 p-3">
  <summary className="cursor-pointer text-sm font-semibold text-red-700">{T(locale, "Suppression définitive", "Permanent deletion", "حذف نهائي")}</summary>
  <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{isSuperAdmin ? T(locale, "Cette action supprime définitivement le compte et ses données. Elle est irréversible.", "This permanently deletes the account and its data.", "سيؤدي هذا إلى حذف الحساب وبياناته نهائيًا.") : T(locale, "Une demande sera transmise au Super Admin. Le compte restera intact en attente de son approbation.", "A request will be sent to the Super Admin. The account remains intact pending approval.", "سيتم إرسال طلب إلى المشرف الأعلى وسيظل الحساب كما هو حتى الموافقة.")}</p>
  {!isSuperAdmin && <textarea value={deleteReasons[account.userId] ?? ""} onChange={(event) => setDeleteReasons((current) => ({ ...current, [account.userId]: event.target.value }))} rows={2} maxLength={1000} placeholder={T(locale, "Motif obligatoire (5 caractères minimum)", "Required reason (at least 5 characters)", "السبب مطلوب (5 أحرف على الأقل)")} className="mt-2 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] p-2 text-sm" /> }
  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
    <input value={confirmations[account.userId] ?? ""} onChange={(event) => setConfirmations((current) => ({ ...current, [account.userId]: event.target.value }))} dir="ltr" placeholder={DELETE_WORD} className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" />
    <button type="button" disabled={busy || (confirmations[account.userId] ?? "") !== DELETE_WORD || (!isSuperAdmin && (deleteReasons[account.userId] ?? "").trim().length < 5)} onClick={() => void act(account, { action: "delete", confirm: true, reason: deleteReasons[account.userId] }, isSuperAdmin ? T(locale, "Compte supprimé. Nettoyage R2 programmé.", "Account deleted. R2 cleanup queued.", "تم حذف الحساب وجدولة تنظيف R2.") : T(locale, "Demande transmise au Super Admin. Aucun compte supprimé.", "Request sent to the Super Admin. No account deleted.", "تم إرسال الطلب ولم يتم حذف أي حساب."))} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{isSuperAdmin ? T(locale, "Supprimer", "Delete", "حذف") : T(locale, "Demander la suppression", "Request deletion", "طلب الحذف")}</button>
  </div>
</details>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </AdminShell>
  );
}
