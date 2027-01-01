import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { subscriptionEnd, type BillingPeriod } from "@upk/domain";
import { authorizeSuperAdmin } from "../../../lib/super-admin.server";
import { getCommercialConfig } from "../../../lib/commercial-config.server";
import { getStoreEntitlements } from "../../../lib/store-entitlements.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

type SubscriptionRow = {
  id: string; plan_code: string; period: string; starts_at: string; ends_at: string;
  status: string; price_xof: number; source: string; payment_reference: string | null;
  note: string | null; created_at: string;
};

function audit(actorId: string, action: string, storeId: string, reason: string, after: unknown, now: string) {
  return env.DB.prepare(
    "INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at) VALUES (?, ?, 'super_admin', ?, 'commercial', 'boutique', ?, ?, NULL, ?, ?)",
  ).bind(crypto.randomUUID(), actorId, action, storeId, reason, JSON.stringify(after), now);
}

/**
 * Activation manuelle des abonnements par le Super Admin (paiement reçu hors ligne).
 * Le prix est lu dans la configuration publiée au moment de l'activation puis figé.
 */
export const Route = createFileRoute("/api/admin/store-subscriptions")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authorizeSuperAdmin(request);
        if (auth.response) return auth.response;
        const establishmentId = new URL(request.url).searchParams.get("establishmentId")?.trim() ?? "";
        if (!establishmentId) return json({ message: "Boutique requise." }, 400);
        const store = await env.DB.prepare(
          "SELECT id, display_name FROM professional_establishments WHERE id = ?",
        ).bind(establishmentId).first<{ id: string; display_name: string }>();
        if (!store) return json({ message: "Boutique introuvable." }, 404);
        const [subs, entitlements] = await Promise.all([
          env.DB.prepare(`
            SELECT id, plan_code, period, starts_at, ends_at, status, price_xof, source, payment_reference, note, created_at
            FROM store_subscriptions WHERE establishment_id = ? ORDER BY created_at DESC LIMIT 100
          `).bind(establishmentId).all<SubscriptionRow>(),
          getStoreEntitlements(establishmentId),
        ]);
        return json({
          store: { id: store.id, displayName: store.display_name },
          entitlements,
          subscriptions: (subs.results ?? []).map((row) => ({
            id: row.id, planCode: row.plan_code, period: row.period, startsAt: row.starts_at,
            endsAt: row.ends_at, status: row.status, priceXof: row.price_xof, source: row.source,
            paymentReference: row.payment_reference, note: row.note, createdAt: row.created_at,
          })),
        });
      },

      POST: async ({ request }) => {
        const auth = await authorizeSuperAdmin(request);
        if (auth.response) return auth.response;
        const body = await request.json().catch(() => null) as {
          establishmentId?: unknown; planCode?: unknown; period?: unknown; startsAt?: unknown;
          paymentReference?: unknown; note?: unknown;
        } | null;
        const establishmentId = typeof body?.establishmentId === "string" ? body.establishmentId.trim() : "";
        const planCode = body?.planCode === "essentiel" || body?.planCode === "croissance" || body?.planCode === "premium" ? body.planCode : null;
        const period: BillingPeriod | null = body?.period === "monthly" || body?.period === "annual" ? body.period : null;
        const reference = typeof body?.paymentReference === "string" ? body.paymentReference.trim().slice(0, 120) : "";
        const note = typeof body?.note === "string" ? body.note.trim().slice(0, 500) : "";
        if (!establishmentId || !planCode || !period || reference.length < 3) {
          return json({ message: "Boutique, formule, période et référence de paiement (3 caractères minimum) requises." }, 400);
        }
        let startsAt = new Date();
        if (typeof body?.startsAt === "string" && body.startsAt) {
          startsAt = new Date(body.startsAt);
          if (Number.isNaN(startsAt.getTime())) return json({ message: "Date de début invalide." }, 400);
        }
        const store = await env.DB.prepare(
          "SELECT id FROM professional_establishments WHERE id = ?",
        ).bind(establishmentId).first<{ id: string }>();
        if (!store) return json({ message: "Boutique introuvable." }, 404);

        const config = await getCommercialConfig();
        const plan = config.plans.find((item) => item.code === planCode);
        if (!plan || !plan.active) return json({ message: "Cette formule n'est pas proposée actuellement." }, 409);
        const price = period === "annual" ? plan.annualPriceXof : plan.monthlyPriceXof;
        if (price <= 0) return json({ message: "Cette formule n'est pas proposée pour cette période." }, 409);

        // Le renouvellement d'un abonnement encore valide commence à son échéance : pas de période perdue.
        const current = await env.DB.prepare(`
          SELECT MAX(ends_at) AS ends_at FROM store_subscriptions
          WHERE establishment_id = ? AND plan_code = ? AND status = 'active' AND ends_at > ?
        `).bind(establishmentId, planCode, startsAt.toISOString()).first<{ ends_at: string | null }>();
        const start = current?.ends_at ? new Date(current.ends_at) : startsAt;
        const startIso = start.toISOString();
        const endIso = subscriptionEnd(startIso, period);
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        const record = { id, planCode, period, startsAt: startIso, endsAt: endIso, priceXof: price, reference };
        await env.DB.batch([
          env.DB.prepare(`
            INSERT INTO store_subscriptions
              (id, establishment_id, plan_code, period, starts_at, ends_at, status, price_xof, source,
               payment_reference, activated_by, note, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'active', ?, 'manual', ?, ?, ?, ?, ?)
          `).bind(id, establishmentId, planCode, period, startIso, endIso, price, reference,
            auth.user.id, note || null, now, now),
          audit(auth.user.id, "subscription.activate", establishmentId, `Paiement manuel : ${reference}`, record, now),
        ]);
        return json({ saved: true, subscription: record }, 201);
      },

      DELETE: async ({ request }) => {
        const auth = await authorizeSuperAdmin(request);
        if (auth.response) return auth.response;
        const body = await request.json().catch(() => null) as {
          subscriptionId?: unknown; reason?: unknown;
        } | null;
        const subscriptionId = typeof body?.subscriptionId === "string" ? body.subscriptionId.trim() : "";
        const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
        if (!subscriptionId || reason.length < 8 || reason.length > 500) {
          return json({ message: "Abonnement et motif (8 caractères minimum) requis." }, 400);
        }
        const row = await env.DB.prepare(
          "SELECT establishment_id FROM store_subscriptions WHERE id = ? AND status = 'active'",
        ).bind(subscriptionId).first<{ establishment_id: string }>();
        if (!row) return json({ message: "Abonnement actif introuvable." }, 404);
        const now = new Date().toISOString();
        // L'annulation ne supprime rien : l'historique et les données de la boutique sont conservés.
        const results = await env.DB.batch([
          env.DB.prepare("UPDATE store_subscriptions SET status = 'cancelled', updated_at = ? WHERE id = ? AND status = 'active'")
            .bind(now, subscriptionId),
          env.DB.prepare(`
            INSERT INTO journal_admin
              (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
            SELECT ?, ?, 'super_admin', 'subscription.cancel', 'commercial', 'boutique', ?, ?, NULL, ?, ?
            WHERE changes() = 1
          `).bind(crypto.randomUUID(), auth.user.id, row.establishment_id, reason, JSON.stringify({ subscriptionId }), now),
        ]);
        if (results[0]?.meta?.changes !== 1 || results[1]?.meta?.changes !== 1) {
          return json({ message: "Cet abonnement a déjà été annulé ou n'est plus actif." }, 409);
        }
        return json({ saved: true });
      },
    },
  },
});
