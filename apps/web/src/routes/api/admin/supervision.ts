import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../../lib/auth.server";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}
function isSuperAdmin(email: string) {
  return (env.ADMIN_EMAILS ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());
}
async function authorize(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Authentication required." }, 401) };
  if (session.user.emailVerified !== true || !isSuperAdmin(session.user.email)) return { response: json({ message: "Forbidden." }, 403) };
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return { response: json({ message: "Invalid origin." }, 403) };
  }
  return { user: session.user };
}
async function audit(actorId: string, targetId: string, action: string, details: unknown, now: string) {
  await env.DB.prepare(`
    INSERT INTO moderator_supervision_audit (id, actor_user_id, target_user_id, action, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(crypto.randomUUID(), actorId, targetId, action, JSON.stringify(details ?? {}), now).run();
}
async function approvedModerator(userId: string) {
  return env.DB.prepare(`
    SELECT a.user_id, u.email FROM account_applications a
    JOIN users u ON u.id = a.user_id
    WHERE a.user_id = ? AND a.account_type = 'moderation' AND a.status = 'approved'
      AND NOT EXISTS (SELECT 1 FROM delegated_admins d WHERE d.user_id = a.user_id AND d.active = 1)
    LIMIT 1
  `).bind(userId).first<{ user_id: string; email: string }>();
}

export const Route = createFileRoute("/api/admin/supervision")({
  server: { handlers: {
    GET: async ({ request }) => {
      const auth = await authorize(request);
      if (auth.response) return auth.response;
      const [moderators, supervisors, regions, departments, communes, territories, members, activity, requests, events] = await Promise.all([
        env.DB.prepare(`
          SELECT u.id AS user_id, u.name, u.email, a.city, a.commune, a.neighborhood
          FROM account_applications a JOIN users u ON u.id = a.user_id
          WHERE a.account_type = 'moderation' AND a.status = 'approved'
            AND NOT EXISTS (SELECT 1 FROM delegated_admins d WHERE d.user_id = a.user_id AND d.active = 1)
          ORDER BY u.name COLLATE NOCASE
        `).all(),
        env.DB.prepare(`
          SELECT s.user_id, u.name, u.email, s.active, s.can_review_applications, s.appointed_at
          FROM moderator_supervisors s JOIN users u ON u.id = s.user_id
          ORDER BY s.active DESC, u.name COLLATE NOCASE
        `).all(),
        env.DB.prepare("SELECT id, nom, country_code FROM regions ORDER BY nom COLLATE NOCASE").all(),
        env.DB.prepare("SELECT id, region_id, nom FROM departements ORDER BY nom COLLATE NOCASE").all(),
        env.DB.prepare("SELECT id, departement_id, nom FROM communes ORDER BY nom COLLATE NOCASE").all(),
        env.DB.prepare(`
          SELECT t.id, t.supervisor_user_id, t.region_id, t.departement_id, t.commune_id,
            COALESCE(r.nom, dr.nom, cr.nom) AS region_name,
            COALESCE(r.country_code, dr.country_code, cr.country_code) AS country_code,
            d.nom AS departement_name, c.nom AS commune_name
          FROM moderator_supervisor_territories t
          LEFT JOIN regions r ON r.id = t.region_id
          LEFT JOIN departements d ON d.id = t.departement_id
          LEFT JOIN regions dr ON dr.id = d.region_id
          LEFT JOIN communes c ON c.id = t.commune_id
          LEFT JOIN departements cd ON cd.id = c.departement_id
          LEFT JOIN regions cr ON cr.id = cd.region_id
          ORDER BY COALESCE(r.nom, d.nom, c.nom) COLLATE NOCASE
        `).all(),
        env.DB.prepare(`
          SELECT m.moderator_user_id, m.supervisor_user_id, u.name, u.email,
            a.city, a.commune, a.neighborhood
          FROM moderator_supervision_members m
          JOIN users u ON u.id = m.moderator_user_id
          LEFT JOIN account_applications a ON a.user_id = m.moderator_user_id
          ORDER BY u.name COLLATE NOCASE
        `).all(),
        env.DB.prepare(`
          SELECT x.id, x.actor_user_id, actor.name AS actor_name, x.target_user_id,
            target.name AS target_name, x.action, x.details_json, x.created_at
          FROM moderator_supervision_audit x
          LEFT JOIN users actor ON actor.id = x.actor_user_id
          LEFT JOIN users target ON target.id = x.target_user_id
          ORDER BY x.created_at DESC LIMIT 100
        `).all(),
        env.DB.prepare(`
          SELECT r.id, r.requester_user_id, requester.name AS requester_name,
            r.supervisor_user_id, supervisor.name AS supervisor_name, r.request_type,
            r.moderator_user_id, moderator.name AS moderator_name, r.mission_id,
            r.reason, r.status, r.created_at, r.reviewed_at, r.review_note
          FROM moderator_supervision_requests r
          JOIN users requester ON requester.id = r.requester_user_id
          JOIN users supervisor ON supervisor.id = r.supervisor_user_id
          LEFT JOIN users moderator ON moderator.id = r.moderator_user_id
          ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.created_at DESC LIMIT 200
        `).all(),
        env.DB.prepare(`
          SELECT e.id, e.actor_user_id, actor.name AS actor_name, e.supervisor_user_id,
            supervisor.name AS supervisor_name, e.moderator_user_id, moderator.name AS moderator_name,
            e.mission_id, e.event_type, e.details_json, e.created_at
          FROM moderator_supervision_events e
          LEFT JOIN users actor ON actor.id = e.actor_user_id
          LEFT JOIN users supervisor ON supervisor.id = e.supervisor_user_id
          LEFT JOIN users moderator ON moderator.id = e.moderator_user_id
          ORDER BY e.created_at DESC LIMIT 200
        `).all(),
      ]);
      return json({
        moderators: moderators.results ?? [], supervisors: supervisors.results ?? [],
        regions: regions.results ?? [], departments: departments.results ?? [], communes: communes.results ?? [],
        territories: territories.results ?? [], members: members.results ?? [], activity: activity.results ?? [],
        requests: requests.results ?? [], events: events.results ?? [],
      });
    },
    POST: async ({ request }) => {
      const auth = await authorize(request);
      if (auth.response) return auth.response;
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; }
      catch { return json({ message: "Invalid request body." }, 400); }
      const action = typeof body.action === "string" ? body.action : "";
      const userId = typeof body.userId === "string" ? body.userId.trim() : "";
      const now = new Date().toISOString();
      if (action === "review_request") {
        const requestId = typeof body.requestId === "string" ? body.requestId : "";
        const decision = body.decision;
        const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
        if (!requestId || !["approved", "rejected"].includes(String(decision))) return json({ message: "Invalid request decision." }, 400);
        const item = await env.DB.prepare(`
          SELECT id, request_type, supervisor_user_id, moderator_user_id, status
          FROM moderator_supervision_requests WHERE id = ? AND status = 'pending'
        `).bind(requestId).first<{id:string;request_type:string;supervisor_user_id:string;moderator_user_id:string|null;status:string}>();
        if (!item) return json({ message: "Pending request not found." }, 404);
        if (item.request_type !== "revoke_moderator" || !item.moderator_user_id) return json({ message: "This request must be handled by its supervisor." }, 400);
        const reviewed = await env.DB.prepare("UPDATE moderator_supervision_requests SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ? AND status = 'pending'").bind(decision, auth.user.id, now, note || null, requestId).run();
        if (!reviewed.meta.changes) return json({ message: "This request has already been reviewed." }, 409);
        if (decision === "approved") {
          await env.DB.prepare("UPDATE account_applications SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE user_id = ? AND account_type = 'moderation' AND status = 'approved'").bind(auth.user.id, now, now, item.moderator_user_id).run();
          await env.DB.prepare("DELETE FROM moderator_supervision_members WHERE moderator_user_id = ? OR supervisor_user_id = ?").bind(item.moderator_user_id, item.moderator_user_id).run();
          await env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE (moderator_user_id = ? OR supervisor_user_id = ?) AND status IN ('pending','in_progress')").bind(now, item.moderator_user_id, item.moderator_user_id).run();
          await env.DB.prepare("UPDATE delegated_admins SET active = 0, permissions_json = '[]', updated_at = ? WHERE user_id = ?").bind(now, item.moderator_user_id).run();
          await env.DB.prepare("UPDATE moderator_supervisors SET active = 0, can_review_applications = 0, updated_at = ? WHERE user_id = ?").bind(now, item.moderator_user_id).run();
        }
        await env.DB.prepare(`
          INSERT INTO moderator_supervision_events (id, actor_user_id, supervisor_user_id, moderator_user_id, mission_id, event_type, details_json, created_at)
          VALUES (?, ?, ?, ?, NULL, ?, ?, ?)
        `).bind(crypto.randomUUID(), auth.user.id, item.supervisor_user_id, item.moderator_user_id, decision === "approved" ? "moderator_revoked" : "moderator_revocation_rejected", JSON.stringify({requestId, note}), now).run();
        return json({ok:true, action, decision});
      }
      if (!userId || userId.length > 128) return json({ message: "Invalid moderator account." }, 400);
      const target = await approvedModerator(userId);
      if (!target || isSuperAdmin(target.email)) return json({ message: "Only an approved moderator can be assigned this responsibility." }, 400);

      if (action === "appoint") {
        const existing = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(userId).first<{active:number}>();
        await env.DB.prepare(`
          INSERT INTO moderator_supervisors (user_id, active, can_review_applications, appointed_by, appointed_at, updated_at)
          VALUES (?, 1, 0, ?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET active = 1, can_review_applications = 0, appointed_by = excluded.appointed_by, appointed_at = excluded.appointed_at, updated_at = excluded.updated_at
        `).bind(userId, auth.user.id, now, now).run();
        await env.DB.prepare("DELETE FROM moderator_supervision_members WHERE moderator_user_id = ?").bind(userId).run();
        await env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE moderator_user_id = ? AND supervisor_user_id != ? AND status IN ('pending','in_progress')").bind(now, userId, userId).run();
        await audit(auth.user.id, userId, "appoint", { reactivated: existing?.active === 0, previousTeamReleased: true }, now);
        return json({ ok: true, action });
      }
      if (action === "revoke") {
        const supervisor = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(userId).first<{active:number}>();
        if (!supervisor) return json({ message: "This moderator is not a supervisor." }, 404);
        await env.DB.prepare("UPDATE moderator_supervisors SET active = 0, can_review_applications = 0, updated_at = ? WHERE user_id = ?").bind(now, userId).run();
        await env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE supervisor_user_id = ? AND status IN ('pending','in_progress')").bind(now, userId).run();
        await env.DB.prepare("DELETE FROM moderator_supervision_members WHERE supervisor_user_id = ?").bind(userId).run();
        await audit(auth.user.id, userId, "revoke_supervisor", { previousActive: supervisor.active, teamUnassigned: true, openMissionsCancelled: true }, now);
        return json({ ok: true, action });
      }
      if (action === "review_permission") {
        if (typeof body.enabled !== "boolean") return json({ message: "Invalid permission value." }, 400);
        const result = await env.DB.prepare("UPDATE moderator_supervisors SET can_review_applications = ?, updated_at = ? WHERE user_id = ? AND active = 1").bind(body.enabled ? 1 : 0, now, userId).run();
        if (!result.meta.changes) return json({ message: "Active supervisor not found." }, 404);
        await audit(auth.user.id, userId, "update_permissions", { can_review_applications: body.enabled }, now);
        return json({ ok: true, action, enabled: body.enabled });
      }
      if (action === "add_territory") {
        const regionId = typeof body.regionId === "string" ? body.regionId : null;
        const departmentId = typeof body.departmentId === "string" ? body.departmentId : null;
        const communeId = typeof body.communeId === "string" ? body.communeId : null;
        const count = [regionId, departmentId, communeId].filter(Boolean).length;
        if (count !== 1) return json({ message: "Select exactly one administrative level." }, 400);
        const supervisor = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(userId).first<{active:number}>();
        if (supervisor?.active !== 1) return json({ message: "Active supervisor not found." }, 404);
        if (regionId && !await env.DB.prepare("SELECT id FROM regions WHERE id = ?").bind(regionId).first()) return json({ message: "Unknown region." }, 400);
        if (departmentId && !await env.DB.prepare("SELECT id FROM departements WHERE id = ?").bind(departmentId).first()) return json({ message: "Unknown department." }, 400);
        if (communeId && !await env.DB.prepare("SELECT id FROM communes WHERE id = ?").bind(communeId).first()) return json({ message: "Unknown commune." }, 400);
        const id = crypto.randomUUID();
        await env.DB.prepare("INSERT INTO moderator_supervisor_territories (id, supervisor_user_id, region_id, departement_id, commune_id, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, userId, regionId, departmentId, communeId, now).run();
        await audit(auth.user.id, userId, "assign_territory", { id, regionId, departmentId, communeId }, now);
        return json({ ok: true, action, id });
      }
      if (action === "remove_territory") {
        const territoryId = typeof body.territoryId === "string" ? body.territoryId : "";
        const territory = await env.DB.prepare("SELECT id FROM moderator_supervisor_territories WHERE id = ? AND supervisor_user_id = ?").bind(territoryId, userId).first();
        if (!territory) return json({ message: "Territory not found." }, 404);
        await env.DB.prepare("DELETE FROM moderator_supervisor_territories WHERE id = ?").bind(territoryId).run();
        await audit(auth.user.id, userId, "remove_territory", { territoryId }, now);
        return json({ ok: true, action });
      }
      if (action === "assign_moderator") {
        const moderatorId = typeof body.moderatorId === "string" ? body.moderatorId.trim() : "";
        const supervisor = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(userId).first<{active:number}>();
        const member = moderatorId ? await approvedModerator(moderatorId) : null;
        const activeSupervisor = moderatorId ? await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(moderatorId).first<{active:number}>() : null;
        if (supervisor?.active !== 1 || !member || moderatorId === userId || isSuperAdmin(member.email) || activeSupervisor?.active === 1) return json({ message: "Invalid supervisor or moderator assignment." }, 400);
        const previous = await env.DB.prepare("SELECT supervisor_user_id FROM moderator_supervision_members WHERE moderator_user_id = ?").bind(moderatorId).first<{supervisor_user_id:string}>();
        if (previous && previous.supervisor_user_id !== userId) {
          await env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE moderator_user_id = ? AND supervisor_user_id = ? AND status IN ('pending','in_progress')").bind(now, moderatorId, previous.supervisor_user_id).run();
          await audit(auth.user.id, previous.supervisor_user_id, "remove_moderator", { moderatorId, reassignedTo: userId }, now);
        }
        await env.DB.prepare(`
          INSERT INTO moderator_supervision_members (moderator_user_id, supervisor_user_id, assigned_by, assigned_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(moderator_user_id) DO UPDATE SET supervisor_user_id = excluded.supervisor_user_id, assigned_by = excluded.assigned_by, assigned_at = excluded.assigned_at
        `).bind(moderatorId, userId, auth.user.id, now).run();
        await audit(auth.user.id, userId, "assign_moderator", { moderatorId, previousSupervisorId: previous?.supervisor_user_id ?? null }, now);
        return json({ ok: true, action, moderatorId });
      }
      if (action === "remove_moderator") {
        const moderatorId = typeof body.moderatorId === "string" ? body.moderatorId.trim() : "";
        const result = await env.DB.prepare("DELETE FROM moderator_supervision_members WHERE moderator_user_id = ? AND supervisor_user_id = ?").bind(moderatorId, userId).run();
        if (!result.meta.changes) return json({ message: "Team assignment not found." }, 404);
        await env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE moderator_user_id = ? AND supervisor_user_id = ? AND status IN ('pending','in_progress')").bind(now, moderatorId, userId).run();
        await audit(auth.user.id, userId, "remove_moderator", { moderatorId, openMissionsCancelled: true }, now);
        return json({ ok: true, action, moderatorId });
      }
      return json({ message: "Unknown supervision action." }, 400);
    },
  } },
});
