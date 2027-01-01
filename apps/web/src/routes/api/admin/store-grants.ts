import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { authorizeSuperAdmin } from "../../../lib/super-admin.server";
import { getCommercialConfig } from "../../../lib/commercial-config.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

function audit(actorId: string, action: string, ownerId: string, reason: string, after: unknown, now: string) {
  return env.DB.prepare(
    "INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at) VALUES (?, ?, 'super_admin', ?, 'commercial', 'compte', ?, ?, NULL, ?, ?)",
  ).bind(crypto.randomUUID(), actorId, action, ownerId, reason, JSON.stringify(after), now);
}

/**
 * Boutiques supplémentaires : le Super Admin accorde le droit de créer une boutique
 * après réception du paiement unique (5 000 FCFA par défaut, lu dans la configuration publiée).
 */
export const Route = createFileRoute("/api/admin/store-grants")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authorizeSuperAdmin(request);
        if (auth.response) return auth.response;
        const email = new URL(request.url).searchParams.get("email")?.trim().toLowerCase() ?? "";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ message: "Adresse e-mail valide requise." }, 400);
        const owner = await env.DB.prepare(`
          SELECT u.id, u.name FROM users u
          JOIN account_applications a ON a.user_id = u.id AND a.account_type = 'professional'
          WHERE lower(u.email) = ? LIMIT 1
        `).bind(email).first<{ id: string; name: string }>();
        if (!owner) return json({ message: "Aucun compte professionnel avec cette adresse." }, 404);
        const [stores, grants] = await Promise.all([
          env.DB.prepare("SELECT id, display_name, status FROM professional_establishments WHERE owner_id = ? ORDER BY created_at, id")
            .bind(owner.id).all<{ id: string; display_name: string; status: string }>(),
          env.DB.prepare(`
            SELECT id, amount_xof, payment_reference, consumed_establishment_id, consumed_at, revoked_at, created_at
            FROM store_grants WHERE owner_id = ? ORDER BY created_at DESC LIMIT 50
          `).bind(owner.id).all<{
            id: string; amount_xof: number; payment_reference: string; consumed_establishment_id: string | null;
            consumed_at: string | null; revoked_at: string | null; created_at: string;
          }>(),
        ]);
        return json({
          owner: { id: owner.id, name: owner.name },
          stores: (stores.results ?? []).map((s) => ({ id: s.id, displayName: s.display_name, status: s.status })),
          grants: (grants.results ?? []).map((g) => ({
            id: g.id, amountXof: g.amount_xof, paymentReference: g.payment_reference,
            consumedEstablishmentId: g.consumed_establishment_id, consumedAt: g.consumed_at,
            revokedAt: g.revoked_at, createdAt: g.created_at,
          })),
        });
      },

      POST: async ({ request }) => {
        const auth = await authorizeSuperAdmin(request);
        if (auth.response) return auth.response;
        const body = await request.json().catch(() => null) as { ownerId?: unknown; paymentReference?: unknown } | null;
        const ownerId = typeof body?.ownerId === "string" ? body.ownerId.trim() : "";
        const reference = typeof body?.paymentReference === "string" ? body.paymentReference.trim().slice(0, 120) : "";
        if (!ownerId || reference.length < 3) {
          return json({ message: "Propriétaire et référence de paiement (3 caractères minimum) requis." }, 400);
        }
        const owner = await env.DB.prepare(
          "SELECT user_id FROM account_applications WHERE user_id = ? AND account_type = 'professional' AND status = 'approved'",
        ).bind(ownerId).first<{ user_id: string }>();
        if (!owner) return json({ message: "Compte professionnel actif introuvable." }, 404);
        const config = await getCommercialConfig();
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        await env.DB.batch([
          env.DB.prepare(`
            INSERT INTO store_grants (id, owner_id, amount_xof, payment_reference, source, granted_by, created_at)
            VALUES (?, ?, ?, ?, 'manual', ?, ?)
          `).bind(id, ownerId, config.extraStorePriceXof, reference, auth.user.id, now),
          audit(auth.user.id, "store_grant.create", ownerId, `Paiement manuel : ${reference}`,
            { id, amountXof: config.extraStorePriceXof }, now),
        ]);
        return json({ saved: true, grant: { id, amountXof: config.extraStorePriceXof } }, 201);
      },

      DELETE: async ({ request }) => {
        const auth = await authorizeSuperAdmin(request);
        if (auth.response) return auth.response;
        const body = await request.json().catch(() => null) as { grantId?: unknown; reason?: unknown } | null;
        const grantId = typeof body?.grantId === "string" ? body.grantId.trim() : "";
        const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
        if (!grantId || reason.length < 8 || reason.length > 500) {
          return json({ message: "Autorisation et motif (8 caractères minimum) requis." }, 400);
        }
        const now = new Date().toISOString();
        const grant = await env.DB.prepare(
          "SELECT owner_id FROM store_grants WHERE id = ? AND consumed_at IS NULL AND revoked_at IS NULL",
        ).bind(grantId).first<{ owner_id: string }>();
        if (!grant) return json({ message: "Autorisation inutilisée introuvable (déjà utilisée ou révoquée)." }, 404);
        const results = await env.DB.batch([
          env.DB.prepare("UPDATE store_grants SET revoked_at = ? WHERE id = ? AND consumed_at IS NULL AND revoked_at IS NULL")
            .bind(now, grantId),
          env.DB.prepare(`
            INSERT INTO journal_admin
              (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
            SELECT ?, ?, 'super_admin', 'store_grant.revoke', 'commercial', 'compte', ?, ?, NULL, ?, ?
            WHERE changes() = 1
          `).bind(crypto.randomUUID(), auth.user.id, grant.owner_id, reason, JSON.stringify({ grantId }), now),
        ]);
        if (results[0]?.meta?.changes !== 1 || results[1]?.meta?.changes !== 1) {
          return json({ message: "Cette autorisation a déjà été utilisée ou révoquée." }, 409);
        }
        return json({ saved: true });
      },
    },
  },
});
