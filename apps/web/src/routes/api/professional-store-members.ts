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

export const Route = createFileRoute("/api/professional-store-members")({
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
    POST: async () => json({ message: "Utilisez le parcours d'invitation sécurisé." }, 410),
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
        "SELECT m.id, u.email FROM professional_establishment_members m JOIN users u ON u.id = m.user_id WHERE m.id = ? AND m.establishment_id = ? LIMIT 1",
      ).bind(memberId, establishmentId).first<{ id: string; email: string }>();
      if (!member) return json({ message: "Collaborateur introuvable." }, 404);
      const now = new Date().toISOString();
      if (permissions !== undefined) {
        await env.DB.prepare(
          "UPDATE professional_establishment_members SET permissions_json = ?, updated_at = ? WHERE id = ? AND establishment_id = ?",
        ).bind(JSON.stringify(permissions), now, memberId, establishmentId).run();
      }
      if (body?.active === false) {
        await env.DB.batch([
          env.DB.prepare(
            "UPDATE professional_establishment_members SET active = 0, updated_at = ? WHERE id = ? AND establishment_id = ?",
          ).bind(now, memberId, establishmentId),
          env.DB.prepare(
            "UPDATE professional_establishment_invitations SET revoked_at = ?, updated_at = ? WHERE establishment_id = ? AND lower(email) = lower(?) AND accepted_at IS NULL AND revoked_at IS NULL",
          ).bind(now, now, establishmentId, member.email),
        ]);
      } else if (body?.active === true) {
        await env.DB.prepare(
          "UPDATE professional_establishment_members SET active = 1, updated_at = ? WHERE id = ? AND establishment_id = ?",
        ).bind(now, memberId, establishmentId).run();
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
      const member = await env.DB.prepare(
        "SELECT m.id, u.email FROM professional_establishment_members m JOIN users u ON u.id = m.user_id WHERE m.id = ? AND m.establishment_id = ? LIMIT 1",
      ).bind(memberId, establishmentId).first<{ id: string; email: string }>();
      if (!member) return json({ message: "Collaborateur introuvable." }, 404);
      const now = new Date().toISOString();
      await env.DB.batch([
        env.DB.prepare(
          "UPDATE professional_establishment_members SET active = 0, updated_at = ? WHERE id = ? AND establishment_id = ?",
        ).bind(now, memberId, establishmentId),
        env.DB.prepare(
          "UPDATE professional_establishment_invitations SET revoked_at = ?, updated_at = ? WHERE establishment_id = ? AND lower(email) = lower(?) AND accepted_at IS NULL AND revoked_at IS NULL",
        ).bind(now, now, establishmentId, member.email),
      ]);
      return json({ saved: true });
    },
  } },
});
