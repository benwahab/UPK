import { createFileRoute, Link } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { t } from "@upk/i18n";
import { useEffect, useState } from "react";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { AdminShell } from "../../../components/admin-sidebar";
import { Icon } from "../../../components/dashboard/icons";
import { Alert, Badge, Button, EmptyState, LoadingBlock, PageHeader, SectionCard } from "../../../components/dashboard/ui";

type Permission = "moderation:write" | "reports:write" | "professionals:write" | "content:write";
type PendingApplication = {
  user_id: string;
  name: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  phone: string;
  city: string;
  commune: string;
  neighborhood: string;
};
type PendingProfessional = {
  user_id: string; name: string; email: string; organization_name: string | null;
  establishment_type: string | null; phone: string; city: string; commune: string;
  neighborhood: string; latitude: number; longitude: number; gps_accuracy: number;
};
type ProfessionalAccount = {
  user_id: string; name: string; email: string; organization_name: string | null;
  establishment_type: string | null; phone: string; city: string; commune: string;
  neighborhood: string; account_status: "approved" | "suspended";
  establishment_id: string | null; display_name: string | null;
};
type Account = {
  user_id: string;
  name: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  phone: string;
  city: string;
  commune: string;
  neighborhood: string;
  permissions: Permission[];
  active: boolean;
  isDelegated: boolean;
};

const permissionLabels: Record<Permission, { fr: string; en: string; ar: string }> = {
  "moderation:write": { fr: "Modération des lieux", en: "Place moderation", ar: "مراجعة الأماكن" },
  "reports:write": { fr: "Traitement des signalements", en: "Report handling", ar: "معالجة البلاغات" },
  "content:write": { fr: "Publicités, partenaires et contenu d'accueil", en: "Advertising, partners and homepage content", ar: "الإعلانات والشركاء ومحتوى الصفحة الرئيسية" },
  "professionals:write": { fr: "Gestion des comptes professionnels", en: "Professional account management", ar: "إدارة الحسابات المهنية" },
};

const labels = {
  fr: {
    title: "Administrateurs délégués", subtitle: "Examinez les demandes de modération puis attribuez les responsabilités aux comptes approuvés.",
    pendingProfessionalsTitle: "Demandes professionnelles", pendingProfessionalsIntro: "Vérifiez les informations et la position de chaque établissement avant son activation.", noPendingProfessionals: "Aucune demande professionnelle en attente.",
    pendingTitle: "Demandes de compte modérateur", pendingIntro: "Les personnes ci-dessous ont créé un compte modérateur. Vérifiez leur profil avant de l'approuver.",
    noPending: "Aucune demande de modérateur en attente.", approve: "Approuver le compte", reject: "Refuser la demande",
    approvedTitle: "Comptes modérateurs approuvés", reviewSaved: "Demande traitée.",
    professionalsTitle: "Établissements professionnels actifs", professionalActive: "Compte actif", professionalSuspended: "Compte suspendu", suspendProfessional: "Suspendre le compte", reactivateProfessional: "Réactiver le compte",
    intro: "Les personnes listées ont déjà un compte modérateur approuvé. Cochez uniquement les responsabilités que vous souhaitez leur confier.",
    loading: "Chargement des comptes…", none: "Aucun compte modérateur approuvé pour le moment.",
    save: "Enregistrer les droits", saved: "Droits mis à jour.", suspend: "Suspendre l’accès", activate: "Réactiver l’accès",
    active: "Accès actif", suspended: "Accès suspendu", moderator: "Compte modérateur",
    denied: "Accès réservé au Super Administrateur.", error: "Une erreur est survenue. Réessayez.",
    back: "Retour au tableau Super Admin", logout: "Déconnexion", permissionTitle: "Permissions",
    location: "Zone déclarée", noPermissions: "Aucune responsabilité attribuée. Le compte n’est affecté à aucune fonction opérationnelle.",
  },
  en: {
    title: "Delegated administrators", subtitle: "Review moderator applications, then assign responsibilities to approved accounts.",
    pendingProfessionalsTitle: "Professional workspace applications", pendingProfessionalsIntro: "Review each establishment information and location before activating its workspace.", noPendingProfessionals: "No professional applications are waiting.",
    pendingTitle: "Moderator account applications", pendingIntro: "These people created a moderator account. Review their profile before approving it.",
    noPending: "No moderator applications are waiting.", approve: "Approve account", reject: "Reject application",
    approvedTitle: "Approved moderator accounts", reviewSaved: "Application reviewed.",
    professionalsTitle: "Professional establishments", professionalActive: "Account active", professionalSuspended: "Account suspended", suspendProfessional: "Suspend account", reactivateProfessional: "Reactivate account",
    intro: "The people listed already have an approved moderator account. Select only the responsibilities you want to assign.",
    loading: "Loading accounts…", none: "No approved moderator accounts yet.",
    save: "Save permissions", saved: "Permissions updated.", suspend: "Suspend access", activate: "Reactivate access",
    active: "Access active", suspended: "Access suspended", moderator: "Moderator account",
    denied: "Access reserved for the Super Administrator.", error: "Something went wrong. Please try again.",
    back: "Back to Super Admin dashboard", logout: "Sign out", permissionTitle: "Permissions",
    location: "Declared area", noPermissions: "No responsibility assigned. The account has no operational role.",
  },
  ar: {
    title: "المسؤولون المفوضون", subtitle: "راجع طلبات الإشراف ثم امنح المسؤوليات للحسابات المعتمدة.",
    pendingProfessionalsTitle: "طلبات المساحات المهنية", pendingProfessionalsIntro: "تحقق من معلومات كل منشأة وموقعها قبل تفعيل مساحتها المهنية.", noPendingProfessionals: "لا توجد طلبات مهنية معلقة.",
    pendingTitle: "طلبات حسابات المشرفين", pendingIntro: "أنشأ هؤلاء الأشخاص حسابات مشرفين. راجع ملفاتهم قبل الموافقة عليها.",
    noPending: "لا توجد طلبات إشراف معلقة.", approve: "الموافقة على الحساب", reject: "رفض الطلب",
    approvedTitle: "حسابات المشرفين المعتمدة", reviewSaved: "تمت مراجعة الطلب.",
    professionalsTitle: "المنشآت المهنية", professionalActive: "الحساب نشط", professionalSuspended: "الحساب موقوف", suspendProfessional: "إيقاف الحساب", reactivateProfessional: "إعادة تفعيل الحساب",
    intro: "الأشخاص المدرجون لديهم حسابات مشرفين معتمدة. حدد فقط المسؤوليات التي تريد منحها لهم.",
    loading: "جارٍ تحميل الحسابات…", none: "لا توجد حسابات مشرفين معتمدة حاليًا.",
    save: "حفظ الصلاحيات", saved: "تم تحديث الصلاحيات.", suspend: "تعليق الوصول", activate: "إعادة تفعيل الوصول",
    active: "الوصول نشط", suspended: "الوصول معلق", moderator: "حساب مشرف",
    denied: "الوصول مخصص للمسؤول الأعلى فقط.", error: "حدث خطأ. حاول مرة أخرى.",
    back: "العودة إلى لوحة المسؤول الأعلى", logout: "تسجيل الخروج", permissionTitle: "الصلاحيات",
    location: "المنطقة المعلنة", noPermissions: "لم يتم تعيين أي مسؤولية. لا يملك الحساب دورًا تشغيليًا.",
  },
} as const;

export const Route = createFileRoute("/$locale/admin/delegues")({
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    return { meta: [{ title: `${{ fr: "Administrateurs délégués", en: "Delegated admins", ar: "المسؤولون المفوضون" }[locale]} — ${t(locale, "app.name")}` }, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: DelegatedAdminPage,
});

function DelegatedAdminPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  const copy = labels[locale];
  useDocumentTitle(`${copy.title} — UPK`);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [pendingApplications, setPendingApplications] = useState<PendingApplication[]>([]);
  const [pendingProfessionals, setPendingProfessionals] = useState<PendingProfessional[]>([]);
  const [professionalAccounts, setProfessionalAccounts] = useState<ProfessionalAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/delegates", { credentials: "include", cache: "no-store" });
      if (response.status === 401 || response.status === 403) {
        setError(copy.denied);
        return;
      }
      if (!response.ok) throw new Error("load");
      const data = await response.json() as { accounts: Account[]; pendingApplications: PendingApplication[]; pendingProfessionals?: PendingProfessional[]; professionalAccounts?: ProfessionalAccount[] };
      setAccounts(data.accounts);
      setPendingApplications(data.pendingApplications ?? []);
      setPendingProfessionals(data.pendingProfessionals ?? []);
      setProfessionalAccounts(data.professionalAccounts ?? []);
    } catch {
      setError(copy.error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function changePermission(userId: string, permission: Permission, checked: boolean) {
    setAccounts((current) => current.map((account) => account.user_id !== userId ? account : {
      ...account,
      permissions: checked
        ? [...new Set([...account.permissions, permission])]
        : account.permissions.filter((value) => value !== permission),
    }));
  }

  async function save(account: Account, active = account.isDelegated ? account.active : true) {
    setBusyId(account.user_id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/delegates", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: account.user_id, permissions: account.permissions, active }),
      });
      if (!response.ok) throw new Error("save");
      setAccounts((current) => current.map((item) => item.user_id === account.user_id ? { ...item, active, isDelegated: true } : item));
      setNotice(copy.saved);
    } catch {
      setError(copy.error);
    } finally {
      setBusyId("");
    }
  }

  async function reviewApplication(application: PendingApplication, review: "approve" | "reject") {
    setBusyId(application.user_id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/delegates", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: application.user_id, review }),
      });
      if (!response.ok) throw new Error("review");
      setPendingApplications((current) => current.filter((item) => item.user_id !== application.user_id));
      if (review === "approve") await load();
      setNotice(copy.reviewSaved);
    } catch {
      setError(copy.error);
    } finally {
      setBusyId("");
    }
  }

  async function reviewProfessional(application: PendingProfessional, review: "approve" | "reject") {
    setBusyId(application.user_id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/delegates", {
        method: "POST", credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: application.user_id, review }),
      });
      if (!response.ok) throw new Error("review");
      setPendingProfessionals((current) => current.filter((item) => item.user_id !== application.user_id));
      if (review === "approve") await load();
      setNotice(copy.reviewSaved);
    } catch { setError(copy.error); }
    finally { setBusyId(""); }
  }

  async function setProfessionalActive(account: ProfessionalAccount, active: boolean) {
    setBusyId(account.user_id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/delegates", {
        method: "POST", credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: account.user_id, active }),
      });
      if (!response.ok) throw new Error("status");
      setProfessionalAccounts((current) => current.map((item) =>
        item.user_id === account.user_id ? { ...item, account_status: active ? "approved" : "suspended" } : item,
      ));
      setNotice(copy.reviewSaved);
    } catch { setError(copy.error); }
    finally { setBusyId(""); }
  }


  return (
    <AdminShell locale={locale} active="delegues">
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="UPK / ADMIN" title={copy.title} description={copy.subtitle} />
        <Alert tone="info">{copy.intro}</Alert>
        {error && <Alert tone="danger">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
        {loading ? (
          <LoadingBlock label={copy.loading} />
        ) : (
          <>
            <SectionCard icon="applications" title={`${copy.pendingTitle} (${pendingApplications.length})`} description={copy.pendingIntro}>
              {pendingApplications.length === 0 ? (
                <EmptyState icon="check" title={copy.noPending} />
              ) : (
                <div className="grid gap-4">
                  {pendingApplications.map((application) => (
                    <article key={application.user_id} className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="text-base font-semibold">{application.first_name || application.name} {application.last_name ?? ""}</h3>
                        <Badge tone="warning" dot>{copy.moderator}</Badge>
                      </div>
                      <p className="mt-1 break-all text-sm text-[var(--upk-muted-fg)]">{application.email}</p>
                      <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{application.phone}</p>
                      <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{copy.location}: {[application.neighborhood, application.commune, application.city].filter(Boolean).join(", ")}</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button variant="success" icon="check" disabled={busyId === application.user_id} onClick={() => void reviewApplication(application, "approve")}>{copy.approve}</Button>
                        <Button variant="danger" icon="x" disabled={busyId === application.user_id} onClick={() => void reviewApplication(application, "reject")}>{copy.reject}</Button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </SectionCard>

            <SectionCard icon="professionals" title={`${copy.pendingProfessionalsTitle} (${pendingProfessionals.length})`} description={copy.pendingProfessionalsIntro}>
              {pendingProfessionals.length === 0 ? (
                <EmptyState icon="check" title={copy.noPendingProfessionals} />
              ) : (
                <div className="grid gap-4">
                  {pendingProfessionals.map((application) => (
                    <article key={application.user_id} className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="text-base font-semibold">{application.organization_name || application.name}</h3>
                        <Badge tone="info" dot>{application.establishment_type || "Établissement"}</Badge>
                      </div>
                      <p className="mt-1 break-all text-sm text-[var(--upk-muted-fg)]">{application.email}</p>
                      <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{application.phone}</p>
                      <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{copy.location}: {[application.neighborhood, application.commune, application.city].filter(Boolean).join(", ")}</p>
                      <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">GPS : {application.latitude.toFixed(5)}, {application.longitude.toFixed(5)} · précision ±{Math.round(application.gps_accuracy)} m</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button variant="success" icon="check" disabled={busyId === application.user_id} onClick={() => void reviewProfessional(application, "approve")}>{copy.approve}</Button>
                        <Button variant="danger" icon="x" disabled={busyId === application.user_id} onClick={() => void reviewProfessional(application, "reject")}>{copy.reject}</Button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </SectionCard>

            <SectionCard icon="building" title={`${copy.professionalsTitle} (${professionalAccounts.length})`}>
              {professionalAccounts.length === 0 ? (
                <EmptyState icon="building" title={copy.noPendingProfessionals} />
              ) : (
                <div className="grid gap-4">
                  {professionalAccounts.map((account) => (
                    <article key={account.user_id} className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold">{account.display_name || account.organization_name || account.name}</h3>
                          <p className="break-all text-sm text-[var(--upk-muted-fg)]">{account.email}</p>
                          <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{account.establishment_type || "Établissement"} · {account.phone}</p>
                          <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{[account.neighborhood, account.commune, account.city].filter(Boolean).join(", ")}</p>
                        </div>
                        <Badge tone={account.account_status === "approved" ? "success" : "danger"} dot>{account.account_status === "approved" ? copy.professionalActive : copy.professionalSuspended}</Badge>
                      </div>
                      <div className="mt-4">
                        <Button variant={account.account_status === "approved" ? "danger" : "success"} disabled={busyId === account.user_id} onClick={() => void setProfessionalActive(account, account.account_status !== "approved")}>
                          {account.account_status === "approved" ? copy.suspendProfessional : copy.reactivateProfessional}
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </SectionCard>

            <SectionCard icon="delegates" title={`${copy.approvedTitle} (${accounts.length})`}>
              {accounts.length === 0 ? (
                <EmptyState icon="delegates" title={copy.none} />
              ) : (
                <div className="grid gap-4">
                  {accounts.map((account) => (
                    <article key={account.user_id} className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="break-words text-base font-semibold">{account.first_name || account.name} {account.last_name ?? ""}</h3>
                          <p className="break-all text-sm text-[var(--upk-muted-fg)]">{account.email}</p>
                          <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{copy.moderator} · {account.phone}</p>
                          <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{copy.location}: {[account.neighborhood, account.commune, account.city].filter(Boolean).join(", ")}</p>
                        </div>
                        <Badge tone={account.active ? "success" : account.isDelegated ? "danger" : "neutral"} dot>{account.active ? copy.active : account.isDelegated ? copy.suspended : copy.moderator}</Badge>
                      </div>
                      <div className="mt-5 border-t border-[var(--upk-border)] pt-4">
                        <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Icon name="permissions" size={16} />{copy.permissionTitle}</h4>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {(Object.keys(permissionLabels) as Permission[]).map((permission) => (
                            <label key={permission} className="flex min-h-11 items-center gap-3 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-3 text-sm">
                              <input type="checkbox" checked={account.permissions.includes(permission)} onChange={(event) => changePermission(account.user_id, permission, event.target.checked)} className="size-4 accent-[var(--upk-primary)]" />
                              <span>{permissionLabels[permission][locale]}</span>
                            </label>
                          ))}
                        </div>
                        {account.permissions.length === 0 && <p className="mt-3 text-xs text-[var(--upk-muted-fg)]">{copy.noPermissions}</p>}
                      </div>
                      <div className="mt-5 flex flex-wrap gap-2">
                        <Button icon="check" disabled={busyId === account.user_id} onClick={() => void save(account)}>{copy.save}</Button>
                        {account.isDelegated && <Button variant="secondary" disabled={busyId === account.user_id} onClick={() => void save(account, !account.active)}>{account.active ? copy.suspend : copy.activate}</Button>}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </SectionCard>

            <div>
              <Link to="/$locale/admin/moderation" params={{ locale }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--upk-border)] px-4 text-sm font-semibold hover:bg-[var(--upk-muted)]">
                <Icon name="chevronLeft" size={16} className={locale === "ar" ? "rotate-180" : undefined} />
                {copy.back}
              </Link>
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}
