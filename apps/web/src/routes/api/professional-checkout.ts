import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { quoteOrder } from "@upk/domain";
import { createBillingOrder, attachProviderSession, getOrderState } from "@upk/api";
import { getAuth } from "../../lib/auth.server";
import { getCommercialConfig } from "../../lib/commercial-config.server";
import { authorizeProfessionalStore } from "../../lib/professional-store-access.server";
import { getPaymentProvider } from "../../lib/payment-provider.server";
import { allowRateKey, isSameOriginMutation } from "../../lib/request-security.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

/**
 * Paiement en ligne d'un abonnement. Le navigateur n'envoie que la boutique, la formule et la période :
 * le montant est calculé ici. L'état « payé » ne vient que du webhook signé du prestataire.
 */
export const Route = createFileRoute("/api/professional-checkout")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const session = await getAuth().api.getSession({ headers: request.headers });
        if (!session?.user) return json({ message: "Connexion requise." }, 401);
        const reference = new URL(request.url).searchParams.get("reference")?.trim() ?? "";
        if (!reference) return json({ message: "Référence requise." }, 400);
        const order = await getOrderState(env.DB, reference, session.user.id);
        if (!order) return json({ message: "Commande introuvable." }, 404);
        return json({ reference: order.reference, state: order.state, planCode: order.plan_code, period: order.period, amountXof: order.amount_xof });
      },

      POST: async ({ request }) => {
        if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
        const session = await getAuth().api.getSession({ headers: request.headers });
        if (!session?.user) return json({ message: "Connexion requise." }, 401);
        const provider = getPaymentProvider();
        if (!provider) return json({ message: "Le paiement en ligne n'est pas encore disponible. Contactez UPK pour activer votre abonnement." }, 503);
        if (!(await allowRateKey("billing-checkout", session.user.id, 10, 3600))) {
          return json({ message: "Trop de tentatives. Réessayez plus tard." }, 429);
        }
        const body = await request.json().catch(() => null) as { establishmentId?: unknown; planCode?: unknown; period?: unknown } | null;
        const establishmentId = typeof body?.establishmentId === "string" ? body.establishmentId.trim() : "";
        if (!establishmentId) return json({ message: "Boutique requise." }, 400);
        const access = await authorizeProfessionalStore(env.DB, session.user.id, establishmentId);
        if (!access || access.role !== "owner") return json({ message: "Seul le propriétaire de la boutique peut payer un abonnement." }, 403);

        const config = await getCommercialConfig();
        const quote = quoteOrder(config.plans, body?.planCode, body?.period);
        if ("error" in quote) return json({ message: quote.error }, 400);

        const now = new Date().toISOString();
        const order = await createBillingOrder(env.DB, { establishmentId, ownerId: session.user.id, provider: provider.id, quote, now });
        try {
          const origin = new URL(request.url).origin;
          const created = await provider.createSession({
            reference: order.reference,
            amountXof: order.amountXof,
            currency: "XOF",
            description: `UPK — abonnement ${quote.planCode}`,
            returnUrl: `${origin}/fr/espace-pro?paiement=${encodeURIComponent(order.reference)}#subscriptions`,
          });
          await attachProviderSession(env.DB, order.id, created.sessionId, now);
          return json({ reference: order.reference, redirectUrl: created.redirectUrl }, 201);
        } catch {
          await env.DB.prepare("UPDATE billing_orders SET state = 'failed', updated_at = ? WHERE id = ? AND state = 'pending'").bind(now, order.id).run();
          return json({ message: "Le prestataire de paiement est momentanément indisponible. Réessayez ou contactez UPK." }, 502);
        }
      },
    },
  },
});
