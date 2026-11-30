import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

type Establishment = {
  id: string;
  establishment_kind: string;
  display_name: string;
  description: string | null;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  website_url: string | null;
  address: string | null;
  city: string;
  commune: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  status: string;
};

type FormState = {
  displayName: string; description: string; phone: string; whatsapp: string;
  email: string; websiteUrl: string; address: string; city: string;
  commune: string; neighborhood: string; latitude: string; longitude: string;
};

const emptyForm: FormState = {
  displayName: "", description: "", phone: "", whatsapp: "", email: "",
  websiteUrl: "", address: "", city: "", commune: "", neighborhood: "",
  latitude: "", longitude: "",
};

const messages = {
  fr: {
    title: "Mon établissement", intro: "Gérez les informations de votre établissement.",
    loading: "Chargement de votre espace…", loadError: "Impossible de charger votre espace professionnel.",
    name: "Nom de l'établissement", description: "Présentation", phone: "Téléphone",
    whatsapp: "WhatsApp", email: "E-mail", website: "Site web", address: "Adresse",
    city: "Ville", commune: "Commune", neighborhood: "Quartier", latitude: "Latitude GPS",
    longitude: "Longitude GPS", locate: "Utiliser ma position actuelle", save: "Enregistrer et envoyer pour vérification",
    saving: "Enregistrement…", saved: "Informations envoyées. Elles seront vérifiées avant publication.",
    saveError: "Enregistrement impossible. Vérifiez les informations et réessayez.",
    status: "État de la fiche", draft: "Brouillon", pending: "En attente de vérification",
    approved: "Validée", rejected: "Refusée", suspended: "Suspendue",
    commerce: "Commerce", accommodation: "Hébergement", automotive: "Automobile et mécanique",
    other: "Autre activité", gpsError: "Position GPS indisponible. Autorisez la localisation.",
    required: "Les champs marqués sont obligatoires.",
  },
  en: {
    title: "My establishment", intro: "Manage your establishment information.",
    loading: "Loading your workspace…", loadError: "Unable to load your professional workspace.",
    name: "Establishment name", description: "Description", phone: "Phone",
    whatsapp: "WhatsApp", email: "Email", website: "Website", address: "Address",
    city: "City", commune: "Commune", neighborhood: "Neighborhood", latitude: "GPS latitude",
    longitude: "GPS longitude", locate: "Use my current location", save: "Save and submit for review",
    saving: "Saving…", saved: "Information submitted. It will be reviewed before publication.",
    saveError: "Unable to save. Check the information and try again.",
    status: "Listing status", draft: "Draft", pending: "Pending review",
    approved: "Approved", rejected: "Rejected", suspended: "Suspended",
    commerce: "Commerce", accommodation: "Accommodation", automotive: "Automotive and mechanics",
    other: "Other activity", gpsError: "GPS location unavailable. Allow location access.",
    required: "Fields marked as required must be completed.",
  },
  ar: {
    title: "منشأتي", intro: "إدارة معلومات منشأتك.",
    loading: "جارٍ تحميل المساحة…", loadError: "تعذر تحميل المساحة المهنية.",
    name: "اسم المنشأة", description: "نبذة", phone: "الهاتف",
    whatsapp: "واتساب", email: "البريد الإلكتروني", website: "الموقع الإلكتروني", address: "العنوان",
    city: "المدينة", commune: "البلدية", neighborhood: "الحي", latitude: "خط العرض",
    longitude: "خط الطول", locate: "استخدام موقعي الحالي", save: "حفظ وإرسال للمراجعة",
    saving: "جارٍ الحفظ…", saved: "تم إرسال المعلومات وستتم مراجعتها قبل النشر.",
    saveError: "تعذر الحفظ. تحقق من المعلومات وحاول مجدداً.",
    status: "حالة الملف", draft: "مسودة", pending: "قيد المراجعة",
    approved: "تمت الموافقة", rejected: "مرفوض", suspended: "موقوف",
    commerce: "تجارة", accommodation: "إقامة", automotive: "السيارات والميكانيكا",
    other: "نشاط آخر", gpsError: "الموقع غير متاح. يرجى السماح بالوصول إلى الموقع.",
    required: "يرجى ملء الحقول المطلوبة.",
  },
} as const;

export const Route = createFileRoute("/$locale/espace-pro")({
  component: ProfessionalWorkspace,
});

function ProfessionalWorkspace() {
  const { locale: rawLocale } = Route.useParams();
  const locale = rawLocale === "en" || rawLocale === "ar" ? rawLocale : "fr";
  const t = messages[locale];
  const direction = String(rawLocale) === "ar" ? "rtl" : "ltr";
  const [profile, setProfile] = useState<Establishment | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/professional-establishment", { credentials: "include" })
      .then(async (response) => {
        const payload = await response.json() as { establishment?: Establishment; message?: string };
        if (!response.ok || !payload.establishment) throw new Error(payload.message ?? t.loadError);
        if (!active) return;
        const item = payload.establishment;
        setProfile(item);
        setForm({
          displayName: item.display_name ?? "", description: item.description ?? "",
          phone: item.phone ?? "", whatsapp: item.whatsapp ?? "", email: item.email ?? "",
          websiteUrl: item.website_url ?? "", address: item.address ?? "", city: item.city ?? "",
          commune: item.commune ?? "", neighborhood: item.neighborhood ?? "",
          latitude: String(item.latitude ?? ""), longitude: String(item.longitude ?? ""),
        });
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : t.loadError);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [t.loadError]);

  function update(field: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function captureLocation() {
    setError("");
    if (!navigator.geolocation) { setError(t.gpsError); return; }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        update("latitude", String(position.coords.latitude));
        update("longitude", String(position.coords.longitude));
      },
      () => setError(t.gpsError),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/professional-establishment", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          displayName: form.displayName, description: form.description, phone: form.phone,
          whatsapp: form.whatsapp, email: form.email, websiteUrl: form.websiteUrl,
          address: form.address, city: form.city, commune: form.commune,
          neighborhood: form.neighborhood, latitude: Number(form.latitude),
          longitude: Number(form.longitude),
        }),
      });
      const payload = await response.json() as { establishment?: Establishment; message?: string };
      if (!response.ok || !payload.establishment) throw new Error(payload.message ?? t.saveError);
      setProfile(payload.establishment);
      setNotice(t.saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t.saveError);
    } finally { setSaving(false); }
  }

  const statusLabel = profile ? (t[profile.status as keyof typeof t] ?? profile.status) : "";
  const kindLabel = profile ? (t[profile.establishment_kind as keyof typeof t] ?? t.other) : "";

  if (loading) return <main className="mx-auto max-w-3xl px-5 py-12" dir={direction}>{t.loading}</main>;

  return (
    <main className="mx-auto max-w-3xl px-5 py-10" dir={locale === "ar" ? "rtl" : "ltr"}>
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-[var(--upk-primary-text)]">UPK · {kindLabel}</p>
        <h1 className="mt-2 text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 text-[var(--upk-muted-fg)]">{t.intro}</p>
        {profile && <p className="mt-4 inline-flex rounded-full border border-[var(--upk-border)] px-3 py-1 text-sm">{t.status} : {statusLabel}</p>}
      </header>

      {error && <p role="alert" className="mb-4 rounded-lg border border-red-300 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-lg border border-green-300 p-3 text-sm text-green-700">{notice}</p>}

      <form onSubmit={submit} className="grid gap-5 rounded-2xl border border-[var(--upk-border)] p-5 shadow-sm sm:p-7">
        <label className="grid gap-2 text-sm font-medium">{t.name} *
          <input required maxLength={160} value={form.displayName} onChange={(event) => update("displayName", event.target.value)} className="min-h-12 rounded-lg border border-[var(--upk-border)] bg-transparent px-3" />
        </label>
        <label className="grid gap-2 text-sm font-medium">{t.description}
          <textarea rows={4} maxLength={2000} value={form.description} onChange={(event) => update("description", event.target.value)} className="rounded-lg border border-[var(--upk-border)] bg-transparent px-3 py-2" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium">{t.phone} *
            <input required type="tel" maxLength={30} value={form.phone} onChange={(event) => update("phone", event.target.value)} className="min-h-12 rounded-lg border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
          <label className="grid gap-2 text-sm font-medium">{t.whatsapp}
            <input type="tel" maxLength={30} value={form.whatsapp} onChange={(event) => update("whatsapp", event.target.value)} className="min-h-12 rounded-lg border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
          <label className="grid gap-2 text-sm font-medium">{t.email}
            <input type="email" maxLength={254} value={form.email} onChange={(event) => update("email", event.target.value)} className="min-h-12 rounded-lg border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
          <label className="grid gap-2 text-sm font-medium">{t.website}
            <input type="url" maxLength={500} value={form.websiteUrl} onChange={(event) => update("websiteUrl", event.target.value)} className="min-h-12 rounded-lg border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
        </div>
        <label className="grid gap-2 text-sm font-medium">{t.address}
          <input maxLength={300} value={form.address} onChange={(event) => update("address", event.target.value)} className="min-h-12 rounded-lg border border-[var(--upk-border)] bg-transparent px-3" />
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="grid gap-2 text-sm font-medium">{t.city} *
            <input required maxLength={100} value={form.city} onChange={(event) => update("city", event.target.value)} className="min-h-12 min-w-0 rounded-lg border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
          <label className="grid gap-2 text-sm font-medium">{t.commune} *
            <input required maxLength={100} value={form.commune} onChange={(event) => update("commune", event.target.value)} className="min-h-12 min-w-0 rounded-lg border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
          <label className="grid gap-2 text-sm font-medium">{t.neighborhood} *
            <input required maxLength={120} value={form.neighborhood} onChange={(event) => update("neighborhood", event.target.value)} className="min-h-12 min-w-0 rounded-lg border border-[var(--upk-border)] bg-transparent px-3" />
          </label>
        </div>
        <section className="grid gap-3 rounded-xl bg-[var(--upk-muted)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">GPS</h2>
            <button type="button" onClick={captureLocation} className="rounded-lg border border-[var(--upk-border)] px-3 py-2 text-sm font-medium">{t.locate}</button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium">{t.latitude} *
              <input required type="number" step="any" min="-90" max="90" value={form.latitude} onChange={(event) => update("latitude", event.target.value)} className="min-h-12 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" />
            </label>
            <label className="grid gap-2 text-sm font-medium">{t.longitude} *
              <input required type="number" step="any" min="-180" max="180" value={form.longitude} onChange={(event) => update("longitude", event.target.value)} className="min-h-12 rounded-lg border border-[var(--upk-border)] bg-[var(--upk-bg)] px-3" />
            </label>
          </div>
        </section>
        <p className="text-xs text-[var(--upk-muted-fg)]">{t.required}</p>
        <button type="submit" disabled={saving} className="min-h-12 rounded-xl bg-[var(--upk-primary)] px-5 py-3 font-semibold text-[var(--upk-primary-fg)] disabled:opacity-60">{saving ? t.saving : t.save}</button>
      </form>
    </main>
  );
}
