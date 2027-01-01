import { createFileRoute } from "@tanstack/react-router";
import { isSameOriginMutation } from "../../../lib/request-security.server";
import { env } from "cloudflare:workers";
import { authorizeSuperAdmin } from "../../../lib/super-admin.server";

const ALLOWED_PERMISSIONS = [
  "moderation:write",
  "reports:write",
  "professionals:write",
  "content:write",
] as const;

type Permission = (typeof ALLOWED_PERMISSIONS)[number];

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

function isSuperAdmin(email: string) {
  return (env.ADMIN_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());
}

async function authorize(request: Request) {
  return authorizeSuperAdmin(request);
}

export const Route = createFileRoute("/api/admin/delegates")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authorize(request);
        if (auth.response) return auth.response;
        const [rows, pending, pendingProfessionals, professionalAccounts] = await Promise.all([
          env.DB.prepare(`
            SELECT u.id AS user_id, u.name, u.email, a.first_name, a.last_name,
              a.phone, a.city, a.commune, a.neighborhood, a.status AS application_status,
              d.permissions_json, d.active, d.created_at AS delegated_at
            FROM account_applications a
            JOIN users u ON u.id = a.user_id
            LEFT JOIN delegated_admins d ON d.user_id = u.id
            WHERE a.account_type = 'moderation' AND a.status = 'approved'
            ORDER BY CASE WHEN d.user_id IS NULL THEN 0 ELSE 1 END, u.name COLLATE NOCASE
          `).all(),
          env.DB.prepare(`
            SELECT u.id AS user_id, u.name, u.email, a.first_name, a.last_name,
              a.phone, a.city, a.commune, a.neighborhood, a.created_at
            FROM account_applications a
            JOIN users u ON u.id = a.user_id
            WHERE a.account_type = 'moderation' AND a.status = 'pending'
            ORDER BY a.created_at ASC
          `).all(),
          env.DB.prepare(`
            SELECT u.id AS user_id, u.name, u.email, a.organization_name,
              a.establishment_type, a.phone, a.city, a.commune, a.neighborhood,
              a.latitude, a.longitude, a.gps_accuracy, a.created_at
            FROM account_applications a
            JOIN users u ON u.id = a.user_id
            WHERE a.account_type = 'professional' AND a.status = 'pending'
            ORDER BY a.created_at ASC
          `).all(),
          env.DB.prepare(`
            SELECT u.id AS user_id, u.name, u.email, a.organization_name,
              a.establishment_type, a.phone, a.city, a.commune, a.neighborhood,
              a.status AS account_status, e.id AS establishment_id, e.display_name
            FROM account_applications a
            JOIN users u ON u.id = a.user_id
            LEFT JOIN professional_establishments e ON e.owner_id = u.id
            WHERE a.account_type = 'professional' AND a.status IN ('approved', 'suspended')
            ORDER BY u.name COLLATE NOCASE
          `).all(),
        ]);
        return json({
          permissions: ALLOWED_PERMISSIONS,
          pendingApplications: pending.results ?? [],
          pendingProfessionals: pendingProfessionals.results ?? [],
          professionalAccounts: professionalAccounts.results ?? [],
          accounts: (rows.results ?? []).map((row) => ({
            ...row,
            permissions: (() => {
              try {
                const parsed = JSON.parse(String(row.permissions_json ?? "[]"));
                return Array.isArray(parsed) ? parsed.filter((value): value is Permission => ALLOWED_PERMISSIONS.includes(value)) : [];
              } catch { return []; }
            })(),
            active: row.active === 1,
            isDelegated: row.user_id !== null && row.active !== null,
          })),
        });
      },
      POST: async ({ request }) => {
        if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
        const auth = await authorize(request);
        if (auth.response) return auth.response;
        let body: { userId?: unknown; permissions?: unknown; active?: unknown };
        try { body = await request.json() as typeof body; }
        catch { return json({ message: "Invalid request body." }, 400); }
        const userId = typeof body.userId === "string" ? body.userId.trim() : "";
        if (!userId || userId.length > 128) return json({ message: "Invalid account." }, 400);
        if (body.active !== undefined && typeof body.active !== "boolean") return json({ message: "Invalid status." }, 400);
        if (body.permissions !== undefined && (!Array.isArray(body.permissions) || body.permissions.some((p) => typeof p !== "string" || !ALLOWED_PERMISSIONS.includes(p as Permission)))) {
          return json({ message: "Invalid permissions." }, 400);
        }
        if (body.active === undefined && body.permissions === undefined) {
          const review = (body as { review?: unknown }).review;
          if (review !== "approve" && review !== "reject") return json({ message: "Invalid review action." }, 400);
          const application = await env.DB.prepare(`
            SELECT a.account_type, a.status, u.email
            FROM account_applications a JOIN users u ON u.id = a.user_id
            WHERE a.user_id = ? LIMIT 1
          `).bind(userId).first<{ account_type: string; status: string; email: string }>();
          if (!application || !["moderation", "professional"].includes(application.account_type) ||
            application.status !== "pending" || isSuperAdmin(application.email)) {
            return json({ message: "Only a pending professional or moderator application can be reviewed." }, 400);
          }
          const now = new Date().toISOString();
          const status = review === "approve" ? "approved" : "rejected";
          const reviewResults = await env.DB.batch([
            env.DB.prepare(`
              UPDATE account_applications
              SET status = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
              WHERE user_id = ? AND account_type = ? AND status = 'pending'
            `).bind(status, auth.user.id, now, now, userId, application.account_type),
            env.DB.prepare(`
              INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
              SELECT ?, ?, 'super_admin', ?, 'administration', 'user', ?, ?, ?, ?, ?
              WHERE EXISTS (
                SELECT 1 FROM account_applications
                WHERE user_id = ? AND account_type = ? AND status = ? AND reviewed_by = ? AND reviewed_at = ?
              )
            `).bind(
              crypto.randomUUID(), auth.user.id, application.account_type + ".application." + review,
              userId, status, JSON.stringify({ status: "pending" }), JSON.stringify({ status }), now,
              userId, application.account_type, status, auth.user.id, now,
            ),
          ]);
          if (Number(reviewResults[0]?.meta?.changes ?? 0) !== 1) {
            return json({ message: "Cette demande a déjà été traitée. Actualisez la liste." }, 409);
          }
          return json({ ok: true, userId, status });
        }
        if (body.active !== undefined) {
          const professional = await env.DB.prepare(`
            SELECT a.account_type, a.status, u.email
            FROM account_applications a JOIN users u ON u.id = a.user_id
            WHERE a.user_id = ? LIMIT 1
          `).bind(userId).first<{ account_type: string; status: string; email: string }>();
          if (professional?.account_type === "professional" &&
            ["approved", "suspended"].includes(professional.status) && !isSuperAdmin(professional.email)) {
            const nextStatus = body.active ? "approved" : "suspended";
            const now = new Date().toISOString();
            // Keep account status, public map visibility, and the audit record in one D1 transaction.
            const changed = await env.DB.batch([
              env.DB.prepare("UPDATE account_applications SET status = ?, updated_at = ? WHERE user_id = ? AND account_type = 'professional' AND status IN ('approved','suspended')")
                .bind(nextStatus, now, userId),
              env.DB.prepare("UPDATE places SET actif = ?, updated_at = ? WHERE owner_id = ? AND source = 'professional'")
                .bind(body.active ? 1 : 0, now, userId),
              env.DB.prepare(`
                INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
                SELECT ?, ?, 'super_admin', ?, 'administration', 'user', ?, ?, ?, ?, ?
                WHERE EXISTS (
                  SELECT 1 FROM account_applications
                  WHERE user_id = ? AND account_type = 'professional' AND status = ?
                )
              `).bind(
                crypto.randomUUID(), auth.user.id, body.active ? "professional.reactivate" : "professional.suspend",
                userId, nextStatus, JSON.stringify({ status: professional.status }),
                JSON.stringify({ status: nextStatus }), now, userId, nextStatus,
              ),
            ]);
            if (Number(changed[0]?.meta?.changes ?? 0) !== 1) {
              return json({ message: "Le statut du compte a changé. Actualisez la liste." }, 409);
            }
            return json({ ok: true, userId, status: nextStatus, active: body.active });
          }
        }
        const target = await env.DB.prepare(`
          SELECT a.account_type, a.status, u.email
          FROM account_applications a JOIN users u ON u.id = a.user_id
          WHERE a.user_id = ? LIMIT 1
        `).bind(userId).first<{ account_type: string; status: string; email: string }>();
        if (!target || target.account_type !== "moderation" || target.status !== "approved" || isSuperAdmin(target.email)) {
          return json({ message: "Only an approved moderator account can receive delegated administrator access." }, 400);
        }
        const activeSupervision = await env.DB.prepare(`
          SELECT 1 AS ok FROM moderator_supervisors WHERE user_id = ? AND active = 1
          UNION ALL
          SELECT 1 AS ok FROM moderator_supervision_members m
          JOIN moderator_supervisors s ON s.user_id = m.supervisor_user_id AND s.active = 1
          WHERE m.moderator_user_id = ?
          LIMIT 1
        `).bind(userId, userId).first();
        if (activeSupervision && body.active !== false) {
          return json({ message: "A moderator with an active supervision role cannot also receive delegated administrator permissions. End the supervision assignment first." }, 409);
        }
        const previous = await env.DB.prepare("SELECT permissions_json, active FROM delegated_admins WHERE user_id = ?").bind(userId).first<{ permissions_json: string; active: number }>();
        const permissions = body.permissions === undefined
          ? (() => { try { return JSON.parse(previous?.permissions_json ?? "[]") as Permission[]; } catch { return []; } })()
          : [...new Set(body.permissions as Permission[])];
        const active = body.active === undefined ? (previous?.active ?? 1) : (body.active ? 1 : 0);
        const now = new Date().toISOString();
        const statements = [
          env.DB.prepare(`
            INSERT INTO delegated_admins (user_id, permissions_json, active, created_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
              permissions_json = excluded.permissions_json,
              active = excluded.active,
              updated_at = excluded.updated_at
          `).bind(userId, JSON.stringify(permissions), active, auth.user.id, now, now),
        ];
        if (active !== 1 || !permissions.includes("moderation:write")) {
          statements.push(
            env.DB.prepare("UPDATE moderator_place_assignments SET status = 'cancelled' WHERE moderator_user_id = ? AND status = 'assigned'").bind(userId),
            env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE moderator_user_id = ? AND status IN ('pending','in_progress')").bind(now, userId),
            env.DB.prepare("UPDATE place_supervisor_reviews SET status = 'rejected', note = 'Validation annulée : responsabilité de modération des lieux retirée.', decided_by = ?, decided_at = ? WHERE moderator_user_id = ? AND status = 'pending'").bind(auth.user.id, now, userId),
            env.DB.prepare("DELETE FROM moderator_supervision_members WHERE moderator_user_id = ?").bind(userId),
            env.DB.prepare("UPDATE moderator_supervision_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, review_note = 'Place moderation responsibility removed.' WHERE moderator_user_id = ? AND status = 'pending'").bind(auth.user.id, now, userId),
          );
        }
        statements.push(env.DB.prepare(`
          INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
          VALUES (?, ?, 'super_admin', 'delegate.permissions.update', 'administration', 'user', ?, ?, ?, ?, ?)
        `).bind(
          crypto.randomUUID(), auth.user.id, userId, active ? "active" : "suspended",
          previous ? JSON.stringify({ permissions: previous.permissions_json, active: previous.active }) : null,
          JSON.stringify({ permissions, active }), now,
        ));
        await env.DB.batch(statements);
        return json({ ok: true, userId, permissions, active: active === 1 });
      },
    },
  },
});
