import { createFileRoute } from "@tanstack/react-router";
import { localeSchema, type Locale } from "@upk/domain";
import { formatCurrency } from "@upk/i18n";
import { useEffect, useState, type FormEvent } from "react";
import { AdminShell } from "../../../components/admin-sidebar";
import { Alert, Badge, Button, PageHeader, SectionCard, inputClass } from "../../../components/dashboard/ui";
import { useDocumentTitle } from "../../../lib/use-document-title";

type OwnerLookup = {
  owner: { id: string; name: string };
  stores: { id: string; displayName: string; status: string }[];
  grants: { id: string; amountXof: number; paymentReference: string; consumedEstablishmentId: string | null; consumedAt: string | null; revokedAt: string | null; createdAt: string }[];
};
type StoreSubs = {
  store: { id: string; displayName: string };
  entitlements: { plan: { planCode: string; state: string; graceEndsAt: string | null }; productLimit: number; photoLimit: number };
  subscriptions: { id: string; planCode: string; period: string; startsAt: string; endsAt: string; status: string; priceXof: number; paymentReference: string | null }[];
};

const T = (locale: Locale, fr: string, en: string, ar: string) => locale === "ar" ? ar : locale === "en" ? en : fr;
const money = (value: number, locale: Locale) => formatCurrency(locale, value);
const day = (iso: string, locale: Locale) => new Date(iso).toLocaleDateString(locale === "ar" ? "ar" : locale);

export const Route = createFileRoute("/$locale/admin/abonnements")({
  head: ({ params }) => {
    const locale = localeSchema.parse(params.locale);
    return { meta: [{ title: `${T(locale, "Abonnements et boutiques", "Subscriptions and stores", "الاشتراكات والمتاجر")} — UPK` }, { name: "robots", content: "noindex,nofollow" }] };
  },
  component: SubscriptionsPage,
});

async function call<TResult>(url: string, init?: RequestInit): Promise<TResult> {
  const response = await fetch(url, { credentials: "include", cache: "no-store", ...init });
  const data = await response.json().catch(() => ({})) as TResult & { message?: string };
  if (!response.ok) throw new Error(data.message ?? "Erreur");
  return data;
}
const post = (url: string, method: string, body: unknown) =>
  call<{ saved?: boolean }>(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function SubscriptionsPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle(T(locale, "Abonnements et boutiques — UPK", "Subscriptions and stores — UPK", "الاشتراكات والمتاجر — UPK"));
  const [email, setEmail] = useState("");
  const [lookup, setLookup] = useState<OwnerLookup | null>(null);
  const [storeId, setStoreId] = useState("");
  const [subs, setSubs] = useState<StoreSubs | null>(null);
  const [plan, setPlan] = useState<"essentiel" | "croissance" | "premium">("essentiel");
  const [period, setPeriod] = useState<"monthly" | "annual">("monthly");
  const [prices, setPrices] = useState<{ code: string; name: string; monthlyPriceXof: number; annualPriceXof: number; active: boolean }[]>([]);
  const [reference, setReference] = useState("");
  const [grantReference, setGrantReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Tarifs publiés : les montants affichés ici sont ceux que le serveur enregistrera.
  useEffect(() => {
    void call<{ config: { plans: typeof prices } }>("/api/admin/commercial-settings").then((data) => setPrices(data.config.plans)).catch(() => undefined);
  }, []);
  const priceOf = (code: string, mode: "monthly" | "annual") => {
    const item = prices.find((entry) => entry.code === code);
    return item ? (mode === "annual" ? item.annualPriceXof : item.monthlyPriceXof) : 0;
  };
  const priceLabel = (code: string, mode: "monthly" | "annual") => priceOf(code, mode) > 0 ? ` — ${formatCurrency(locale, priceOf(code, mode))}` : "";

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); setNotice(done); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Erreur"); }
    finally { setBusy(false); }
  }
  const loadOwner = (address = email) => call<OwnerLookup>(`/api/admin/store-grants?email=${encodeURIComponent(address.trim())}`).then(setLookup);
  const loadStore = (id: string) => call<StoreSubs>(`/api/admin/store-subscriptions?establishmentId=${encodeURIComponent(id)}`).then(setSubs);

  function search(event: FormEvent) {
    event.preventDefault();
    setSubs(null); setStoreId("");
    void run(async () => { await loadOwner(); }, "");
  }
  const unusedGrants = lookup?.grants.filter((grant) => !grant.consumedAt && !grant.revokedAt) ?? [];

  return (
    <AdminShell locale={locale} active="subscriptions">
      <div className="space-y-6">
        <PageHeader
          eyebrow="SUPER ADMIN"
          title={T(locale, "Abonnements et boutiques", "Subscriptions and stores", "الاشتراكات والمتاجر")}
          description={T(locale, "Enregistrez un paiement reçu hors ligne pour activer un abonnement ou autoriser une boutique supplémentaire. Chaque action est journalisée.", "Record an offline payment to activate a subscription or allow an extra store. Every action is logged.", "سجّل دفعة مستلمة خارج المنصة لتفعيل اشتراك أو السماح بمتجر إضافي. كل إجراء مسجَّل.")}
        />
        {error && <Alert tone="danger">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}

        <SectionCard title={T(locale, "Trouver le professionnel", "Find the professional", "البحث عن المهني")} icon="building">
          <form onSubmit={search} className="flex flex-wrap items-end gap-3">
            <label className="grid flex-1 gap-1 text-sm font-medium">{T(locale, "Adresse e-mail du compte", "Account e-mail", "بريد الحساب")}
              <input className={inputClass} type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <Button type="submit" disabled={busy}>{T(locale, "Rechercher", "Search", "بحث")}</Button>
          </form>
        </SectionCard>

        {lookup && (
          <>
            <SectionCard title={`${lookup.owner.name} — ${T(locale, "boutiques", "stores", "المتاجر")}`} icon="building">
              <div className="flex flex-wrap gap-2">
                {lookup.stores.map((store) => (
                  <button key={store.id} type="button" aria-pressed={storeId === store.id}
                    onClick={() => { setStoreId(store.id); setSubs(null); void run(() => loadStore(store.id), ""); }}
                    className={`min-h-10 rounded-full border px-4 text-sm font-semibold ${storeId === store.id ? "border-[var(--upk-primary)] bg-[var(--upk-primary)] text-white" : "border-[var(--upk-border)]"}`}>
                    {store.displayName} <Badge tone={store.status === "approved" ? "success" : "warning"}>{store.status}</Badge>
                  </button>
                ))}
              </div>
            </SectionCard>

            <SectionCard title={T(locale, "Boutique supplémentaire (paiement unique)", "Extra store (one-time payment)", "متجر إضافي (دفعة واحدة)")} icon="building">
              <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  await post("/api/admin/store-grants", "POST", { ownerId: lookup.owner.id, paymentReference: grantReference });
                  setGrantReference(""); await loadOwner();
                }, T(locale, "Autorisation accordée : le professionnel peut créer sa boutique.", "Granted: the professional can create the store.", "تم المنح: يمكن للمهني إنشاء المتجر."));
              }}>
                <label className="grid flex-1 gap-1 text-sm font-medium">{T(locale, "Référence du paiement reçu", "Payment reference", "مرجع الدفعة")}
                  <input className={inputClass} required minLength={3} maxLength={120} value={grantReference} onChange={(event) => setGrantReference(event.target.value)} />
                </label>
                <Button type="submit" disabled={busy}>{T(locale, "Accorder une boutique", "Grant a store", "منح متجر")}</Button>
              </form>
              <ul className="mt-3 space-y-1 text-sm">
                {lookup.grants.map((grant) => (
                  <li key={grant.id} className="flex flex-wrap items-center gap-2">
                    <span>{money(grant.amountXof, locale)} · {grant.paymentReference} · {day(grant.createdAt, locale)}</span>
                    <Badge tone={grant.consumedAt ? "success" : grant.revokedAt ? "danger" : "warning"}>
                      {grant.consumedAt ? T(locale, "utilisée", "used", "مستخدمة") : grant.revokedAt ? T(locale, "révoquée", "revoked", "ملغاة") : T(locale, "disponible", "available", "متاحة")}
                    </Badge>
                  </li>
                ))}
                {!lookup.grants.length && <li className="text-[var(--upk-muted-fg)]">{T(locale, "Aucune autorisation.", "No grants.", "لا توجد تراخيص.")}</li>}
              </ul>
              {unusedGrants.length > 0 && <p className="mt-2 text-xs text-[var(--upk-muted-fg)]">{T(locale, `${unusedGrants.length} autorisation(s) non utilisée(s).`, `${unusedGrants.length} unused grant(s).`, `${unusedGrants.length} ترخيص غير مستخدم.`)}</p>}
            </SectionCard>
          </>
        )}

        {subs && (
          <SectionCard title={`${subs.store.displayName} — ${T(locale, "abonnement", "subscription", "الاشتراك")}`} icon="settings">
            <p className="text-sm">
              {T(locale, "Formule actuelle : ", "Current plan: ", "الباقة الحالية: ")}<strong>{subs.entitlements.plan.planCode}</strong>
              {subs.entitlements.plan.state === "grace" && <> <Badge tone="warning">{T(locale, "période de grâce", "grace period", "فترة سماح")}</Badge></>}
              {" · "}{subs.entitlements.productLimit === 0 ? T(locale, "produits illimités", "unlimited products", "منتجات غير محدودة") : `${subs.entitlements.productLimit} ${T(locale, "produits", "products", "منتج")}`} · {subs.entitlements.photoLimit} {T(locale, "photos/produit", "photos/product", "صور/منتج")}
            </p>
            <form className="mt-4 grid gap-3 sm:grid-cols-4" onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                await post("/api/admin/store-subscriptions", "POST", { establishmentId: subs.store.id, planCode: plan, period, paymentReference: reference });
                setReference(""); await loadStore(subs.store.id);
              }, T(locale, "Abonnement activé.", "Subscription activated.", "تم تفعيل الاشتراك."));
            }}>
              <label className="grid gap-1 text-sm font-medium">{T(locale, "Formule", "Plan", "الباقة")}
                <select className={inputClass} value={plan} onChange={(event) => { const next = event.target.value as typeof plan; setPlan(next); if (priceOf(next, "annual") <= 0) setPeriod("monthly"); }}>
                  <option value="essentiel">Essentiel{priceLabel("essentiel", "monthly")}</option><option value="croissance">Croissance{priceLabel("croissance", "monthly")}</option><option value="premium">Premium{priceLabel("premium", "monthly")}</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium">{T(locale, "Période", "Period", "المدة")}
                <select className={inputClass} value={period} onChange={(event) => setPeriod(event.target.value as typeof period)}>
                  <option value="monthly">{T(locale, "Mensuel", "Monthly", "شهري")}</option>{priceOf(plan, "annual") > 0 && <option value="annual">{T(locale, "Annuel (12 mois)", "Annual (12 months)", "سنوي (12 شهرًا)")}{priceLabel(plan, "annual")}</option>}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium sm:col-span-2">{T(locale, "Référence du paiement reçu", "Payment reference", "مرجع الدفعة")}
                <input className={inputClass} required minLength={3} maxLength={120} value={reference} onChange={(event) => setReference(event.target.value)} />
              </label>
              <div className="sm:col-span-4"><Button type="submit" disabled={busy}>{T(locale, "Activer l'abonnement", "Activate subscription", "تفعيل الاشتراك")}</Button></div>
            </form>
            <ul className="mt-4 space-y-2 text-sm">
              {subs.subscriptions.map((sub) => (
                <li key={sub.id} className="flex flex-wrap items-center gap-2">
                  <span>{sub.planCode} · {sub.period === "annual" ? T(locale, "annuel", "annual", "سنوي") : T(locale, "mensuel", "monthly", "شهري")} · {day(sub.startsAt, locale)} → {day(sub.endsAt, locale)} · {money(sub.priceXof, locale)} · {sub.paymentReference}</span>
                  <Badge tone={sub.status === "active" ? "success" : "danger"}>{sub.status === "active" ? T(locale, "active", "active", "نشط") : T(locale, "annulée", "cancelled", "ملغى")}</Badge>
                  {sub.status === "active" && (
                    <button type="button" disabled={busy} className="text-xs font-semibold text-red-600" onClick={() => {
                      const reason = window.prompt(T(locale, "Motif de l'annulation (8 caractères minimum)", "Cancellation reason (min. 8 characters)", "سبب الإلغاء (8 أحرف على الأقل)"));
                      if (!reason) return;
                      void run(async () => { await post("/api/admin/store-subscriptions", "DELETE", { subscriptionId: sub.id, reason }); await loadStore(subs.store.id); },
                        T(locale, "Abonnement annulé (les données sont conservées).", "Subscription cancelled (data kept).", "أُلغي الاشتراك (البيانات محفوظة)."));
                    }}>{T(locale, "Annuler", "Cancel", "إلغاء")}</button>
                  )}
                </li>
              ))}
              {!subs.subscriptions.length && <li className="text-[var(--upk-muted-fg)]">{T(locale, "Aucun abonnement enregistré.", "No subscription.", "لا يوجد اشتراك.")}</li>}
            </ul>
          </SectionCard>
        )}
      </div>
    </AdminShell>
  );
}
