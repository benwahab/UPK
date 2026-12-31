import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Locale } from "@upk/domain";

type Partner = { id: string; name: string; logoUrl: string; websiteUrl: string };
type HomepageBanner = { fr: string; en: string; ar: string };
type Content = { socials: { facebook: string; tiktok: string; instagram: string; whatsapp: string }; partners: Partner[]; banner: HomepageBanner };
const EMPTY: Content = { socials: { facebook: "", tiktok: "", instagram: "", whatsapp: "" }, partners: [], banner: { fr: "", en: "", ar: "" } };
const SAVE_SHORT = {
  fr: { done: "Enregistré", failed: "Échec, réessayez" },
  en: { done: "Saved", failed: "Failed, try again" },
  ar: { done: "تم الحفظ", failed: "فشل، أعد المحاولة" },
} as const;
const labels = {
  fr: { title: "Paramètres du site", intro: "Gérez les réseaux sociaux et la liste des partenaires présentés sur leur page dédiée.", social: "Réseaux sociaux", partners: "Noms des partenaires", facebook: "Lien Facebook", tiktok: "Lien TikTok", instagram: "Lien Instagram", whatsapp: "Lien WhatsApp Business", name: "Nom du partenaire", website: "Site web (facultatif)", add: "Ajouter un partenaire", save: "Enregistrer les modifications", saving: "Enregistrement…", remove: "Retirer", saved: "Modifications enregistrées.", error: "Une erreur est survenue. Vérifiez les informations et réessayez.", empty: "Aucun partenaire ajouté pour le moment." },
  en: { title: "Website settings", intro: "Manage social links and the list of partners shown on their dedicated page.", social: "Social networks", partners: "Partner names", facebook: "Facebook link", tiktok: "TikTok link", instagram: "Instagram link", whatsapp: "WhatsApp Business link", name: "Partner name", website: "Website (optional)", add: "Add a partner", save: "Save changes", saving: "Saving…", remove: "Remove", saved: "Changes saved.", error: "Something went wrong. Check the information and try again.", empty: "No partners added yet." },
  ar: { title: "إعدادات الموقع", intro: "إدارة روابط الشبكات الاجتماعية وقائمة الشركاء في صفحتهم المخصصة.", social: "الشبكات الاجتماعية", partners: "أسماء الشركاء", facebook: "رابط فيسبوك", tiktok: "رابط تيك توك", instagram: "رابط إنستغرام", whatsapp: "رابط واتساب للأعمال", name: "اسم الشريك", website: "الموقع الإلكتروني (اختياري)", add: "إضافة شريك", save: "حفظ التغييرات", saving: "جارٍ الحفظ…", remove: "إزالة", saved: "تم حفظ التغييرات.", error: "حدث خطأ. تحقق من البيانات وحاول مجدداً.", empty: "لم تتم إضافة شركاء بعد." },
};
async function getContent(): Promise<Content> {
  const response = await fetch("/api/partners");
  if (!response.ok) throw new Error("load");
  return { ...EMPTY, ...(await response.json() as Partial<Content>) };
}
export function SiteContentAdmin({ locale, section = "all" }: { locale: Locale; section?: "all" | "homepage" | "partners" }) {
  const t = labels[locale];
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["site-content"], queryFn: getContent });
  const [content, setContent] = useState<Content>(EMPTY);
  const [message, setMessage] = useState("");
  useEffect(() => { if (query.data) setContent(query.data); }, [query.data]);
  const save = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/partners", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(content) });
      if (!response.ok) throw new Error("save");
      return response.json() as Promise<Content>;
    },
    onSuccess: (data) => { setContent({ ...EMPTY, ...data }); void queryClient.invalidateQueries({ queryKey: ["site-content"] }); setMessage(t.saved); },
    onError: () => setMessage(t.error),
  });
  function setSocial(key: keyof Content["socials"], value: string) {
    setContent((current) => ({ ...current, socials: { ...current.socials, [key]: value } }));
    setMessage("");
  }
  return (
    <section className="mt-8 rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 sm:p-6">
      <h2 className="text-xl font-semibold">{section === "partners" ? t.partners : section === "homepage" ? (locale === "fr" ? "Page d’accueil" : locale === "en" ? "Homepage" : "الصفحة الرئيسية") : t.title}</h2>
      <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{t.intro}</p>
      {query.isPending && <p className="mt-4 text-sm">{locale === "ar" ? "جارٍ التحميل…" : locale === "en" ? "Loading…" : "Chargement…"}</p>}
      {query.error && <p role="alert" className="mt-3 text-sm text-red-700">{t.error}</p>}
      {section !== "partners" && <div className="mt-6">
        <h3 className="font-semibold">{t.social}</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {(["facebook", "tiktok", "instagram", "whatsapp"] as const).map((key) => (
            <label key={key} className="block text-sm font-medium">{t[key]}
              <input type="url" value={content.socials[key]} onChange={(e) => setSocial(key, e.target.value)} placeholder="https://" dir="ltr" className="mt-1 h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 font-normal" />
            </label>
          ))}
        </div>
      </div>}
      {section !== "homepage" && <div className="mt-7">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">{t.partners}</h3>
          <button type="button" onClick={() => setContent((c) => ({ ...c, partners: [...c.partners, { id: crypto.randomUUID(), name: "", logoUrl: "", websiteUrl: "" }] }))} className="rounded-lg border border-[var(--upk-border)] px-3 py-2 text-sm font-medium">{t.add}</button>
        </div>
        {content.partners.length === 0 && <p className="mt-3 text-sm text-[var(--upk-muted-fg)]">{t.empty}</p>}
        <div className="mt-3 flex flex-col gap-3">
          {content.partners.map((partner) => (
            <div key={partner.id} className="flex flex-wrap items-end gap-3 rounded-xl border border-[var(--upk-border)] p-3">
              <label className="min-w-0 flex-1 text-sm font-medium">{t.name}
                <input value={partner.name} maxLength={100} onChange={(e) => { setContent((current) => ({ ...current, partners: current.partners.map((p) => p.id === partner.id ? { ...p, name: e.target.value } : p) })); setMessage(""); }} className="mt-1 h-11 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3 font-normal" />
              </label>
              <button type="button" onClick={() => setContent((current) => ({ ...current, partners: current.partners.filter((p) => p.id !== partner.id) }))} className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-700">{t.remove}</button>
            </div>
          ))}
        </div>
      </div>}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => save.mutate()} disabled={save.isPending || query.isPending} aria-busy={save.isPending} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold text-[var(--upk-primary-fg)] transition-all duration-150 ease-out active:scale-95 active:brightness-90 motion-reduce:transition-none motion-reduce:active:scale-100 disabled:opacity-60 ${save.isSuccess ? "bg-emerald-600 text-white" : "bg-[var(--upk-primary)]"}`}>
          {save.isPending && <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current/40 border-t-current motion-reduce:animate-none" />}
          {save.isSuccess && !save.isPending && <span aria-hidden="true">✓</span>}
          {save.isPending ? t.saving : save.isSuccess ? SAVE_SHORT[locale].done : t.save}
        </button>
        {message && <p role="status" className="text-sm text-[var(--upk-muted-fg)]">{message}</p>}
      </div>
    </section>
  );
}

const bannerLabels = {
  fr: { title: "Bandeau entre le logo et la recherche", intro: "Modifiez les messages qui défilent sur la page d’accueil. Chaque ligne correspond à un message.", fr: "Messages en français", en: "Messages en anglais", ar: "Messages en arabe", save: "Enregistrer le bandeau", saving: "Enregistrement…", saved: "Bandeau mis à jour.", error: "Impossible d’enregistrer le bandeau." },
  en: { title: "Banner between the logo and search", intro: "Edit the scrolling messages on the homepage. Each line is one message.", fr: "French messages", en: "English messages", ar: "Arabic messages", save: "Save banner", saving: "Saving…", saved: "Banner updated.", error: "Could not save the banner." },
  ar: { title: "الشريط بين الشعار والبحث", intro: "عدّل الرسائل المتحركة في الصفحة الرئيسية. كل سطر يمثل رسالة واحدة.", fr: "الرسائل بالفرنسية", en: "الرسائل بالإنجليزية", ar: "الرسائل بالعربية", save: "حفظ الشريط", saving: "جارٍ الحفظ…", saved: "تم تحديث الشريط.", error: "تعذر حفظ الشريط." },
} as const;
type HomepageBanner = { fr: string; en: string; ar: string };
export function HomepageBannerAdmin({ locale }: { locale: Locale }) {
  const t = bannerLabels[locale];
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["site-content"], queryFn: getContent });
  const [banner, setBanner] = useState<HomepageBanner>({ fr: "", en: "", ar: "" });
  const [message, setMessage] = useState("");
  useEffect(() => { if (query.data?.banner) setBanner(query.data.banner); }, [query.data]);
  const save = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/partners?homepage-banner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ banner }) });
      if (!response.ok) throw new Error("save");
      return response.json() as Promise<{ banner: HomepageBanner }>;
    },
    onSuccess: (data) => { setBanner(data.banner); void queryClient.invalidateQueries({ queryKey: ["site-content"] }); setMessage(t.saved); },
    onError: () => setMessage(t.error),
  });
  return (
    <section className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 sm:p-6">
      <h2 className="text-xl font-semibold">{t.title}</h2>
      <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{t.intro}</p>
      {query.isPending && <p className="mt-4 text-sm">{locale === "ar" ? "جارٍ التحميل…" : locale === "en" ? "Loading…" : "Chargement…"}</p>}
      {query.error && <p role="alert" className="mt-3 text-sm text-red-700">{t.error}</p>}
      <div className="mt-5 grid gap-4">
        {(["fr", "en", "ar"] as const).map((key) => (
          <label key={key} className="block text-sm font-medium">{t[key]}
            <textarea value={banner[key]} onChange={(event) => { setBanner((current) => ({ ...current, [key]: event.target.value })); setMessage(""); }} rows={5} maxLength={3000} dir={key === "ar" ? "rtl" : "ltr"} className="mt-1 w-full rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] p-3 font-normal" />
          </label>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => save.mutate()} disabled={save.isPending || query.isPending || !banner.fr.trim() || !banner.en.trim() || !banner.ar.trim()} aria-busy={save.isPending} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--upk-primary)] px-5 py-3 text-sm font-semibold text-[var(--upk-primary-fg)] disabled:opacity-60">{save.isPending ? t.saving : t.save}</button>
        {message && <p role="status" className="text-sm text-[var(--upk-muted-fg)]">{message}</p>}
      </div>
    </section>
  );
}
