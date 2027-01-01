import { createFileRoute } from "@tanstack/react-router";
import { isSameOriginMutation } from "../../../lib/request-security.server";
import { env } from "cloudflare:workers";
import { authorizeSuperAdmin } from "../../../lib/super-admin.server";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}
function isSuperAdmin(email: string) {
  return (env.ADMIN_EMAILS ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());
}
async function authorize(request: Request) {
  return authorizeSuperAdmin(request);
}
function auditStatement(actorId: string, targetId: string, action: string, details: unknown, now: string) {
  return env.DB.prepare(`
    INSERT INTO moderator_supervision_audit (id, actor_user_id, target_user_id, action, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(crypto.randomUUID(), actorId, targetId, action, JSON.stringify(details ?? {}), now);
}
async function approvedModerationAccount(userId: string) {
  return env.DB.prepare(`
    SELECT a.user_id, u.email FROM account_applications a
    JOIN users u ON u.id = a.user_id
    WHERE a.user_id = ? AND a.account_type = 'moderation' AND a.status = 'approved'
      AND (
        NOT EXISTS (SELECT 1 FROM delegated_admins d WHERE d.user_id = a.user_id AND d.active = 1)
        OR EXISTS (
          SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
          WHERE d.user_id = a.user_id AND d.active = 1 AND permission.value = 'moderation:write'
        )
      )
    LIMIT 1
  `).bind(userId).first<{ user_id: string; email: string }>();
}
async function approvedModerator(userId: string) {
  return env.DB.prepare(`
    SELECT a.user_id, u.email FROM account_applications a
    JOIN users u ON u.id = a.user_id
    WHERE a.user_id = ? AND a.account_type = 'moderation' AND a.status = 'approved'
      AND (
        EXISTS (
          SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
          WHERE d.user_id = a.user_id AND d.active = 1 AND permission.value = 'moderation:write'
        )
        OR EXISTS (SELECT 1 FROM moderator_supervisors s WHERE s.user_id = a.user_id AND s.active = 1)
      )
    LIMIT 1
  `).bind(userId).first<{ user_id: string; email: string }>();
}

export const Route = createFileRoute("/api/admin/supervision")({
  server: { handlers: {
    GET: async ({ request }) => {
      const auth = await authorize(request);
      if (auth.response) return auth.response;
      const [moderators, supervisorCandidates, supervisors, regions, departments, communes, territories, members, activity, requests, events, missions, pendingPlaces, placeAssignments] = await Promise.all([
        env.DB.prepare(`
          SELECT u.id AS user_id, u.name, u.email, a.city, a.commune, a.neighborhood
          FROM account_applications a JOIN users u ON u.id = a.user_id
          WHERE a.account_type = 'moderation' AND a.status = 'approved'
            AND (
              EXISTS (
                SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
                WHERE d.user_id = a.user_id AND d.active = 1 AND permission.value = 'moderation:write'
              )
              OR EXISTS (SELECT 1 FROM moderator_supervisors s WHERE s.user_id = a.user_id AND s.active = 1)
            )
          ORDER BY u.name COLLATE NOCASE
        `).all(),
        env.DB.prepare(`
          SELECT u.id AS user_id, u.name, u.email, a.city, a.commune, a.neighborhood
          FROM account_applications a JOIN users u ON u.id = a.user_id
          WHERE a.account_type = 'moderation' AND a.status = 'approved'
            AND (
              NOT EXISTS (SELECT 1 FROM delegated_admins d WHERE d.user_id = a.user_id AND d.active = 1)
              OR EXISTS (
                SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
                WHERE d.user_id = a.user_id AND d.active = 1 AND permission.value = 'moderation:write'
              )
            )
          ORDER BY u.name COLLATE NOCASE
        `).all(),
        env.DB.prepare(`
          SELECT s.user_id, u.name, u.email, s.active, s.can_review_applications, s.appointed_at
          FROM moderator_supervisors s JOIN users u ON u.id = s.user_id
          ORDER BY s.active DESC, u.name COLLATE NOCASE
        `).all(),
        env.DB.prepare("SELECT id, name AS nom, country_code FROM admin_boundaries WHERE level = 'ADM1' AND country_code IN ('NE','ML','BF','BJ') ORDER BY name COLLATE NOCASE").all(),
        env.DB.prepare("SELECT id, parent_id AS region_id, name AS nom, country_code FROM admin_boundaries WHERE level = 'ADM2' AND country_code IN ('NE','ML','BF','BJ') ORDER BY name COLLATE NOCASE").all(),
        env.DB.prepare("SELECT id, parent_id AS departement_id, name AS nom, country_code FROM admin_boundaries WHERE level = 'ADM3' AND country_code IN ('NE','ML','BF','BJ') ORDER BY name COLLATE NOCASE").all(),
        env.DB.prepare(`
          SELECT t.id, t.supervisor_user_id, t.boundary_id, t.boundary_level,
            CASE WHEN b.level = 'ADM1' THEN b.id END AS region_id,
            CASE WHEN b.level = 'ADM2' THEN b.id END AS departement_id,
            CASE WHEN b.level = 'ADM3' THEN b.id END AS commune_id,
            CASE WHEN b.level = 'ADM1' THEN b.name WHEN p.level = 'ADM1' THEN p.name ELSE gp.name END AS region_name,
            b.country_code,
            CASE WHEN b.level = 'ADM2' THEN b.name WHEN b.level = 'ADM3' THEN p.name END AS departement_name,
            CASE WHEN b.level = 'ADM3' THEN b.name END AS commune_name
          FROM moderator_supervisor_admin_territories t
          JOIN admin_boundaries b ON b.id = t.boundary_id
          LEFT JOIN admin_boundaries p ON p.id = b.parent_id
          LEFT JOIN admin_boundaries gp ON gp.id = p.parent_id
          ORDER BY region_name COLLATE NOCASE, departement_name COLLATE NOCASE, commune_name COLLATE NOCASE
        `).all(),
        env.DB.prepare(`
          SELECT m.moderator_user_id, m.supervisor_user_id, u.name, u.email,
            a.city, a.commune, a.neighborhood
          FROM moderator_supervision_members m
          JOIN users u ON u.id = m.moderator_user_id
          LEFT JOIN account_applications a ON a.user_id = m.moderator_user_id
          WHERE EXISTS (
            SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
            WHERE d.user_id = m.moderator_user_id AND d.active = 1 AND permission.value = 'moderation:write'
          )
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
        env.DB.prepare(`
          SELECT m.id, m.place_id, m.title, m.instructions, m.due_at, m.status, m.created_at,
            supervisor.name AS supervisor_name, moderator.name AS moderator_name, p.nom AS place_name
          FROM moderator_supervision_missions m
          JOIN users supervisor ON supervisor.id = m.supervisor_user_id
          JOIN users moderator ON moderator.id = m.moderator_user_id
          LEFT JOIN places p ON p.id = m.place_id
          ORDER BY CASE m.status WHEN 'pending' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, m.due_at
          LIMIT 500
        `).all(),
        env.DB.prepare(`
          SELECT p.id, p.nom, p.quartier,
            json_extract(p.metadata, '$.admin.adm3.name') AS commune_name
          FROM places p
          WHERE p.statut_publication IN ('en_attente','en_examen')
            AND p.source = 'soumission_utilisateur'
            AND NOT EXISTS (SELECT 1 FROM place_supervisor_reviews r WHERE r.place_id = p.id AND r.status = 'pending')
            AND NOT EXISTS (SELECT 1 FROM moderator_supervision_missions m WHERE m.place_id = p.id AND m.status IN ('pending','in_progress'))
            AND NOT EXISTS (SELECT 1 FROM moderator_place_assignments a WHERE a.place_id = p.id AND a.status = 'assigned')
          ORDER BY p.created_at ASC LIMIT 500
        `).all(),
        env.DB.prepare(`
          SELECT a.place_id, p.nom AS place_name, a.moderator_user_id,
            u.name AS moderator_name, a.assigned_at
          FROM moderator_place_assignments a
          JOIN places p ON p.id = a.place_id
          JOIN users u ON u.id = a.moderator_user_id
          WHERE a.status = 'assigned'
            AND EXISTS (
              SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
              WHERE d.user_id = a.moderator_user_id AND d.active = 1 AND permission.value = 'moderation:write'
            )
          ORDER BY a.assigned_at DESC LIMIT 500
        `).all(),
      ]);
      return json({
        moderators: moderators.results ?? [], supervisorCandidates: supervisorCandidates.results ?? [], supervisors: supervisors.results ?? [],
        regions: regions.results ?? [], departments: departments.results ?? [], communes: communes.results ?? [],
        territories: territories.results ?? [], members: members.results ?? [], activity: activity.results ?? [],
        requests: requests.results ?? [], events: events.results ?? [], missions: missions.results ?? [],
        pendingPlaces: pendingPlaces.results ?? [], placeAssignments: placeAssignments.results ?? [],
      });
    },
    POST: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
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
        const assignment = await env.DB.prepare("SELECT 1 AS ok FROM moderator_supervision_members m JOIN moderator_supervisors s ON s.user_id = m.supervisor_user_id AND s.active = 1 WHERE m.supervisor_user_id = ? AND m.moderator_user_id = ?").bind(item.supervisor_user_id, item.moderator_user_id).first();
        if (!assignment) return json({ message: "The moderator is no longer assigned to this supervisor. This request is no longer applicable." }, 409);
        const statements = [
          env.DB.prepare(`UPDATE moderator_supervision_requests SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ?
            WHERE id = ? AND status = 'pending'
              AND EXISTS (
                SELECT 1 FROM moderator_supervision_members m
                JOIN moderator_supervisors s ON s.user_id = m.supervisor_user_id AND s.active = 1
                WHERE m.supervisor_user_id = ? AND m.moderator_user_id = ?
              )`)
            .bind(decision, auth.user.id, now, note || null, requestId, item.supervisor_user_id, item.moderator_user_id),
        ];
        if (decision === "approved") {
          statements.push(
            env.DB.prepare("UPDATE account_applications SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE user_id = ? AND account_type = 'moderation' AND status = 'approved' AND EXISTS (SELECT 1 FROM moderator_supervision_requests WHERE id = ? AND status = 'approved' AND reviewed_by = ? AND reviewed_at = ?)").bind(auth.user.id, now, now, item.moderator_user_id, requestId, auth.user.id, now),
            env.DB.prepare("DELETE FROM moderator_supervision_members WHERE (moderator_user_id = ? OR supervisor_user_id = ?) AND EXISTS (SELECT 1 FROM moderator_supervision_requests WHERE id = ? AND status = 'approved' AND reviewed_by = ? AND reviewed_at = ?)").bind(item.moderator_user_id, item.moderator_user_id, requestId, auth.user.id, now),
            env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE (moderator_user_id = ? OR supervisor_user_id = ?) AND status IN ('pending','in_progress') AND EXISTS (SELECT 1 FROM moderator_supervision_requests WHERE id = ? AND status = 'approved' AND reviewed_by = ? AND reviewed_at = ?)").bind(now, item.moderator_user_id, item.moderator_user_id, requestId, auth.user.id, now),
            env.DB.prepare("UPDATE place_supervisor_reviews SET status = 'rejected', note = 'Validation annulée : compte de modération révoqué par le Super Admin.', decided_by = ?, decided_at = ? WHERE (moderator_user_id = ? OR supervisor_user_id = ?) AND status = 'pending' AND EXISTS (SELECT 1 FROM moderator_supervision_requests WHERE id = ? AND status = 'approved' AND reviewed_by = ? AND reviewed_at = ?)").bind(auth.user.id, now, item.moderator_user_id, item.moderator_user_id, requestId, auth.user.id, now),
            env.DB.prepare("UPDATE delegated_admins SET active = 0, permissions_json = '[]', updated_at = ? WHERE user_id = ? AND EXISTS (SELECT 1 FROM moderator_supervision_requests WHERE id = ? AND status = 'approved' AND reviewed_by = ? AND reviewed_at = ?)").bind(now, item.moderator_user_id, requestId, auth.user.id, now),
            env.DB.prepare("UPDATE moderator_supervisors SET active = 0, can_review_applications = 0, updated_at = ? WHERE user_id = ? AND EXISTS (SELECT 1 FROM moderator_supervision_requests WHERE id = ? AND status = 'approved' AND reviewed_by = ? AND reviewed_at = ?)").bind(now, item.moderator_user_id, requestId, auth.user.id, now),
            env.DB.prepare("DELETE FROM moderator_supervisor_admin_territories WHERE supervisor_user_id = ? AND EXISTS (SELECT 1 FROM moderator_supervision_requests WHERE id = ? AND status = 'approved' AND reviewed_by = ? AND reviewed_at = ?)").bind(item.moderator_user_id, requestId, auth.user.id, now),
            env.DB.prepare("DELETE FROM moderator_supervisor_territories WHERE supervisor_user_id = ? AND EXISTS (SELECT 1 FROM moderator_supervision_requests WHERE id = ? AND status = 'approved' AND reviewed_by = ? AND reviewed_at = ?)").bind(item.moderator_user_id, requestId, auth.user.id, now),
          );
        }
        statements.push(env.DB.prepare(`
          INSERT INTO moderator_supervision_events (id, actor_user_id, supervisor_user_id, moderator_user_id, mission_id, event_type, details_json, created_at)
          SELECT ?, ?, ?, ?, NULL, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM moderator_supervision_requests WHERE id = ? AND status = ? AND reviewed_by = ? AND reviewed_at = ?)
        `).bind(crypto.randomUUID(), auth.user.id, item.supervisor_user_id, item.moderator_user_id, decision === "approved" ? "moderator_revoked" : "moderator_revocation_rejected", JSON.stringify({requestId, note}), now, requestId, decision, auth.user.id, now));
        const reviewed = await env.DB.batch(statements);
        if (Number(reviewed[0]?.meta?.changes ?? 0) !== 1) {
          return json({ message: "This request has already been reviewed." }, 409);
        }
        return json({ok:true, action, decision});
      }
      if (action === "takeover_place") {
        const placeId = typeof body.placeId === "string" ? body.placeId.trim() : "";
        const targetType = body.targetType;
        const targetId = typeof body.targetId === "string" ? body.targetId.trim() : "";
        if (!placeId || placeId.length > 128 || !targetId || targetId.length > 128 ||
            !["supervisor", "moderator"].includes(String(targetType))) {
          return json({ message: "Choose a place and a valid new responsible person." }, 400);
        }
        const place = await env.DB.prepare(`
          SELECT id FROM places WHERE id = ?
            AND statut_publication IN ('en_attente','en_examen')
            AND source = 'soumission_utilisateur'
        `).bind(placeId).first<{id:string}>();
        if (!place) return json({ message: "This place is no longer awaiting moderation." }, 404);
        const target = targetType === "supervisor"
          ? await approvedModerationAccount(targetId)
          : await approvedModerator(targetId);
        if (!target || isSuperAdmin(target.email)) return json({ message: "The new responsible person must have the corresponding approved moderation responsibility." }, 400);
        let supervisorId: string;
        let moderatorId: string;
        let missionId: string | null = null;
        if (targetType === "supervisor") {
          const active = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(targetId).first<{active:number}>();
          if (active?.active !== 1) return json({ message: "The target supervisor is not active." }, 400);
          supervisorId = targetId;
          moderatorId = targetId;
          missionId = crypto.randomUUID();
        } else {
          const activeSupervisor = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(targetId).first<{active:number}>();
          if (activeSupervisor?.active === 1) return json({ message: "Choose a supervisor as supervisor, not as a team moderator." }, 400);
          supervisorId = auth.user.id;
          moderatorId = targetId;
        }
        const previous = await env.DB.prepare(`
          SELECT m.id, m.supervisor_user_id, m.moderator_user_id, 'mission' AS assignment_type
          FROM moderator_supervision_missions m
          WHERE m.place_id = ? AND m.status IN ('pending','in_progress')
          UNION ALL
          SELECT NULL, NULL, a.moderator_user_id, 'direct'
          FROM moderator_place_assignments a WHERE a.place_id = ? AND a.status = 'assigned'
          LIMIT 1
        `).bind(placeId, placeId).first<{id:string|null;supervisor_user_id:string|null;moderator_user_id:string|null;assignment_type:string}>();
        const takeoverJournalId = crypto.randomUUID();
        let expectedAssignmentSql = "";
        const expectedAssignmentBindings: unknown[] = [];
        if (previous?.assignment_type === "mission" && previous.id) {
          expectedAssignmentSql = `
            AND EXISTS (SELECT 1 FROM moderator_supervision_missions
              WHERE id = ? AND place_id = ? AND supervisor_user_id = ? AND moderator_user_id = ? AND status IN ('pending','in_progress'))
            AND NOT EXISTS (SELECT 1 FROM moderator_place_assignments WHERE place_id = ? AND status = 'assigned')
            AND NOT EXISTS (SELECT 1 FROM moderator_supervision_missions WHERE place_id = ? AND status IN ('pending','in_progress') AND id != ?)
          `;
          expectedAssignmentBindings.push(previous.id, placeId, previous.supervisor_user_id, previous.moderator_user_id, placeId, placeId, previous.id);
        } else if (previous?.assignment_type === "direct" && previous.moderator_user_id) {
          expectedAssignmentSql = `
            AND EXISTS (SELECT 1 FROM moderator_place_assignments WHERE place_id = ? AND moderator_user_id = ? AND status = 'assigned')
            AND NOT EXISTS (SELECT 1 FROM moderator_supervision_missions WHERE place_id = ? AND status IN ('pending','in_progress'))
          `;
          expectedAssignmentBindings.push(placeId, previous.moderator_user_id, placeId);
        } else {
          expectedAssignmentSql = `
            AND NOT EXISTS (SELECT 1 FROM moderator_supervision_missions WHERE place_id = ? AND status IN ('pending','in_progress'))
            AND NOT EXISTS (SELECT 1 FROM moderator_place_assignments WHERE place_id = ? AND status = 'assigned')
          `;
          expectedAssignmentBindings.push(placeId, placeId);
        }
        const targetStillEligibleSql = targetType === "supervisor"
          ? " AND EXISTS (SELECT 1 FROM moderator_supervisors WHERE user_id = ? AND active = 1)"
          : " AND NOT EXISTS (SELECT 1 FROM moderator_supervisors WHERE user_id = ? AND active = 1)";
        const takeoverStatements = [
          env.DB.prepare(`
            INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
            SELECT ?, ?, 'super_admin', 'moderation.takeover_place', 'supervision', 'place', ?, 'reassigned', ?, ?, ?
            WHERE EXISTS (SELECT 1 FROM places WHERE id = ? AND statut_publication IN ('en_attente','en_examen') AND source = 'soumission_utilisateur')
              ${expectedAssignmentSql}
              ${targetStillEligibleSql}
          `).bind(takeoverJournalId, auth.user.id, placeId, JSON.stringify(previous ?? {}), JSON.stringify({targetType, supervisorId, moderatorId, missionId}), now, placeId, ...expectedAssignmentBindings, targetId),
          env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE place_id = ? AND status IN ('pending','in_progress') AND EXISTS (SELECT 1 FROM journal_admin WHERE id = ? AND action = 'moderation.takeover_place')").bind(now, placeId, takeoverJournalId),
          env.DB.prepare("UPDATE place_supervisor_reviews SET status = 'rejected', note = 'Validation annulée par le Super Admin lors d’une réaffectation.', decided_by = ?, decided_at = ? WHERE place_id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM journal_admin WHERE id = ? AND action = 'moderation.takeover_place')").bind(auth.user.id, now, placeId, takeoverJournalId),
          env.DB.prepare("UPDATE moderator_place_assignments SET status = 'cancelled' WHERE place_id = ? AND status = 'assigned' AND EXISTS (SELECT 1 FROM journal_admin WHERE id = ? AND action = 'moderation.takeover_place')").bind(placeId, takeoverJournalId),
        ];
        if (targetType === "supervisor") {
          takeoverStatements.push(env.DB.prepare(`
            INSERT INTO moderator_supervision_missions
              (id, supervisor_user_id, moderator_user_id, place_id, title, instructions, status, created_at, updated_at)
            SELECT ?, ?, ?, ?, 'Reprise par le Super Admin', NULL, 'in_progress', ?, ?
            WHERE EXISTS (SELECT 1 FROM journal_admin WHERE id = ? AND action = 'moderation.takeover_place')
          `).bind(missionId!, supervisorId, moderatorId, placeId, now, now, takeoverJournalId));
        } else {
          takeoverStatements.push(env.DB.prepare(`
            INSERT INTO moderator_place_assignments (place_id, moderator_user_id, assigned_by, assigned_at, status)
            SELECT ?, ?, ?, ?, 'assigned'
            WHERE EXISTS (SELECT 1 FROM journal_admin WHERE id = ? AND action = 'moderation.takeover_place')
            ON CONFLICT(place_id) DO UPDATE SET moderator_user_id = excluded.moderator_user_id,
              assigned_by = excluded.assigned_by, assigned_at = excluded.assigned_at, status = 'assigned'
          `).bind(placeId, moderatorId, auth.user.id, now, takeoverJournalId));
        }
        if (targetType === "supervisor") {
          takeoverStatements.push(env.DB.prepare(`
            INSERT INTO moderator_supervision_events (id, actor_user_id, supervisor_user_id, moderator_user_id, mission_id, event_type, details_json, created_at)
            SELECT ?, ?, ?, ?, ?, 'place_taken_over_by_admin', ?, ?
            WHERE EXISTS (SELECT 1 FROM journal_admin WHERE id = ? AND action = 'moderation.takeover_place')
          `).bind(crypto.randomUUID(), auth.user.id, supervisorId, moderatorId, missionId, JSON.stringify({placeId, previous}), now, takeoverJournalId));
        }
        let takeoverResult;
        try { takeoverResult = await env.DB.batch(takeoverStatements); }
        catch { return json({ message: "The reassignment could not be completed. Refresh and try again." }, 409); }
        if (Number(takeoverResult[0]?.meta?.changes ?? 0) !== 1) {
          return json({ message: "The place assignment changed or is no longer eligible. Refresh before retrying." }, 409);
        }
        return json({ok:true, action, placeId, targetType, targetId, missionId});
      }
      if (action === "assign_place") {
        const moderatorId = typeof body.moderatorId === "string" ? body.moderatorId.trim() : "";
        const placeId = typeof body.placeId === "string" ? body.placeId.trim() : "";
        if (!moderatorId || moderatorId.length > 128 || !placeId || placeId.length > 128) return json({ message: "Choose an approved moderator and a place." }, 400);
        const moderator = await approvedModerator(moderatorId);
        if (!moderator || isSuperAdmin(moderator.email)) return json({ message: "Only an approved moderator can receive a place." }, 400);
        const place = await env.DB.prepare(`
          SELECT places.id FROM places
          WHERE places.id = ? AND places.statut_publication IN ('en_attente','en_examen') AND places.source = 'soumission_utilisateur'
            AND NOT EXISTS (SELECT 1 FROM place_supervisor_reviews r WHERE r.place_id = places.id AND r.status = 'pending')
            AND NOT EXISTS (SELECT 1 FROM moderator_supervision_missions m WHERE m.place_id = places.id AND m.status IN ('pending','in_progress'))
            AND NOT EXISTS (SELECT 1 FROM moderator_place_assignments a WHERE a.place_id = places.id AND a.status = 'assigned')
        `).bind(placeId).first();
        if (!place) return json({ message: "This place is no longer available for assignment." }, 404);
        try {
          const assigned = await env.DB.batch([
            env.DB.prepare(`
              INSERT INTO moderator_place_assignments (place_id, moderator_user_id, assigned_by, assigned_at, status)
              SELECT ?, ?, ?, ?, 'assigned'
              WHERE EXISTS (
                SELECT 1 FROM places p
                WHERE p.id = ? AND p.statut_publication IN ('en_attente','en_examen')
                  AND p.source = 'soumission_utilisateur'
                  AND NOT EXISTS (SELECT 1 FROM place_supervisor_reviews r WHERE r.place_id = p.id AND r.status = 'pending')
                  AND NOT EXISTS (SELECT 1 FROM moderator_supervision_missions m WHERE m.place_id = p.id AND m.status IN ('pending','in_progress'))
                  AND NOT EXISTS (SELECT 1 FROM moderator_place_assignments a WHERE a.place_id = p.id AND a.status = 'assigned')
              )
              AND EXISTS (
                SELECT 1 FROM account_applications a
                WHERE a.user_id = ? AND a.account_type = 'moderation' AND a.status = 'approved'
                  AND (
                    EXISTS (
                      SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
                      WHERE d.user_id = a.user_id AND d.active = 1 AND permission.value = 'moderation:write'
                    )
                    OR EXISTS (SELECT 1 FROM moderator_supervisors s WHERE s.user_id = a.user_id AND s.active = 1)
                  )
              )
              ON CONFLICT(place_id) DO UPDATE SET moderator_user_id = excluded.moderator_user_id,
                assigned_by = excluded.assigned_by, assigned_at = excluded.assigned_at, status = 'assigned'
              WHERE moderator_place_assignments.status != 'assigned'
            `).bind(placeId, moderatorId, auth.user.id, now, placeId, moderatorId),
            env.DB.prepare(`
              INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, apres, created_at)
              SELECT ?, ?, 'super_admin', 'moderation.assign_place', 'supervision', 'place', ?, 'assigned', ?, ?
              WHERE changes() = 1
            `).bind(crypto.randomUUID(), auth.user.id, placeId, JSON.stringify({ moderatorId }), now),
          ]);
          if (assigned[0]?.meta?.changes !== 1 || assigned[1]?.meta?.changes !== 1) {
            return json({ message: "Ce lieu est déjà pris en charge. Seul le Super Admin peut effectuer une reprise explicite." }, 409);
          }
        } catch {
          return json({ message: "This place has just been assigned to another moderator or supervisor." }, 409);
        }
        return json({ ok: true, action, placeId, moderatorId });
      }
      if (action === "remove_place_assignment") {
        const placeId = typeof body.placeId === "string" ? body.placeId.trim() : "";
        if (!placeId) return json({ message: "Invalid place assignment." }, 400);
        const removed = await env.DB.batch([
          env.DB.prepare("UPDATE moderator_place_assignments SET status = 'cancelled' WHERE place_id = ? AND status = 'assigned'").bind(placeId),
          env.DB.prepare(`
            INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, apres, created_at)
            SELECT ?, ?, 'super_admin', 'moderation.remove_place_assignment', 'supervision', 'place', ?, 'cancelled', '{}', ?
            WHERE changes() = 1
          `).bind(crypto.randomUUID(), auth.user.id, placeId, now),
        ]);
        if (removed[0]?.meta?.changes !== 1 || removed[1]?.meta?.changes !== 1) return json({ message: "Active place assignment not found." }, 404);
        return json({ ok: true, action, placeId });
      }
      if (!userId || userId.length > 128) return json({ message: "Invalid moderator account." }, 400);
      const target = action === "appoint"
        ? await approvedModerationAccount(userId)
        : await approvedModerator(userId);
      if (!target || isSuperAdmin(target.email)) return json({ message: "The account does not have the approved responsibility required for this action." }, 400);

      if (action === "appoint") {
        const existing = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(userId).first<{active:number}>();
        await env.DB.batch([
          env.DB.prepare(`
            INSERT INTO moderator_supervisors (user_id, active, can_review_applications, appointed_by, appointed_at, updated_at)
            VALUES (?, 1, 0, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET active = 1, can_review_applications = 0, appointed_by = excluded.appointed_by, appointed_at = excluded.appointed_at, updated_at = excluded.updated_at
          `).bind(userId, auth.user.id, now, now),
          env.DB.prepare("DELETE FROM moderator_supervision_members WHERE moderator_user_id = ?").bind(userId),
          env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE moderator_user_id = ? AND supervisor_user_id != ? AND status IN ('pending','in_progress')").bind(now, userId, userId),
          env.DB.prepare("UPDATE place_supervisor_reviews SET status = 'rejected', note = 'Validation annulée : le modérateur est devenu superviseur.', decided_by = ?, decided_at = ? WHERE moderator_user_id = ? AND status = 'pending'").bind(auth.user.id, now, userId),
          auditStatement(auth.user.id, userId, "appoint", { reactivated: existing?.active === 0, previousTeamReleased: true }, now),
        ]);
        return json({ ok: true, action });
      }
      if (action === "revoke") {
        const supervisor = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(userId).first<{active:number}>();
        if (!supervisor) return json({ message: "This moderator is not a supervisor." }, 404);
        const revoked = await env.DB.batch([
          env.DB.prepare("UPDATE moderator_supervisors SET active = 0, can_review_applications = 0, updated_at = ? WHERE user_id = ? AND active = 1").bind(now, userId),
          env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE supervisor_user_id = ? AND status IN ('pending','in_progress') AND EXISTS (SELECT 1 FROM moderator_supervisors WHERE user_id = ? AND active = 0 AND updated_at = ?)").bind(now, userId, userId, now),
          env.DB.prepare("UPDATE place_supervisor_reviews SET status = 'rejected', note = 'Validation annulée : rôle de superviseur révoqué par le Super Admin.', decided_by = ?, decided_at = ? WHERE supervisor_user_id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM moderator_supervisors WHERE user_id = ? AND active = 0 AND updated_at = ?)").bind(auth.user.id, now, userId, userId, now),
          env.DB.prepare("DELETE FROM moderator_supervision_members WHERE supervisor_user_id = ? AND EXISTS (SELECT 1 FROM moderator_supervisors WHERE user_id = ? AND active = 0 AND updated_at = ?)").bind(userId, userId, now),
          env.DB.prepare("DELETE FROM moderator_supervisor_admin_territories WHERE supervisor_user_id = ? AND EXISTS (SELECT 1 FROM moderator_supervisors WHERE user_id = ? AND active = 0 AND updated_at = ?)").bind(userId, userId, now),
          env.DB.prepare("DELETE FROM moderator_supervisor_territories WHERE supervisor_user_id = ? AND EXISTS (SELECT 1 FROM moderator_supervisors WHERE user_id = ? AND active = 0 AND updated_at = ?)").bind(userId, userId, now),
          env.DB.prepare("UPDATE moderator_supervision_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, review_note = 'Supervisor role revoked before review.' WHERE supervisor_user_id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM moderator_supervisors WHERE user_id = ? AND active = 0 AND updated_at = ?)").bind(auth.user.id, now, userId, userId, now),
          env.DB.prepare(`
            INSERT INTO moderator_supervision_audit (id, actor_user_id, target_user_id, action, details_json, created_at)
            SELECT ?, ?, ?, 'revoke_supervisor', ?, ?
            WHERE EXISTS (SELECT 1 FROM moderator_supervisors WHERE user_id = ? AND active = 0 AND updated_at = ?)
          `).bind(crypto.randomUUID(), auth.user.id, userId, JSON.stringify({ previousActive: supervisor.active, teamUnassigned: true, territoriesCleared: true, openMissionsCancelled: true, pendingRequestsClosed: true }), now, userId, now),
        ]);
        if (Number(revoked[0]?.meta?.changes ?? 0) !== 1) return json({ message: "This supervisor is no longer active." }, 409);
        return json({ ok: true, action });
      }
      if (action === "review_permission") {
        if (typeof body.enabled !== "boolean") return json({ message: "Invalid permission value." }, 400);
        const result = await env.DB.batch([
          env.DB.prepare("UPDATE moderator_supervisors SET can_review_applications = ?, updated_at = ? WHERE user_id = ? AND active = 1").bind(body.enabled ? 1 : 0, now, userId),
          env.DB.prepare(`
            INSERT INTO moderator_supervision_audit (id, actor_user_id, target_user_id, action, details_json, created_at)
            SELECT ?, ?, ?, 'update_permissions', ?, ? WHERE changes() = 1
          `).bind(crypto.randomUUID(), auth.user.id, userId, JSON.stringify({ can_review_applications: body.enabled }), now),
        ]);
        if (Number(result[0]?.meta?.changes ?? 0) !== 1) return json({ message: "Active supervisor not found." }, 404);
        return json({ ok: true, action, enabled: body.enabled });
      }
      if (action === "add_territory") {
        const regionId = typeof body.regionId === "string" ? body.regionId : null;
        const departmentId = typeof body.departmentId === "string" ? body.departmentId : null;
        const communeId = typeof body.communeId === "string" ? body.communeId : null;
        const selected = [regionId, departmentId, communeId].filter(Boolean);
        if (selected.length !== 1) return json({ message: "Select exactly one administrative level." }, 400);
        const supervisor = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(userId).first<{active:number}>();
        if (supervisor?.active !== 1) return json({ message: "Active supervisor not found." }, 404);
        const boundaryId = selected[0]!;
        const expectedLevel = regionId ? "ADM1" : departmentId ? "ADM2" : "ADM3";
        const boundary = await env.DB.prepare("SELECT id, country_code, level FROM admin_boundaries WHERE id = ? AND level = ? AND country_code IN ('NE','ML','BF','BJ')").bind(boundaryId, expectedLevel).first<{id:string;country_code:string;level:string}>();
        if (!boundary) return json({ message: "Unknown administrative boundary." }, 400);
        const id = crypto.randomUUID();
        try {
          const added = await env.DB.batch([
            env.DB.prepare(`
              INSERT INTO moderator_supervisor_admin_territories (id, supervisor_user_id, boundary_id, country_code, boundary_level, created_at)
              SELECT ?, ?, ?, ?, ?, ?
              WHERE EXISTS (SELECT 1 FROM moderator_supervisors WHERE user_id = ? AND active = 1)
            `).bind(id, userId, boundary.id, boundary.country_code, boundary.level, now, userId),
            env.DB.prepare(`
              INSERT INTO moderator_supervision_audit (id, actor_user_id, target_user_id, action, details_json, created_at)
              SELECT ?, ?, ?, 'assign_territory', ?, ? WHERE changes() = 1
            `).bind(crypto.randomUUID(), auth.user.id, userId, JSON.stringify({ id, boundaryId, countryCode: boundary.country_code, boundaryLevel: boundary.level }), now),
          ]);
          if (Number(added[0]?.meta?.changes ?? 0) !== 1) return json({ message: "Active supervisor not found." }, 409);
        } catch {
          return json({ message: "This territory is already assigned to this supervisor." }, 409);
        }
        return json({ ok: true, action, id });
      }
      if (action === "remove_territory") {
        const territoryId = typeof body.territoryId === "string" ? body.territoryId : "";
        const removed = await env.DB.batch([
          env.DB.prepare("DELETE FROM moderator_supervisor_admin_territories WHERE id = ? AND supervisor_user_id = ?").bind(territoryId, userId),
          env.DB.prepare(`
            INSERT INTO moderator_supervision_audit (id, actor_user_id, target_user_id, action, details_json, created_at)
            SELECT ?, ?, ?, 'remove_territory', ?, ? WHERE changes() = 1
          `).bind(crypto.randomUUID(), auth.user.id, userId, JSON.stringify({ territoryId }), now),
        ]);
        if (Number(removed[0]?.meta?.changes ?? 0) !== 1) return json({ message: "Territory not found." }, 404);
        return json({ ok: true, action });
      }
      if (action === "assign_moderator") {
        const moderatorId = typeof body.moderatorId === "string" ? body.moderatorId.trim() : "";
        const supervisor = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(userId).first<{active:number}>();
        const member = moderatorId ? await approvedModerator(moderatorId) : null;
        const activeSupervisor = moderatorId ? await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(moderatorId).first<{active:number}>() : null;
        if (supervisor?.active !== 1 || !member || moderatorId === userId || isSuperAdmin(member.email) || activeSupervisor?.active === 1) return json({ message: "Invalid supervisor or moderator assignment." }, 400);
        const previous = await env.DB.prepare("SELECT supervisor_user_id FROM moderator_supervision_members WHERE moderator_user_id = ?").bind(moderatorId).first<{supervisor_user_id:string}>();
        const statements = [
          env.DB.prepare(`
            INSERT INTO moderator_supervision_members (moderator_user_id, supervisor_user_id, assigned_by, assigned_at)
            SELECT ?, ?, ?, ?
            WHERE EXISTS (SELECT 1 FROM moderator_supervisors WHERE user_id = ? AND active = 1)
            ON CONFLICT(moderator_user_id) DO UPDATE SET supervisor_user_id = excluded.supervisor_user_id, assigned_by = excluded.assigned_by, assigned_at = excluded.assigned_at
          `).bind(moderatorId, userId, auth.user.id, now, userId),
          env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE moderator_user_id = ? AND supervisor_user_id != ? AND status IN ('pending','in_progress') AND EXISTS (SELECT 1 FROM moderator_supervision_members WHERE moderator_user_id = ? AND supervisor_user_id = ?)").bind(now, moderatorId, userId, moderatorId, userId),
          env.DB.prepare("UPDATE place_supervisor_reviews SET status = 'rejected', note = 'Validation annulée : modérateur réaffecté à une autre équipe.', decided_by = ?, decided_at = ? WHERE moderator_user_id = ? AND supervisor_user_id != ? AND status = 'pending' AND EXISTS (SELECT 1 FROM moderator_supervision_members WHERE moderator_user_id = ? AND supervisor_user_id = ?)").bind(auth.user.id, now, moderatorId, userId, moderatorId, userId),
          env.DB.prepare("UPDATE moderator_supervision_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, review_note = 'Moderator reassigned to another supervision team.' WHERE supervisor_user_id != ? AND status = 'pending' AND (requester_user_id = ? OR moderator_user_id = ?) AND EXISTS (SELECT 1 FROM moderator_supervision_members WHERE moderator_user_id = ? AND supervisor_user_id = ?)").bind(auth.user.id, now, userId, moderatorId, moderatorId, moderatorId, userId),
          env.DB.prepare(`
            INSERT INTO moderator_supervision_audit (id, actor_user_id, target_user_id, action, details_json, created_at)
            SELECT ?, ?, ?, 'assign_moderator', ?, ? WHERE changes() = 1
          `).bind(crypto.randomUUID(), auth.user.id, userId, JSON.stringify({ moderatorId, previousSupervisorId: previous?.supervisor_user_id ?? null, staleTeamWorkCleared: true }), now),
        ];
        const assigned = await env.DB.batch(statements);
        if (Number(assigned[0]?.meta?.changes ?? 0) !== 1) return json({ message: "The moderator assignment changed. Refresh and try again." }, 409);
        return json({ ok: true, action, moderatorId });
      }
      if (action === "remove_moderator") {
        const moderatorId = typeof body.moderatorId === "string" ? body.moderatorId.trim() : "";
        const removalAuditId = crypto.randomUUID();
        const result = await env.DB.batch([
          env.DB.prepare("DELETE FROM moderator_supervision_members WHERE moderator_user_id = ? AND supervisor_user_id = ?").bind(moderatorId, userId),
          env.DB.prepare(`
            INSERT INTO moderator_supervision_audit (id, actor_user_id, target_user_id, action, details_json, created_at)
            SELECT ?, ?, ?, 'remove_moderator', ?, ? WHERE changes() = 1
          `).bind(removalAuditId, auth.user.id, userId, JSON.stringify({ moderatorId, openMissionsCancelled: true, pendingRequestsClosed: true }), now),
          env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE moderator_user_id = ? AND supervisor_user_id = ? AND status IN ('pending','in_progress') AND EXISTS (SELECT 1 FROM moderator_supervision_audit WHERE id = ? AND action = 'remove_moderator')").bind(now, moderatorId, userId, removalAuditId),
          env.DB.prepare("UPDATE place_supervisor_reviews SET status = 'rejected', note = 'Validation annulée : modérateur retiré de l’équipe.', decided_by = ?, decided_at = ? WHERE moderator_user_id = ? AND supervisor_user_id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM moderator_supervision_audit WHERE id = ? AND action = 'remove_moderator')").bind(auth.user.id, now, moderatorId, userId, removalAuditId),
          env.DB.prepare("UPDATE moderator_supervision_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, review_note = 'Moderator removed from this supervision team.' WHERE supervisor_user_id = ? AND status = 'pending' AND (requester_user_id = ? OR moderator_user_id = ?) AND EXISTS (SELECT 1 FROM moderator_supervision_audit WHERE id = ? AND action = 'remove_moderator')").bind(auth.user.id, now, userId, moderatorId, moderatorId, removalAuditId),
        ]);
        if (Number(result[0]?.meta?.changes ?? 0) !== 1 || Number(result[1]?.meta?.changes ?? 0) !== 1) return json({ message: "Team assignment not found." }, 404);
        return json({ ok: true, action, moderatorId });
      }
      return json({ message: "Unknown supervision action." }, 400);
    },
  } },
});
