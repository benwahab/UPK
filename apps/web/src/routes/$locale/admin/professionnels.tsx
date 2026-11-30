import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { localeSchema } from "@upk/domain";
import { useDocumentTitle } from "../../../lib/use-document-title";

type Establishment = {
  id: string; establishment_kind: string; display_name: string; description: string | null;
  phone: string; whatsapp: string | null; address: string | null; city: string;
  commune: string; neighborhood: string; latitude: number; longitude: number;
  opening_hours_json: string;
  owner_name: string; owner_email: string; created_at: string;
  photos?: { id: string; photo_type: string; r2_key: string; alt_text: string | null; sort_order: number }[];
};

const copy = {
  fr: {
    title: "Vérification des établissements", intro: "Les fiches professionnelles sont contrôlées avant leur publication dans les résultats UPK.",
    loading: "Chargement…", empty: "Aucune fiche en attente.", error: "Impossible de charger les fiches.",
    approve: "Valider et publier", reject: "Refuser", reason: "Motif du refus",
    reasonRequired: "Un motif d'au moins 5 caractères est nécessaire.", actionError: "Action impossible. Actualisez et réessayez.",
    kind: "Activité", owner: "Responsable du compte", location: "Localisation", phone: "Téléphone",
    commerce: "Commerce", accommodation: "Hébergement", automotive: "Automobile et mécanique", other: "Autre activité",
    back: "Retour au tableau de bord", confirm: "Confirmer le refus",
  },
  en: {
    title: "Establishment review", intro: "Professional listings are checked before appearing in UPK search results.",
    loading: "Loading…", empty: "No listings awaiting review.", error: "Unable to load listings.",
    approve: "Approve and publish", reject: "Reject", reason: "Reason for rejection",
    reasonRequired: "A reason of at least 5 characters is required.", actionError: "Action failed. Refresh and try again.",
    kind: "Activity", owner: "Account owner", location: "Location", phone: "Phone",
    commerce: "Commerce", accommodation: "Accommodation", automotive: "Automotive and mechanics", other: "Other activity",
    back: "Back to dashboard", confirm: "Confirm rejection",
  },
  ar: {
    title: "مراجعة المنشآت", intro: "تتم مراجعة ملفات المنشآت المهنية قبل نشرها في نتائج UPK.",
    loading: "جارٍ التحميل…", empty: "لا توجد ملفات بانتظار المراجعة.", error: "تعذر تحميل الملفات.",
    approve: "الموافقة والنشر", reject: "رفض", reason: "سبب الرفض",
    reasonRequired: "يجب إدخال سبب لا يقل عن 5 أحرف.", actionError: "تعذر تنفيذ الإجراء. حدّث الصفحة وحاول مجدداً.",
    kind: "النشاط", owner: "صاحب الحساب", location: "الموقع", phone: "الهاتف",
    commerce: "تجارة", accommodation: "إقامة", automotive: "السيارات والميكانيكا", other: "نشاط آخر",
    back: "العودة إلى لوحة التحكم", confirm: "تأكيد الرفض",
  },
} as const;

export const Route = createFileRoute("/$locale/admin/professionnels")({
  head: () => ({
    meta: [{ title: "UPK — Professional listings review" }, { name: "robots", content: "noindex,nofollow" }],
  }),
  component: ProfessionalReviewPage,
});

function ProfessionalReviewPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  const t = copy[locale];
  const navigate = useNavigate();
  const [items, setItems] = useState<Establishment[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useDocumentTitle(`${t.title} — UPK`);

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/professional-establishments", { credentials: "include", cache: "no-store" });
      const payload = await response.json() as { establishments?: Establishment[]; message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.error);
      setItems(payload.establishments ?? []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t.error);
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  async function review(id: string, action: "approve" | "reject") {
    const reason = reasons[id]?.trim() ?? "";
    if (action === "reject" && reason.length < 5) { setError(t.reasonRequired); return; }
    setBusy(id); setError("");
    try {
      const response = await fetch("/api/admin/professional-establishments", {
        method: "POST", headers: { "content-type": "application/json" }, credentials: "include",
        body: JSON.stringify({ id, action, reason }),
      });
      const payload = await response.json() as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? t.actionError);
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : t.actionError);
    } finally { setBusy(""); }
  }

  async function logout() {
    const response = await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
    if (response.ok) await navigate({ to: "/$locale/connexion", params: { locale }, replace: true });
  }

  return (
    <main dir={locale === "ar" ? "rtl" : "ltr"} className="min-h-screen bg-[#f6f7f8] px-3 py-5 text-slate-900 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div><p className="text-sm font-semibold text-orange-700">UPK / ADMINISTRATION</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">{t.title}</h1><p className="mt-1 text-sm text-slate-600">{t.intro}</p></div>
          <div className="flex flex-wrap gap-2">
            <Link to="/$locale/admin/moderation" params={{ locale }} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">{t.back}</Link>
            <button type="button" onClick={() => void logout()} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Déconnexion</button>
          </div>
        </header>
        {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {loading ? <p className="py-12 text-center text-slate-600">{t.loading}</p> : items.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">{t.empty}</p>
        ) : (
          <ul className="grid gap-4">
            {items.map((item) => (
              <li key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="text-lg font-bold">{item.display_name}</h2><p className="mt-1 text-sm text-orange-700">{t[item.establishment_kind as keyof typeof t] ?? t.other}</p></div>
                  <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">À vérifier</span>
                </div>
                {item.description && <p className="mt-3 text-sm leading-6 text-slate-700">{item.description}</p>}
                <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                  <div><dt className="font-semibold">{t.owner}</dt><dd>{item.owner_name} · {item.owner_email}</dd></div>
                  <div><dt className="font-semibold">{t.phone}</dt><dd>{item.phone}</dd></div>
                  <div><dt className="font-semibold">{t.location}</dt><dd>{item.neighborhood}, {item.commune}, {item.city}</dd></div>
                  <div><dt className="font-semibold">GPS</dt><dd>{item.latitude.toFixed(6)}, {item.longitude.toFixed(6)}</dd></div>
                </dl>
                {item.photos && item.photos.length > 0 && (
                  <section className="mt-4">
                    <h3 className="text-sm font-semibold">Photos à vérifier ({item.photos.length})</h3>
                    <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {item.photos.map((photo) => (
                        <figure key={photo.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                          <img src={`/api/photos/${photo.r2_key}`} alt={photo.alt_text ?? item.display_name} loading="lazy" className="aspect-square w-full object-cover" />
                          <figcaption className="px-2 py-1 text-xs text-slate-600">{photo.photo_type === "cover" ? "Couverture" : photo.photo_type === "product" ? "Photo du produit" : "Galerie"}</figcaption>
                        </figure>
                      ))}
                    </div>
                  </section>
                )}
                <div className="mt-4 rounded-xl bg-slate-50 p-3">
                  <h3 className="text-sm font-semibold">Horaires déclarés</h3>
                  <div className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                    {(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const).map((day, index) => {
                      const labels = locale === "en" ? ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] : locale === "ar" ? ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"] : ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
                      let hours: Record<string, { open?: string; close?: string; closed?: boolean }> = {};
                      try { hours = JSON.parse(item.opening_hours_json || "{}") as typeof hours; } catch { /* Données horaires facultatives. */ }
                      const entry = hours[day];
                      return <p key={day} className="flex justify-between gap-3"><span>{labels[index]}</span><span className="font-medium">{!entry ? "—" : entry.closed ? "Fermé" : `${entry.open ?? "—"} – ${entry.close ?? "—"}`}</span></p>;
                    })}
                  </div>
                </div>
                <label className="mt-4 grid gap-2 text-sm font-medium">{t.reason}
                  <textarea rows={2} value={reasons[item.id] ?? ""} onChange={(event) => setReasons((current) => ({ ...current, [item.id]: event.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2" />
                </label>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" disabled={busy === item.id} onClick={() => void review(item.id, "approve")} className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{t.approve}</button>
                  <button type="button" disabled={busy === item.id || (reasons[item.id]?.trim().length ?? 0) < 5} onClick={() => void review(item.id, "reject")} className="rounded-xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-50">{t.confirm}</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
