import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { useEffect, useState } from "react";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { DashboardShell, type DashboardNavGroup } from "../../../components/dashboard/shell";
import { Alert, EmptyState, LoadingBlock, PageHeader, SectionCard } from "../../../components/dashboard/ui";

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
  const allowedModules = modules.filter((module) => session?.permissions?.includes(module.permission));
  const moduleTarget = (module: (typeof modules)[number]) => {
    if (module.href === "reports") return { to: "/$locale/admin/moderation" as const, hash: "signalements" };
    if (module.href === "professionals") return { to: "/$locale/admin/professionnels" as const, hash: undefined };
    if (module.href === "content") return { to: "/$locale/admin/moderation" as const, hash: "contenu" };
    return { to: "/$locale/admin/moderation" as const, hash: "moderation" };
  };
  const navGroups: DashboardNavGroup[] = [
    {
      title: text.assigned,
      items: [
        { key: "workspace", to: "/$locale/admin/delegue", icon: "dashboard", label: text.title },
        ...allowedModules.map((module) => {
          const target = moduleTarget(module);
          const icons = { moderation: "places", reports: "reports", professionals: "professionals", content: "content" } as const;
          return { key: module.key, to: target.to, hash: target.hash, icon: icons[module.key], label: text[module.key] };
        }),
        { key: "account", to: "/$locale/mon-compte", icon: "account", label: locale === "en" ? "My account" : locale === "ar" ? "حسابي" : "Mon compte" },
      ],
    },
  ];
  return (
    <DashboardShell locale={locale} role="delegated" activeKey="workspace" groups={navGroups} onLogout={() => void logout()}>
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow={`UPK / ${locale === "en" ? "Administration" : locale === "ar" ? "الإدارة" : "Administration"}`} title={text.title} description={text.subtitle} />
        {loading ? (
          <LoadingBlock label={text.loading} />
        ) : error ? (
          <Alert tone="danger">{error}</Alert>
        ) : !valid ? (
          <Alert tone="warning">{text.denied}</Alert>
        ) : (
          <>
            <SectionCard icon="shield" title={text.welcome} description={text.profile}>
              <p className="text-sm leading-6 text-[var(--upk-muted-fg)]">{text.note}</p>
            </SectionCard>
            <section>
              <h2 className="mb-3 text-lg font-semibold">{text.assigned}</h2>
              {allowedModules.length === 0 ? (
                <EmptyState icon="lock" title={text.noAccess} description={text.note} />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {allowedModules.map((module) => (
                    <article key={module.permission} className="flex flex-col rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                      <h3 className="text-base font-semibold">{text[module.key]}</h3>
                      <p className="mt-2 flex-1 text-sm leading-6 text-[var(--upk-muted-fg)]">{module.description[locale]}</p>
                      {module.href && <a href={module.href === "reports" ? `/${locale}/admin/moderation#signalements` : module.href === "professionals" ? `/${locale}/admin/professionnels` : module.href === "content" ? `/${locale}/admin/moderation#contenu` : `/${locale}/admin/moderation#moderation`} className="mt-4 inline-flex min-h-11 w-fit items-center rounded-xl bg-[var(--upk-primary)] px-4 text-sm font-semibold text-white">{text.open}</a>}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
