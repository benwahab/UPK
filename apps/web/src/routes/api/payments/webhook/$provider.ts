import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { applyPaymentEvent } from "@upk/api";
import { getPaymentProvider } from "../../../../lib/payment-provider.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

/**
 * Confirmation de paiement envoyée par le prestataire (serveur à serveur, sans cookie).
 * Rien n'est traité sans signature valide ; un événement rejoué est ignoré (idempotence en base).
 */
export const Route = createFileRoute("/api/payments/webhook/$provider")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const provider = getPaymentProvider();
        if (!provider || provider.id !== params.provider) return json({ message: "Prestataire inconnu." }, 404);
        const rawBody = await request.text();
        if (rawBody.length > 100_000) return json({ message: "Corps trop volumineux." }, 413);
        const event = await provider.verifyAndParseWebhook(request, rawBody).catch(() => null);
        if (!event) return json({ message: "Signature invalide." }, 401);
        const result = await applyPaymentEvent(env.DB, provider.id, event, new Date().toISOString());
        // 200 pour traité ou rejoué (le prestataire ne doit pas réessayer) ; 422 pour un événement incohérent.
        return json({ outcome: result.outcome }, result.outcome === "rejected" ? 422 : 200);
      },
    },
  },
});
