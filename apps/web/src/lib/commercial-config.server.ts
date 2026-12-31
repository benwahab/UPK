import { env } from "cloudflare:workers";

export type CommercialPlanCode = "decouverte" | "essentiel" | "croissance" | "premium";
export type CommercialPlan = {
  code: CommercialPlanCode;
  name: string;
  monthlyPriceXof: number;
  annualPriceXof: number;
  productLimit: number;
  photoLimit: number;
  active: boolean;
};
export type CommercialConfig = {
  plans: CommercialPlan[];
  extraStorePriceXof: number;
  gracePeriodDays: number;
};

export const DEFAULT_COMMERCIAL_CONFIG: CommercialConfig = {
  plans: [
    { code: "decouverte", name: "Découverte", monthlyPriceXof: 0, annualPriceXof: 0, productLimit: 10, photoLimit: 1, active: true },
    { code: "essentiel", name: "Essentiel", monthlyPriceXof: 2500, annualPriceXof: 30000, productLimit: 30, photoLimit: 2, active: true },
    { code: "croissance", name: "Croissance", monthlyPriceXof: 10000, annualPriceXof: 120000, productLimit: 70, photoLimit: 2, active: true },
    { code: "premium", name: "Premium", monthlyPriceXof: 20000, annualPriceXof: 0, productLimit: 0, photoLimit: 3, active: true },
  ],
  extraStorePriceXof: 5000,
  gracePeriodDays: 7,
};

const CONFIG_ID = "commercial_pricing";

const PUBLISHED_LIMITS = {
  decouverte: { productLimit: 10, photoLimit: 1 },
  essentiel: { productLimit: 30, photoLimit: 2 },
  croissance: { productLimit: 70, photoLimit: 2 },
  premium: { productLimit: 0, photoLimit: 3 },
} as const;

function applyPublishedLimits(config: CommercialConfig): CommercialConfig {
  return { ...config, plans: config.plans.map((plan) => ({ ...plan, ...PUBLISHED_LIMITS[plan.code] })) };
}

function isValidConfig(value: unknown): value is CommercialConfig {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<CommercialConfig>;
  if (!Array.isArray(candidate.plans) || candidate.plans.length !== 4) return false;
  const expected = DEFAULT_COMMERCIAL_CONFIG.plans;
  for (let i = 0; i < expected.length; i += 1) {
    const plan = candidate.plans[i] as Partial<CommercialPlan> | undefined;
    const fallback = expected[i];
    if (!plan || !fallback || plan.code !== fallback.code || plan.name !== fallback.name ||
      typeof plan.active !== "boolean" ||
      !Number.isSafeInteger(plan.monthlyPriceXof) || (plan.monthlyPriceXof ?? -1) < 0 ||
      !Number.isSafeInteger(plan.annualPriceXof) || (plan.annualPriceXof ?? -1) < 0 ||
      (plan.code === "premium" ? plan.monthlyPriceXof !== 20000 || plan.annualPriceXof !== 0 : plan.code !== "decouverte" && plan.annualPriceXof !== (plan.monthlyPriceXof ?? 0) * 12) ||
      (plan.code === "decouverte" && (plan.monthlyPriceXof !== 0 || plan.annualPriceXof !== 0 || !plan.active)) ||
      !Number.isSafeInteger(plan.productLimit) || (plan.productLimit ?? -1) < 0 ||
      !Number.isSafeInteger(plan.photoLimit) || (plan.photoLimit ?? 0) < 1 || (plan.photoLimit ?? 0) > 10) return false;
  }
  return Number.isSafeInteger(candidate.extraStorePriceXof) && (candidate.extraStorePriceXof ?? -1) >= 0 &&
    Number.isSafeInteger(candidate.gracePeriodDays) && (candidate.gracePeriodDays ?? -1) >= 0;
}

/** Source de vérité serveur des paramètres commerciaux publiés par le Super Admin. */
export async function getCommercialConfig(): Promise<CommercialConfig> {
  const row = await env.DB.prepare("SELECT content_json FROM site_content WHERE id = ?")
    .bind(CONFIG_ID).first<{ content_json: string }>();
  if (!row?.content_json) return DEFAULT_COMMERCIAL_CONFIG;
  try {
    const stored = JSON.parse(row.content_json) as { config?: unknown };
    return isValidConfig(stored.config)
      ? applyPublishedLimits(stored.config)
      : DEFAULT_COMMERCIAL_CONFIG;
  } catch {
    return DEFAULT_COMMERCIAL_CONFIG;
  }
}
