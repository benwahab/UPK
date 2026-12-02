import { useEffect, useState } from "react";
import type { Locale } from "@upk/domain";

type Session = { user?: { name?: string; email?: string } } | null;
const labels = {
  fr: { account: "Mon compte", name: "Nom complet", save: "Enregistrer", email: "Adresse e-mail", password: "Mot de passe actuel", next: "Nouveau mot de passe", change: "Modifier le mot de passe", close: "Fermer" },
  en: { account: "My account", name: "Full name", save: "Save", email: "Email address", password: "Current password", next: "New password", change: "Change password", close: "Close" },
  ar: { account: "حسابي", name: "الاسم الكامل", save: "حفظ", email: "البريد الإلكتروني", password: "كلمة المرور الحالية", next: "كلمة المرور الجديدة", change: "تغيير كلمة المرور", close: "إغلاق" },
} as const;

export function AccountSettings({ locale, pathname }: { locale: Locale; pathname: string }) {
  const t = labels[locale];
  const [profile, setProfile] = useState<{ name: string; email: string } | null>(null);
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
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
      .catch(() => { if (active) setProfile(null); });
    return () => { active = false; };
  }, [pathname]);
  const isPersonalSpace = pathname.endsWith("/espace-pro") || pathname.endsWith("/espace-moderateur");
  if (!profile || !isPersonalSpace || pathname.endsWith("/admin/moderation")) return null;
  async function post(path: string, body: Record<string, string | boolean>) {
    const r = await fetch(path, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error("request");
  }
  return <div dir={locale === "ar" ? "rtl" : "ltr"} className="fixed bottom-4 left-4 z-[90]">
    {open ? <section className="max-h-[80vh] w-[min(92vw,25rem)] overflow-y-auto rounded-2xl border bg-white p-4 text-slate-900 shadow-2xl">
      <header className="mb-3 flex justify-between"><h2 className="font-bold">{t.account}</h2><button type="button" onClick={() => setOpen(false)}>{t.close}</button></header>
      {message && <p role="status" className="mb-3 text-sm">{message}</p>}
      <form className="space-y-2 border-b pb-4" onSubmit={async e => { e.preventDefault(); try { await post("/api/auth/update-user", { name: name.trim() }); setProfile({ ...profile, name: name.trim() }); setMessage(locale === "en" ? "Name updated." : locale === "ar" ? "تم تحديث الاسم." : "Nom mis à jour."); } catch { setMessage("Erreur"); } }}>
        <label className="block text-sm">{t.name}<input required minLength={2} maxLength={100} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label>
        <button className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white">{t.save}</button>
      </form>
      <div className="space-y-2 border-b py-4"><p className="text-sm font-medium">{t.email}: {profile.email}</p>
        {!emailStep ? <><input type="email" placeholder="Nouvelle adresse e-mail" value={newEmail} onChange={e => setNewEmail(e.target.value)} className="w-full rounded-lg border p-2"/><input type="password" placeholder={t.password} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="w-full rounded-lg border p-2"/><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={async () => { try { await post("/api/auth/sign-in/email", { email: profile.email, password: currentPassword }); await post("/api/auth/email-otp/request-email-change", { newEmail: newEmail.trim().toLowerCase() }); setEmailStep(true); setMessage("Code envoyé."); } catch { setMessage("Erreur de vérification."); } }}>Envoyer le code</button></> :
        <><input inputMode="numeric" maxLength={6} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} className="w-full rounded-lg border p-2" placeholder="Code à 6 chiffres"/><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={async () => { try { await post("/api/auth/email-otp/change-email", { newEmail: newEmail.trim().toLowerCase(), otp }); const s = await fetch("/api/auth/get-session", { credentials: "include" }).then(r => r.json()) as Session; if (s?.user?.email) setProfile({ name: s.user.name ?? profile.name, email: s.user.email }); setEmailStep(false); setNewEmail(""); setOtp(""); setMessage("Adresse e-mail modifiée."); } catch { setMessage("Code invalide ou expiré."); } }}>Confirmer</button></>}
      </div>
      <form className="space-y-2 pt-4" onSubmit={async e => { e.preventDefault(); try { await post("/api/auth/change-password", { currentPassword, newPassword, revokeOtherSessions: true }); setCurrentPassword(""); setNewPassword(""); setMessage("Mot de passe modifié."); } catch { setMessage("Mot de passe incorrect."); } }}>
        <label className="block text-sm">{t.password}<input type="password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label>
        <label className="block text-sm">{t.next}<input type="password" required minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/></label>
        <button className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white">{t.change}</button>
      </form>
    </section> : <button type="button" onClick={() => setOpen(true)} className="rounded-full border bg-white px-4 py-3 text-sm font-bold shadow-lg">♙ {t.account}</button>}
  </div>;
}