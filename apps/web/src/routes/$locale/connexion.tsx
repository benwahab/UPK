import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { localeSchema, PROFESSIONAL_ACTIVITY_SECTORS } from "@upk/domain";
import { t } from "@upk/i18n";
import { useEffect, useState, type FormEvent } from "react";
import { useDocumentTitle } from "../../lib/use-document-title";
import { isNetworkFailure } from "../../lib/resilient-fetch";
import { PasswordInput } from "../../components/password-input";

type AccountType = "moderation" | "professional";
type GpsPosition = { latitude: number; longitude: number; accuracy: number };
type RegistrationGeo = { regions: Array<{id:string;country_code:string;nom:string}>; departments: Array<{id:string;country_code:string;region_id:string;nom:string}>; communes: Array<{id:string;country_code:string;departement_id:string;nom:string}> };

export const Route = createFileRoute("/$locale/connexion")({
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    return {
      meta: [
        { title: `${t(locale, "login.title")} — ${t(locale, "app.name")}` },
        { name: "robots", content: "noindex,nofollow" },
      ],
    };
  },
  component: LoginPage,
});

const inputClass = "upk-auth-input";
const labelClass = "upk-auth-label";

function LoginPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle(`${t(locale, "login.title")} — ${t(locale, "app.name")}`);
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [accountType, setAccountType] = useState<AccountType>("professional");
  const [email, setEmail] = useState("");
  const [invitationToken, setInvitationToken] = useState("");
  const [invitationStore, setInvitationStore] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [activitySectors, setActivitySectors] = useState<string[]>([]);
  const [city, setCity] = useState("");
  const [commune, setCommune] = useState("");
  const countryCode = "NE";
  const [regionId, setRegionId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [communeId, setCommuneId] = useState("");
  const [registrationGeo, setRegistrationGeo] = useState<RegistrationGeo | null>(null);
  const [neighborhood, setNeighborhood] = useState("");
  const [interventionSector, setInterventionSector] = useState("");
  const [gps, setGps] = useState<GpsPosition | null>(null);
  const [showGpsNotice, setShowGpsNotice] = useState(false);
  const [existingAccountSession, setExistingAccountSession] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [codeStep, setCodeStep] = useState(false);
  const [otp, setOtp] = useState("");
  const [resetCodeStep, setResetCodeStep] = useState(false);
  const [resetOtp, setResetOtp] = useState("");
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [confirmResetPassword, setConfirmResetPassword] = useState("");

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("invitation")?.trim() ?? "";
    if (!token) return;
    let cancelled = false;
    setInvitationToken(token);
    setMode("signup");
    setAccountType("moderation");
    void fetch(`/api/professional-store-invitations?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json().catch(() => null) as { valid?: boolean; email?: string; storeName?: string; message?: string } | null;
        if (cancelled) return;
        if (!response.ok || !payload?.valid || !payload.email) {
          setError(payload?.message ?? "Cette invitation est invalide ou expirée.");
          return;
        }
        setEmail(payload.email);
        setInvitationStore(payload.storeName ?? "votre boutique");
      })
      .catch(() => { if (!cancelled) setError("Impossible de vérifier cette invitation."); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;

    void fetch(`/api/registration-geo?locale=${locale}`, { cache: "force-cache" })
      .then((response) => response.ok ? response.json() as Promise<RegistrationGeo> : null)
      .then((value) => {
        if (!cancelled) setRegistrationGeo(value);
      })
      .catch(() => {
        if (!cancelled) setRegistrationGeo(null);
      });

    return () => {
      cancelled = true;
    };
  }, [locale]);

  const availableRegions = registrationGeo?.regions.filter((item) => item.country_code === countryCode) ?? [];
  const availableDepartments = registrationGeo?.departments.filter((item) => item.region_id === regionId) ?? [];
  const availableCommunes = registrationGeo?.communes.filter((item) => item.departement_id === departmentId) ?? [];

  function captureGps() {
    setError(null);
    setShowGpsNotice(true);
  }

  function confirmGpsCapture() {
    setShowGpsNotice(false);
    setGps(null);
    if (!navigator.geolocation) {
      setError(t(locale, "login.gpsUnsupported"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGps({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
        setLocating(false);
      },
      () => {
        setError(t(locale, "login.gpsError"));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 },
    );
  }

  async function acceptCollaboratorInvitation() {
    const response = await fetch("/api/professional-store-invitations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ action: "accept", token: invitationToken }),
    });
    const payload = await response.json().catch(() => null) as { accepted?: boolean; message?: string } | null;
    if (!response.ok || !payload?.accepted) {
      setError(payload?.message ?? "Impossible d'accepter cette invitation.");
      return false;
    }
    void navigate({ to: "/$locale/espace-pro", params: { locale }, replace: true });
    return true;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      if (mode === "signin") {
        const response = await fetch("/api/auth/sign-in/email", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password }),
          credentials: "include",
        });
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { message?: string; code?: string } | null;
          if (payload?.code === "EMAIL_NOT_VERIFIED") {
            await sendCode(t(locale, "login.codeSent"));
            return;
          }
          setError(payload?.message ?? t(locale, "login.error"));
          return;
        }
        window.dispatchEvent(new CustomEvent("upk-analytics-conversion", { detail: { eventKey: "login_success" } }));
        if (invitationToken) { await acceptCollaboratorInvitation(); return; }
        const statusResponse = await fetch("/api/account-applications", { credentials: "include" });
        const status = (await statusResponse.json().catch(() => null)) as { status?: string; accountType?: string | null; suspensionMessage?: string | null; isAdmin?: boolean; isDelegatedAdmin?: boolean; hasSupervisionAccess?: boolean } | null;
        if (status?.isAdmin) {
          void navigate({ to: "/$locale/admin/moderation", params: { locale }, replace: true });
        } else if (status?.isDelegatedAdmin) {
          void navigate({ to: "/$locale/admin/delegue", params: { locale }, replace: true });
        } else if (status?.status === "approved" && status.accountType === "moderation") {
          void navigate({ to: "/$locale/espace-moderateur", params: { locale }, replace: true });
        } else if (status?.status === "approved" && status.accountType === "professional") {
          void navigate({ to: "/$locale/espace-pro", params: { locale }, replace: true });
        } else if (status?.status === "approved") {
          void navigate({ to: "/$locale", params: { locale }, replace: true });
        } else if (status?.status === "pending") {
          setNotice(t(locale, "login.pending"));
        } else if (status?.status === "rejected") {
          setNotice(t(locale, "login.rejected"));
        } else if (status?.status === "suspended") {
          const base = locale === "ar"
            ? "تم تعليق حسابك المهني. يرجى التواصل مع إدارة UPK."
            : locale === "en"
              ? "Your professional account is suspended. Please contact UPK support."
              : "Votre compte professionnel est suspendu. Veuillez contacter l’administration UPK.";
          const reason = status.suspensionMessage
            ? (locale === "ar" ? "السبب: " : locale === "en" ? "Reason: " : "Motif : ") + status.suspensionMessage
            : "";
          setNotice(reason ? `${base} ${reason}` : base);
        } else {
          const storesResponse = await fetch("/api/professional-stores", { credentials: "include", cache: "no-store" });
          const storesPayload = await storesResponse.json().catch(() => null) as { stores?: Array<{ id: string }> } | null;
          if (storesResponse.ok && (storesPayload?.stores?.length ?? 0) > 0) {
            void navigate({ to: "/$locale/espace-pro", params: { locale }, replace: true });
          } else {
            setExistingAccountSession(true);
            setMode("signup");
            setNotice(t(locale, "login.noApplication"));
          }
        }
        return;
      }

      if (!invitationToken && accountType === "professional" && activitySectors.length === 0) {
        setError(locale === "en" ? "Select at least one professional activity." : locale === "ar" ? "يرجى اختيار نشاط مهني واحد على الأقل." : "Sélectionnez au moins une activité professionnelle.");
        return;
      }
      if (!invitationToken && accountType === "professional" && !gps) {
        setError(t(locale, "login.gpsRequired"));
        return;
      }
      if (password.length < 8) {
        setError(t(locale, "login.passwordHint"));
        return;
      }
      if (!existingAccountSession && password !== confirmPassword) {
        setError(t(locale, "login.passwordMismatch"));
        return;
      }

      if (!existingAccountSession) {
        const fullName = accountType === "moderation"
          ? `${firstName.trim()} ${lastName.trim()}`.trim()
          : organizationName.trim();
        const signUpResponse = await fetch("/api/auth/sign-up/email", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password, name: fullName }),
          credentials: "include",
        });
        if (!signUpResponse.ok) {
          const payload = (await signUpResponse.json().catch(() => null)) as { message?: string } | null;
          setError(payload?.message ?? t(locale, "login.error"));
          return;
        }
        // Le compte reste inactif tant que le code reçu par e-mail n'est pas saisi.
        setOtp("");
        setCodeStep(true);
        setNotice(t(locale, "login.codeSent"));
        return;
      }

      await submitApplication();
    } catch (error) {
      // Coupure ou réseau trop lent : ne pas faire croire que les identifiants sont faux.
      setError(t(locale, isNetworkFailure(error) ? "common.errorNetwork" : "login.error"));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitApplication() {
      const applicationResponse = await fetch("/api/account-applications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          accountType,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          organizationName: organizationName.trim(),
          establishmentType: accountType === "professional" ? (PROFESSIONAL_ACTIVITY_SECTORS.find((sector) => sector.id === activitySectors[0])?.label ?? "") : "",
          activitySectors: accountType === "professional" ? activitySectors : [],
          city: city.trim(),
          commune: commune.trim(),
          neighborhood: neighborhood.trim(),
          interventionSector: interventionSector.trim(),
          countryCode,
          adminRegionId: accountType === "moderation" ? regionId : null,
          adminDepartmentId: accountType === "moderation" ? departmentId : null,
          adminCommuneId: accountType === "moderation" && communeId ? communeId : null,
          latitude: accountType === "professional" ? gps?.latitude ?? null : null,
          longitude: accountType === "professional" ? gps?.longitude ?? null : null,
          gpsAccuracy: accountType === "professional" ? gps?.accuracy ?? null : null,
        }),
      });
      if (!applicationResponse.ok) {
        const payload = (await applicationResponse.json().catch(() => null)) as { message?: string } | null;
        setError(payload?.message ?? t(locale, "login.applicationError"));
        return;
      }
      window.dispatchEvent(new CustomEvent("upk-analytics-conversion", { detail: { eventKey: "account_application_submitted" } }));
      setNotice(t(locale, "login.submitted"));
      setMode("signin");
      setExistingAccountSession(false);
      setPassword("");
      setConfirmPassword("");
  }

  async function sendCode(successNotice: string) {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/email-otp/send-verification-otp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, type: "email-verification" }),
        credentials: "include",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        setError(payload?.message ?? t(locale, "login.error"));
        return;
      }
      setOtp("");
      setCodeStep(true);
      setNotice(successNotice);
    } catch (error) {
      // Coupure ou réseau trop lent : ne pas faire croire que les identifiants sont faux.
      setError(t(locale, isNetworkFailure(error) ? "common.errorNetwork" : "login.error"));
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/email-otp/verify-email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, otp: otp.trim() }),
        credentials: "include",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        setError(payload?.message ?? t(locale, "login.codeInvalid"));
        return;
      }
      setCodeStep(false);
      setOtp("");
      if (mode === "signup") {
        if (invitationToken) { await acceptCollaboratorInvitation(); return; }
        await submitApplication();
      } else {
        setNotice(t(locale, "login.codeVerified"));
        setMode("signin");
      }
    } catch (error) {
      // Coupure ou réseau trop lent : ne pas faire croire que les identifiants sont faux.
      setError(t(locale, isNetworkFailure(error) ? "common.errorNetwork" : "login.error"));
    } finally {
      setSubmitting(false);
    }
  }

  async function requestPasswordResetCode() {
    setError(null); setNotice(null); setSubmitting(true);
    try {
      const response = await fetch("/api/auth/email-otp/request-password-reset", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim() }), credentials: "include",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        setError(payload?.message ?? t(locale, "login.error")); return;
      }
      setResetCodeStep(true); setResetOtp("");
      setNotice(locale === "en" ? "If this address has an UPK account, a reset code has been sent." : locale === "ar" ? "إذا كان لهذا البريد حساب UPK، فقد أُرسل رمز إعادة التعيين." : "Si cette adresse possède un compte UPK, un code de réinitialisation a été envoyé.");
    } catch (error) { setError(t(locale, isNetworkFailure(error) ? "common.errorNetwork" : "login.error")); }
    finally { setSubmitting(false); }
  }

  function submitResetRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void requestPasswordResetCode();
  }

  async function submitPasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null); setNotice(null);
    if (resetPasswordValue.length < 8) { setError(t(locale, "login.passwordHint")); return; }
    if (resetPasswordValue !== confirmResetPassword) {
      setError(locale === "en" ? "Passwords do not match." : locale === "ar" ? "كلمتا المرور غير متطابقتين." : "Les mots de passe ne correspondent pas."); return;
    }
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/email-otp/reset-password", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), otp: resetOtp.trim(), password: resetPasswordValue }),
        credentials: "include",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        setError(payload?.message ?? (locale === "en" ? "The code is invalid or expired." : locale === "ar" ? "الرمز غير صحيح أو منتهي الصلاحية." : "Le code est incorrect ou expiré.")); return;
      }
      setResetCodeStep(false); setResetOtp(""); setResetPasswordValue(""); setConfirmResetPassword("");
      setPassword(""); setMode("signin");
      setNotice(locale === "en" ? "Password updated. You can now sign in." : locale === "ar" ? "تم تحديث كلمة المرور. يمكنك تسجيل الدخول الآن." : "Mot de passe mis à jour. Tu peux maintenant te connecter.");
    } catch (error) { setError(t(locale, isNetworkFailure(error) ? "common.errorNetwork" : "login.error")); }
    finally { setSubmitting(false); }
  }

  async function resendCode() {
    await sendCode(t(locale, "login.codeResent"));
  }

  const isSignup = mode === "signup";
  const isReset = mode === "reset";
  return (
    <main className="upk-auth-shell" dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="upk-auth-layout">
        <aside className="upk-auth-brand">
          <p className="upk-auth-eyebrow">UPK · GUIDE LOCAL · CONFIANCE</p>
          <h2>{t(locale, "login.brandTitle")} <span>{t(locale, "login.brandAccent")}</span></h2>
          <p className="upk-auth-brand-copy">{t(locale, "login.brandText")}</p>
          <div className="upk-auth-orbit" aria-hidden="true">
            <div className="upk-auth-orbit-core"><span>UPK</span></div>
          </div>
        </aside>

        <section className="upk-auth-card">
          <div className="upk-auth-card-top">
            <Link to="/$locale" params={{ locale }} className="upk-auth-logo" aria-label="UPK accueil"><img src="/upk-logo.png" alt="UPK" width={216} height={92} className="h-auto w-28" /></Link>
            <Link
              to="/$locale"
              params={{ locale }}
              className="inline-flex min-h-10 items-center justify-center rounded-full border border-[var(--upk-border)] px-4 text-sm font-semibold text-[var(--upk-muted-fg)] transition-colors hover:bg-[var(--upk-muted)] hover:text-[var(--upk-fg)]"
            >
              {locale === "en" ? "Back to search" : locale === "ar" ? "العودة إلى البحث" : "Retour à la recherche"}
            </Link>
          </div>

          <div className="upk-auth-heading">
            <p className="upk-auth-kicker">{isSignup ? t(locale, "login.createEyebrow") : t(locale, "login.welcome")}</p>
            <h1>{isSignup ? (invitationToken ? "Créer votre compte collaborateur" : t(locale, "login.createTitle")) : isReset ? (locale === "en" ? "Reset your password" : locale === "ar" ? "إعادة تعيين كلمة المرور" : "Réinitialiser ton mot de passe") : t(locale, "login.title")}</h1>
            <p>{isSignup ? (invitationToken ? `Invitation pour ${invitationStore}. Renseignez vos informations pour rejoindre cette boutique.` : t(locale, "login.createSubtitle")) : isReset ? (locale === "en" ? "We will send a one-time code to your email address." : locale === "ar" ? "سنرسل رمزاً لمرة واحدة إلى بريدك الإلكتروني." : "Nous t’enverrons un code à usage unique par e-mail.") : t(locale, "login.subtitle")}</p>
          </div>

          {notice && <p className="upk-auth-notice" role="status">{notice}</p>}
          {error && <p className="upk-auth-error" role="alert">{error}</p>}

          {codeStep ? (
            <form className="upk-auth-form" onSubmit={verifyCode}>
              <label className={labelClass}>{t(locale, "login.codeLabel")}
                <input className={inputClass} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} required />
              </label>
              <button className="upk-auth-submit" type="submit" disabled={submitting || otp.length !== 6}>{submitting ? t(locale, "login.loading") : t(locale, "login.codeVerify")}</button>
              <div className="upk-auth-switch">
                <button type="button" onClick={resendCode} disabled={submitting}>{t(locale, "login.codeResend")}</button>
                <button type="button" onClick={() => { setCodeStep(false); setNotice(null); setError(null); }}>{t(locale, "login.codeBack")}</button>
              </div>
            </form>
          ) : resetCodeStep ? (
            <form className="upk-auth-form" onSubmit={submitPasswordReset}>
              <label className={labelClass}>{t(locale, "login.email")}<input className={inputClass} type="email" value={email} readOnly /></label>
              <label className={labelClass}>{locale === "en" ? "Email code" : locale === "ar" ? "رمز البريد الإلكتروني" : "Code reçu par e-mail"}
                <input className={inputClass} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={resetOtp} onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, ""))} required />
              </label>
              <label className={labelClass}>{locale === "en" ? "New password" : locale === "ar" ? "كلمة المرور الجديدة" : "Nouveau mot de passe"}
                <PasswordInput locale={locale} className={inputClass} value={resetPasswordValue} onChange={(e) => setResetPasswordValue(e.target.value)} required minLength={8} autoComplete="new-password" />
              </label>
              <label className={labelClass}>{locale === "en" ? "Confirm new password" : locale === "ar" ? "تأكيد كلمة المرور الجديدة" : "Confirmer le nouveau mot de passe"}
                <PasswordInput locale={locale} className={inputClass} value={confirmResetPassword} onChange={(e) => setConfirmResetPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
              </label>
              <button className="upk-auth-submit" type="submit" disabled={submitting || resetOtp.length !== 6}>{submitting ? t(locale, "login.loading") : locale === "en" ? "Update password" : locale === "ar" ? "تحديث كلمة المرور" : "Mettre à jour le mot de passe"}</button>
              <div className="upk-auth-switch">
                <button type="button" onClick={requestPasswordResetCode} disabled={submitting}>{locale === "en" ? "Resend code" : locale === "ar" ? "إعادة إرسال الرمز" : "Renvoyer le code"}</button>
                <button type="button" onClick={() => { setResetCodeStep(false); setResetOtp(""); setNotice(null); setError(null); }}>{locale === "en" ? "Change email" : locale === "ar" ? "تغيير البريد" : "Changer d’adresse"}</button>
              </div>
            </form>
          ) : (
          <form className="upk-auth-form" onSubmit={isReset ? submitResetRequest : submit}>
            {isSignup && (
              <>
                {!invitationToken && <div className="upk-auth-type-switch" role="group" aria-label={t(locale, "login.accountType")}>
                  <button type="button" className={accountType === "professional" ? "active" : ""} onClick={() => { setAccountType("professional"); setGps(null); }}>{t(locale, "login.professional")}</button>
                  <button type="button" className={accountType === "moderation" ? "active" : ""} onClick={() => { setAccountType("moderation"); setGps(null); }}>{t(locale, "login.moderation")}</button>
                </div>}

                {accountType === "moderation" ? (
                  <div className="upk-auth-grid">
                    <label className={labelClass}>{t(locale, "login.firstName")}
                      <input className={inputClass} value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" required maxLength={80} />
                    </label>
                    <label className={labelClass}>{t(locale, "login.lastName")}
                      <input className={inputClass} value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" required maxLength={80} />
                    </label>
                  </div>
                ) : (
                  <>
                    <label className={labelClass}>{t(locale, "login.organizationName")}
                      <input className={inputClass} value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} required maxLength={160} autoComplete="organization" />
                    </label>
                    <fieldset className="grid gap-3">
                      <legend className={labelClass}>{locale === "en" ? "Professional activities" : locale === "ar" ? "الأنشطة المهنية" : "Activités professionnelles"} *</legend>
                      <p className="text-sm text-[var(--upk-muted-fg)]">{locale === "en" ? "Select all activities that match your establishment." : locale === "ar" ? "اختر جميع الأنشطة التي تناسب منشأتك." : "Sélectionnez toutes les activités qui correspondent à votre établissement."}</p>
                      <div className="grid gap-2">
                        {PROFESSIONAL_ACTIVITY_SECTORS.map((sector) => (
                          <label key={sector.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--upk-border)] p-3">
                            <input type="checkbox" checked={activitySectors.includes(sector.id)} onChange={(event) => setActivitySectors((current) => event.target.checked ? [...current, sector.id] : current.filter((id) => id !== sector.id))} className="mt-1 h-4 w-4 shrink-0" />
                            <span className="grid gap-1"><strong className="text-sm">{sector.label}</strong><span className="text-xs text-[var(--upk-muted-fg)]">{sector.examples}</span></span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </>
                )}

                {!invitationToken && (
                  <>
                    <label className={labelClass}>{t(locale, "login.phone")}
                      <input className={inputClass} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required maxLength={30} autoComplete="tel" />
                    </label>
                    {accountType === "moderation" ? (
                      <div className="upk-auth-grid">
                        <label className={labelClass}>{locale === "en" ? "Country" : locale === "ar" ? "البلد" : "Pays"}
                          <input className={inputClass} value={locale === "en" ? "Niger" : locale === "ar" ? "النيجر" : "Niger"} readOnly />
                        </label>
                        <label className={labelClass}>{locale === "en" ? "Region / department (level 1)" : locale === "ar" ? "المنطقة / القسم (المستوى 1)" : "Région / département (niveau 1)"}
                          <select className={inputClass} value={regionId} onChange={(e) => { setRegionId(e.target.value); setDepartmentId(""); setCommuneId(""); }} required disabled={!registrationGeo}>
                            <option value="">{locale === "en" ? "Choose a region" : locale === "ar" ? "اختر المنطقة" : "Choisir une région"}</option>
                            {availableRegions.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}
                          </select>
                        </label>
                        <label className={labelClass}>{locale === "en" ? "Administrative level 2" : locale === "ar" ? "المستوى الإداري 2" : "Niveau administratif 2"}
                          <select className={inputClass} value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setCommuneId(""); }} required disabled={!regionId}>
                            <option value="">{locale === "en" ? "Choose a department" : locale === "ar" ? "اختر القسم" : "Choisir un département"}</option>
                            {availableDepartments.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}
                          </select>
                        </label>
                        <label className={labelClass}>{locale === "en" ? "Administrative level 3" : locale === "ar" ? "المستوى الإداري 3" : "Niveau administratif 3"}
                          <select className={inputClass} value={communeId} onChange={(e) => setCommuneId(e.target.value)} required={availableCommunes.length > 0} disabled={!departmentId || availableCommunes.length === 0}>
                            <option value="">{availableCommunes.length ? (locale === "en" ? "Choose a commune" : locale === "ar" ? "اختر البلدية" : "Choisir une commune") : (locale === "en" ? "Not available at this level" : locale === "ar" ? "غير متاح في هذا المستوى" : "Non disponible à ce niveau")}</option>
                            {availableCommunes.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}
                          </select>
                        </label>
                      </div>
                    ) : (
                      <div className="upk-auth-grid">
                        <label className={labelClass}>{t(locale, "login.city")}
                          <input className={inputClass} value={city} onChange={(e) => setCity(e.target.value)} required maxLength={100} />
                        </label>
                        <label className={labelClass}>{t(locale, "login.commune")}
                          <input className={inputClass} value={commune} onChange={(e) => setCommune(e.target.value)} required maxLength={100} />
                        </label>
                      </div>
                    )}
                    <label className={labelClass}>{t(locale, "login.neighborhood")}
                      <input className={inputClass} value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} required maxLength={120} />
                    </label>
                    {accountType === "moderation" && (
                      <label className={labelClass}>{t(locale, "login.interventionSector")} <span>{t(locale, "login.optional")}</span>
                        <input className={inputClass} value={interventionSector} onChange={(e) => setInterventionSector(e.target.value)} maxLength={160} />
                      </label>
                    )}
                  </>
                )}
              </>
            )}

            <label className={labelClass}>{t(locale, "login.email")}
              <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" maxLength={254} readOnly={Boolean(invitationToken)} />
            </label>
            {!isReset && <label className={labelClass}>{t(locale, "login.password")}
              <PasswordInput locale={locale} className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={isSignup ? "new-password" : "current-password"} />
              {isSignup && <small>{t(locale, "login.passwordHint")}</small>}
            </label>}
            {isSignup && !existingAccountSession && (
              <label className={labelClass}>{t(locale, "login.confirmPassword")}
                <PasswordInput locale={locale} className={inputClass} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
              </label>
            )}

            {isSignup && !invitationToken && accountType === "professional" && (
              <div className="upk-auth-gps">
                {showGpsNotice && <div role="alertdialog" aria-labelledby="registration-gps-title" aria-describedby="registration-gps-description" className="col-span-full grid gap-3 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-surface)] p-4">
                  <strong id="registration-gps-title">{t(locale, "login.gpsNoticeTitle")}</strong>
                  <p id="registration-gps-description">{t(locale, "login.gpsNotice")}</p>
                  <button type="button" onClick={confirmGpsCapture}>{t(locale, "login.gpsUnderstood")}</button>
                </div>}
                <div>
                  <strong>{t(locale, "login.gpsTitle")}</strong>
                  <p>{gps ? t(locale, "login.gpsAccuracy").replace("{value}", String(Math.round(gps.accuracy))) : t(locale, "login.gpsDescription")}</p>
                </div>
                <button type="button" onClick={captureGps} disabled={locating}>{locating ? t(locale, "login.gpsLocating") : gps ? t(locale, "login.gpsRefresh") : t(locale, "login.gpsButton")}</button>
                {gps && <span className="upk-auth-gps-ok">✓ {t(locale, "login.gpsCaptured")}</span>}
              </div>
            )}

            <button className="upk-auth-submit" type="submit" disabled={submitting || locating}>{submitting ? t(locale, "login.loading") : isSignup ? t(locale, "login.submitApplication") : isReset ? (locale === "en" ? "Send reset code" : locale === "ar" ? "إرسال رمز الاستعادة" : "Recevoir un code") : t(locale, "login.signIn")}</button>
            {!isSignup && !isReset && <div className="upk-auth-switch"><button type="button" onClick={() => { setMode("reset"); setResetCodeStep(false); setError(null); setNotice(null); }}>{locale === "en" ? "Forgot password?" : locale === "ar" ? "هل نسيت كلمة المرور؟" : "Mot de passe oublié ?"}</button></div>}
          </form>
          )}

          {!codeStep && !resetCodeStep && (
          <div className="upk-auth-switch">
            {isReset ? (locale === "en" ? "Remembered it?" : locale === "ar" ? "تذكرت كلمة المرور؟" : "Tu t’en souviens ?") : isSignup ? t(locale, "login.haveAccount") : t(locale, "login.noAccount")}
            <button type="button" onClick={() => { setMode(isReset ? "signin" : isSignup ? "signin" : "signup"); setResetCodeStep(false); setError(null); setNotice(null); }}>{isReset ? (locale === "en" ? "Back to sign in" : locale === "ar" ? "العودة لتسجيل الدخول" : "Retour à la connexion") : isSignup ? t(locale, "login.signIn") : t(locale, "login.signUp")}</button>
          </div>
          )}
          {isSignup && !invitationToken && <p className="upk-auth-footnote">{t(locale, "login.noDocuments")}</p>}
        </section>
      </div>
    </main>
  );
}
