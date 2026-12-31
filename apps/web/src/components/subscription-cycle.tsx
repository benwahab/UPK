import { describeSubscriptionCycle, type EffectivePlan, type PlanCode } from "@upk/domain";
import { Alert } from "./dashboard/ui";

type Locale = "fr" | "en" | "ar";

export type SubscriptionCycleData = {
  planName: string;
  currentPlan: { planCode: string; state: string; graceEndsAt: string | null };
  currentSubscription: { startsAt: string; endsAt: string; period: string } | null;
  gracePeriodDays: number;
  /** Heure du serveur : évite de se fier à l'horloge du téléphone. */
  serverNow?: string;
};

const TEXT = {
  fr: {
    current: "Formule actuellement appliquée à cette boutique",
    state: "État",
    free: "Gratuite", active: "Active", soon: "Bientôt échue", grace: "Période de grâce",
    start: "Début", end: "Fin de période", graceEnd: "Retour à Découverte", periodMonthly: "Abonnement mensuel", periodAnnual: "Abonnement annuel",
    daysLeft: (n: number) => (n === 0 ? "Se termine aujourd'hui" : n === 1 ? "Il reste 1 jour" : `Il reste ${n} jours`),
    graceLeft: (n: number) => (n === 0 ? "Dernier jour de grâce" : n === 1 ? "Retour à Découverte dans 1 jour" : `Retour à Découverte dans ${n} jours`),
    freeText: "Cette boutique utilise la formule gratuite. Aucune échéance.",
    bannerSoon: (n: number, name: string) => `Votre formule ${name} se termine ${n === 0 ? "aujourd'hui" : n === 1 ? "demain" : `dans ${n} jours`}. Contactez UPK pour la renouveler.`,
    bannerGrace: (n: number, name: string) => `Votre formule ${name} est terminée. Vos droits sont conservés ${n === 0 ? "jusqu'à aujourd'hui" : `encore ${n} jour(s)`}, puis la boutique reviendra à Découverte. Aucun produit ni aucune photo ne sera supprimé.`,
    note: "À la fin de la période de grâce, la boutique revient à Découverte : vos produits, photos et données sont conservés ; seuls les plus anciens produits dans la limite de Découverte restent visibles du public.",
  },
  en: {
    current: "Plan currently applied to this store",
    state: "Status",
    free: "Free", active: "Active", soon: "Ending soon", grace: "Grace period",
    start: "Start", end: "End of period", graceEnd: "Back to Discovery", periodMonthly: "Monthly subscription", periodAnnual: "Annual subscription",
    daysLeft: (n: number) => (n === 0 ? "Ends today" : n === 1 ? "1 day left" : `${n} days left`),
    graceLeft: (n: number) => (n === 0 ? "Last day of grace" : n === 1 ? "Back to Discovery in 1 day" : `Back to Discovery in ${n} days`),
    freeText: "This store is on the free plan. No expiry date.",
    bannerSoon: (n: number, name: string) => `Your ${name} plan ends ${n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`}. Contact UPK to renew it.`,
    bannerGrace: (n: number, name: string) => `Your ${name} plan has ended. Your benefits are kept ${n === 0 ? "until today" : `for ${n} more day(s)`}, then the store goes back to Discovery. No product or photo will be deleted.`,
    note: "At the end of the grace period the store goes back to Discovery: your products, photos and data are kept; only the oldest products within the Discovery limit stay publicly visible.",
  },
  ar: {
    current: "الباقة المطبّقة حاليًا على هذا المتجر",
    state: "الحالة",
    free: "مجانية", active: "فعّالة", soon: "تنتهي قريبًا", grace: "فترة السماح",
    start: "البداية", end: "نهاية الفترة", graceEnd: "العودة إلى «اكتشاف»", periodMonthly: "اشتراك شهري", periodAnnual: "اشتراك سنوي",
    daysLeft: (n: number) => (n === 0 ? "تنتهي اليوم" : n === 1 ? "بقي يوم واحد" : `بقي ${n} أيام`),
    graceLeft: (n: number) => (n === 0 ? "آخر يوم من فترة السماح" : n === 1 ? "العودة إلى «اكتشاف» بعد يوم" : `العودة إلى «اكتشاف» بعد ${n} أيام`),
    freeText: "يستخدم هذا المتجر الباقة المجانية. لا يوجد تاريخ انتهاء.",
    bannerSoon: (n: number, name: string) => `تنتهي باقتك ${name} ${n === 0 ? "اليوم" : n === 1 ? "غدًا" : `خلال ${n} أيام`}. تواصل مع UPK لتجديدها.`,
    bannerGrace: (n: number, name: string) => `انتهت باقتك ${name}. تبقى مزاياك ${n === 0 ? "حتى اليوم" : `${n} يوم(أيام) أخرى`} ثم يعود المتجر إلى «اكتشاف». لن يُحذف أي منتج أو صورة.`,
    note: "عند انتهاء فترة السماح يعود المتجر إلى «اكتشاف»: تبقى منتجاتك وصورك وبياناتك، ويظهر للعموم فقط أقدم المنتجات ضمن حد «اكتشاف».",
  },
} as const;

function cycleOf(data: SubscriptionCycleData) {
  const plan: EffectivePlan = {
    planCode: data.currentPlan.planCode as PlanCode,
    state: data.currentPlan.state === "paid" || data.currentPlan.state === "grace" ? data.currentPlan.state : "free",
    graceEndsAt: data.currentPlan.graceEndsAt,
  };
  return describeSubscriptionCycle(plan, data.currentSubscription, data.serverNow ?? new Date().toISOString());
}

/** Bandeau affiché sur toutes les pages du dashboard quand l'échéance approche ou que la grâce a commencé. */
export function SubscriptionBanner({ locale, data }: { locale: Locale; data: SubscriptionCycleData }) {
  const t = TEXT[locale];
  const cycle = cycleOf(data);
  if (cycle.phase === "expiring_soon" && cycle.daysLeft !== null) return <Alert tone="warning">{t.bannerSoon(cycle.daysLeft, data.planName)}</Alert>;
  if (cycle.phase === "grace" && cycle.graceDaysLeft !== null) return <Alert tone="danger">{t.bannerGrace(cycle.graceDaysLeft, data.planName)}</Alert>;
  return null;
}

export function SubscriptionCycleCard({ locale, data }: { locale: Locale; data: SubscriptionCycleData }) {
  const t = TEXT[locale];
  const cycle = cycleOf(data);
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale);
  const label = cycle.phase === "free" ? t.free : cycle.phase === "active" ? t.active : cycle.phase === "expiring_soon" ? t.soon : t.grace;
  const tone = cycle.phase === "grace" ? "text-red-700" : cycle.phase === "expiring_soon" ? "text-amber-700" : cycle.phase === "active" ? "text-emerald-700" : "";
  const sub = data.currentSubscription;
  return (
    <div className="rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-muted)] p-4">
      <p className="text-sm text-[var(--upk-muted-fg)]">{t.current}</p>
      <p className="mt-1 text-xl font-bold">{data.planName}</p>
      <p className="mt-1 text-sm">{t.state} : <strong className={tone}>{label}</strong></p>
      {cycle.phase === "free" && <p className="mt-2 text-sm text-[var(--upk-muted-fg)]">{t.freeText}</p>}
      {sub && cycle.phase !== "free" && (
        <>
          <p className="mt-1 text-xs text-[var(--upk-muted-fg)]">{sub.period === "annual" ? t.periodAnnual : t.periodMonthly}</p>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-[var(--upk-muted-fg)]">{t.start}</dt><dd className="font-semibold">{date(sub.startsAt)}</dd></div>
            <div><dt className="text-xs text-[var(--upk-muted-fg)]">{t.end}</dt><dd className="font-semibold">{date(sub.endsAt)}</dd></div>
            {data.currentPlan.graceEndsAt && <div><dt className="text-xs text-[var(--upk-muted-fg)]">{t.graceEnd} ({data.gracePeriodDays} j)</dt><dd className="font-semibold">{date(data.currentPlan.graceEndsAt)}</dd></div>}
          </dl>
          <p className={`mt-3 text-sm font-bold ${tone}`}>
            {cycle.phase === "grace" && cycle.graceDaysLeft !== null ? t.graceLeft(cycle.graceDaysLeft) : cycle.daysLeft !== null ? t.daysLeft(cycle.daysLeft) : ""}
          </p>
          <p className="mt-2 text-xs text-[var(--upk-muted-fg)]">{t.note}</p>
        </>
      )}
    </div>
  );
}
