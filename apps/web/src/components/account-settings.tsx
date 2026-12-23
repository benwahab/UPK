import { useEffect, useState } from "react";
import type { Locale } from "@upk/domain";
import { PasswordInput } from "./password-input";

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
  if (!profile) return <main dir={locale === "ar" ? "rtl" : "ltr"} className="mx-auto min-h-screen max-w-3xl px-4 py-8"><p role="alert" className="rounded-xl border p-4">{locale === "en" ? "Unable to load your account." : locale === "ar" ? "تعذر تحميل حسابك." : "Impossible de charger votre compte."}</p></main>;
  async function post(path: string, body: Record<string, string | boolean>) {
    const r = await fetch(path, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error("request");
  }
  return <main dir={locale === "ar" ? "rtl" : "ltr"} className="mx-auto min-h-screen max-w-3xl px-4 py-8 text-slate-900"><header className="mb-6"><h1 className="text-2xl font-bold">{t.account}</h1></header><section className="rounded-2xl border bg-white p-5 shadow-sm">
      {message && <p role="status" className="mb-3 text-sm">{message}</p>}
      <form className="space-y-2 border-b pb-4" onSubmit={async e => { e.preventDefault(); try { await post("/api/auth/update-user", { name: name.trim() }); setProfile({ ...profile, name: name.trim() }); setMessage(locale === "en" ? "Name updated." : locale === "ar" ? "تم تحديث الاسم." : "Nom mis à jour."); } catch { setMessage(t.error); } }}>
        <label className="block text-sm">{t.name}<input required minLength={2} maxLength={100} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label>
        <button className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white">{t.save}</button>
      </form>
      <div className="space-y-2 border-b py-4"><p className="text-sm font-medium">{t.email}: {profile.email}</p>
        {!emailStep ? <><input type="email" placeholder={t.newEmail} value={newEmail} onChange={e => setNewEmail(e.target.value)} className="w-full rounded-lg border p-2"/><PasswordInput locale={locale} placeholder={t.password} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="w-full rounded-lg border p-2"/><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={async () => { try { await post("/api/auth/sign-in/email", { email: profile.email, password: currentPassword }); await post("/api/auth/email-otp/request-email-change", { newEmail: newEmail.trim().toLowerCase() }); setEmailStep(true); setMessage(t.codeSent); } catch { setMessage(t.verifyError); } }}>{t.sendCode}</button></> :
        <><input inputMode="numeric" maxLength={6} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} className="w-full rounded-lg border p-2" placeholder={t.codePlaceholder}/><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={async () => { try { await post("/api/auth/email-otp/change-email", { newEmail: newEmail.trim().toLowerCase(), otp }); const s = await fetch("/api/auth/get-session", { credentials: "include" }).then(r => r.json()) as Session; if (s?.user?.email) setProfile({ name: s.user.name ?? profile.name, email: s.user.email }); setEmailStep(false); setNewEmail(""); setOtp(""); setMessage(t.emailChanged); } catch { setMessage(t.codeInvalid); } }}>{t.confirm}</button></>}
      </div>
      <form className="space-y-2 pt-4" onSubmit={async e => { e.preventDefault(); try { await post("/api/auth/change-password", { currentPassword, newPassword, revokeOtherSessions: true }); setCurrentPassword(""); setNewPassword(""); setMessage(t.pwChanged); } catch { setMessage(t.pwWrong); } }}>
        <label className="block text-sm">{t.password}<PasswordInput locale={locale} required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label>
        <label className="block text-sm">{t.next}<PasswordInput locale={locale} required minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label>
        <button className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white">{t.change}</button>
      </form>
      <div className="mt-5 border-t pt-4"><button type="button" onClick={() => { if (window.history.length > 1) window.history.back(); else window.location.assign(`/${locale}`); }} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400">{t.back}</button></div>
    </section></main>;
}