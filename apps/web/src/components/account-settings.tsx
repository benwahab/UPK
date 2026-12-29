import { useEffect, useState } from "react";
import { localeCookieString, type Locale } from "@upk/domain";
import { PasswordInput } from "./password-input";
import { ThemeToggle } from "./theme-toggle";

type Session = { user?: { name?: string; email?: string } } | null;
const labels = {
  fr: { account: "Mon compte", name: "Nom complet", save: "Enregistrer", email: "Adresse e-mail", password: "Mot de passe actuel", next: "Nouveau mot de passe", change: "Modifier le mot de passe", close: "Fermer", newEmail: "Nouvelle adresse e-mail", sendCode: "Envoyer le code", confirm: "Confirmer", codePlaceholder: "Code à 6 chiffres", error: "Erreur", codeSent: "Code envoyé.", verifyError: "Erreur de vérification.", emailChanged: "Adresse e-mail modifiée.", codeInvalid: "Code invalide ou expiré.", pwChanged: "Mot de passe modifié.", pwWrong: "Mot de passe incorrect.", back: "Retour au tableau de bord" },
  en: { account: "My account", name: "Full name", save: "Save", email: "Email address", password: "Current password", next: "New password", change: "Change password", close: "Close", newEmail: "New email address", sendCode: "Send code", confirm: "Confirm", codePlaceholder: "6-digit code", error: "Error", codeSent: "Code sent.", verifyError: "Verification failed.", emailChanged: "Email address updated.", codeInvalid: "Invalid or expired code.", pwChanged: "Password updated.", pwWrong: "Incorrect password.", back: "Back to dashboard" },
  ar: { account: "حسابي", name: "الاسم الكامل", save: "حفظ", email: "البريد الإلكتروني", password: "كلمة المرور الحالية", next: "كلمة المرور الجديدة", change: "تغيير كلمة المرور", close: "إغلاق", newEmail: "عنوان البريد الإلكتروني الجديد", sendCode: "إرسال الرمز", confirm: "تأكيد", codePlaceholder: "رمز من 6 أرقام", error: "خطأ", codeSent: "تم إرسال الرمز.", verifyError: "فشل التحقق.", emailChanged: "تم تحديث البريد الإلكتروني.", codeInvalid: "الرمز غير صالح أو منتهي الصلاحية.", pwChanged: "تم تحديث كلمة المرور.", pwWrong: "كلمة المرور غير صحيحة.", back: "العودة إلى لوحة التحكم" },
} as const;

export function AccountSettings({ locale }: { locale: Locale }) {
  const t = labels[locale];
  const [profile, setProfile] = useState<{ name: string; email: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [emailStep, setEmailStep] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/auth/get-session", { credentials: "include", cache: "no-store" })
      .then(async r => r.ok ? await r.json() as Session : null)
      .then(s => { if (active && s?.user?.email) { const p = { name: s.user.name ?? "", email: s.user.email }; setProfile(p); setName(p.name); } else if (active) setProfile(null); })
      .catch(() => { if (active) setProfile(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  if (loading) return <main dir={locale === "ar" ? "rtl" : "ltr"} className="mx-auto min-h-screen max-w-3xl px-4 py-8"><p>{locale === "en" ? "Loading your account…" : locale === "ar" ? "جارٍ تحميل حسابك…" : "Chargement de votre compte…"}</p></main>;
  if (!profile) return <main dir={locale === "ar" ? "rtl" : "ltr"} className="mx-auto min-h-screen max-w-3xl px-4 py-8"><p role="alert" className="rounded-2xl border p-4">{locale === "en" ? "Unable to load your account." : locale === "ar" ? "تعذر تحميل حسابك." : "Impossible de charger votre compte."}</p></main>;
  async function post(path: string, body: Record<string, string | boolean>) {
    const r = await fetch(path, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error("request");
  }
  return (
    <main dir={locale === "ar" ? "rtl" : "ltr"} className="upk-dashboard min-h-screen bg-[var(--upk-bg)] px-4 py-6 text-[var(--upk-fg)] sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-4xl">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-2xl bg-[var(--upk-primary)] text-xl font-black text-white shadow-sm">U</span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--upk-muted-fg)]">UPK</p>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.account}</h1>
              <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{locale === "en" ? "Manage your personal information and security." : locale === "ar" ? "إدارة معلوماتك الشخصية وأمان حسابك." : "Gérez vos informations personnelles et la sécurité de votre compte."}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <nav
              aria-label={locale === "en" ? "Language" : locale === "ar" ? "اللغة" : "Langue"}
              dir="ltr"
              className="flex h-11 items-center rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] px-1 shadow-sm"
            >
              {(["fr", "en", "ar"] as const).map((code) => (
                <a
                  key={code}
                  href={window.location.pathname.replace(/^\/(fr|en|ar)(?=\/|$)/, `/${code}`) + window.location.search + window.location.hash}
                  lang={code}
                  aria-current={locale === code ? "page" : undefined}
                  onClick={() => {
                    try {
                      document.cookie = localeCookieString(code);
                    } catch {
                      // La navigation par URL reste disponible si les cookies sont bloqués.
                    }
                  }}
                  className={`flex h-9 min-w-8 items-center justify-center rounded-full px-1.5 text-xs font-bold transition-colors ${
                    locale === code
                      ? "bg-[var(--upk-primary)] text-[var(--upk-primary-fg)]"
                      : "text-[var(--upk-muted-fg)] hover:bg-[var(--upk-muted)] hover:text-[var(--upk-fg)]"
                  }`}
                >
                  {code.toUpperCase()}
                </a>
              ))}
            </nav>
            <ThemeToggle locale={locale} />
          </div>
        </header>

        <section className="overflow-hidden rounded-3xl border border-[var(--upk-border)] bg-[var(--upk-card)] shadow-[0_18px_55px_rgba(15,23,42,0.07)]">
          <div className="border-b border-[var(--upk-border)] bg-[var(--upk-muted)]/60 px-5 py-5 sm:px-8">
            <p className="text-sm font-semibold text-[var(--upk-fg)]">{profile.name || t.account}</p>
            <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{profile.email}</p>
          </div>

          <div className="space-y-7 p-5 sm:p-8">
            {message && <p role="status" className="rounded-2xl border border-[var(--upk-primary)]/25 bg-[var(--upk-primary)]/5 px-4 py-3 text-sm text-[var(--upk-fg)]">{message}</p>}

            <form className="space-y-4" onSubmit={async e => { e.preventDefault(); try { await post("/api/auth/update-user", { name: name.trim() }); setProfile({ ...profile, name: name.trim() }); setMessage(locale === "en" ? "Name updated." : locale === "ar" ? "تم تحديث الاسم." : "Nom mis à jour."); } catch { setMessage(t.error); } }}>
              <div>
                <h2 className="text-base font-bold">{locale === "en" ? "Personal information" : locale === "ar" ? "المعلومات الشخصية" : "Informations personnelles"}</h2>
                <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{locale === "en" ? "Update the name shown on your account." : locale === "ar" ? "حدّث الاسم الظاهر في حسابك." : "Modifiez le nom affiché sur votre compte."}</p>
              </div>
              <label className="block text-sm font-medium text-[var(--upk-fg)]">{t.name}
                <input required minLength={2} maxLength={100} value={name} onChange={e => setName(e.target.value)} className="mt-2 min-h-12 w-full rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-4 py-3 text-[var(--upk-fg)] outline-none transition focus:border-[var(--upk-primary)] focus:ring-2 focus:ring-[var(--upk-primary)]/15"/>
              </label>
              <button className="rounded-full bg-[var(--upk-primary)] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:brightness-105">{t.save}</button>
            </form>

            <div className="border-t border-[var(--upk-border)] pt-7">
              <div className="mb-4">
                <h2 className="text-base font-bold">{locale === "en" ? "Email address" : locale === "ar" ? "عنوان البريد الإلكتروني" : "Adresse e-mail"}</h2>
                <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{locale === "en" ? "Your current address is used for account access." : locale === "ar" ? "يُستخدم عنوانك الحالي للوصول إلى الحساب." : "Votre adresse actuelle est utilisée pour accéder à votre compte."}</p>
              </div>
              <div className="mb-4 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-muted)]/50 px-4 py-3 text-sm font-medium text-[var(--upk-fg)]">{profile.email}</div>
              {!emailStep ? (
                <div className="space-y-3">
                  <input type="email" placeholder={t.newEmail} value={newEmail} onChange={e => setNewEmail(e.target.value)} className="min-h-12 w-full rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-4 py-3 text-sm text-[var(--upk-fg)] outline-none focus:border-[var(--upk-primary)] focus:ring-2 focus:ring-[var(--upk-primary)]/15"/>
                  <PasswordInput locale={locale} placeholder={t.password} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="min-h-12 w-full rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-4 py-3 text-sm text-[var(--upk-fg)]"/>
                  <button type="button" className="rounded-full border border-[var(--upk-border)] px-5 py-3 text-sm font-bold text-[var(--upk-fg)] transition hover:bg-[var(--upk-muted)]" onClick={async () => { try { await post("/api/auth/sign-in/email", { email: profile.email, password: currentPassword }); await post("/api/auth/email-otp/request-email-change", { newEmail: newEmail.trim().toLowerCase() }); setEmailStep(true); setMessage(t.codeSent); } catch { setMessage(t.verifyError); } }}>{t.sendCode}</button>
                </div>
              ) : (
                <div className="space-y-3">
                  <input inputMode="numeric" maxLength={6} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} className="min-h-12 w-full rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-4 py-3 text-sm text-[var(--upk-fg)]" placeholder={t.codePlaceholder}/>
                  <button type="button" className="rounded-full bg-[var(--upk-primary)] px-5 py-3 text-sm font-bold text-white" onClick={async () => { try { await post("/api/auth/email-otp/change-email", { newEmail: newEmail.trim().toLowerCase(), otp }); const s = await fetch("/api/auth/get-session", { credentials: "include" }).then(r => r.json()) as Session; if (s?.user?.email) setProfile({ name: s.user.name ?? profile.name, email: s.user.email }); setEmailStep(false); setNewEmail(""); setOtp(""); setMessage(t.emailChanged); } catch { setMessage(t.codeInvalid); } }}>{t.confirm}</button>
                </div>
              )}
            </div>

            <form className="space-y-4 border-t border-[var(--upk-border)] pt-7" onSubmit={async e => { e.preventDefault(); try { await post("/api/auth/change-password", { currentPassword, newPassword, revokeOtherSessions: true }); setCurrentPassword(""); setNewPassword(""); setMessage(t.pwChanged); } catch { setMessage(t.pwWrong); } }}>
              <div>
                <h2 className="text-base font-bold">{t.change}</h2>
                <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{locale === "en" ? "Choose a strong password to protect your account." : locale === "ar" ? "اختر كلمة مرور قوية لحماية حسابك." : "Choisissez un mot de passe robuste pour protéger votre compte."}</p>
              </div>
              <label className="block text-sm font-medium text-[var(--upk-fg)]">{t.password}<PasswordInput locale={locale} required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="mt-2 min-h-12 w-full rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-4 py-3 text-sm text-[var(--upk-fg)]"/></label>
              <label className="block text-sm font-medium text-[var(--upk-fg)]">{t.next}<PasswordInput locale={locale} required minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} className="mt-2 min-h-12 w-full rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-bg)] px-4 py-3 text-sm text-[var(--upk-fg)]"/></label>
              <button className="rounded-full bg-[var(--upk-primary)] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:brightness-105">{t.change}</button>
            </form>

            <div className="border-t border-[var(--upk-border)] pt-6">
              <button type="button" onClick={() => { if (window.history.length > 1) window.history.back(); else window.location.assign(`/${locale}`); }} className="w-full rounded-full border border-[var(--upk-border)] px-4 py-3 text-sm font-semibold text-[var(--upk-fg)] transition hover:bg-[var(--upk-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--upk-primary)]/30">{t.back}</button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
