import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";
import { isSameOriginMutation, allowRateKey } from "../../lib/request-security.server";
import { authorizeProfessionalStore, sanitizeProfessionalStorePermissions } from "../../lib/professional-store-access.server";

const escapeHtml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;").replaceAll("'", "&#39;");

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });

const normalizeEmail = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : "";
const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const tokenHash = async (token: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((part) => part.toString(16).padStart(2, "0")).join("");
};
const newToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};
const parsePermissions = (value: unknown): string[] | null => {
  const allowed = new Set(["catalog.read", "catalog.write", "photos.read", "photos.write", "reports.read", "reports.write", "establishment.read", "establishment.write"]);
  if (!Array.isArray(value) || value.length > allowed.size || value.some((item) => typeof item !== "string" || !allowed.has(item))) return null;
  const permissions = [...new Set(value as string[])];
  return permissions.includes("establishment.read") ? permissions : null;
};

export const Route = createFileRoute("/api/professional-store-invitations")({
  server: { handlers: {
    GET: async ({ request }) => {
      const token = new URL(request.url).searchParams.get("token")?.trim() ?? "";
      if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return json({ valid: false, message: "Invitation invalide ou expirée." }, 400);
      const hash = await tokenHash(token);
      const invite = await env.DB.prepare(`
        SELECT i.email, i.permissions_json, i.expires_at, e.display_name
        FROM professional_establishment_invitations i
        JOIN professional_establishments e ON e.id = i.establishment_id
        WHERE i.token_hash = ? AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > ?
        LIMIT 1
      `).bind(hash, new Date().toISOString()).first<{ email: string; permissions_json: string; expires_at: string; display_name: string }>();
      if (!invite) return json({ valid: false, message: "Cette invitation n'est plus valable." }, 404);
      return json({ valid: true, email: invite.email, storeName: invite.display_name, permissions: sanitizeProfessionalStorePermissions(invite.permissions_json), expiresAt: invite.expires_at });
    },
    POST: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const session = await getAuth().api.getSession({ headers: request.headers });
      if (!session?.user || !session.user.emailVerified) return json({ message: "Connectez-vous avec l'adresse e-mail vérifiée invitée." }, 401);
      const body = await request.json().catch(() => null) as { action?: unknown; establishmentId?: unknown; email?: unknown; permissions?: unknown; token?: unknown } | null;
      const action = body?.action;
      if (action === "invite") {
        const establishmentId = typeof body?.establishmentId === "string" ? body.establishmentId.trim() : "";
        const email = normalizeEmail(body?.email);
        const permissions = parsePermissions(body?.permissions);
        if (!establishmentId || !validEmail(email) || !permissions) return json({ message: "Boutique, e-mail valide et permissions autorisées requis." }, 400);
        const access = await authorizeProfessionalStore(env.DB, session.user.id, establishmentId);
        if (!access || access.role !== "owner") return json({ message: "Seul le propriétaire peut inviter un collaborateur." }, 403);
        const app = await env.DB.prepare("SELECT status FROM account_applications WHERE user_id = ? AND account_type = 'professional' LIMIT 1").bind(session.user.id).first<{status:string}>();
        if (app?.status !== "approved") return json({ message: "Compte professionnel non autorisé." }, 403);
        if (email === session.user.email.toLowerCase()) return json({ message: "Vous êtes déjà propriétaire de cette boutique." }, 409);
        if (!(await allowRateKey("professional-store-invite", session.user.id + ":" + establishmentId, 8, 3600))) return json({ message: "Trop d'invitations. Réessayez plus tard." }, 429);
        const existing = await env.DB.prepare("SELECT id FROM users WHERE lower(email) = ? LIMIT 1").bind(email).first<{id:string}>();
        if (existing) {
          const member = await env.DB.prepare("SELECT id FROM professional_establishment_members WHERE establishment_id = ? AND user_id = ? AND active = 1 LIMIT 1").bind(establishmentId, existing.id).first<{id:string}>();
          if (member) return json({ message: "Cette personne a déjà accès à la boutique." }, 409);
        }
        const emailService = env.EMAIL;
        const emailFrom = env.EMAIL_FROM;
        if (!emailService || !emailFrom) return json({ message: "Service d'e-mail indisponible." }, 503);
        const rawToken = newToken();
        const hash = await tokenHash(rawToken);
        const now = new Date();
        const createdAt = now.toISOString();
        const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const invitationId = crypto.randomUUID();
        await env.DB.batch([
          env.DB.prepare("UPDATE professional_establishment_invitations SET revoked_at = ?, updated_at = ? WHERE establishment_id = ? AND lower(email) = ? AND accepted_at IS NULL AND revoked_at IS NULL").bind(createdAt, createdAt, establishmentId, email),
          env.DB.prepare(`INSERT INTO professional_establishment_invitations (id, establishment_id, email, token_hash, permissions_json, invited_by, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(invitationId, establishmentId, email, hash, JSON.stringify(permissions), session.user.id, expiresAt, createdAt, createdAt),
        ]);
        const link = new URL("/fr/connexion", request.url);
        link.searchParams.set("invitation", rawToken);
        const store = await env.DB.prepare("SELECT display_name FROM professional_establishments WHERE id = ? LIMIT 1").bind(establishmentId).first<{ display_name: string }>();
        const safeStore = escapeHtml(store?.display_name ?? "votre boutique UPK");
        const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#f4f6f8;padding:28px;font-family:Arial,sans-serif;color:#172033"><main style="max-width:540px;margin:auto;background:#fff;border-radius:16px;padding:30px"><h1>UPK</h1><h2>Invitation à collaborer</h2><p>Le propriétaire vous invite à rejoindre <strong>${safeStore}</strong> comme collaborateur.</p><p>Créez votre compte ou connectez-vous avec cette adresse e-mail pour accepter l'invitation.</p><p style="margin:28px 0"><a href="${link.toString()}" style="background:#155eef;color:white;padding:14px 20px;border-radius:9px;text-decoration:none">Accepter l'invitation</a></p><p>Ce lien expire dans 7 jours et ne peut être utilisé qu'une seule fois.</p></main></body></html>`;
        try {
          await emailService.send({ from: emailFrom, to: email, subject: "Invitation à collaborer sur une boutique UPK", html, text: `Vous êtes invité à collaborer sur ${store?.display_name ?? "une boutique UPK"}. Ouvrez ce lien pour créer votre compte ou vous connecter : ${link.toString()}. Lien valable 7 jours, à usage unique.` });
        } catch {
          await env.DB.prepare("UPDATE professional_establishment_invitations SET revoked_at = ?, updated_at = ? WHERE id = ? AND accepted_at IS NULL").bind(new Date().toISOString(), new Date().toISOString(), invitationId).run();
          return json({ message: "L'e-mail d'invitation n'a pas pu être envoyé. Réessayez." }, 502);
        }
        return json({ sent: true, expiresAt }, 201);
      }
      if (action === "accept") {
        const token = typeof body?.token === "string" ? body.token.trim() : "";
        if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return json({ message: "Invitation invalide ou expirée." }, 400);
        if (!(await allowRateKey("professional-store-invite-accept", session.user.id, 10, 3600))) return json({ message: "Trop de tentatives. Réessayez plus tard." }, 429);
        const hash = await tokenHash(token);
        const now = new Date().toISOString();
        const invite = await env.DB.prepare("SELECT id, establishment_id, email, permissions_json FROM professional_establishment_invitations WHERE token_hash = ? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > ? LIMIT 1").bind(hash, now).first<{id:string; establishment_id:string; email:string; permissions_json:string}>();
        if (!invite || invite.email.toLowerCase() !== session.user.email.toLowerCase()) return json({ message: "Cette invitation ne correspond pas à votre adresse e-mail ou n'est plus valable." }, 403);
        const results = await env.DB.batch([
          env.DB.prepare("UPDATE professional_establishment_invitations SET accepted_at = ?, accepted_by = ?, updated_at = ? WHERE id = ? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > ?").bind(now, session.user.id, now, invite.id, now),
          env.DB.prepare(`INSERT INTO professional_establishment_members (id, establishment_id, user_id, role, permissions_json, active, invited_by, created_at, updated_at) SELECT ?, ?, ?, 'employee', ?, 1, invited_by, ?, ? FROM professional_establishment_invitations WHERE id = ? AND accepted_at = ? AND accepted_by = ? ON CONFLICT(establishment_id, user_id) DO UPDATE SET role = 'employee', permissions_json = excluded.permissions_json, active = 1, invited_by = excluded.invited_by, updated_at = excluded.updated_at`).bind(crypto.randomUUID(), invite.establishment_id, session.user.id, invite.permissions_json, now, now, invite.id, now, session.user.id),
        ]);
        if (Number(results[0]?.meta?.changes ?? 0) !== 1 || Number(results[1]?.meta?.changes ?? 0) !== 1) return json({ message: "Invitation déjà utilisée ou expirée." }, 409);
        return json({ accepted: true, establishmentId: invite.establishment_id });
      }
      return json({ message: "Action invalide." }, 400);
    },
    DELETE: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const session = await getAuth().api.getSession({ headers: request.headers });
      if (!session?.user) return json({ message: "Connexion requise." }, 401);
      const body = await request.json().catch(() => null) as { establishmentId?: unknown; invitationId?: unknown } | null;
      const establishmentId = typeof body?.establishmentId === "string" ? body.establishmentId : "";
      const invitationId = typeof body?.invitationId === "string" ? body.invitationId : "";
      if (!establishmentId || !invitationId) return json({ message: "Invitation requise." }, 400);
      const access = await authorizeProfessionalStore(env.DB, session.user.id, establishmentId);
      if (!access || access.role !== "owner") return json({ message: "Accès refusé." }, 403);
      const result = await env.DB.prepare("UPDATE professional_establishment_invitations SET revoked_at = ?, updated_at = ? WHERE id = ? AND establishment_id = ? AND accepted_at IS NULL AND revoked_at IS NULL").bind(new Date().toISOString(), new Date().toISOString(), invitationId, establishmentId).run();
      if (!result.meta.changes) return json({ message: "Invitation introuvable ou déjà utilisée." }, 404);
      return json({ revoked: true });
    },
  } },
});
