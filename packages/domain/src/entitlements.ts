/**
 * Droits commerciaux d'une boutique (modèle économique UPK, avenant n°2 du 2026-12-27).
 * Logique pure, sans accès base : le serveur fournit l'abonnement et la configuration publiée.
 * Niger = UTC+1 sans changement d'heure (Africa/Niamey) ; les dates sont stockées en ISO UTC.
 */

export type PlanCode = "decouverte" | "essentiel" | "croissance" | "premium";
export type BillingPeriod = "monthly" | "annual";

export type PlanLimits = {
  code: PlanCode;
  productLimit: number;
  photoLimit: number;
  /** Vidéos promotionnelles actives (0 = aucune). Optionnel pour les anciens appelants : 0. */
  videoLimit?: number;
};

export type StoreSubscription = {
  planCode: PlanCode;
  period: BillingPeriod;
  /** Début ISO (inclus). */
  startsAt: string;
  /** Fin de période ISO (exclue). */
  endsAt: string;
  status: "active" | "cancelled";
};

export type EffectivePlan = {
  planCode: PlanCode;
  /** « paid » tant que l'abonnement est valide ou en période de grâce, sinon « free ». */
  state: "free" | "paid" | "grace";
  /** Fin de la période de grâce, si un abonnement a été appliqué. */
  graceEndsAt: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Ajoute des mois calendaires en UTC, en ramenant le jour au dernier jour du mois d'arrivée si besoin. */
export function addCalendarMonths(startIso: string, months: number): string {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime()) || !Number.isInteger(months) || months < 0) {
    throw new Error("Date ou durée invalide.");
  }
  const target = new Date(Date.UTC(
    start.getUTCFullYear(), start.getUTCMonth() + months, 1,
    start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds(), start.getUTCMilliseconds(),
  ));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(start.getUTCDate(), lastDay));
  return target.toISOString();
}

export function subscriptionEnd(startIso: string, period: BillingPeriod): string {
  return addCalendarMonths(startIso, period === "annual" ? 12 : 1);
}

/**
 * Plan réellement applicable à l'instant `nowIso`.
 * - avant la fin de période : plan payant ;
 * - jusqu'à `graceDays` jours après la fin : plan payant (grâce) ;
 * - ensuite, ou sans abonnement, ou abonnement annulé : Découverte.
 */
export function resolveEffectivePlan(
  subscription: StoreSubscription | null,
  nowIso: string,
  graceDays: number,
): EffectivePlan {
  const free: EffectivePlan = { planCode: "decouverte", state: "free", graceEndsAt: null };
  if (!subscription || subscription.status !== "active" || subscription.planCode === "decouverte") return free;
  const now = new Date(nowIso).getTime();
  const start = new Date(subscription.startsAt).getTime();
  const end = new Date(subscription.endsAt).getTime();
  if (Number.isNaN(now) || Number.isNaN(start) || Number.isNaN(end)) return free;
  if (now < start) return free;
  const graceEnd = end + Math.max(0, graceDays) * DAY_MS;
  const graceEndsAt = new Date(graceEnd).toISOString();
  if (now < end) return { planCode: subscription.planCode, state: "paid", graceEndsAt };
  if (now < graceEnd) return { planCode: subscription.planCode, state: "grace", graceEndsAt };
  return free;
}

export type SubscriptionCyclePhase = "free" | "active" | "expiring_soon" | "grace";
export type SubscriptionCycle = {
  phase: SubscriptionCyclePhase;
  /** Jours entiers restants avant la fin de période (arrondi au-dessus), `null` hors période payante. */
  daysLeft: number | null;
  /** Jours entiers restants avant le retour à Découverte, `null` hors période de grâce. */
  graceDaysLeft: number | null;
};

/** Nombre de jours avant l'échéance à partir duquel on prévient le professionnel. */
export const SUBSCRIPTION_EXPIRY_WARNING_DAYS = 7;

/**
 * Lecture du cycle d'abonnement pour l'affichage : gratuit → actif → bientôt échu → grâce → retour à Découverte.
 * Ne calcule aucun droit : les droits viennent de `resolveEffectivePlan`.
 */
export function describeSubscriptionCycle(
  plan: EffectivePlan,
  subscription: { endsAt: string } | null,
  nowIso: string,
  warningDays: number = SUBSCRIPTION_EXPIRY_WARNING_DAYS,
): SubscriptionCycle {
  const now = new Date(nowIso).getTime();
  if (plan.state === "free" || Number.isNaN(now)) return { phase: "free", daysLeft: null, graceDaysLeft: null };
  if (plan.state === "grace") {
    const graceEnd = plan.graceEndsAt ? new Date(plan.graceEndsAt).getTime() : Number.NaN;
    const graceDaysLeft = Number.isNaN(graceEnd) ? null : Math.max(0, Math.ceil((graceEnd - now) / DAY_MS));
    return { phase: "grace", daysLeft: null, graceDaysLeft };
  }
  const end = subscription ? new Date(subscription.endsAt).getTime() : Number.NaN;
  if (Number.isNaN(end)) return { phase: "active", daysLeft: null, graceDaysLeft: null };
  const daysLeft = Math.max(0, Math.ceil((end - now) / DAY_MS));
  return { phase: daysLeft <= warningDays ? "expiring_soon" : "active", daysLeft, graceDaysLeft: null };
}

/** Nombre maximal de vidéos promotionnelles actives par boutique, selon la configuration publiée. */
export function promotionalVideoLimitForPlan(plans: PlanLimits[], code: PlanCode): number {
  return Math.max(0, plans.find((plan) => plan.code === code)?.videoLimit ?? 0);
}

export function limitsForPlan(plans: PlanLimits[], code: PlanCode): PlanLimits {
  const found = plans.find((plan) => plan.code === code);
  if (found) return found;
  const free = plans.find((plan) => plan.code === "decouverte");
  if (!free) throw new Error("Formule Découverte absente de la configuration.");
  return free;
}

export type CatalogProduct = { id: string; createdAt: string };

/**
 * Produits visibles publiquement : les `limit` produits actifs les plus anciens
 * (création croissante, puis identifiant). Les autres sont masqués mais conservés.
 */
export function visibleProductIds(products: CatalogProduct[], limit: number): Set<string> {
  const sorted = [...products].sort((a, b) =>
    a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return new Set((limit === 0 ? sorted : sorted.slice(0, Math.max(0, limit))).map((product) => product.id));
}

/** Un ajout est autorisé tant que le nombre de produits actifs est strictement inférieur au plafond. */
export function canAddProducts(activeCount: number, toAdd: number, limit: number): boolean {
  return activeCount >= 0 && toAdd >= 0 && (limit === 0 || activeCount + toAdd <= limit);
}

export type VisibilityConfig = {
  /** Plafonds de produits visibles par formule (configuration publiée). */
  limits: { decouverte: number; essentiel: number; croissance: number; premium: number };
  graceDays: number;
  nowIso: string;
};

/**
 * Condition SQL de visibilité publique d'un produit (alias de la table `establishment_products`).
 * Seuls les N produits actifs les plus anciens de la boutique restent visibles, N étant le plafond
 * de la formule effective (abonnement valide ou en grâce) ou, à défaut, celui de Découverte.
 * Les paramètres suivent l'ordre des « ? » du SQL retourné.
 */
export function buildPublicProductVisibility(
  alias: string,
  config: VisibilityConfig,
): { sql: string; params: (string | number)[] } {
  if (!/^[a-z]{1,4}$/.test(alias)) throw new Error("Alias SQL invalide.");
  const graceThreshold = new Date(new Date(config.nowIso).getTime() - Math.max(0, config.graceDays) * DAY_MS).toISOString();
  return {
    sql: `((
      SELECT COUNT(*) FROM establishment_products vx
      WHERE vx.establishment_id = ${alias}.establishment_id AND vx.active = 1
        AND (vx.created_at < ${alias}.created_at OR (vx.created_at = ${alias}.created_at AND vx.id < ${alias}.id))
    ) < (
      SELECT CASE
        WHEN COUNT(*) = 0 THEN ?
        WHEN SUM(CASE WHEN vs.plan_code = 'premium' THEN 1 ELSE 0 END) > 0 THEN ?
        WHEN SUM(CASE WHEN vs.plan_code = 'croissance' THEN 1 ELSE 0 END) > 0 THEN ?
        ELSE ?
      END
      FROM store_subscriptions vs
      WHERE vs.establishment_id = ${alias}.establishment_id AND vs.status = 'active'
        AND vs.starts_at <= ? AND vs.ends_at > ?
    )
    OR (
      SELECT CASE
        WHEN COUNT(*) = 0 THEN ?
        WHEN SUM(CASE WHEN vs.plan_code = 'premium' THEN 1 ELSE 0 END) > 0 THEN ?
        WHEN SUM(CASE WHEN vs.plan_code = 'croissance' THEN 1 ELSE 0 END) > 0 THEN ?
        ELSE ?
      END
      FROM store_subscriptions vs
      WHERE vs.establishment_id = ${alias}.establishment_id AND vs.status = 'active'
        AND vs.starts_at <= ? AND vs.ends_at > ?
    ) = 0)`,
    params: [
      config.limits.decouverte, config.limits.premium, config.limits.croissance, config.limits.essentiel,
      config.nowIso, graceThreshold,
      config.limits.decouverte, config.limits.premium, config.limits.croissance, config.limits.essentiel,
      config.nowIso, graceThreshold,
    ],
  };
}

/**
 * Ajout d'une photo supplémentaire de produit, plafond vérifié dans la même instruction.
 * La photo principale (establishment_products.photo_key) compte pour 1 : le total après
 * insertion est donc (extras + 1) + 1 et ne doit pas dépasser `photoLimit`.
 * Paramètres : id, product_id, establishment_id, r2_key, product_id, created_at, product_id, photoLimit.
 */
export const INSERT_PRODUCT_EXTRA_PHOTO_SQL = `
  INSERT INTO establishment_product_photos (id, product_id, establishment_id, r2_key, sort_order, created_at)
  SELECT ?, ?, ?, ?, COALESCE((SELECT MAX(sort_order) + 1 FROM establishment_product_photos WHERE product_id = ?), 1), ?
  WHERE (SELECT COUNT(*) FROM establishment_product_photos WHERE product_id = ?) + 1 < ?
`;

/**
 * Création d'une boutique supplémentaire : trois instructions exécutées dans un même lot.
 * 1) consommer l'autorisation ; 2) créer la boutique seulement si (1) a bien eu lieu ; 3) relier les deux.
 * Une autorisation ne sert donc qu'une fois, même si deux requêtes arrivent en même temps.
 */
export const CONSUME_STORE_GRANT_SQL =
  "UPDATE store_grants SET consumed_at = ?, consumed_establishment_id = NULL WHERE id = ? AND consumed_at IS NULL AND revoked_at IS NULL";
export const INSERT_EXTRA_STORE_SQL = `
  INSERT INTO professional_establishments (
    id, owner_id, establishment_kind, display_name, phone, city, commune, neighborhood,
    latitude, longitude, country_code, ville_zone_id, gps_accuracy_m, details_json, status, created_at, updated_at
  ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?
  WHERE changes() = 1
`;
export const LINK_STORE_GRANT_SQL =
  "UPDATE store_grants SET consumed_establishment_id = ? WHERE id = ? AND changes() = 1";
