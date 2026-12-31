/**
 * Configuration commerciale publiée par le Super Admin (tarifs, quotas, délai de grâce).
 * Source de vérité unique : le serveur, l'API d'administration et les tests utilisent ce module.
 * Logique pure, sans accès base.
 */
import type { PlanCode } from "./entitlements";

export type CommercialPlan = {
  code: PlanCode;
  name: string;
  monthlyPriceXof: number;
  /** 0 = pas d'offre annuelle pour cette formule. */
  annualPriceXof: number;
  /** 0 = illimité. */
  productLimit: number;
  photoLimit: number;
  /** Vidéos promotionnelles actives par boutique (0 = aucune). */
  videoLimit: number;
  /** Une formule inactive n'est plus proposée aux nouveaux abonnements ; les abonnés en cours gardent leurs droits. */
  active: boolean;
};

export type CommercialConfig = {
  plans: CommercialPlan[];
  extraStorePriceXof: number;
  gracePeriodDays: number;
};

/** Réduction annuelle décidée par le propriétaire : 500 FCFA par mois sur chaque formule payante. */
export const DEFAULT_ANNUAL_DISCOUNT_PER_MONTH_XOF = 500;

export function annualPriceWithDiscount(monthlyPriceXof: number, discountPerMonthXof = DEFAULT_ANNUAL_DISCOUNT_PER_MONTH_XOF): number {
  return Math.max(0, monthlyPriceXof - Math.max(0, discountPerMonthXof)) * 12;
}

export const PLAN_CODES: PlanCode[] = ["decouverte", "essentiel", "croissance", "premium"];

export const DEFAULT_COMMERCIAL_CONFIG: CommercialConfig = {
  plans: [
    { code: "decouverte", name: "Découverte", monthlyPriceXof: 0, annualPriceXof: 0, productLimit: 10, photoLimit: 1, videoLimit: 0, active: true },
    { code: "essentiel", name: "Essentiel", monthlyPriceXof: 2500, annualPriceXof: 24000, productLimit: 30, photoLimit: 2, videoLimit: 0, active: true },
    { code: "croissance", name: "Croissance", monthlyPriceXof: 10000, annualPriceXof: 114000, productLimit: 70, photoLimit: 2, videoLimit: 1, active: true },
    { code: "premium", name: "Premium", monthlyPriceXof: 20000, annualPriceXof: 234000, productLimit: 0, photoLimit: 3, videoLimit: 3, active: true },
  ],
  extraStorePriceXof: 5000,
  gracePeriodDays: 7,
};

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function parseSettings(candidate: Partial<CommercialConfig>): { extraStorePriceXof: number; gracePeriodDays: number } | null {
  if (!integer(candidate.extraStorePriceXof, 0, 1_000_000_000) || !integer(candidate.gracePeriodDays, 0, 30)) return null;
  return { extraStorePriceXof: candidate.extraStorePriceXof, gracePeriodDays: candidate.gracePeriodDays };
}

/**
 * Valide une configuration complète. Retourne `null` si une valeur est incohérente :
 * la configuration n'est alors jamais publiée ni appliquée.
 */
export function parseCommercialConfig(value: unknown): CommercialConfig | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<CommercialConfig>;
  if (!Array.isArray(candidate.plans) || candidate.plans.length !== PLAN_CODES.length) return null;
  const plans: CommercialPlan[] = [];
  for (let index = 0; index < PLAN_CODES.length; index += 1) {
    const plan = candidate.plans[index] as Partial<CommercialPlan> | undefined;
    const fallback = DEFAULT_COMMERCIAL_CONFIG.plans[index];
    if (!plan || !fallback || plan.code !== fallback.code || plan.name !== fallback.name || typeof plan.active !== "boolean") return null;
    if (!integer(plan.monthlyPriceXof, 0, 1_000_000_000) || !integer(plan.annualPriceXof, 0, 1_000_000_000) ||
        !integer(plan.productLimit, 0, 1_000_000) || !integer(plan.photoLimit, 1, 10) || !integer(plan.videoLimit, 0, 10)) return null;
    if (plan.code === "decouverte") {
      // La formule gratuite est le socle : toujours active, gratuite, avec un plafond de produits défini.
      if (!plan.active || plan.monthlyPriceXof !== 0 || plan.annualPriceXof !== 0 || plan.productLimit < 1) return null;
    } else {
      if (plan.monthlyPriceXof < 1) return null;
      // Une offre annuelle ne peut jamais coûter plus que 12 mois.
      if (plan.annualPriceXof > plan.monthlyPriceXof * 12) return null;
    }
    plans.push({
      code: plan.code, name: plan.name, monthlyPriceXof: plan.monthlyPriceXof, annualPriceXof: plan.annualPriceXof,
      productLimit: plan.productLimit, photoLimit: plan.photoLimit, videoLimit: plan.videoLimit, active: plan.active,
    });
  }
  const settings = parseSettings(candidate);
  return settings ? { plans, ...settings } : null;
}

/**
 * Lit une configuration déjà enregistrée. Une ancienne configuration (sans quota vidéo) garde son
 * délai de grâce et le prix de la boutique supplémentaire, mais reprend les formules par défaut :
 * ses tarifs et quotas étaient imposés par le code, pas choisis par le Super Admin.
 */
export function readStoredCommercialConfig(value: unknown): CommercialConfig {
  const strict = parseCommercialConfig(value);
  if (strict) return strict;
  if (value && typeof value === "object") {
    const settings = parseSettings(value as Partial<CommercialConfig>);
    if (settings) return { plans: DEFAULT_COMMERCIAL_CONFIG.plans.map((plan) => ({ ...plan })), ...settings };
  }
  return DEFAULT_COMMERCIAL_CONFIG;
}
