import { subscriptionEnd, type BillingPeriod } from "./entitlements";

/**
 * Paiement en ligne des abonnements : règles pures, indépendantes du prestataire.
 * Principes (docs/MODELE_ECONOMIQUE_FACTURATION.md §10) : le prix est toujours calculé côté serveur,
 * le retour du navigateur ne prouve rien, seul un événement signé par le prestataire active un droit,
 * et un événement rejoué ne crée jamais une deuxième période.
 */

export type PayablePlanCode = "essentiel" | "croissance" | "premium";
export type OrderState = "pending" | "paid" | "failed" | "expired" | "cancelled";

export type PayablePlan = {
  code: string;
  monthlyPriceXof: number;
  annualPriceXof: number;
  active: boolean;
};

export type OrderQuote = { planCode: PayablePlanCode; period: BillingPeriod; amountXof: number; currency: "XOF" };

/** Prix d'une commande, lu dans la configuration publiée : jamais dans la requête du navigateur. */
export function quoteOrder(plans: PayablePlan[], planCode: unknown, period: unknown): OrderQuote | { error: string } {
  if (planCode !== "essentiel" && planCode !== "croissance" && planCode !== "premium") return { error: "Formule inconnue." };
  if (period !== "monthly" && period !== "annual") return { error: "Période inconnue." };
  if (planCode === "premium" && period !== "monthly") return { error: "Premium est disponible uniquement au mois." };
  const plan = plans.find((item) => item.code === planCode);
  if (!plan || !plan.active) return { error: "Cette formule n'est pas proposée actuellement." };
  const amountXof = period === "annual" ? plan.annualPriceXof : plan.monthlyPriceXof;
  if (!Number.isSafeInteger(amountXof) || amountXof <= 0) return { error: "Prix indisponible pour cette formule." };
  return { planCode, period, amountXof, currency: "XOF" };
}

/**
 * Début de la nouvelle période : à l'échéance de l'abonnement en cours de la même formule s'il est encore valide
 * (aucune période perdue), sinon à l'instant du paiement.
 */
export function renewalWindow(
  currentEndsAt: string | null,
  paidAtIso: string,
  period: BillingPeriod,
): { startsAt: string; endsAt: string } {
  const paid = new Date(paidAtIso).getTime();
  const current = currentEndsAt ? new Date(currentEndsAt).getTime() : Number.NaN;
  const startsAt = !Number.isNaN(current) && current > paid ? new Date(current).toISOString() : new Date(paid).toISOString();
  return { startsAt, endsAt: subscriptionEnd(startsAt, period) };
}

/** Événement de paiement normalisé par l'adaptateur du prestataire, après vérification de sa signature. */
export type PaymentEvent = {
  /** Identifiant unique de l'événement chez le prestataire (sert à ignorer les rejeux). */
  eventId: string;
  /** Notre référence de commande, transmise au prestataire à la création de la session. */
  orderReference: string;
  status: "succeeded" | "failed";
  amountXof: number;
  currency: string;
  providerTransactionId: string;
};

export type OrderForEvent = { state: OrderState; amountXof: number; currency: string };

/** Décision pour un événement reçu : activer, refuser (incohérent), ou ne rien faire. */
export function decidePaymentEvent(order: OrderForEvent | null, event: PaymentEvent):
  | { action: "activate" } | { action: "mark_failed" } | { action: "ignore"; reason: string } | { action: "reject"; reason: string } {
  if (!order) return { action: "reject", reason: "Commande inconnue." };
  if (order.state === "paid") return { action: "ignore", reason: "Commande déjà payée." };
  if (order.state === "cancelled" || order.state === "expired") return { action: "reject", reason: "Commande clôturée." };
  if (event.status === "failed") return { action: "mark_failed" };
  if (event.currency !== order.currency || event.amountXof !== order.amountXof) {
    return { action: "reject", reason: "Montant ou devise différents de la commande." };
  }
  return { action: "activate" };
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let index = 0; index < bytes.length; index += 1) bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  return bytes;
}

/** Vérifie une signature HMAC-SHA-256 (hexadécimale) du corps brut, en temps constant. */
export async function verifyHmacSha256(secret: string, rawBody: string, signatureHex: string): Promise<boolean> {
  const signature = hexToBytes(signatureHex.trim().replace(/^sha256=/i, ""));
  if (!secret || !signature) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key, signature, encoder.encode(rawBody));
}

/** Signature hexadécimale d'un corps (outil des tests et du simulateur ; jamais exposé aux clients). */
export async function signHmacSha256(secret: string, rawBody: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
