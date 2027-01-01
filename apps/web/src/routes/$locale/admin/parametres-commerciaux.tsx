import { createFileRoute } from "@tanstack/react-router";
import { annualPriceWithDiscount, DEFAULT_ANNUAL_DISCOUNT_PER_MONTH_XOF, localeSchema, type Locale } from "@upk/domain";
import { formatCurrency } from "@upk/i18n";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AdminShell } from "../../../components/admin-sidebar";
import { Alert, Badge, Button, LoadingBlock, PageHeader, SectionCard, inputClass } from "../../../components/dashboard/ui";
import { useDocumentTitle } from "../../../lib/use-document-title";

type PlanCode = "decouverte" | "essentiel" | "croissance" | "premium";
function annualDiscountPct(plan: { monthlyPriceXof: number; annualPriceXof: number }): number {
  const yearly = plan.monthlyPriceXof * 12;
  return yearly > 0 ? Math.round(((yearly - plan.annualPriceXof) / yearly) * 1000) / 10 : 0;
}

type Plan = { code: PlanCode; name: string; monthlyPriceXof: number; annualPriceXof: number; productLimit: number; photoLimit: number; videoLimit: number; active: boolean };
type Config = { plans: Plan[]; extraStorePriceXof: number; gracePeriodDays: number };
type HistoryEntry = { id: string; action: string; reason: string | null; before: string | null; after: string | null; createdAt: string; actorName: string | null };
type Payload = { version: number; updatedAt: string | null; config: Config; history: HistoryEntry[] };

export const Route = createFileRoute("/$locale/admin/parametres-commerciaux")({
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    return { meta: [{ title: `${T(locale, "Paramètres commerciaux", "Commercial settings", "الإعدادات التجارية")} — UPK` }, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: CommercialSettingsPage,
});

const T = (locale: Locale, fr: string, en: string, ar: string) => locale === "ar" ? ar : locale === "en" ? en : fr;
const money = (value: number, locale: Locale) => formatCurrency(locale, value);

function CommercialSettingsPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  const [payload, setPayload] = useState<Payload | null>(null);
  const [draft, setDraft] = useState<Config | null>(null);
  const [annualDiscount, setAnnualDiscount] = useState(DEFAULT_ANNUAL_DISCOUNT_PER_MONTH_XOF);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useDocumentTitle(T(locale, "Paramètres commerciaux — UPK", "Commercial settings — UPK", "الإعدادات التجارية — UPK"));

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/commercial-settings", { credentials: "include" });
      if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? "forbidden" : "load");
      const data = await response.json() as Payload;
      setPayload(data);
      setDraft(data.config);
    } catch (cause) {
      setError(cause instanceof Error && cause.message === "forbidden"
        ? T(locale, "Accès réservé au Super Administrateur.", "Super Administrator access only.", "الوصول للمسؤول الأعلى فقط.")
        : T(locale, "Impossible de charger les paramètres commerciaux.", "Could not load commercial settings.", "تعذر تحميل الإعدادات التجارية."));
    } finally { setLoading(false); }
  }, [locale]);

  useEffect(() => { void load(); }, [load]);

  function updatePlan(code: PlanCode, key: keyof Plan, value: number | boolean) {
    setDraft((current) => current ? ({
      ...current,
      plans: current.plans.map((plan) => {
        if (plan.code !== code) return plan;
        if (key === "monthlyPriceXof" && typeof value === "number" && code !== "decouverte") {
          // Le prix annuel suit la réduction choisie, sauf si la formule n'a pas d'offre annuelle (0).
          return { ...plan, monthlyPriceXof: value, annualPriceXof: plan.annualPriceXof > 0 ? annualPriceWithDiscount(value, annualDiscount) : 0 };
        }
        return { ...plan, [key]: value };
      }),
    }) : current);
    setNotice("");
  }

  function applyAnnualDiscount() {
    setDraft((current) => current ? ({
      ...current,
      plans: current.plans.map((plan) => plan.code === "decouverte" ? plan : { ...plan, annualPriceXof: annualPriceWithDiscount(plan.monthlyPriceXof, annualDiscount) }),
    }) : current);
    setNotice("");
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payload || !draft || !confirmed || reason.trim().length < 8) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/commercial-settings", {
        method: "POST", credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          config: draft, expectedVersion: payload.version, expectedUpdatedAt: payload.updatedAt,
          reason: reason.trim(), confirm: confirmed,
        }),
      });
      const result = await response.json() as { message?: string; version?: number; updatedAt?: string; config?: Config };
      if (!response.ok) throw new Error(result.message || "publish");
      await load();
      setReason(""); setConfirmed(false);
      setNotice(T(locale, `Configuration publiée — version ${result.version}.`, `Configuration published — version ${result.version}.`, `تم نشر الإعدادات — الإصدار ${result.version}.`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : T(locale, "Publication impossible.", "Could not publish.", "تعذر النشر."));
    } finally { setSaving(false); }
  }

  const changed = Boolean(payload && draft && JSON.stringify(payload.config) !== JSON.stringify(draft));
  const label = (code: PlanCode) => code === "decouverte" ? T(locale, "Découverte", "Discovery", "اكتشاف") : code === "essentiel" ? "Essentiel" : code === "premium" ? "Premium" : "Croissance";

  return (
    <AdminShell locale={locale} active="commercial">
      <div className="space-y-6">
        <PageHeader
          eyebrow="SUPER ADMIN"
          title={T(locale, "Paramètres commerciaux", "Commercial settings", "الإعدادات التجارية")}
          description={T(locale, "Gérez les tarifs et quotas par boutique. Prix mensuels et annuels, produits, photos, vidéos, délai de grâce : tout ce que vous publiez ici est appliqué par la plateforme. Un quota de produits à 0 signifie illimité. Chaque publication est versionnée et journalisée.", "Manage pricing, quotas and rules shared by stores. Every publication is versioned and audited.", "إدارة الأسعار والحصص والقواعد المشتركة للمتاجر. يتم تسجيل كل نشر بإصدار وسجل تدقيق.")}
        />
        {error && <Alert tone="danger">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
        {loading ? <LoadingBlock label={T(locale, "Chargement des paramètres…", "Loading settings…", "جارٍ تحميل الإعدادات…")} /> : draft && payload ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="success">Version {payload.version}</Badge>
              <span className="text-xs text-[var(--upk-muted-fg)]">{payload.updatedAt ? T(locale, "Dernière publication : ", "Last published: ", "آخر نشر: ") + new Date(payload.updatedAt).toLocaleString(locale) : T(locale, "Configuration initiale non encore publiée", "Default configuration not yet published", "الإعدادات الافتراضية لم تُنشر بعد")}</span>
            </div>
            <form onSubmit={publish} className="space-y-6">
              <SectionCard title={T(locale, "Formules et tarifs", "Plans and pricing", "الباقات والأسعار")} description={T(locale, "Montants en FCFA. Les quotas sont indépendants pour chaque boutique.", "Amounts in XOF. Quotas are independent for each store.", "المبالغ بعملة XOF. الحصص مستقلة لكل متجر.")} icon="settings">
                <div className="grid gap-4 xl:grid-cols-3">
                  {draft.plans.map((plan) => (
                    <article key={plan.code} className="rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-semibold">{label(plan.code)}</h3>
                        <Badge tone={plan.active ? "success" : "warning"}>{plan.active ? T(locale, "Active", "Active", "نشطة") : T(locale, "Désactivée", "Disabled", "معطلة")}</Badge>
                      </div>
                      <div className="mt-4 grid gap-3">
                        <label className="text-sm">{T(locale, "Prix mensuel (FCFA)", "Monthly price (XOF)", "السعر الشهري (XOF)") }
                          <input className={inputClass + " mt-1"} type="number" min="0" max="1000000000" step="1" value={plan.monthlyPriceXof} disabled={plan.code === "decouverte"} onChange={(e) => updatePlan(plan.code, "monthlyPriceXof", Number(e.target.value))} />
                        </label>
                        <label className="text-sm">{T(locale, "Prix annuel (FCFA)", "Annual price (XOF)", "السعر السنوي (XOF)")}
                          <input className={inputClass + " mt-1"} type="number" min="0" max="1000000000" step="1" value={plan.annualPriceXof} disabled={plan.code === "decouverte"} onChange={(e) => updatePlan(plan.code, "annualPriceXof", Number(e.target.value))} />
                          {plan.code !== "decouverte" && <span className="mt-1 block text-xs text-[var(--upk-muted-fg)]">{plan.annualPriceXof === 0 ? T(locale, "0 = pas d'offre annuelle", "0 = no annual offer", "0 = لا يوجد عرض سنوي") : T(locale, `Économie : ${money(plan.monthlyPriceXof * 12 - plan.annualPriceXof, locale)} par an (−${annualDiscountPct(plan)} %)`, `Saving: ${money(plan.monthlyPriceXof * 12 - plan.annualPriceXof, locale)} per year (−${annualDiscountPct(plan)}%)`, `التوفير: ${money(plan.monthlyPriceXof * 12 - plan.annualPriceXof, locale)} سنويًا (−${annualDiscountPct(plan)}٪)`)}</span>}
                        </label>
                        <label className="text-sm">{T(locale, "Produits actifs / boutique", "Active products / store", "المنتجات النشطة / متجر")}
                          <input className={inputClass + " mt-1"} type="number" min="0" max="1000000" step="1" value={plan.productLimit} onChange={(e) => updatePlan(plan.code, "productLimit", Number(e.target.value))} />
                        <span className="mt-1 block text-xs text-[var(--upk-muted-fg)]">{T(locale, "0 = illimité", "0 = unlimited", "0 = غير محدود")}</span>
                        </label>
                        <label className="text-sm">{T(locale, "Photos / produit", "Photos / product", "الصور / منتج")}
                          <input className={inputClass + " mt-1"} type="number" min="1" max="10" step="1" value={plan.photoLimit} onChange={(e) => updatePlan(plan.code, "photoLimit", Number(e.target.value))} />
                        </label>
                        <label className="text-sm">{T(locale, "Vidéos promotionnelles actives", "Active promotional videos", "الفيديوهات الترويجية النشطة")}
                          <input className={inputClass + " mt-1"} type="number" min="0" max="10" step="1" value={plan.videoLimit} onChange={(e) => updatePlan(plan.code, "videoLimit", Number(e.target.value))} />
                          <span className="mt-1 block text-xs text-[var(--upk-muted-fg)]">{T(locale, "0 = aucune vidéo", "0 = no video", "0 = بدون فيديو")}</span>
                        </label>
                        {plan.code !== "decouverte" && <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={plan.active} onChange={(e) => updatePlan(plan.code, "active", e.target.checked)} />
                          {T(locale, "Proposer cette formule aux nouvelles souscriptions", "Offer this plan for new subscriptions", "إتاحة هذه الباقة للاشتراكات الجديدة")}
                        </label>}
                      </div>
                    </article>
                  ))}
                </div>
              </SectionCard>

              <SectionCard title={T(locale, "Boutiques et abonnements", "Stores and subscriptions", "المتاجر والاشتراكات")} icon="building">
                <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-bg)] p-4">
                  <label className="text-sm">{T(locale, "Réduction annuelle par mois (FCFA)", "Annual discount per month (XOF)", "خصم سنوي لكل شهر (XOF)")}
                    <input className={inputClass + " mt-1 w-48"} type="number" min="0" max="1000000" step="1" value={annualDiscount} onChange={(e) => setAnnualDiscount(Number(e.target.value))} />
                  </label>
                  <Button type="button" variant="secondary" onClick={applyAnnualDiscount}>{T(locale, "Appliquer à toutes les formules payantes", "Apply to all paid plans", "تطبيق على كل الباقات المدفوعة")}</Button>
                  <p className="basis-full text-xs text-[var(--upk-muted-fg)]">{T(locale, "Prix annuel = (prix mensuel − réduction) × 12. Vous pouvez aussi saisir un prix annuel précis dans chaque formule.", "Annual price = (monthly price − discount) × 12. You can also enter an exact annual price in each plan.", "السعر السنوي = (السعر الشهري − الخصم) × 12. يمكنك أيضًا إدخال سعر سنوي محدد في كل باقة.")}</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-sm">{T(locale, "Ajout d'une boutique supplémentaire — paiement unique (FCFA)", "Additional store — one-time fee (XOF)", "إضافة متجر إضافي — رسوم لمرة واحدة (XOF)")}
                    <input className={inputClass + " mt-1"} type="number" min="0" max="1000000000" step="1" value={draft.extraStorePriceXof} onChange={(e) => { setDraft((current) => current ? { ...current, extraStorePriceXof: Number(e.target.value) } : current); setNotice(""); }} />
                    <span className="mt-1 block text-xs text-[var(--upk-muted-fg)]">{T(locale, "La première boutique reste gratuite.", "The first store remains free.", "المتجر الأول مجاني.")}</span>
                  </label>
                  <label className="text-sm">{T(locale, "Période de grâce après expiration (jours)", "Grace period after expiry (days)", "فترة السماح بعد الانتهاء (أيام)")}
                    <input className={inputClass + " mt-1"} type="number" min="0" max="30" step="1" value={draft.gracePeriodDays} onChange={(e) => { setDraft((current) => current ? { ...current, gracePeriodDays: Number(e.target.value) } : current); setNotice(""); }} />
                    <span className="mt-1 block text-xs text-[var(--upk-muted-fg)]">{T(locale, "Valeur initiale approuvée : 7 jours.", "Approved initial value: 7 days.", "القيمة الأولية المعتمدة: 7 أيام.")}</span>
                  </label>
                </div>
              </SectionCard>

              <SectionCard title={T(locale, "Vérification avant publication", "Review before publishing", "المراجعة قبل النشر")} description={T(locale, "Les changements seront enregistrés comme une nouvelle version. Les périodes déjà payées et les transactions historiques ne seront pas réécrites.", "Changes are saved as a new version. Already-paid periods and historical transactions will not be rewritten.", "سيتم حفظ التغييرات كإصدار جديد. لن يتم تعديل الفترات المدفوعة أو المعاملات السابقة.")} icon="shield">
                <div className="grid gap-3 sm:grid-cols-2">
                  {draft.plans.map((plan) => (
                    <div key={plan.code} className="rounded-lg bg-[var(--upk-muted)] p-3 text-sm">
                      <p className="font-semibold">{label(plan.code)}</p>
                      <p className="mt-1">{money(plan.monthlyPriceXof, locale)} / {T(locale, "mois", "month", "شهر")}</p>
                      <p>{money(plan.annualPriceXof, locale)} / {T(locale, "an", "year", "سنة")}</p>
                      <p className="text-[var(--upk-muted-fg)]">{plan.productLimit} {T(locale, "produits ·", "products ·", "منتج ·")} {plan.photoLimit} {T(locale, "photos / produit ·", "photos / product ·", "صور / منتج ·")} {plan.videoLimit} {T(locale, "vidéo(s)", "video(s)", "فيديو")}</p>
                    </div>
                  ))}
                </div>
                <label className="mt-4 block text-sm">{T(locale, "Motif obligatoire de la modification", "Required reason for the change", "سبب التغيير (إلزامي)")}
                  <textarea className={inputClass + " mt-1 min-h-24 py-2"} maxLength={500} minLength={8} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={T(locale, "Ex. : ajustement des tarifs pour la nouvelle période…", "E.g. pricing adjustment for the next period…", "مثال: تعديل الأسعار للفترة القادمة…")} />
                </label>
                <label className="mt-4 flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                  <span>{T(locale, "Je confirme la publication de cette nouvelle configuration. Les nouveaux tarifs s'appliqueront aux nouveaux achats ; les périodes déjà payées conserveront leurs conditions.", "I confirm publishing this configuration. New prices apply to new purchases; already-paid periods keep their terms.", "أؤكد نشر هذه الإعدادات. تطبق الأسعار الجديدة على المشتريات الجديدة، وتحتفظ الفترات المدفوعة بشروطها.")}</span>
                </label>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Button type="submit" loading={saving} disabled={saving || !changed || !confirmed || reason.trim().length < 8}>{T(locale, "Publier la configuration", "Publish configuration", "نشر الإعدادات")}</Button>
                  <Button type="button" variant="secondary" disabled={saving || !changed} onClick={() => { setDraft(payload.config); setReason(""); setConfirmed(false); setNotice(""); }}>{T(locale, "Annuler les changements", "Discard changes", "إلغاء التغييرات")}</Button>
                </div>
              </SectionCard>
            </form>

            <SectionCard title={T(locale, "Historique des publications", "Publication history", "سجل النشر")} description={T(locale, "Les 50 dernières modifications commerciales enregistrées.", "The 50 latest recorded commercial changes.", "آخر 50 تغييرًا تجاريًا مسجلًا.")} icon="clipboard">
              {payload.history.length === 0 ? <p className="text-sm text-[var(--upk-muted-fg)]">{T(locale, "Aucune modification publiée pour le moment.", "No changes published yet.", "لم يتم نشر أي تغييرات بعد.")}</p> : (
                <div className="space-y-3">
                  {payload.history.map((entry) => (
                    <div key={entry.id} className="rounded-lg border border-[var(--upk-border)] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-semibold">{entry.action} · {entry.actorName ?? T(locale, "Super Admin", "Super Admin", "المسؤول الأعلى")}</span>
                        <span className="text-xs text-[var(--upk-muted-fg)]">{new Date(entry.createdAt).toLocaleString(locale)}</span>
                      </div>
                      {entry.reason && <p className="mt-1 text-sm text-[var(--upk-muted-fg)]">{entry.reason}</p>}
                      {entry.after && <details className="mt-2 text-xs"><summary className="cursor-pointer font-medium">{T(locale, "Voir l'instantané publié", "View published snapshot", "عرض النسخة المنشورة")}</summary><pre className="mt-2 max-h-48 overflow-auto rounded bg-[var(--upk-muted)] p-2">{JSON.stringify(JSON.parse(entry.after), null, 2)}</pre></details>}
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </>
        ) : null}
      </div>
    </AdminShell>
  );
}
