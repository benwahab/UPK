import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import type { ModerationPlace, ReportRow } from "@upk/api";
import { localeSchema } from "@upk/domain";
import { formatDate, t, type TranslationKey } from "@upk/i18n";
import { useEffect, useState } from "react";
import { getTrpcClient } from "../../../lib/trpc";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { SiteContentAdmin } from "../../../components/site-content-admin";
import { AdsAdmin } from "../../../components/ads-admin";

const REPORT_TYPE_KEYS: Record<string, TranslationKey> = {
  ferme: "report.types.ferme",
  adresse: "report.types.adresse",
  telephone: "report.types.telephone",
  horaire: "report.types.horaire",
  autre: "report.types.autre",
};

export const Route = createFileRoute("/$locale/admin/moderation")({
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    return {
      meta: [
        { title: `${t(locale, "admin.title")} — ${t(locale, "app.name")}` },
        { name: "robots", content: "noindex,nofollow" },
      ],
    };
  },
  component: ModerationPage,
});

function ModerationPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle(`${t(locale, "admin.title")} — ${t(locale, "app.name")}`);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [forceGps, setForceGps] = useState<Record<string, boolean>>({});
  const [motifs, setMotifs] = useState<Record<string, string>>({});
  const [reportMotifs, setReportMotifs] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState(false);
  const [activitySearch, setActivitySearch] = useState("");
  const [trendMonths, setTrendMonths] = useState<3 | 6 | 12>(6);
  const [account, setAccount] = useState<{ name: string; email: string } | null>(null);
  const [accountName, setAccountName] = useState("");
  const [accountNotice, setAccountNotice] = useState("");
  const [accountError, setAccountError] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailCurrentPassword, setEmailCurrentPassword] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailStep, setEmailStep] = useState(false);
  const [emailNotice, setEmailNotice] = useState("");
  const [emailError, setEmailError] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);


  async function handleLogout() {
    setLogoutError(false);
    try {
      const response = await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
      if (!response.ok) throw new Error("sign-out");
      queryClient.clear();
      await navigate({ to: "/$locale/connexion", params: { locale }, replace: true });
    } catch {
      setLogoutError(true);
    }
  }

  const me = useQuery({
    queryKey: ["moderation", "me"],
    queryFn: () => getTrpcClient().moderation.me.query(),
    enabled: typeof window !== "undefined",
    retry: false,
  });
  const isAdmin = me.data?.isAdmin === true;
  const permissions = me.data?.permissions ?? [];
  const isSuperAdmin = me.data?.isSuperAdmin === true;
  const canModerate = permissions.includes("moderation:write");
  const canReviewReports = permissions.includes("reports:write");
  const canManageContent = isSuperAdmin;

  useEffect(() => {
    if (!isSuperAdmin) return;
    let active = true;
    void fetch("/api/auth/get-session", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error("session");
        return response.json() as Promise<{ user?: { name?: string; email?: string } } | null>;
      })
      .then((session) => {
        if (!active || !session?.user) return;
        const value = { name: session.user.name ?? "", email: session.user.email ?? "" };
        setAccount(value);
        setAccountName(value.name);
      })
      .catch(() => {
        if (active) setAccountError(locale === "en" ? "Unable to load your profile." : locale === "ar" ? "تعذر تحميل ملفك الشخصي." : "Impossible de charger votre profil.");
      });
    return () => { active = false; };
  }, [isSuperAdmin, locale]);

  async function saveAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAccountBusy(true);
    setAccountError("");
    setAccountNotice("");
    try {
      const response = await fetch("/api/auth/update-user", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: accountName.trim() }),
      });
      if (!response.ok) throw new Error("update");
      setAccount((current) => current ? { ...current, name: accountName.trim() } : current);
      setAccountNotice(locale === "en" ? "Profile updated." : locale === "ar" ? "تم تحديث الملف الشخصي." : "Profil mis à jour.");
    } catch {
      setAccountError(locale === "en" ? "Could not update your profile. Please try again." : locale === "ar" ? "تعذر تحديث ملفك الشخصي. حاول مرة أخرى." : "Impossible de mettre à jour le profil. Réessayez.");
    } finally {
      setAccountBusy(false);
    }
  }

  async function requestEmailChange() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      setEmailError(locale === "en" ? "Enter a valid email address." : locale === "ar" ? "أدخل عنوان بريد إلكتروني صالحاً." : "Saisissez une adresse e-mail valide.");
      return;
    }
    if (!emailCurrentPassword) return;
    setEmailBusy(true);
    setEmailError("");
    setEmailNotice("");
    try {
      const reauthResponse = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: account?.email, password: emailCurrentPassword, rememberMe: true }),
      });
      if (!reauthResponse.ok) throw new Error("password-confirmation");
      const response = await fetch("/api/auth/email-otp/request-email-change", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ newEmail: newEmail.trim().toLowerCase() }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { message?: string; code?: string } | null;
        throw new Error(result?.message ?? result?.code ?? "request-email-change");
      }
      setEmailCurrentPassword("");
      setEmailStep(true);
      setEmailNotice(locale === "en" ? "A verification code has been sent to your new email address." : locale === "ar" ? "تم إرسال رمز التحقق إلى عنوان بريدك الجديد." : "Un code de vérification a été envoyé à votre nouvelle adresse e-mail.");
    } catch {
      setEmailError(locale === "en" ? "Could not send the verification code. Check the address and try again." : locale === "ar" ? "تعذر إرسال رمز التحقق. تحقق من العنوان وحاول مرة أخرى." : "Impossible d'envoyer le code. Vérifiez l'adresse et réessayez.");
    } finally {
      setEmailBusy(false);
    }
  }

  async function confirmEmailChange() {
    if (!/^\d{6}$/.test(emailOtp.trim())) return;
    setEmailBusy(true);
    setEmailError("");
    setEmailNotice("");
    try {
      const response = await fetch("/api/auth/email-otp/change-email", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ newEmail: newEmail.trim().toLowerCase(), otp: emailOtp.trim() }),
      });
      if (!response.ok) throw new Error("change-email");
      const sessionResponse = await fetch("/api/auth/get-session", { credentials: "include" });
      if (!sessionResponse.ok) throw new Error("session");
      const session = await sessionResponse.json() as { user?: { name?: string; email?: string } } | null;
      if (!session?.user?.email) throw new Error("session-user");
      setAccount({ name: session.user.name ?? account?.name ?? "", email: session.user.email });
      setNewEmail("");
      setEmailOtp("");
      setEmailStep(false);
      setEmailNotice(locale === "en" ? "Your email address has been updated successfully." : locale === "ar" ? "تم تحديث عنوان بريدك الإلكتروني بنجاح." : "Votre adresse e-mail a bien été modifiée.");
    } catch {
      setEmailError(locale === "en" ? "The code is invalid or expired. Request a new code and try again." : locale === "ar" ? "الرمز غير صالح أو انتهت صلاحيته. اطلب رمزاً جديداً وحاول مرة أخرى." : "Le code est invalide ou expiré. Demandez un nouveau code et réessayez.");
    } finally {
      setEmailBusy(false);
    }
  }

  async function updatePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordBusy(true);
    setPasswordError("");
    setPasswordNotice("");
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword: oldPassword, newPassword, revokeOtherSessions: true }),
      });
      if (!response.ok) throw new Error("password");
      setOldPassword("");
      setNewPassword("");
      setPasswordNotice(locale === "en" ? "Password changed. Other sessions were signed out." : locale === "ar" ? "تم تغيير كلمة المرور وتسجيل الخروج من الجلسات الأخرى." : "Mot de passe modifié. Les autres sessions ont été déconnectées.");
    } catch {
      setPasswordError(locale === "en" ? "Password change failed. Check your current password and try again." : locale === "ar" ? "فشل تغيير كلمة المرور. تحقق من كلمة المرور الحالية وحاول مرة أخرى." : "Échec du changement. Vérifiez le mot de passe actuel et réessayez.");
    } finally {
      setPasswordBusy(false);
    }
  }


  const pending = useQuery({
    queryKey: ["moderation", "pending"],
    queryFn: () => getTrpcClient().moderation.pending.query(),
    enabled: typeof window !== "undefined" && canModerate,
    refetchInterval: 30_000,
  });
  const reports = useQuery({
    queryKey: ["moderation", "reports"],
    queryFn: () => getTrpcClient().moderation.reports.query(),
    enabled: typeof window !== "undefined" && canReviewReports,
    refetchInterval: 30_000,
  });

  const overview = useQuery({
    queryKey: ["admin", "overview", trendMonths],
    queryFn: async () => {
      const response = await fetch(`/api/admin/overview?months=${trendMonths}`, { credentials: "include" });
      if (!response.ok) throw new Error("overview");
      return response.json() as Promise<{
        statistics: { places: number; professionals: number; moderators: number };
        alerts: { pendingPlaces: number; pendingReports: number; pendingApplications: number };
        activity: Array<{ id: string; actor_role: string | null; action: string; section: string; cible_type: string | null; cible_id: string | null; resultat: string | null; created_at: string; actor_name: string | null }>;
        trends: Array<{ month: string; places: number; professionals: number; moderators: number }>;
        trendMonths: number;
      }>;
    },
    enabled: typeof window !== "undefined" && isSuperAdmin,
    refetchInterval: 60_000,
    retry: false,
  });

  const filteredActivity = (overview.data?.activity ?? []).filter((entry) => {
    const query = activitySearch.trim().toLocaleLowerCase();
    if (!query) return true;
    return [entry.actor_name, entry.actor_role, entry.action, entry.section, entry.cible_type, entry.cible_id, entry.resultat]
      .some((value) => value?.toLocaleLowerCase().includes(query));
  });

  function exportActivityCsv() {
    const rows = filteredActivity.map((entry) => [entry.created_at, entry.actor_name ?? entry.actor_role ?? "", entry.action, entry.section, entry.cible_type ?? "", entry.cible_id ?? "", entry.resultat ?? ""]);
    const escapeCsv = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const csv = [
      ["Date", "Acteur", "Action", "Section", "Type cible", "Identifiant cible", "Résultat"],
      ...rows,
    ].map((row) => row.map((value) => escapeCsv(String(value))).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `upk-journal-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["moderation"] });
  };
  const approve = useMutation({
    mutationFn: (input: { id: string; forceGps: boolean }) =>
      getTrpcClient().moderation.approve.mutate(input),
    onSuccess: invalidate,
    onError: () => setActionError(t(locale, "admin.error")),
  });
  const reject = useMutation({
    mutationFn: (input: { id: string; motif: string }) =>
      getTrpcClient().moderation.reject.mutate(input),
    onSuccess: invalidate,
    onError: () => setActionError(t(locale, "admin.error")),
  });
  const resolveReport = useMutation({
    mutationFn: (input: { id: string; statut: "traite" | "refuse"; motif?: string }) =>
      getTrpcClient().moderation.resolveReport.mutate(input),
    onSuccess: invalidate,
    onError: () => setActionError(t(locale, "admin.error")),
  });

  if (typeof window !== "undefined" && me.isPending) {
    return <p className="mx-auto max-w-3xl px-6 py-16">{t(locale, "common.loading")}</p>;
  }

  if (me.error || (me.data && !isAdmin)) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="text-3xl font-bold">{t(locale, "admin.unauthorized")}</h1>
        <p className="mt-3 text-[var(--upk-muted-fg)]">{t(locale, "admin.loginRequired")}</p>
        <Link
          to="/$locale/connexion"
          params={{ locale }}
          className="mt-6 inline-block rounded-lg bg-[var(--upk-primary)] px-5 py-3 font-medium text-[var(--upk-primary-fg)]"
        >
          {t(locale, "nav.login")}
        </Link>
      </main>
    );
  }

  return (
    <main dir={locale === "ar" ? "rtl" : "ltr"} className="upk-dashboard upk-super-admin min-h-screen bg-[var(--upk-bg)] text-[var(--upk-fg)]">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 p-4 sm:p-6 lg:flex-row lg:gap-8 lg:p-8">
        <aside className="w-full shrink-0 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)] lg:w-64">
          <div className="flex items-center gap-3 border-b border-[var(--upk-border)] px-2 pb-5">
            <div className="grid size-11 place-items-center rounded-xl bg-[#ffe5eb] text-xl font-bold text-[var(--upk-primary-text)]">U</div>
            <div><p className="font-bold tracking-tight">UPK</p><p className="text-xs text-[var(--upk-muted-fg)]">{t(locale, "admin.title")}</p></div>
          </div>
          <p className="px-2 pb-2 pt-5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">{t(locale, "admin.area")}</p>
          <nav aria-label={t(locale, "admin.navLabel")} className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-1">
            <a href="#dashboard" className="rounded-xl bg-[var(--upk-primary)] px-3 py-3 text-sm font-semibold text-white shadow-sm">▦ {t(locale, "admin.overview")}</a>
            {canModerate && <a href="#moderation" className="rounded-xl px-3 py-3 text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">◷ {t(locale, "admin.moderationNav")}</a>}
            {canReviewReports && <a href="#signalements" className="rounded-xl px-3 py-3 text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">⚑ {t(locale, "admin.reportsNav")}</a>}
            {canManageContent && <a href="#contenu" className="rounded-xl px-3 py-3 text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">▤ {t(locale, "admin.contentNav")}</a>}
            {isSuperAdmin && <Link to="/$locale/admin/delegues" params={{ locale }} className="rounded-xl px-3 py-3 text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">♙ {locale === "ar" ? "المسؤولون المفوضون" : locale === "en" ? "Delegated admins" : "Administrateurs délégués"}</Link>}
            {isSuperAdmin && <Link to="/$locale/admin/supervision" params={{ locale }} className="rounded-xl px-3 py-3 text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">♙ {locale === "ar" ? "إشراف المشرفين" : locale === "en" ? "Moderator supervision" : "Supervision des modérateurs"}</Link>}
            {isSuperAdmin && <a href="#permissions" className="rounded-xl px-3 py-3 text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">♙ {locale === "ar" ? "الأدوار والصلاحيات" : locale === "en" ? "Roles & permissions" : "Rôles et permissions"}</a>}
            {isSuperAdmin && <a href="#mon-compte" className="rounded-xl px-3 py-3 text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">♙ {locale === "ar" ? "حسابي" : locale === "en" ? "My account" : "Mon compte"}</a>}
            {isSuperAdmin && <a href="#statistiques" className="rounded-xl px-3 py-3 text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">▥ {locale === "ar" ? "الإحصائيات" : locale === "en" ? "Statistics" : "Statistiques"}</a>}
            {isSuperAdmin && <a href="#journal" className="rounded-xl px-3 py-3 text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">≡ {locale === "ar" ? "سجل النشاط" : locale === "en" ? "Activity log" : "Journal d’activité"}</a>}
            {isSuperAdmin && <a href="#alertes" className="rounded-xl px-3 py-3 text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">⚑ {locale === "ar" ? "التنبيهات" : locale === "en" ? "Alerts" : "Alertes"}</a>}
          </nav>
          <div className="mt-6 hidden rounded-xl bg-[#fff1f4] p-4 lg:block">
            <p className="text-sm font-semibold text-slate-800">{t(locale, "admin.securityNoteTitle")}</p>
            <p className="mt-1 text-xs leading-5 text-[var(--upk-muted-fg)]">{t(locale, "admin.securityNote")}</p>
          </div>
          <button type="button" onClick={() => void handleLogout()} className="mt-5 block w-full rounded-xl border border-slate-200 px-3 py-3 text-center text-sm font-medium text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)]">{t(locale, "admin.logout")}</button>
          {logoutError && <p role="alert" className="mt-2 text-xs text-red-700">{t(locale, "admin.logoutError")}</p>}
        </aside>
        <div className="min-w-0 flex-1" id="dashboard">
          <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div><p className="text-sm font-medium text-[var(--upk-primary-text)]">UPK / {t(locale, "admin.title")}</p><h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{t(locale, "admin.overview")}</h1><p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{t(locale, "admin.subtitle")}</p></div>
            <div className="flex flex-wrap items-center gap-2"><Link to="/$locale/mon-compte" params={{locale}} className="rounded-lg border border-[var(--upk-border)] px-4 py-2 text-sm font-semibold">{locale === "en" ? "My account" : locale === "ar" ? "حسابي" : "Mon compte"}</Link><div className="rounded-full border border-[var(--upk-border)] bg-[var(--upk-card)] px-4 py-2 text-sm font-medium text-[var(--upk-muted-fg)]">{t(locale, "admin.secure")}</div></div>
          </header>

          {isSuperAdmin && <section id="mon-compte" className="mb-6 grid gap-4 xl:grid-cols-2">
            <article className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "ar" ? "ملفي الشخصي" : locale === "en" ? "My profile" : "Mon profil"}</h2>
              <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{locale === "ar" ? "تعديل المعلومات الشخصية لحساب المدير الأعلى." : locale === "en" ? "Edit the personal details of your Super Admin account." : "Modifier les informations personnelles de votre compte Super Admin."}</p>
              {account ? <form onSubmit={(event) => void saveAccount(event)} className="mt-4 space-y-3">
                <label className="block text-sm"><span className="font-medium">{locale === "en" ? "Full name" : locale === "ar" ? "الاسم الكامل" : "Nom complet"}</span><input required minLength={2} maxLength={100} value={accountName} onChange={(event) => setAccountName(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" /></label>
                <label className="block text-sm"><span className="font-medium">{locale === "en" ? "Current email address" : locale === "ar" ? "عنوان البريد الحالي" : "Adresse e-mail actuelle"}</span><input value={account.email} readOnly className="mt-1 min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-muted)] px-3 text-[var(--upk-muted-fg)]" /></label>
                {!emailStep ? <div className="space-y-3">
                  <label className="block text-sm"><span className="font-medium">{locale === "en" ? "New email address" : locale === "ar" ? "عنوان البريد الجديد" : "Nouvelle adresse e-mail"}</span><input type="email" required maxLength={254} value={newEmail} onChange={(event) => setNewEmail(event.target.value)} placeholder="nom@exemple.com" className="mt-1 min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" /></label>
                  <label className="block text-sm"><span className="font-medium">{locale === "en" ? "Current password" : locale === "ar" ? "كلمة المرور الحالية" : "Mot de passe actuel"}</span><input type="password" autoComplete="current-password" required value={emailCurrentPassword} onChange={(event) => setEmailCurrentPassword(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" /></label>
                  <p className="text-xs text-[var(--upk-muted-fg)]">{locale === "en" ? "A one-time code will be sent to the new address. Your email changes only after you enter that code." : locale === "ar" ? "سيتم إرسال رمز لمرة واحدة إلى العنوان الجديد. لن يتغير بريدك إلا بعد إدخال الرمز." : "Un code à usage unique sera envoyé à la nouvelle adresse. Votre e-mail ne changera qu'après validation de ce code."}</p>
                  <button type="button" onClick={() => void requestEmailChange()} disabled={emailBusy || !newEmail.trim() || !emailCurrentPassword || newEmail.trim().toLowerCase() === account.email.toLowerCase()} className="rounded-lg border border-[var(--upk-border)] px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{emailBusy ? "…" : locale === "en" ? "Send verification code" : locale === "ar" ? "إرسال رمز التحقق" : "Envoyer le code de vérification"}</button>
                </div> : <div className="space-y-3">
                  <p className="text-sm text-[var(--upk-muted-fg)]">{locale === "en" ? "Enter the 6-digit code sent to" : locale === "ar" ? "أدخل الرمز المكون من 6 أرقام المرسل إلى" : "Saisissez le code à 6 chiffres envoyé à"} <strong className="break-all">{newEmail}</strong>.</p>
                  <label className="block text-sm"><span className="font-medium">{locale === "en" ? "Verification code" : locale === "ar" ? "رمز التحقق" : "Code de vérification"}</span><input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={emailOtp} onChange={(event) => setEmailOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 tracking-[0.3em]" /></label>
                  <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void confirmEmailChange()} disabled={emailBusy || emailOtp.length !== 6} className="rounded-lg bg-[var(--upk-primary)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{emailBusy ? "…" : locale === "en" ? "Confirm new email" : locale === "ar" ? "تأكيد البريد الجديد" : "Confirmer le nouvel e-mail"}</button><button type="button" disabled={emailBusy} onClick={() => { setEmailStep(false); setEmailOtp(""); setEmailCurrentPassword(""); setEmailError(""); setEmailNotice(""); }} className="rounded-lg border border-[var(--upk-border)] px-4 py-2.5 text-sm">{locale === "en" ? "Cancel" : locale === "ar" ? "إلغاء" : "Annuler"}</button></div>
                </div>}
                {emailNotice && <p role="status" className="text-sm text-emerald-700">{emailNotice}</p>}
                {emailError && <p role="alert" className="text-sm text-red-700">{emailError}</p>}
                <button type="submit" disabled={accountBusy || accountName.trim().length < 2 || accountName.trim() === account.name} className="rounded-lg bg-[var(--upk-primary)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{accountBusy ? "…" : locale === "en" ? "Save profile" : locale === "ar" ? "حفظ الملف" : "Enregistrer le profil"}</button>
                {accountNotice && <p role="status" className="text-sm text-emerald-700">{accountNotice}</p>}
                {accountError && <p role="alert" className="text-sm text-red-700">{accountError}</p>}
              </form> : <p className="mt-4 text-sm text-[var(--upk-muted-fg)]">{accountError || (locale === "en" ? "Loading profile…" : locale === "ar" ? "جارٍ تحميل الملف…" : "Chargement du profil…")}</p>}
            </article>
            <article className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "en" ? "Change password" : locale === "ar" ? "تغيير كلمة المرور" : "Changer le mot de passe"}</h2>
              <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{locale === "en" ? "Confirm your current password before choosing a new one." : locale === "ar" ? "أكد كلمة المرور الحالية قبل اختيار كلمة مرور جديدة." : "Confirmez votre mot de passe actuel avant d’en choisir un nouveau."}</p>
              <form onSubmit={(event) => void updatePassword(event)} className="mt-4 space-y-3">
                <label className="block text-sm"><span className="font-medium">{locale === "en" ? "Current password" : locale === "ar" ? "كلمة المرور الحالية" : "Mot de passe actuel"}</span><input required type="password" autoComplete="current-password" value={oldPassword} onChange={(event) => setOldPassword(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" /></label>
                <label className="block text-sm"><span className="font-medium">{locale === "en" ? "New password" : locale === "ar" ? "كلمة المرور الجديدة" : "Nouveau mot de passe"}</span><input required minLength={8} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" /></label>
                <button type="submit" disabled={passwordBusy || newPassword.length < 8 || !oldPassword} className="rounded-lg border border-[var(--upk-border)] px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{passwordBusy ? "…" : locale === "en" ? "Change password" : locale === "ar" ? "تغيير كلمة المرور" : "Modifier le mot de passe"}</button>
                {passwordNotice && <p role="status" className="text-sm text-emerald-700">{passwordNotice}</p>}
                {passwordError && <p role="alert" className="text-sm text-red-700">{passwordError}</p>}
              </form>
            </article>
          </section>}
          <section aria-label={t(locale, "admin.overview")} className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <div className="flex items-center justify-between"><p className="text-sm font-medium text-[var(--upk-muted-fg)]">{locale === "ar" ? "أماكن بانتظار المراجعة" : locale === "en" ? "Places awaiting review" : "Lieux à modérer"}</p><span className="grid size-10 place-items-center rounded-xl bg-[#ffe5eb] text-xl text-[var(--upk-primary-text)]">◷</span></div>
              <p className="mt-4 text-3xl font-bold tabular-nums">{isSuperAdmin ? overview.data?.alerts.pendingPlaces ?? "—" : pending.data?.length ?? "—"}</p>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "تحتاج إلى مراجعة" : locale === "en" ? "Require review" : "En attente de validation"}</p>
            </article>
            <article className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <div className="flex items-center justify-between"><p className="text-sm font-medium text-[var(--upk-muted-fg)]">{locale === "ar" ? "بلاغات مفتوحة" : locale === "en" ? "Open reports" : "Signalements ouverts"}</p><span className="grid size-10 place-items-center rounded-xl bg-[#ffe5eb] text-xl text-[var(--upk-primary-text)]">⚑</span></div>
              <p className="mt-4 text-3xl font-bold tabular-nums">{isSuperAdmin ? overview.data?.alerts.pendingReports ?? "—" : reports.data?.length ?? "—"}</p>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "تحتاج إلى معالجة" : locale === "en" ? "Need attention" : "À traiter"}</p>
            </article>
            <article className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <div className="flex items-center justify-between"><p className="text-sm font-medium text-[var(--upk-muted-fg)]">{locale === "ar" ? "أماكن منشورة" : locale === "en" ? "Published places" : "Lieux publiés"}</p><span className="grid size-10 place-items-center rounded-xl bg-[#ffe5eb] text-xl text-[var(--upk-primary-text)]">⌖</span></div>
              <p className="mt-4 text-3xl font-bold tabular-nums">{isSuperAdmin ? overview.data?.statistics.places ?? "—" : "—"}</p>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "أماكن معتمدة ونشطة" : locale === "en" ? "Approved and active" : "Validés et actifs"}</p>
            </article>
            <article className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <div className="flex items-center justify-between"><p className="text-sm font-medium text-[var(--upk-muted-fg)]">{locale === "ar" ? "الحسابات المهنية والإشرافية" : locale === "en" ? "Professional & moderator accounts" : "Comptes pros et modérateurs"}</p><span className="grid size-10 place-items-center rounded-xl bg-[#ffe5eb] text-xl text-[var(--upk-primary-text)]">♙</span></div>
              <p className="mt-4 text-3xl font-bold tabular-nums">{isSuperAdmin && overview.data ? overview.data.statistics.professionals + overview.data.statistics.moderators : "—"}</p>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "الحسابات المعتمدة" : locale === "en" ? "Approved accounts" : "Comptes approuvés"}</p>
            </article>
          </section>
          {isSuperAdmin && <section className="mb-6 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2"><span className="text-xl text-[var(--upk-primary-text)]">↗</span><h2 className="text-lg font-semibold">{locale === "ar" ? "وصول سريع" : locale === "en" ? "Quick access" : "Accès rapides"}</h2></div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { href: "#moderation", label: locale === "ar" ? "مراجعة الأماكن" : locale === "en" ? "Moderate places" : "Modérer les lieux" },
                { href: "#signalements", label: locale === "ar" ? "معالجة البلاغات" : locale === "en" ? "Handle reports" : "Traiter les signalements" },
                { href: "#contenu", label: locale === "ar" ? "محتوى الصفحة الرئيسية" : locale === "en" ? "Homepage content" : "Contenu de l’accueil" },
                { href: "/"+locale+"/admin/delegues", label: locale === "ar" ? "المسؤولون المفوضون" : locale === "en" ? "Delegated administrators" : "Administrateurs délégués" },
              ].map((item) => <a key={item.href} href={item.href} className="flex min-h-14 items-center justify-between gap-3 rounded-xl bg-[#fff1f4] px-4 py-3 text-sm font-semibold text-[var(--upk-primary-text)] transition hover:bg-[#ffe5eb]"><span>{item.label}</span><span aria-hidden="true">→</span></a>)}
            </div>
          </section>}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 shadow-sm">
            <div><p className="font-semibold">{t(locale, "admin.activity")}</p><p className="text-xs text-[var(--upk-muted-fg)]">{t(locale, "admin.refreshHint")}</p></div>
            <button type="button" onClick={() => { if (canModerate) void pending.refetch(); if (canReviewReports) void reports.refetch(); if (isSuperAdmin) void overview.refetch(); }} className="rounded-xl bg-[var(--upk-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:brightness-95">↻ {t(locale, "admin.refresh")}</button>
          </div>
          {canManageContent && <div id="contenu"><SiteContentAdmin locale={locale} /><AdsAdmin locale={locale} /></div>}

          {isSuperAdmin && <div className="mt-6 grid gap-4 xl:grid-cols-2">
            <section id="permissions" className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "ar" ? "الأدوار والصلاحيات" : locale === "en" ? "Roles & permissions" : "Rôles et permissions"}</h2>
              <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{locale === "ar" ? "إدارة صلاحيات المشرفين المفوضين ومراجعة طلبات المشرفين." : locale === "en" ? "Manage delegated moderator permissions and review moderator applications." : "Gérer les droits des modérateurs délégués et examiner leurs demandes."}</p>
              <Link to="/$locale/admin/delegues" params={{ locale }} className="mt-4 inline-flex rounded-xl bg-[var(--upk-primary)] px-4 py-2.5 text-sm font-semibold text-white">{locale === "ar" ? "إدارة الصلاحيات" : locale === "en" ? "Manage permissions" : "Gérer les permissions"}</Link>
            </section>
            <section id="statistiques" className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "ar" ? "الإحصائيات" : locale === "en" ? "Statistics" : "Statistiques"}</h2>
              {overview.isLoading ? <p className="mt-3 text-sm text-[var(--upk-muted-fg)]">…</p> : overview.isError ? <p role="alert" className="mt-3 text-sm text-red-600">{locale === "ar" ? "تعذر تحميل الإحصائيات." : locale === "en" ? "Could not load statistics." : "Impossible de charger les statistiques."}</p> : <div className="mt-4 grid grid-cols-3 gap-3">
                <div><p className="text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "أماكن منشورة" : locale === "en" ? "Published places" : "Fiches publiées"}</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview.data?.statistics.places ?? "—"}</p></div>
                <div><p className="text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "محترفون" : locale === "en" ? "Professionals" : "Professionnels"}</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview.data?.statistics.professionals ?? "—"}</p></div>
                <div><p className="text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "مشرفون" : locale === "en" ? "Moderators" : "Modérateurs"}</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview.data?.statistics.moderators ?? "—"}</p></div>
              </div>}
            </section>
            <section className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{locale === "ar" ? "تطور التسجيلات" : locale === "en" ? "Registration trends" : "Évolution des inscriptions"}</h2><label className="flex items-center gap-2 text-sm text-[var(--upk-muted-fg)]"><span>{locale === "ar" ? "الفترة" : locale === "en" ? "Period" : "Période"}</span><select value={trendMonths} onChange={(event) => setTrendMonths(Number(event.target.value) as 3 | 6 | 12)} className="min-h-9 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 text-sm text-[var(--upk-fg)]"><option value={3}>{locale === "ar" ? "3 أشهر" : locale === "en" ? "3 months" : "3 mois"}</option><option value={6}>{locale === "ar" ? "6 أشهر" : locale === "en" ? "6 months" : "6 mois"}</option><option value={12}>{locale === "ar" ? "12 شهراً" : locale === "en" ? "12 months" : "12 mois"}</option></select></label></div>
              <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{locale === "ar" ? "عدد السجلات حسب تاريخ الإنشاء" : locale === "en" ? "Records grouped by creation date" : "Nombre de fiches et de demandes créées chaque mois"}</p>
              {overview.isLoading ? <p className="mt-4 text-sm">…</p> : overview.isError ? <p className="mt-4 text-sm text-red-600">{locale === "ar" ? "تعذر تحميل البيانات." : locale === "en" ? "Unable to load data." : "Données indisponibles."}</p> : <div className="mt-4 space-y-4">{(overview.data?.trends ?? []).map((month) => {
                const maximum = Math.max(1, ...(overview.data?.trends ?? []).flatMap((item) => [item.places, item.professionals, item.moderators]));
                return <div key={month.month} className="grid grid-cols-[4.5rem_1fr] items-center gap-3 text-xs"><span className="font-medium text-[var(--upk-muted-fg)]">{new Date(`${month.month}-01T00:00:00`).toLocaleDateString(locale, { month: "short", year: "2-digit" })}</span><div className="space-y-1"><div className="flex items-center gap-2"><span className="w-20 shrink-0 text-[var(--upk-muted-fg)]">{locale === "ar" ? "الأماكن" : locale === "en" ? "Places" : "Lieux"} · {month.places}</span><div className="h-2 flex-1 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-rose-600" style={{ width: `${month.places / maximum * 100}%` }} /></div></div><div className="flex items-center gap-2"><span className="w-20 shrink-0 text-[var(--upk-muted-fg)]">{locale === "ar" ? "محترفون" : locale === "en" ? "Pros" : "Pros"} · {month.professionals}</span><div className="h-2 flex-1 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-sky-600" style={{ width: `${month.professionals / maximum * 100}%` }} /></div></div><div className="flex items-center gap-2"><span className="w-20 shrink-0 text-[var(--upk-muted-fg)]">{locale === "ar" ? "مشرفون" : locale === "en" ? "Moderators" : "Modérateurs"} · {month.moderators}</span><div className="h-2 flex-1 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-emerald-600" style={{ width: `${month.moderators / maximum * 100}%` }} /></div></div></div></div>;
              })}</div>}
            </section>
            <section id="alertes" className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "ar" ? "التنبيهات" : locale === "en" ? "Alerts" : "Alertes"}</h2>
              <div className="mt-3 flex flex-wrap gap-3 text-sm">
                <a href="#moderation" className="rounded-lg bg-[#fff1f4] px-3 py-2 text-slate-700 hover:underline">{locale === "ar" ? "أماكن تنتظر المراجعة" : locale === "en" ? "Places awaiting review" : "Fiches à valider"}: <strong>{overview.data?.alerts.pendingPlaces ?? "—"}</strong></a>
                <a href="#signalements" className="rounded-lg bg-amber-50 px-3 py-2 text-slate-700 hover:underline">{locale === "ar" ? "بلاغات مفتوحة" : locale === "en" ? "Open reports" : "Signalements ouverts"}: <strong>{overview.data?.alerts.pendingReports ?? "—"}</strong></a>
                <a href={"/"+locale+"/admin/delegues"} className="rounded-lg bg-sky-50 px-3 py-2 text-slate-700 hover:underline">{locale === "ar" ? "طلبات حسابات" : locale === "en" ? "Account applications" : "Demandes de compte"}: <strong>{overview.data?.alerts.pendingApplications ?? "—"}</strong></a>
              </div>
            </section>
            <section id="journal" className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{locale === "ar" ? "النشاط الأخير" : locale === "en" ? "Recent activity" : "Activité récente"}</h2>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row"><input value={activitySearch} onChange={(event) => setActivitySearch(event.target.value)} placeholder={locale === "ar" ? "ابحث في سجل النشاط" : locale === "en" ? "Search activity log" : "Rechercher dans le journal"} aria-label={locale === "ar" ? "بحث في سجل النشاط" : locale === "en" ? "Search activity log" : "Rechercher dans le journal"} className="min-h-10 min-w-0 flex-1 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 text-sm"/><button type="button" onClick={exportActivityCsv} disabled={filteredActivity.length === 0} className="rounded-lg border border-[var(--upk-border)] px-3 py-2 text-sm font-semibold disabled:opacity-50">{locale === "ar" ? "تصدير CSV" : locale === "en" ? "Export CSV" : "Exporter CSV"}</button></div>
              {overview.isLoading ? <p className="mt-3 text-sm text-[var(--upk-muted-fg)]">…</p> : overview.isError ? <p role="alert" className="mt-3 text-sm text-red-600">{locale === "ar" ? "تعذر تحميل سجل النشاط." : locale === "en" ? "Could not load activity log." : "Impossible de charger le journal."}</p> : <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate-200 text-[var(--upk-muted-fg)]"><th className="py-2 pr-3">{locale === "ar" ? "الوقت" : locale === "en" ? "When" : "Date"}</th><th className="py-2 pr-3">{locale === "ar" ? "الفاعل" : locale === "en" ? "Actor" : "Acteur"}</th><th className="py-2 pr-3">{locale === "ar" ? "الإجراء" : locale === "en" ? "Action" : "Action"}</th><th className="py-2">{locale === "ar" ? "النتيجة" : locale === "en" ? "Result" : "Résultat"}</th></tr></thead><tbody>{filteredActivity.map((entry) => <tr key={entry.id} className="border-b border-[var(--upk-border)]"><td className="py-2 pr-3 whitespace-nowrap">{new Date(entry.created_at).toLocaleString(locale)}</td><td className="py-2 pr-3">{entry.actor_name ?? entry.actor_role ?? "—"}</td><td className="py-2 pr-3">{entry.action}</td><td className="py-2">{entry.resultat ?? "—"}</td></tr>)}</tbody></table>{filteredActivity.length === 0 && <p className="py-3 text-sm text-[var(--upk-muted-fg)]">{locale === "ar" ? "لا توجد أنشطة مسجلة بعد." : locale === "en" ? "No activity recorded yet." : "Aucune activité enregistrée pour le moment."}</p>}</div>}
            </section>
          </div>}
      {actionError && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {actionError}
        </p>
      )}

      {canModerate && <section id="moderation" className="mt-8 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
        <h2 className="text-xl font-semibold">
          {t(locale, "admin.pending")} ({pending.data?.length ?? 0})
        </h2>
        {pending.data?.length === 0 ? (
          <p className="mt-3 text-[var(--upk-muted-fg)]">{t(locale, "admin.empty")}</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {pending.data?.map((place) => (
              <PendingCard
                key={place.id}
                place={place}
                locale={locale}
                forceGps={Boolean(forceGps[place.id])}
                onForceGps={(value) =>
                  setForceGps((current) => ({ ...current, [place.id]: value }))
                }
                motif={motifs[place.id] ?? ""}
                onMotif={(value) =>
                  setMotifs((current) => ({ ...current, [place.id]: value }))
                }
                onApprove={() =>
                  approve.mutate({ id: place.id, forceGps: Boolean(forceGps[place.id]) })
                }
                onReject={() => reject.mutate({ id: place.id, motif: motifs[place.id] ?? "" })}
                busy={approve.isPending || reject.isPending}
              />
            ))}
          </ul>
        )}
      </section>}

      {canReviewReports && <section id="signalements" className="mt-6 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-5 shadow-sm">
        <h2 className="text-xl font-semibold">
          {t(locale, "admin.reports")} ({reports.data?.length ?? 0})
        </h2>
        {reports.data?.length === 0 ? (
          <p className="mt-3 text-[var(--upk-muted-fg)]">{t(locale, "admin.empty")}</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {reports.data?.map((report) => (
              <ReportCard
                key={report.id}
                report={report}
                locale={locale}
                motif={reportMotifs[report.id] ?? ""}
                onMotif={(value) =>
                  setReportMotifs((current) => ({ ...current, [report.id]: value }))
                }
                onResolve={(statut) =>
                  resolveReport.mutate({
                    id: report.id,
                    statut,
                    motif: reportMotifs[report.id] || undefined,
                  })
                }
                busy={resolveReport.isPending}
              />
            ))}
          </ul>
        )}
      </section>}
        </div>
      </div>
    </main>
  );
}

function PendingCard({
  place,
  locale,
  forceGps,
  onForceGps,
  motif,
  onMotif,
  onApprove,
  onReject,
  busy,
}: {
  place: ModerationPlace;
  locale: "fr" | "en" | "ar";
  forceGps: boolean;
  onForceGps: (value: boolean) => void;
  motif: string;
  onMotif: (value: string) => void;
  onApprove: () => void;
  onReject: () => void;
  busy: boolean;
}) {
  const gpsWarning = place.gpsPrecisionM !== null && place.gpsPrecisionM > 20;
  return (
    <li className="rounded-xl border border-[var(--upk-border)] p-4">
      <h3 className="text-lg font-semibold">{place.nom}</h3>
      <p className="text-sm text-[var(--upk-muted-fg)]">
        {place.categorieNom}
        {place.quartier ? ` · ${place.quartier}` : ""}
        {place.ville ? ` · ${place.ville}` : ""}
      </p>
      {place.description && <p className="mt-2">{place.description}</p>}
      <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-medium">{t(locale, "contribute.latitude")}</dt>
          <dd>{place.latitude}</dd>
        </div>
        <div>
          <dt className="font-medium">{t(locale, "contribute.longitude")}</dt>
          <dd>{place.longitude}</dd>
        </div>
        {place.telephone && (
          <div>
            <dt className="font-medium">{t(locale, "contribute.phone")}</dt>
            <dd>{place.telephone}</dd>
          </div>
        )}
        {place.contactEmail && (
          <div>
            <dt className="font-medium">{t(locale, "admin.contact")}</dt>
            <dd className="break-all">{place.contactEmail}</dd>
          </div>
        )}
        <div>
          <dt className="font-medium">{t(locale, "admin.created")}</dt>
          <dd>{formatDate(locale, new Date(place.createdAt))}</dd>
        </div>
        {place.admin && (
          <div>
            <dt className="font-medium">{t(locale, "admin.adminArea")}</dt>
            <dd>
              {[
                place.admin.country.name,
                place.admin.adm1?.name,
                place.admin.adm2?.name,
                place.admin.adm3?.name,
              ]
                .filter(Boolean)
                .join(" · ")}
            </dd>
          </div>
        )}
      </dl>
      {place.gpsPrecisionM !== null && (
        <p className={gpsWarning ? "mt-2 text-sm text-red-700" : "mt-2 text-sm"}>
          {gpsWarning
            ? t(locale, "admin.gpsWarning").replace("{value}", String(place.gpsPrecisionM))
            : t(locale, "contribute.locationAccuracy").replace(
                "{value}",
                String(place.gpsPrecisionM),
              )}
        </p>
      )}
      {place.photos.length > 0 && (
        <div className="mt-3">
          <p className="text-sm font-medium">{t(locale, "admin.photos")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {place.photos.map((photo) => (
              <img
                key={photo.key}
                src={photo.url}
                alt={photo.alt ?? place.nom}
                loading="lazy"
                className="h-24 w-24 rounded-lg object-cover"
              />
            ))}
          </div>
        </div>
      )}
      {gpsWarning && (
        <label className="mt-3 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={forceGps}
            onChange={(event) => onForceGps(event.target.checked)}
            className="mt-1"
          />
          <span>{t(locale, "admin.forceGps")}</span>
        </label>
      )}
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <button
          type="button"
          onClick={onApprove}
          disabled={busy || (gpsWarning && !forceGps)}
          className="rounded-lg bg-[var(--upk-primary)] px-4 py-2 text-sm font-medium text-[var(--upk-primary-fg)] disabled:opacity-60"
        >
          {t(locale, "admin.approve")}
        </button>
        <label className="min-w-[200px] flex-1">
          <span className="text-xs font-medium">{t(locale, "admin.reason")}</span>
          <input
            value={motif}
            onChange={(event) => onMotif(event.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 py-2 text-sm"
          />
        </label>
        <button
          type="button"
          onClick={onReject}
          disabled={busy || motif.trim().length < 5}
          className="rounded-lg border border-[var(--upk-border)] px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {t(locale, "admin.rejectConfirm")}
        </button>
      </div>
    </li>
  );
}

function ReportCard({
  report,
  locale,
  motif,
  onMotif,
  onResolve,
  busy,
}: {
  report: ReportRow;
  locale: "fr" | "en" | "ar";
  motif: string;
  onMotif: (value: string) => void;
  onResolve: (statut: "traite" | "refuse") => void;
  busy: boolean;
}) {
  const typeKey = REPORT_TYPE_KEYS[report.typeProbleme];
  return (
    <li className="rounded-xl border border-[var(--upk-border)] p-4">
      <h3 className="font-semibold">{report.placeNom}</h3>
      <p className="text-sm text-[var(--upk-muted-fg)]">
        {typeKey ? t(locale, typeKey) : report.typeProbleme}
        {" · "}
        {formatDate(locale, new Date(report.createdAt))}
      </p>
      {report.description && <p className="mt-2">{report.description}</p>}
      {report.email && <p className="mt-2 text-sm break-all">{report.email}</p>}
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="min-w-[200px] flex-1">
          <span className="text-xs font-medium">{t(locale, "admin.reason")}</span>
          <input
            value={motif}
            onChange={(event) => onMotif(event.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 py-2 text-sm"
          />
        </label>
        <button
          type="button"
          onClick={() => onResolve("traite")}
          disabled={busy}
          className="rounded-lg bg-[var(--upk-primary)] px-4 py-2 text-sm font-medium text-[var(--upk-primary-fg)] disabled:opacity-60"
        >
          {t(locale, "admin.resolve")}
        </button>
        <button
          type="button"
          onClick={() => onResolve("refuse")}
          disabled={busy || motif.trim().length < 5}
          className="rounded-lg border border-[var(--upk-border)] px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {t(locale, "admin.reject")}
        </button>
      </div>
    </li>
  );
}
