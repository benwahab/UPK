import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { useEffect, useState } from "react";
import { useDocumentTitle } from "../../../lib/use-document-title";

type Permission = "moderation:write" | "reports:write" | "professionals:write" | "content:write";
type SessionInfo = { isAdmin?: boolean; isDelegatedAdmin?: boolean; permissions?: Permission[]; status?: string };

const copy = {
  fr: {
    title: "Mon espace administrateur", subtitle: "Votre espace de travail UPK",
    welcome: "Bienvenue dans votre espace de travail.", assigned: "Responsabilités qui vous sont confiées",
    moderation: "Modération des lieux", accounts: "Examen des comptes", content: "Gestion du contenu",
    reports: "Traitement des signalements", professionals: "Gestion des comptes professionnels", open: "Ouvrir le module", noAccess: "Aucune responsabilité ne vous a encore été attribuée. Contactez le Super Administrateur.",
    loading: "Vérification de vos accès…", denied: "Ce compte ne dispose pas d'un accès administrateur délégué actif.",
    error: "Impossible de vérifier vos accès. Réessayez.", logout: "Déconnexion", profile: "Compte modérateur promu",
    note: "Vos accès sont définis par le Super Administrateur. Vous ne pouvez ni modifier vos permissions ni créer d'autres administrateurs.",
  },
  en: {
    title: "My administrator workspace", subtitle: "Your UPK workspace",
    welcome: "Welcome to your workspace.", assigned: "Responsibilities assigned to you",
    moderation: "Place moderation", accounts: "Account review", content: "Content management",
    reports: "Report handling", professionals: "Professional account management", open: "Open module", noAccess: "No responsibilities have been assigned yet. Contact the Super Administrator.",
    loading: "Checking your access…", denied: "This account does not have active delegated administrator access.",
    error: "Unable to verify your access. Please try again.", logout: "Sign out", profile: "Promoted moderator account",
    note: "Your access is managed by the Super Administrator. You cannot change your permissions or create other administrators.",
  },
  ar: {
    title: "مساحة عملي الإدارية", subtitle: "مساحة عملك في UPK",
    welcome: "مرحبًا بك في مساحة عملك.", assigned: "المسؤوليات الممنوحة لك",
    moderation: "مراجعة الأماكن", accounts: "مراجعة الحسابات", content: "إدارة المحتوى",
    reports: "معالجة البلاغات", professionals: "إدارة الحسابات المهنية", open: "فتح الوحدة", noAccess: "لم يتم منحك أي مسؤوليات بعد. يرجى الاتصال بالمسؤول الأعلى.",
    loading: "جارٍ التحقق من صلاحياتك…", denied: "هذا الحساب لا يملك صلاحية مسؤول مفوض نشطة.",
    error: "تعذر التحقق من صلاحياتك. حاول مرة أخرى.", logout: "تسجيل الخروج", profile: "حساب مشرف تمت ترقيته",
    note: "يدير المسؤول الأعلى صلاحياتك. لا يمكنك تغيير صلاحياتك أو إنشاء مسؤولين آخرين.",
  },
} as const;

const modules: { permission: Permission; key: "moderation" | "reports" | "professionals" | "content"; description: Record<"fr" | "en" | "ar", string>; href?: "moderation" | "reports" | "professionals" | "content" }[] = [
  { permission: "moderation:write", key: "moderation", href: "moderation", description: { fr: "Examiner et traiter les propositions de lieux.", en: "Review and process place suggestions.", ar: "مراجعة اقتراحات الأماكن ومعالجتها." } },
  { permission: "content:write", key: "content", href: "content", description: { fr: "Publicités, partenaires et contenu de l'accueil : vos publications s'affichent directement.", en: "Advertising, partners and homepage content: your publications go live directly.", ar: "الإعلانات والشركاء ومحتوى الصفحة الرئيسية: تُنشر منشوراتك مباشرة." } },
  { permission: "professionals:write", key: "professionals", href: "professionals", description: { fr: "Gérer les comptes professionnels : accepter, suspendre, supprimer.", en: "Manage professional accounts: accept, suspend, delete.", ar: "إدارة الحسابات المهنية: قبول وإيقاف وحذف." } },
  { permission: "reports:write", key: "reports", href: "reports", description: { fr: "Traiter les signalements autorisés.", en: "Handle authorized reports.", ar: "معالجة البلاغات المصرح بها." } },
];

export const Route = createFileRoute("/$locale/admin/delegue")({
  head: ({ params }) => ({ meta: [{ title: `UPK — ${params.locale === "ar" ? "مساحة المسؤول" : params.locale === "en" ? "Administrator workspace" : "Espace administrateur"}` }, { name: "robots", content: "noindex,nofollow" }] }),
  component: DelegateWorkspace,
});

function DelegateWorkspace() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  const text = copy[locale];
  const navigate = useNavigate();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useDocumentTitle(`${text.title} — UPK`);
  useEffect(() => {
    let alive = true;
    fetch("/api/account-applications", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("session");
        return await response.json() as SessionInfo;
      })
      .then((data) => { if (alive) setSession(data); })
      .catch(() => { if (alive) setError(text.error); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [text.error]);

  async function logout() {
    const response = await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
    if (response.ok) await navigate({ to: "/$locale/connexion", params: { locale }, replace: true });
    else setError(text.error);
  }

  const valid = session?.isDelegatedAdmin === true && session.isAdmin !== true;
  return (
    <main dir={locale === "ar" ? "rtl" : "ltr"} className="upk-dashboard upk-delegated min-h-screen bg-[#f6f7f8] px-3 py-5 text-slate-900 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div><p className="text-sm font-semibold text-orange-700">UPK</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">{text.title}</h1><p className="mt-1 text-sm text-slate-600">{text.subtitle}</p></div>
          <div className="flex flex-wrap gap-2"><Link to="/$locale/mon-compte" params={{ locale }} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">{locale === "en" ? "My account" : locale === "ar" ? "حسابي" : "Mon compte"}</Link><button type="button" onClick={() => void logout()} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50">{text.logout}</button></div>
        </header>
        {loading ? <p className="py-12 text-center text-slate-600">{text.loading}</p> : error ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>
        ) : !valid ? (
          <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{text.denied}</p>
        ) : (
          <>
            <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h2 className="font-semibold">{text.welcome}</h2><p className="mt-1 text-sm text-slate-600">{text.profile}</p>
              <p className="mt-3 text-sm leading-6 text-slate-600">{text.note}</p>
            </section>
            <section>
              <h2 className="mb-3 text-lg font-bold">{text.assigned}</h2>
              {modules.filter((module) => session.permissions?.includes(module.permission)).length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">{text.noAccess}</div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {modules.filter((module) => session.permissions?.includes(module.permission)).map((module) => (
                    <article key={module.permission} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <h3 className="text-base font-bold">{text[module.key]}</h3>
                      <p className="mt-2 text-sm leading-6 text-slate-600">{module.description[locale]}</p>
                      {module.href && <a href={module.href === "reports" ? `/${locale}/admin/moderation#signalements` : module.href === "professionals" ? `/${locale}/admin/professionnels` : module.href === "content" ? `/${locale}/admin/moderation#contenu` : `/${locale}/admin/moderation#moderation`} className="mt-4 inline-flex rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700">{text.open}</a>}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
