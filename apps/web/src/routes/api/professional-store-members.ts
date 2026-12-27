import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";
import { isSameOriginMutation } from "../../lib/request-security.server";
import {
  PROFESSIONAL_STORE_PERMISSIONS,
  authorizeProfessionalStore,
  sanitizeProfessionalStorePermissions,
} from "../../lib/professional-store-access.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const allowed = new Set<string>(PROFESSIONAL_STORE_PERMISSIONS);

async function ownerContext(request: Request, establishmentId: string) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };
  const access = await authorizeProfessionalStore(env.DB, session.user.id, establishmentId);
  if (!access || access.role !== "owner") {
    return { response: json({ message: "Seul le propriétaire peut gérer les collaborateurs." }, 403) };
  }
  const app = await env.DB.prepare(
    "SELECT account_type, status FROM account_applications WHERE user_id = ? LIMIT 1",
  ).bind(session.user.id).first<{ account_type: string; status: string }>();
  if (!app || app.account_type !== "professional" || app.status !== "approved") {
    return { response: json({ message: "Compte professionnel non autorisé." }, 403) };
  }
  return { user: session.user, establishmentId };
}

function parsePermissions(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > PROFESSIONAL_STORE_PERMISSIONS.length) return null;
  if (value.some((item) => typeof item !== "string" || !allowed.has(item))) return null;
  const permissions = [...new Set(value as string[])];
  // L’accès en lecture à la fiche est nécessaire pour ouvrir l’espace professionnel.
  if (!permissions.includes("establishment.read")) return null;
  return permissions;
}

export const Route = createFileRoute("/api/professional-store-members" as never)({
  server: { handlers: {
    GET: async ({ request }) => {
      const establishmentId = new URL(request.url).searchParams.get("establishmentId")?.trim() ?? "";
      if (!establishmentId) return json({ message: "Boutique requise." }, 400);
      const context = await ownerContext(request, establishmentId);
      if ("response" in context) return context.response;
      const result = await env.DB.prepare(`
        SELECT m.id, m.user_id, u.name, u.email, m.permissions_json, m.active, m.created_at, m.updated_at
        FROM professional_establishment_members m
        JOIN users u ON u.id = m.user_id
        WHERE m.establishment_id = ?
        ORDER BY u.name COLLATE NOCASE, u.email
      `).bind(establishmentId).all<{
        id: string; user_id: string; name: string; email: string;
        permissions_json: string; active: number; created_at: string; updated_at: string;
      }>();
      return json({ members: (result.results ?? []).map((member) => ({
        id: member.id, userId: member.user_id, name: member.name, email: member.email,
        permissions: sanitizeProfessionalStorePermissions(member.permissions_json),
        active: member.active === 1, createdAt: member.created_at, updatedAt: member.updated_at,
      })) });
    },
    POST: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const body = await request.json().catch(() => null) as {
        establishmentId?: unknown; email?: unknown; permissions?: unknown;
      } | null;
      const establishmentId = typeof body?.establishmentId === "string" ? body.establishmentId.trim() : "";
      const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      const permissions = parsePermissions(body?.permissions);
      if (!establishmentId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !permissions) {
        return json({ message: "Boutique, adresse e-mail valide et permissions autorisées requises." }, 400);
      }
      const context = await ownerContext(request, establishmentId);
      if ("response" in context) return context.response;
      const target = await env.DB.prepare(
        "SELECT id, email_verified FROM users WHERE lower(email) = ? LIMIT 1",
      ).bind(email).first<{ id: string; email_verified: number }>();
      if (!target || target.email_verified !== 1) {
        return json({ message: "Ce compte n'existe pas encore ou son adresse e-mail n'est pas vérifiée." }, 404);
      }
      if (target.id === context.user.id) return json({ message: "Le propriétaire dispose déjà de tous les accès." }, 409);
      const existing = await env.DB.prepare(
        "SELECT id FROM professional_establishment_members WHERE establishment_id = ? AND user_id = ? LIMIT 1",
      ).bind(establishmentId, target.id).first<{ id: string }>();
      const now = new Date().toISOString();
      if (existing) {
        await env.DB.prepare(`
          UPDATE professional_establishment_members
          SET permissions_json = ?, active = 1, invited_by = ?, updated_at = ?
          WHERE id = ?
        `).bind(JSON.stringify(permissions), context.user.id, now, existing.id).run();
        return json({ saved: true, reactivated: true });
      }
      await env.DB.prepare(`
        INSERT INTO professional_establishment_members
          (id, establishment_id, user_id, role, permissions_json, active, invited_by, created_at, updated_at)
        VALUES (?, ?, ?, 'employee', ?, 1, ?, ?, ?)
      `).bind(crypto.randomUUID(), establishmentId, target.id, JSON.stringify(permissions),
        context.user.id, now, now).run();
      return json({ saved: true }, 201);
    },
    PATCH: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const body = await request.json().catch(() => null) as {
        establishmentId?: unknown; memberId?: unknown; permissions?: unknown; active?: unknown;
      } | null;
      const establishmentId = typeof body?.establishmentId === "string" ? body.establishmentId.trim() : "";
      const memberId = typeof body?.memberId === "string" ? body.memberId.trim() : "";
      const permissions = body?.permissions === undefined ? undefined : parsePermissions(body.permissions);
      if (!establishmentId || !memberId ||
        (permissions === null) ||
        (permissions === undefined && typeof body?.active !== "boolean")) {
        return json({ message: "Modification invalide." }, 400);
      }
      const context = await ownerContext(request, establishmentId);
      if ("response" in context) return context.response;
      const member = await env.DB.prepare(
        "SELECT id FROM professional_establishment_members WHERE id = ? AND establishment_id = ? LIMIT 1",
      ).bind(memberId, establishmentId).first<{ id: string }>();
      if (!member) return json({ message: "Collaborateur introuvable." }, 404);
      const now = new Date().toISOString();
      if (permissions !== undefined) {
        await env.DB.prepare(
          "UPDATE professional_establishment_members SET permissions_json = ?, updated_at = ? WHERE id = ? AND establishment_id = ?",
        ).bind(JSON.stringify(permissions), now, memberId, establishmentId).run();
      }
      if (typeof body?.active === "boolean") {
        await env.DB.prepare(
          "UPDATE professional_establishment_members SET active = ?, updated_at = ? WHERE id = ? AND establishment_id = ?",
        ).bind(body.active ? 1 : 0, now, memberId, establishmentId).run();
      }
      return json({ saved: true });
    },
    DELETE: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const body = await request.json().catch(() => null) as {
        establishmentId?: unknown; memberId?: unknown;
      } | null;
      const establishmentId = typeof body?.establishmentId === "string" ? body.establishmentId.trim() : "";
      const memberId = typeof body?.memberId === "string" ? body.memberId.trim() : "";
      if (!establishmentId || !memberId) return json({ message: "Boutique et collaborateur requis." }, 400);
      const context = await ownerContext(request, establishmentId);
      if ("response" in context) return context.response;
      const result = await env.DB.prepare(
        "UPDATE professional_establishment_members SET active = 0, updated_at = ? WHERE id = ? AND establishment_id = ?",
      ).bind(new Date().toISOString(), memberId, establishmentId).run();
      if (!result.meta.changes) return json({ message: "Collaborateur introuvable." }, 404);
      return json({ saved: true });
    },
  } },
});
