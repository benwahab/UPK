import { env } from "cloudflare:workers";
import type { PaymentEvent } from "@upk/domain";

/**
 * Interface commune des prestataires de paiement (docs/MODELE_ECONOMIQUE_FACTURATION.md §10.5).
 * Le code métier ne dépend jamais du format d'un prestataire : chaque adaptateur traduit
 * ses échanges vers ce contrat. Les clés et secrets restent dans les secrets Cloudflare, jamais dans le dépôt.
 */
export type PaymentSessionInput = {
  reference: string;
  amountXof: number;
  currency: "XOF";
  description: string;
  /** Page de retour du navigateur : elle n'est jamais une preuve de paiement. */
  returnUrl: string;
};

export type PaymentProvider = {
  id: string;
  createSession(input: PaymentSessionInput): Promise<{ sessionId: string; redirectUrl: string }>;
  /**
   * Vérifie la signature du prestataire sur le corps BRUT et le normalise.
   * Retourne `null` si la signature est absente ou invalide : rien n'est alors traité.
   */
  verifyAndParseWebhook(request: Request, rawBody: string): Promise<PaymentEvent | null>;
};

/**
 * Adaptateurs disponibles. VOLONTAIREMENT VIDE tant qu'aucun contrat ni aucune documentation d'API
 * n'a été reçu (Ecobank, iPay, Flutterwave, DPO… : choix à venir). Aucun faux prestataire n'existe ici :
 * il permettrait de « payer » sans payer. Pour ajouter un prestataire : écrire son adaptateur, l'enregistrer
 * ci-dessous, puis définir `PAYMENT_PROVIDER` et ses secrets dans Cloudflare.
 */
const REGISTRY: Record<string, () => PaymentProvider> = {};

export function getPaymentProvider(): PaymentProvider | null {
  const id = env.PAYMENT_PROVIDER?.trim();
  if (!id) return null;
  const factory = REGISTRY[id];
  return factory ? factory() : null;
}

export function isOnlinePaymentAvailable(): boolean {
  return getPaymentProvider() !== null;
}
