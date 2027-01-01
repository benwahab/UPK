import { useState } from "react";
import { formatCurrency } from "@upk/i18n";

type Locale = "fr" | "en" | "ar";
export type PlanView = { code: string; name: string; monthlyPriceXof: number; annualPriceXof: number; productLimit: number; photoLimit: number; videoLimit?: number };

const PLAN_ORDER = ["decouverte", "essentiel", "croissance", "premium"];
const HIGHLIGHT = "croissance";
// Les quotas (produits, photos, vidéos) viennent de la configuration publiée par le Super Admin.

const TEXT = {
  fr: {
    kicker: "Abonnements UPK",
    headline: "Plus de produits, plus de photos, plus de clients qui vous trouvent.",
    sub: "Choisissez la formule qui fait grandir votre boutique. Vos produits sont toujours conservés, et vous changez de formule quand vous voulez.",
    chips: ["Prix en FCFA, sans frais cachés", "{grace} jours de grâce à la fin", "Produits jamais supprimés"],
    monthly: "Mensuel", annual: "Annuel", perMonth: "par mois", perYear: "par an", save: (amount: string, pct: string) => `−${pct} % · vous économisez ${amount}`, free: "Gratuit", forever: "Sans abonnement payant",
    current: "Formule actuelle", recommended: "Recommandé",
    choose: (name: string) => `Choisir ${name}`, stay: "Votre formule", start: "Formule de départ",
    taglines: { decouverte: "Pour démarrer", essentiel: "Pour présenter l'essentiel", croissance: "Pour vendre plus", premium: "Pour tout montrer" } as Record<string, string>,
    products: (n: number) => (n === 0 ? "Produits actifs illimités" : `Jusqu'à ${n} produits actifs`),
    photos: (n: number) => `${n} photo${n > 1 ? "s" : ""} par produit`,
    videos: (n: number) => `${n} vidéo${n > 1 ? "s" : ""} promotionnelle${n > 1 ? "s" : ""} sur l'accueil`,
    secondStore: "Création de la 2e boutique offerte",
    catalog: "Catalogue, prix, stock et disponibilités",
    annualOnlyMonthly: "Facturation mensuelle uniquement",
    faqTitle: "Vos questions",
    faq: [
      ["Que se passe-t-il quand mon abonnement se termine ?", "Vous gardez vos droits pendant {grace} jours de grâce. Ensuite la boutique revient à Découverte : vos produits, photos et données sont conservés, mais seuls les plus anciens produits dans la limite de Découverte restent visibles du public. Ils réapparaissent avec un nouvel abonnement."],
      ["Comment activer ou renouveler un abonnement ?", "Le renouvellement est manuel : vous payez de nouveau à chaque échéance, et un rappel s'affiche dans votre tableau de bord. Tant que le paiement en ligne n'est pas ouvert, contactez UPK : l'activation se fait après vérification du paiement."],
      ["Les formules valent-elles pour toutes mes boutiques ?", "Non, chaque boutique a sa propre formule et ses propres limites. Avec Premium actif, la création de votre deuxième boutique est offerte, mais elle démarre en Découverte."],
      ["Puis-je rester gratuit ?", "Oui. Découverte reste gratuite, sans limite de durée, avec {freeProducts} produits actifs et {freePhotos} photo(s) par produit."],
    ] as [string, string][],
  },
  en: {
    kicker: "UPK plans",
    headline: "More products, more photos, more customers who find you.",
    sub: "Pick the plan that grows your store. Your products are always kept, and you can change plan whenever you want.",
    chips: ["Prices in FCFA, no hidden fees", "{grace} days of grace at the end", "Products never deleted"],
    monthly: "Monthly", annual: "Annual", perMonth: "per month", perYear: "per year", save: (amount: string, pct: string) => `−${pct}% · you save ${amount}`, free: "Free", forever: "No paid subscription",
    current: "Current plan", recommended: "Recommended",
    choose: (name: string) => `Choose ${name}`, stay: "Your plan", start: "Starter plan",
    taglines: { decouverte: "To get started", essentiel: "To show the essentials", croissance: "To sell more", premium: "To show everything" } as Record<string, string>,
    products: (n: number) => (n === 0 ? "Unlimited active products" : `Up to ${n} active products`),
    photos: (n: number) => `${n} photo${n > 1 ? "s" : ""} per product`,
    videos: (n: number) => `${n} promotional video${n > 1 ? "s" : ""} on the home page`,
    secondStore: "Creation of the 2nd store is free",
    catalog: "Catalogue, prices, stock and availability",
    annualOnlyMonthly: "Monthly billing only",
    faqTitle: "Your questions",
    faq: [
      ["What happens when my plan ends?", "You keep your benefits for {grace} days of grace. Then the store goes back to Discovery: your products, photos and data are kept, but only the oldest products within the Discovery limit stay publicly visible. They come back with a new plan."],
      ["How do I activate or renew a plan?", "Renewal is manual: you pay again at each due date, with a reminder in your dashboard. Until online payment opens, contact UPK: the plan is activated after the payment is checked."],
      ["Do plans apply to all my stores?", "No, each store has its own plan and limits. With an active Premium, creating your second store is free, but it starts on Discovery."],
      ["Can I stay free?", "Yes. Discovery stays free with no time limit, with {freeProducts} active products and {freePhotos} photo(s) per product."],
    ] as [string, string][],
  },
  ar: {
    kicker: "اشتراكات UPK",
    headline: "منتجات أكثر، صور أكثر، وعملاء أكثر يجدونك.",
    sub: "اختر الباقة التي تُنمّي متجرك. تبقى منتجاتك محفوظة دائمًا ويمكنك تغيير الباقة متى شئت.",
    chips: ["الأسعار بالفرنك CFA دون رسوم خفية", "{grace} أيام سماح عند الانتهاء", "لا تُحذف المنتجات أبدًا"],
    monthly: "شهري", annual: "سنوي", perMonth: "شهريًا", perYear: "سنويًا", save: (amount: string, pct: string) => `${pct}٪− · توفّر ${amount}`, free: "مجاني", forever: "بدون اشتراك مدفوع",
    current: "الباقة الحالية", recommended: "موصى بها",
    choose: (name: string) => `اختر ${name}`, stay: "باقتك", start: "باقة البداية",
    taglines: { decouverte: "للبداية", essentiel: "لعرض الأساسيات", croissance: "لبيع أكثر", premium: "لعرض كل شيء" } as Record<string, string>,
    products: (n: number) => (n === 0 ? "منتجات فعّالة غير محدودة" : `حتى ${n} منتجًا فعّالًا`),
    photos: (n: number) => `${n} صورة لكل منتج`,
    videos: (n: number) => `${n} فيديو ترويجي في الصفحة الرئيسية`,
    secondStore: "إنشاء المتجر الثاني مجانًا",
    catalog: "الكتالوج والأسعار والمخزون والتوفر",
    annualOnlyMonthly: "فوترة شهرية فقط",
    faqTitle: "أسئلتك",
    faq: [
      ["ماذا يحدث عند انتهاء اشتراكي؟", "تحتفظ بمزاياك خلال {grace} أيام سماح. بعدها يعود المتجر إلى «اكتشاف»: تبقى منتجاتك وصورك وبياناتك محفوظة، لكن يظهر للعموم فقط أقدم المنتجات ضمن حد «اكتشاف». وتعود بالظهور مع اشتراك جديد."],
      ["كيف أفعّل اشتراكًا أو أجدده؟", "التجديد يدوي: تدفع من جديد عند كل استحقاق مع تذكير في لوحة التحكم. إلى أن يُفتح الدفع عبر الإنترنت تواصل مع UPK: يتم التفعيل بعد التحقق من الدفع."],
      ["هل تسري الباقات على كل متاجري؟", "لا، لكل متجر باقته وحدوده. مع Premium فعّال يكون إنشاء متجرك الثاني مجانًا، لكنه يبدأ في «اكتشاف»."],
      ["هل يمكنني البقاء مجانًا؟", "نعم. «اكتشاف» يبقى مجانيًا دون مدة محددة، مع {freeProducts} منتجات فعّالة و{freePhotos} صورة لكل منتج."],
    ] as [string, string][],
  },
} as const;

function Check({ dark }: { dark?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" className={dark ? "mt-0.5 shrink-0 text-white" : "mt-0.5 shrink-0 text-[var(--upk-primary)]"}>
      <circle cx="10" cy="10" r="9" fill="currentColor" opacity={dark ? 0.25 : 0.12} />
      <path d="M6 10.5l2.7 2.7L14 7.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Page d'offres : titre qui motive, cartes comparables, formule recommandée mise en avant, questions fréquentes. */
export function SubscriptionPlans({ locale, plans, currentPlanCode, paymentAnchor, graceDays, onChoose }: {
  locale: Locale; plans: PlanView[]; currentPlanCode: string; paymentAnchor: string; graceDays: number; onChoose?: (planCode: string) => void;
}) {
  const base = TEXT[locale];
  const free = plans.find((plan) => plan.code === "decouverte");
  // Les chiffres du texte (délai de grâce, quotas gratuits) viennent de la configuration publiée.
  const fill = (text: string) => text.replaceAll("{grace}", String(graceDays)).replaceAll("{freeProducts}", String(free?.productLimit ?? 10)).replaceAll("{freePhotos}", String(free?.photoLimit ?? 1));
  const t = { ...base, chips: base.chips.map(fill), faq: base.faq.map(([question, answer]) => [fill(question), fill(answer)] as [string, string]) };
  const [period, setPeriod] = useState<"monthly" | "annual">("monthly");
  const ordered = [...plans].sort((a, b) => PLAN_ORDER.indexOf(a.code) - PLAN_ORDER.indexOf(b.code));
  return (
    <div className="grid gap-6">
      <section className="rounded-3xl bg-gradient-to-br from-[var(--upk-primary)] to-[#7a0a24] p-6 text-white shadow-lg">
        <p className="text-xs font-bold uppercase tracking-wider opacity-80">{t.kicker}</p>
        <h2 className="mt-2 text-2xl font-extrabold leading-tight sm:text-3xl">{t.headline}</h2>
        <p className="mt-2 max-w-2xl text-sm opacity-90">{t.sub}</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {t.chips.map((chip) => <li key={chip} className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{chip}</li>)}
        </ul>
      </section>

      <div className="flex justify-center">
        <div role="group" className="inline-flex rounded-full border border-[var(--upk-border)] bg-[var(--upk-card)] p-1">
          {(["monthly", "annual"] as const).map((value) => (
            <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}
              className={`min-h-10 rounded-full px-5 text-sm font-bold transition ${period === value ? "bg-[var(--upk-primary)] text-white" : "text-[var(--upk-muted-fg)]"}`}>
              {value === "monthly" ? t.monthly : t.annual}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ordered.map((plan) => {
          const highlighted = plan.code === HIGHLIGHT;
          const isCurrent = plan.code === currentPlanCode;
          const paid = plan.monthlyPriceXof > 0;
          const annualAvailable = plan.annualPriceXof > 0;
          const showAnnual = period === "annual" && annualAvailable;
          const videos = plan.videoLimit ?? 0;
          const savings = showAnnual ? plan.monthlyPriceXof * 12 - plan.annualPriceXof : 0;
          const discountPct = savings > 0 ? Math.round((savings / (plan.monthlyPriceXof * 12)) * 1000) / 10 : 0;
          const surface = highlighted ? "border-transparent bg-[#16161d] text-white shadow-xl" : "border-[var(--upk-border)] bg-[var(--upk-card)]";
          const muted = highlighted ? "text-white/70" : "text-[var(--upk-muted-fg)]";
          return (
            <article key={plan.code} className={`relative flex flex-col gap-4 rounded-3xl border p-5 ${surface} ${highlighted ? "xl:-my-2" : ""}`}>
              {highlighted && <span className="absolute -top-3 start-5 rounded-full bg-[var(--upk-primary)] px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white">{t.recommended}</span>}
              <div>
                <h3 className="text-xl font-extrabold">{plan.name}</h3>
                <p className={`text-sm ${muted}`}>{t.taglines[plan.code] ?? ""}</p>
              </div>
              <div>
                <p className="text-3xl font-extrabold tabular-nums">{paid ? formatCurrency(locale, showAnnual ? plan.annualPriceXof : plan.monthlyPriceXof) : t.free}</p>
                <p className={`text-xs ${muted}`}>
                  {!paid ? t.forever : showAnnual ? `${t.perYear}${savings > 0 ? ` · ${t.save(formatCurrency(locale, savings), String(discountPct))}` : ""}` : period === "annual" && !annualAvailable ? `${t.perMonth} · ${t.annualOnlyMonthly}` : t.perMonth}
                </p>
              </div>
              <ul className="grid gap-2 text-sm">
                <li className="flex gap-2"><Check dark={highlighted} />{t.products(plan.productLimit)}</li>
                <li className="flex gap-2"><Check dark={highlighted} />{t.photos(plan.photoLimit)}</li>
                {videos && <li className="flex gap-2"><Check dark={highlighted} />{t.videos(videos)}</li>}
                {plan.code === "premium" && <li className="flex gap-2"><Check dark={highlighted} />{t.secondStore}</li>}
                <li className="flex gap-2"><Check dark={highlighted} />{t.catalog}</li>
              </ul>
              <div className="mt-auto pt-2">
                {isCurrent ? (
                  <span className={`flex min-h-12 items-center justify-center rounded-full border px-4 text-sm font-bold ${highlighted ? "border-white/40" : "border-[var(--upk-border)] text-[var(--upk-muted-fg)]"}`}>{t.current}</span>
                ) : paid ? (
                  <a href={`#${paymentAnchor}`} onClick={() => onChoose?.(plan.code)}
                    className={`flex min-h-12 items-center justify-center rounded-full px-4 text-sm font-bold transition active:scale-95 ${highlighted ? "bg-[var(--upk-primary)] text-white" : "border border-[var(--upk-primary)] text-[var(--upk-primary-text)]"}`}>
                    {t.choose(plan.name)}
                  </a>
                ) : (
                  <span className={`flex min-h-12 items-center justify-center rounded-full px-4 text-sm ${muted}`}>{t.start}</span>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <section aria-label={t.faqTitle} className="grid gap-2">
        <h3 className="text-lg font-extrabold">{t.faqTitle}</h3>
        {t.faq.map(([question, answer]) => (
          <details key={question} className="group rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold">
              {question}<span aria-hidden="true" className="text-[var(--upk-primary)] transition group-open:rotate-45">＋</span>
            </summary>
            <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{answer}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
