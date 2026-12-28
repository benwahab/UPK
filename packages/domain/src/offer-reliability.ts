/** Fiabilité des offres : fraîcheur, alertes du tableau de bord, seuils d'agrégation. */

export const OFFER_REMINDER_DAYS = 7;
export const OFFER_TO_CONFIRM_DAYS = 14;
export const LOW_STOCK_THRESHOLD = 5;
export const EXPIRY_WARNING_DAYS = 30;
export const SUBSCRIPTION_WARNING_DAYS = 7;
/** Un terme n'est publié dans les statistiques qu'à partir de ce nombre de recherches. */
export const STATS_MIN_COUNT = 3;

const DAY_MS = 86_400_000;

export type OfferFreshness = "fresh" | "reminder" | "to_confirm";

export function offerAgeDays(updatedAt: string | null, nowIso: string): number {
  const updated = updatedAt ? Date.parse(updatedAt) : NaN;
  if (!Number.isFinite(updated)) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.floor((Date.parse(nowIso) - updated) / DAY_MS));
}

export function offerFreshness(updatedAt: string | null, nowIso: string): OfferFreshness {
  const age = offerAgeDays(updatedAt, nowIso);
  if (age >= OFFER_TO_CONFIRM_DAYS) return "to_confirm";
  if (age >= OFFER_REMINDER_DAYS) return "reminder";
  return "fresh";
}

/** Date limite : une offre « disponible » mise à jour avant ce jour est « à confirmer ». */
export function offerConfirmCutoff(nowIso: string): string {
  return new Date(Date.parse(nowIso) - OFFER_TO_CONFIRM_DAYS * DAY_MS).toISOString();
}

export type AlertProduct = {
  id: string;
  name: string;
  availability: "available" | "unavailable" | "on_order";
  availabilityUpdatedAt: string | null;
  stockQuantity: number | null;
  stockUnit: string | null;
  expiresOn: string | null;
};

export type AlertSeverity = "info" | "warning" | "critical";
export type StoreAlert = {
  key: string;
  kind: "out_of_stock" | "low_stock" | "to_confirm" | "reminder" | "expiring" | "subscription_expiring" | "subscription_grace" | "demand_add_products" | "demand_new_zone";
  severity: AlertSeverity;
  title: string;
  productId?: string;
};

/**
 * Alertes calculées à partir des seules données déclarées : aucune valeur n'est inventée.
 * Un produit sans quantité déclarée ne déclenche jamais d'alerte de stock faible.
 */
export function deriveStoreAlerts(input: {
  products: AlertProduct[];
  nowIso: string;
  subscription?: { state: "free" | "active" | "grace"; endsAt: string | null; graceEndsAt: string | null };
}): StoreAlert[] {
  const alerts: StoreAlert[] = [];
  const today = input.nowIso.slice(0, 10);
  for (const p of input.products) {
    const outByQuantity = p.stockQuantity !== null && p.stockQuantity === 0;
    if (p.availability === "unavailable" || outByQuantity) {
      alerts.push({ key: `out_of_stock:${p.id}`, kind: "out_of_stock", severity: "critical", title: `${p.name} : en rupture`, productId: p.id });
    } else if (p.stockQuantity !== null && p.stockQuantity <= LOW_STOCK_THRESHOLD) {
      alerts.push({ key: `low_stock:${p.id}`, kind: "low_stock", severity: "warning", title: `${p.name} : stock faible (${p.stockQuantity}${p.stockUnit ? ` ${p.stockUnit}` : ""})`, productId: p.id });
    }
    if (p.availability === "available") {
      const freshness = offerFreshness(p.availabilityUpdatedAt, input.nowIso);
      if (freshness === "to_confirm") {
        alerts.push({ key: `to_confirm:${p.id}`, kind: "to_confirm", severity: "critical", title: `${p.name} : offre à confirmer, retirée de la recherche`, productId: p.id });
      } else if (freshness === "reminder") {
        alerts.push({ key: `reminder:${p.id}`, kind: "reminder", severity: "info", title: `${p.name} : confirmez le prix et la disponibilité`, productId: p.id });
      }
    }
    if (p.expiresOn && /^\d{4}-\d{2}-\d{2}$/.test(p.expiresOn)) {
      const days = Math.floor((Date.parse(p.expiresOn) - Date.parse(today)) / DAY_MS);
      if (days <= EXPIRY_WARNING_DAYS) {
        alerts.push({ key: `expiring:${p.id}`, kind: "expiring", severity: days < 0 ? "critical" : "warning", title: days < 0 ? `${p.name} : périmé` : `${p.name} : périme dans ${days} jour${days > 1 ? "s" : ""}`, productId: p.id });
      }
    }
  }
  const sub = input.subscription;
  if (sub?.state === "grace") {
    alerts.push({ key: "subscription_grace", kind: "subscription_grace", severity: "critical", title: "Abonnement expiré : période de grâce en cours, renouvelez-le pour garder vos produits visibles" });
  } else if (sub?.state === "active" && sub.endsAt) {
    const days = Math.floor((Date.parse(sub.endsAt) - Date.parse(input.nowIso)) / DAY_MS);
    if (days <= SUBSCRIPTION_WARNING_DAYS) {
      alerts.push({ key: "subscription_expiring", kind: "subscription_expiring", severity: "warning", title: `Abonnement : fin dans ${Math.max(0, days)} jour${days > 1 ? "s" : ""}` });
    }
  }
  const rank = { critical: 0, warning: 1, info: 2 } as const;
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity] || a.key.localeCompare(b.key));
}

/** Ne garde que les termes recherchés au moins `STATS_MIN_COUNT` fois. */
export function aggregateSearchTerms(rows: { query: string; count: number }[], min = STATS_MIN_COUNT) {
  return rows.filter((row) => row.count >= min).sort((a, b) => b.count - a.count || a.query.localeCompare(b.query));
}
