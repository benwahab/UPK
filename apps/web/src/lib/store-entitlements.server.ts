import { env } from "cloudflare:workers";
import {
  buildPublicProductVisibility,
  limitsForPlan,
  resolveEffectivePlan,
  type EffectivePlan,
  type PlanLimits,
  type StoreSubscription,
} from "@upk/domain";
import { getCommercialConfig } from "./commercial-config.server";

export type StoreEntitlements = {
  establishmentId: string;
  plan: EffectivePlan;
  productLimit: number;
  photoLimit: number;
  videoLimit: number;
};

type SubscriptionRow = {
  plan_code: "essentiel" | "croissance" | "premium";
  period: "monthly" | "annual";
  starts_at: string;
  ends_at: string;
  status: "active" | "cancelled";
};

/**
 * Droits effectifs d'une boutique : source unique pour tous les quotas.
 * Calculés côté serveur à partir de l'abonnement enregistré et de la configuration publiée ;
 * jamais à partir d'une valeur envoyée par le navigateur.
 */
export async function getStoreEntitlements(
  establishmentId: string,
  now: Date = new Date(),
): Promise<StoreEntitlements> {
  const [config, rows] = await Promise.all([
    getCommercialConfig(),
    env.DB.prepare(`
      SELECT plan_code, period, starts_at, ends_at, status
      FROM store_subscriptions
      WHERE establishment_id = ? AND status = 'active'
      ORDER BY ends_at DESC
      LIMIT 5
    `).bind(establishmentId).all<SubscriptionRow>(),
  ]);
  const nowIso = now.toISOString();
  let best: EffectivePlan | null = null;
  for (const row of rows.results ?? []) {
    const subscription: StoreSubscription = {
      planCode: row.plan_code,
      period: row.period,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      status: row.status,
    };
    const plan = resolveEffectivePlan(subscription, nowIso, config.gracePeriodDays);
    if (plan.state === "free") continue;
    const rank = (code: string) => (code === "premium" ? 3 : code === "croissance" ? 2 : code === "essentiel" ? 1 : 0);
    if (!best || rank(plan.planCode) > rank(best.planCode)) best = plan;
  }
  const effective: EffectivePlan = best ?? { planCode: "decouverte", state: "free", graceEndsAt: null };
  const plans: PlanLimits[] = config.plans.map((plan) => ({
    code: plan.code, productLimit: plan.productLimit, photoLimit: plan.photoLimit, videoLimit: plan.videoLimit,
  }));
  const limits = limitsForPlan(plans, effective.planCode);
  return {
    establishmentId,
    plan: effective,
    productLimit: limits.productLimit,
    photoLimit: limits.photoLimit,
    videoLimit: limits.videoLimit ?? 0,
  };
}

/** Condition SQL de visibilité publique d'un produit (voir `buildPublicProductVisibility`). */
export async function publicProductVisibility(alias: string): Promise<{ sql: string; params: (string | number)[] }> {
  const config = await getCommercialConfig();
  const limitOf = (code: string) => config.plans.find((plan) => plan.code === code)?.productLimit ?? 0;
  return buildPublicProductVisibility(alias, {
    limits: {
      decouverte: limitOf("decouverte") ?? 10,
      essentiel: limitOf("essentiel"),
      croissance: limitOf("croissance"),
      premium: limitOf("premium"),
    },
    graceDays: config.gracePeriodDays,
    nowIso: new Date().toISOString(),
  });
}
