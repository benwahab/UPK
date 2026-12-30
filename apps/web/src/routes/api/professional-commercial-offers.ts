import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";
import { getCommercialConfig } from "../../lib/commercial-config.server";
import { getStoreEntitlements } from "../../lib/store-entitlements.server";
import { isOnlinePaymentAvailable } from "../../lib/payment-provider.server";
import { authorizeProfessionalStore } from "../../lib/professional-store-access.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/professional-commercial-offers")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const session = await getAuth().api.getSession({ headers: request.headers });
        if (!session?.user) return json({ message: "Connexion requise." }, 401);
        const establishmentId = new URL(request.url).searchParams.get("establishmentId")?.trim() ?? "";
        if (!establishmentId) return json({ message: "Boutique requise." }, 400);
        const access = await authorizeProfessionalStore(env.DB, session.user.id, establishmentId);
        if (!access) return json({ message: "Accès à cette boutique non autorisé." }, 403);
        if (access.role !== "owner") return json({ message: "Les offres commerciales sont réservées au propriétaire de la boutique." }, 403);
        const config = await getCommercialConfig();
        // L'abonnement reste affiché pendant la période de grâce (fin de période déjà passée, droits conservés).
        const graceThreshold = new Date(Date.now() - Math.max(0, config.gracePeriodDays) * 86_400_000).toISOString();
        const [entitlements, current] = await Promise.all([
          getStoreEntitlements(establishmentId),
          env.DB.prepare(`
            SELECT plan_code, period, starts_at, ends_at, price_xof
            FROM store_subscriptions
            WHERE establishment_id = ? AND status = 'active' AND ends_at > ?
            ORDER BY ends_at DESC LIMIT 1
          `).bind(establishmentId, graceThreshold).first<{
            plan_code: string; period: string; starts_at: string; ends_at: string; price_xof: number;
          }>(),
        ]);
        return json({
          plans: config.plans.filter((plan) => plan.active),
          currentPlan: entitlements.plan,
          serverNow: new Date().toISOString(),
          onlinePaymentAvailable: isOnlinePaymentAvailable(),
          productLimit: entitlements.productLimit,
          photoLimit: entitlements.photoLimit,
          currentSubscription: current ? {
            planCode: current.plan_code, period: current.period,
            startsAt: current.starts_at, endsAt: current.ends_at, priceXof: current.price_xof,
          } : null,
          gracePeriodDays: config.gracePeriodDays,
        });
      },
    },
  },
});
