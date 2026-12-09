import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { t } from "@upk/i18n";
import { useEffect, useState } from "react";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { AdminShell } from "../../../components/admin-sidebar";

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
    location: "Zone déclarée", noPermissions: "Aucune permission attribuée. Le compte reste modérateur.",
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
    location: "Declared area", noPermissions: "No permissions assigned. The account remains a moderator.",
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
    location: "المنطقة المعلنة", noPermissions: "لم يتم منح أي صلاحية. يبقى الحساب حساب مشرف.",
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
  const navigate = useNavigate();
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

  async function logout() {
    const response = await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
    if (response.ok) await navigate({ to: "/$locale/connexion", params: { locale }, replace: true });
    else setError(copy.error);
  }

  return (
    <main dir={locale === "ar" ? "rtl" : "ltr"} className="upk-dashboard upk-delegates min-h-screen bg-[#f6f7f8] px-3 py-5 text-slate-900 sm:px-6 sm:py-8">
      <AdminShell locale={locale} active="delegues">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div>
            <p className="text-sm font-semibold text-orange-700">UPK / ADMIN</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{copy.title}</h1>
            <p className="mt-2 text-sm text-slate-600">{copy.subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2"><Link to="/$locale/mon-compte" params={{ locale }} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">{locale === "en" ? "My account" : locale === "ar" ? "حسابي" : "Mon compte"}</Link><button type="button" onClick={() => void logout()} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50">{copy.logout}</button></div>
        </header>
        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700 sm:p-5">{copy.intro}</section>
        {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        {loading ? <p className="py-10 text-center text-slate-600">{copy.loading}</p> : (
          <>
            <section className="mb-8">
              <h2 className="mb-2 text-lg font-bold">{copy.pendingTitle}</h2>
              <p className="mb-4 text-sm text-slate-600">{copy.pendingIntro}</p>
              {pendingApplications.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">{copy.noPending}</div>
              ) : (
                <div className="grid gap-4">
                  {pendingApplications.map((application) => (
                    <article key={application.user_id} className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm sm:p-5">
                      <h3 className="text-base font-bold">{application.first_name || application.name} {application.last_name ?? ""}</h3>
                      <p className="break-all text-sm text-slate-600">{application.email}</p>
                      <p className="mt-1 text-xs text-slate-500">{application.phone}</p>
                      <p className="mt-1 text-xs text-slate-500">{copy.location}: {[application.neighborhood, application.commune, application.city].filter(Boolean).join(", ")}</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button type="button" disabled={busyId === application.user_id} onClick={() => void reviewApplication(application, "approve")} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{copy.approve}</button>
                        <button type="button" disabled={busyId === application.user_id} onClick={() => void reviewApplication(application, "reject")} className="rounded-xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">{copy.reject}</button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <section className="mb-8">
              <h2 className="mb-2 text-lg font-bold">{copy.pendingProfessionalsTitle}</h2>
              <p className="mb-4 text-sm text-slate-600">{copy.pendingProfessionalsIntro}</p>
              {pendingProfessionals.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">{copy.noPendingProfessionals}</div>
              ) : (
                <div className="grid gap-4">
                  {pendingProfessionals.map((application) => (
                    <article key={application.user_id} className="rounded-2xl border border-sky-200 bg-white p-4 shadow-sm sm:p-5">
                      <h3 className="text-base font-bold">{application.organization_name || application.name}</h3>
                      <p className="break-all text-sm text-slate-600">{application.email}</p>
                      <p className="mt-1 text-xs text-slate-500">{application.establishment_type || "Établissement"} · {application.phone}</p>
                      <p className="mt-1 text-xs text-slate-500">{copy.location}: {[application.neighborhood, application.commune, application.city].filter(Boolean).join(", ")}</p>
                      <p className="mt-1 text-xs text-slate-500">GPS : {application.latitude.toFixed(5)}, {application.longitude.toFixed(5)} · précision ±{Math.round(application.gps_accuracy)} m</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button type="button" disabled={busyId === application.user_id} onClick={() => void reviewProfessional(application, "approve")} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{copy.approve}</button>
                        <button type="button" disabled={busyId === application.user_id} onClick={() => void reviewProfessional(application, "reject")} className="rounded-xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">{copy.reject}</button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <section className="mb-8">
              <h2 className="mb-4 text-lg font-bold">{copy.professionalsTitle}</h2>
              {professionalAccounts.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">{copy.noPendingProfessionals}</div>
              ) : (
                <div className="grid gap-4">
                  {professionalAccounts.map((account) => (
                    <article key={account.user_id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-lg font-bold">{account.display_name || account.organization_name || account.name}</h3>
                          <p className="break-all text-sm text-slate-600">{account.email}</p>
                          <p className="mt-1 text-xs text-slate-500">{account.establishment_type || "Établissement"} · {account.phone}</p>
                          <p className="mt-1 text-xs text-slate-500">{[account.neighborhood, account.commune, account.city].filter(Boolean).join(", ")}</p>
                        </div>
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${account.account_status === "approved" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                          {account.account_status === "approved" ? copy.professionalActive : copy.professionalSuspended}
                        </span>
                      </div>
                      <div className="mt-4">
                        <button type="button" disabled={busyId === account.user_id}
                          onClick={() => void setProfessionalActive(account, account.account_status !== "approved")}
                          className={`rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${account.account_status === "approved" ? "border border-red-300 text-red-700 hover:bg-red-50" : "bg-emerald-600 text-white hover:bg-emerald-700"}`}>
                          {account.account_status === "approved" ? copy.suspendProfessional : copy.reactivateProfessional}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <section>
              <h2 className="mb-4 text-lg font-bold">{copy.approvedTitle}</h2>
              {accounts.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">{copy.none}</div>
              ) : (
                <div className="grid gap-4">
                  {accounts.map((account) => (
                    <article key={account.user_id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="break-words text-lg font-bold">{account.first_name || account.name} {account.last_name ?? ""}</h3>
                          <p className="break-all text-sm text-slate-600">{account.email}</p>
                          <p className="mt-1 text-xs text-slate-500">{copy.moderator} · {account.phone}</p>
                          <p className="mt-1 text-xs text-slate-500">{copy.location}: {[account.neighborhood, account.commune, account.city].filter(Boolean).join(", ")}</p>
                        </div>
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${account.active ? "bg-emerald-100 text-emerald-800" : account.isDelegated ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700"}`}>
                          {account.active ? copy.active : account.isDelegated ? copy.suspended : copy.moderator}
                        </span>
                      </div>
                      <div className="mt-5 border-t border-slate-100 pt-4">
                        <h4 className="mb-3 text-sm font-semibold">{copy.permissionTitle}</h4>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {(Object.keys(permissionLabels) as Permission[]).map((permission) => (
                            <label key={permission} className="flex min-h-11 items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm">
                              <input type="checkbox" checked={account.permissions.includes(permission)} onChange={(event) => changePermission(account.user_id, permission, event.target.checked)} className="size-4 accent-orange-600" />
                              <span>{permissionLabels[permission][locale]}</span>
                            </label>
                          ))}
                        </div>
                        {account.permissions.length === 0 && <p className="mt-3 text-xs text-slate-500">{copy.noPermissions}</p>}
                      </div>
                      <div className="mt-5 flex flex-wrap gap-2">
                        <button type="button" disabled={busyId === account.user_id} onClick={() => void save(account)} className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50">{copy.save}</button>
                        {account.isDelegated && <button type="button" disabled={busyId === account.user_id} onClick={() => void save(account, !account.active)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50">{account.active ? copy.suspend : copy.activate}</button>}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
        <footer className="mt-6"><Link to="/$locale/admin/moderation" params={{ locale }} className="text-sm font-semibold text-orange-700 hover:underline">{copy.back}</Link></footer>
      </AdminShell>
    </main>
  );
}
