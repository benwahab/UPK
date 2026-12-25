import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../../lib/auth.server";
import { isSameOriginMutation } from "../../../lib/request-security.server";

// Lieux dont les codes ADM1/ADM2/ADM3 correspondent aux territoires du superviseur (3 paramètres : id x3).
const ZONE_CONDITION = `AND (
  json_extract(p.metadata, '$.admin.adm1.code') IN (SELECT b.code FROM moderator_supervisor_admin_territories t JOIN admin_boundaries b ON b.id = t.boundary_id WHERE t.supervisor_user_id = ? AND t.boundary_level = 'ADM1')
  OR json_extract(p.metadata, '$.admin.adm2.code') IN (SELECT b.code FROM moderator_supervisor_admin_territories t JOIN admin_boundaries b ON b.id = t.boundary_id WHERE t.supervisor_user_id = ? AND t.boundary_level = 'ADM2')
  OR json_extract(p.metadata, '$.admin.adm3.code') IN (SELECT b.code FROM moderator_supervisor_admin_territories t JOIN admin_boundaries b ON b.id = t.boundary_id WHERE t.supervisor_user_id = ? AND t.boundary_level = 'ADM3')
)`;

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}
async function sessionUser(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  return session?.user ?? null;
}
async function event(actorId: string, supervisorId: string, moderatorId: string | null, missionId: string | null, type: string, details: unknown, now: string) {
  await env.DB.prepare(`
    INSERT INTO moderator_supervision_events
      (id, actor_user_id, supervisor_user_id, moderator_user_id, mission_id, event_type, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(crypto.randomUUID(), actorId, supervisorId, moderatorId, missionId, type, JSON.stringify(details ?? {}), now).run();
}

export const Route = createFileRoute("/api/moderator/supervision")({
  server: { handlers: {
    GET: async ({ request }) => {
      const user = await sessionUser(request);
      if (!user) return json({ message: "Authentication required." }, 401);
      const approved = await env.DB.prepare(`
        SELECT 1 AS ok FROM account_applications a
        WHERE a.user_id = ? AND a.account_type = 'moderation' AND a.status = 'approved'
          AND (
            NOT EXISTS (SELECT 1 FROM delegated_admins d WHERE d.user_id = a.user_id AND d.active = 1)
            OR EXISTS (SELECT 1 FROM moderator_supervisors s WHERE s.user_id = a.user_id AND s.active = 1)
            OR EXISTS (
              SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
              WHERE d.user_id = a.user_id AND d.active = 1 AND permission.value = 'moderation:write'
            )
          )
        LIMIT 1
      `).bind(user.id).first();
      if (!approved) return json({ message: "Moderator account required." }, 403);

      const ownSupervisor = await env.DB.prepare(`
        SELECT active, can_review_applications FROM moderator_supervisors WHERE user_id = ?
      `).bind(user.id).first<{active:number;can_review_applications:number}>();
      const membership = await env.DB.prepare(`
        SELECT m.supervisor_user_id, u.name AS supervisor_name
        FROM moderator_supervision_members m
        JOIN users u ON u.id = m.supervisor_user_id
        JOIN moderator_supervisors s ON s.user_id = m.supervisor_user_id AND s.active = 1
        WHERE m.moderator_user_id = ? LIMIT 1
      `).bind(user.id).first<{supervisor_user_id:string;supervisor_name:string}>();
      const isSupervisor = ownSupervisor?.active === 1;
      // Approved moderators can open their workspace before receiving any assignment.
      // Without a team, the workspace lists stay empty and no supervision rights are granted.
      const supervisorId = isSupervisor ? user.id : membership?.supervisor_user_id ?? user.id;

      const [team, missions, requests, pendingApplications, territories, zonePlaces, territoryPlaces, assignedPlaces] = await Promise.all([
        isSupervisor ? env.DB.prepare(`
          SELECT m.moderator_user_id AS user_id, u.name, u.email
          FROM moderator_supervision_members m JOIN users u ON u.id = m.moderator_user_id
          WHERE m.supervisor_user_id = ?
            AND EXISTS (
              SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
              WHERE d.user_id = m.moderator_user_id AND d.active = 1 AND permission.value = 'moderation:write'
            )
          ORDER BY u.name COLLATE NOCASE
        `).bind(user.id).all() : Promise.resolve({results:[]}),
        env.DB.prepare(`
          SELECT m.id, m.supervisor_user_id, m.moderator_user_id, u.name AS moderator_name,
            m.place_id, p.nom AS place_name, m.title, m.instructions, m.due_at,
            m.status, m.created_at, m.updated_at, m.completed_at
          FROM moderator_supervision_missions m
          JOIN users u ON u.id = m.moderator_user_id
          LEFT JOIN places p ON p.id = m.place_id
          WHERE ${isSupervisor ? "m.supervisor_user_id = ?" : "m.moderator_user_id = ?"}
            ${isSupervisor ? "" : "AND EXISTS (SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission WHERE d.user_id = m.moderator_user_id AND d.active = 1 AND permission.value = 'moderation:write')"}
          ORDER BY CASE m.status WHEN 'pending' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, m.due_at
        `).bind(isSupervisor ? user.id : user.id).all(),
        isSupervisor ? env.DB.prepare(`
          SELECT r.id, r.requester_user_id, requester.name AS requester_name, r.request_type,
            r.moderator_user_id, target.name AS moderator_name, r.mission_id, r.reason,
            r.status, r.created_at
          FROM moderator_supervision_requests r
          JOIN users requester ON requester.id = r.requester_user_id
          LEFT JOIN users target ON target.id = r.moderator_user_id
          WHERE r.supervisor_user_id = ? ORDER BY r.created_at DESC LIMIT 100
        `).bind(user.id).all() : Promise.resolve({results:[]}),
        isSupervisor && ownSupervisor?.can_review_applications === 1 ? env.DB.prepare(`
          SELECT a.id, a.user_id, u.name, u.email, a.first_name, a.last_name, a.phone,
            a.city, a.commune, a.neighborhood, a.intervention_sector,
            a.country_code, r.name AS region_name, d.name AS department_name, c.name AS commune_name,
            a.created_at
          FROM account_applications a
          JOIN users u ON u.id = a.user_id
          LEFT JOIN admin_boundaries r ON r.id = a.admin_region_id
          LEFT JOIN admin_boundaries d ON d.id = a.admin_department_id
          LEFT JOIN admin_boundaries c ON c.id = a.admin_commune_id
          WHERE a.account_type = 'moderation' AND a.status = 'pending'
            AND EXISTS (
              SELECT 1 FROM moderator_supervisor_admin_territories t
              WHERE t.supervisor_user_id = ?
                AND ((t.boundary_level = 'ADM1' AND t.boundary_id = a.admin_region_id)
                  OR (t.boundary_level = 'ADM2' AND t.boundary_id = a.admin_department_id)
                  OR (t.boundary_level = 'ADM3' AND t.boundary_id = a.admin_commune_id))
            )
          ORDER BY a.created_at ASC LIMIT 100
        `).bind(user.id).all() : Promise.resolve({results:[]}),
        isSupervisor ? env.DB.prepare(`
          SELECT t.id, t.boundary_id, t.boundary_level, t.country_code,
            CASE WHEN b.level = 'ADM1' THEN b.id END AS region_id,
            CASE WHEN b.level = 'ADM2' THEN b.id END AS departement_id,
            CASE WHEN b.level = 'ADM3' THEN b.id END AS commune_id,
            CASE WHEN b.level = 'ADM1' THEN b.name WHEN p.level = 'ADM1' THEN p.name ELSE gp.name END AS region_name,
            CASE WHEN b.level = 'ADM2' THEN b.name WHEN b.level = 'ADM3' THEN p.name END AS department_name,
            CASE WHEN b.level = 'ADM3' THEN b.name END AS commune_name
          FROM moderator_supervisor_admin_territories t
          JOIN admin_boundaries b ON b.id = t.boundary_id
          LEFT JOIN admin_boundaries p ON p.id = b.parent_id
          LEFT JOIN admin_boundaries gp ON gp.id = p.parent_id
          WHERE t.supervisor_user_id = ?
          ORDER BY region_name, department_name, commune_name
        `).bind(user.id).all() : Promise.resolve({results:[]}),
        // Lieux à vérifier dans les zones du superviseur et pas encore confiés à un modérateur.
        isSupervisor ? env.DB.prepare(`
          SELECT p.id, p.nom, p.quartier, p.created_at,
            json_extract(p.metadata, '$.admin.adm3.name') AS commune_name
          FROM places p
          WHERE p.statut_publication IN ('en_attente','en_examen') AND p.source = 'soumission_utilisateur'
            AND NOT EXISTS (SELECT 1 FROM place_supervisor_reviews r WHERE r.place_id = p.id AND r.status = 'pending')
            AND NOT EXISTS (SELECT 1 FROM moderator_supervision_missions m WHERE m.place_id = p.id AND m.status IN ('pending','in_progress'))
            AND NOT EXISTS (SELECT 1 FROM moderator_place_assignments a WHERE a.place_id = p.id AND a.status = 'assigned')
            ${ZONE_CONDITION}
          ORDER BY p.created_at ASC
        `).bind(user.id, user.id, user.id).all() : Promise.resolve({results:[]}),
        isSupervisor ? env.DB.prepare(`
          SELECT DISTINCT p.id, p.nom, p.quartier, p.created_at,
            json_extract(p.metadata, '$.admin.adm3.name') AS commune_name,
            COALESCE(assigned.name, direct_assignee.name) AS assigned_moderator_name,
            COALESCE(owner.name, direct_admin.name) AS assigned_supervisor_name,
            COALESCE(m.moderator_user_id, a.moderator_user_id) AS assigned_moderator_id,
            m.supervisor_user_id AS assigned_supervisor_id,
            COALESCE(m.status, CASE WHEN a.status = 'assigned' THEN 'direct_assigned' END) AS mission_status,
            r.status AS review_status
          FROM places p
          LEFT JOIN moderator_supervision_missions m
            ON m.place_id = p.id AND m.status IN ('pending','in_progress')
          LEFT JOIN users assigned ON assigned.id = m.moderator_user_id
          LEFT JOIN users owner ON owner.id = m.supervisor_user_id
          LEFT JOIN moderator_place_assignments a ON a.place_id = p.id AND a.status = 'assigned'
          LEFT JOIN users direct_assignee ON direct_assignee.id = a.moderator_user_id
          LEFT JOIN users direct_admin ON direct_admin.id = a.assigned_by
          LEFT JOIN place_supervisor_reviews r ON r.place_id = p.id AND r.status = 'pending'
          WHERE p.statut_publication IN ('en_attente','en_examen')
            AND p.source = 'soumission_utilisateur'
            ${ZONE_CONDITION}
          ORDER BY p.created_at ASC
        `).bind(user.id, user.id, user.id).all() : Promise.resolve({results:[]}),
        env.DB.prepare(`
          SELECT p.id, p.nom, p.quartier,
            json_extract(p.metadata, '$.admin.adm3.name') AS commune_name,
            a.assigned_at
          FROM moderator_place_assignments a
          JOIN places p ON p.id = a.place_id
          WHERE a.moderator_user_id = ? AND a.status = 'assigned'
            AND (
              EXISTS (
                SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
                WHERE d.user_id = a.moderator_user_id AND d.active = 1 AND permission.value = 'moderation:write'
              )
              OR EXISTS (SELECT 1 FROM moderator_supervisors s WHERE s.user_id = a.moderator_user_id AND s.active = 1)
            )
            AND p.statut_publication IN ('en_attente','en_examen')
          ORDER BY a.assigned_at DESC
        `).bind(user.id).all(),
      ]);
      return json({
        currentUserId: user.id, isSupervisor, canReviewApplications: isSupervisor && ownSupervisor?.can_review_applications === 1,
        supervisor: isSupervisor ? null : { user_id: supervisorId, name: membership?.supervisor_name ?? "" },
        team: team.results ?? [], missions: missions.results ?? [], requests: requests.results ?? [],
        pendingApplications: pendingApplications.results ?? [], territories: territories.results ?? [], zonePlaces: zonePlaces.results ?? [], territoryPlaces: territoryPlaces.results ?? [],
        assignedPlaces: assignedPlaces.results ?? [],
        hasWorkAssignments: (missions.results ?? []).length > 0 || (assignedPlaces.results ?? []).length > 0,
      });
    },
    POST: async ({ request }) => {
      const user = await sessionUser(request);
      if (!user) return json({ message: "Authentication required." }, 401);
      const approved = await env.DB.prepare(`
        SELECT 1 AS ok FROM account_applications a
        WHERE a.user_id = ? AND a.account_type = 'moderation' AND a.status = 'approved'
          AND (
            EXISTS (SELECT 1 FROM moderator_supervisors s WHERE s.user_id = a.user_id AND s.active = 1)
            OR EXISTS (
              SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
              WHERE d.user_id = a.user_id AND d.active = 1 AND permission.value = 'moderation:write'
            )
          )
        LIMIT 1
      `).bind(user.id).first();
      if (!approved) return json({ message: "Moderator account required." }, 403);
      if (!isSameOriginMutation(request)) return json({ message: "Invalid origin." }, 403);
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; }
      catch { return json({ message: "Invalid request body." }, 400); }
      const action = typeof body.action === "string" ? body.action : "";
      const now = new Date().toISOString();
      const supervisorRow = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(user.id).first<{active:number}>();
      const isSupervisor = supervisorRow?.active === 1;
      const membership = await env.DB.prepare("SELECT supervisor_user_id FROM moderator_supervision_members WHERE moderator_user_id = ?").bind(user.id).first<{supervisor_user_id:string}>();
      const supervisorId = isSupervisor ? user.id : membership?.supervisor_user_id;
      if (!supervisorId) return json({ message: "No active supervision assignment." }, 403);
      if (!isSupervisor) {
        const active = await env.DB.prepare("SELECT active FROM moderator_supervisors WHERE user_id = ?").bind(supervisorId).first<{active:number}>();
        if (active?.active !== 1) return json({ message: "Supervisor is inactive." }, 403);
      }

      if (action === "review_application" && isSupervisor) {
        const canReview = await env.DB.prepare("SELECT can_review_applications FROM moderator_supervisors WHERE user_id = ? AND active = 1").bind(user.id).first<{can_review_applications:number}>();
        if (canReview?.can_review_applications !== 1) return json({message:"Application review permission is not enabled."},403);
        const applicationId = typeof body.applicationId === "string" ? body.applicationId : "";
        const decision = body.decision;
        if (!applicationId || !["approved","rejected"].includes(String(decision))) return json({message:"Invalid application decision."},400);
        const application = await env.DB.prepare(`
          SELECT a.user_id FROM account_applications a
          WHERE a.id = ? AND a.account_type = 'moderation' AND a.status = 'pending'
            AND a.admin_region_id IS NOT NULL AND a.admin_department_id IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM moderator_supervisor_admin_territories t
              WHERE t.supervisor_user_id = ?
                AND ((t.boundary_level = 'ADM1' AND t.boundary_id = a.admin_region_id)
                  OR (t.boundary_level = 'ADM2' AND t.boundary_id = a.admin_department_id)
                  OR (t.boundary_level = 'ADM3' AND t.boundary_id = a.admin_commune_id))
            )
          LIMIT 1
        `).bind(applicationId, user.id).first<{user_id:string}>();
        if (!application) return json({message:"Application not found in your assigned territory."},404);
        const reviewed = await env.DB.prepare("UPDATE account_applications SET status = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'").bind(decision, user.id, now, now, applicationId).run();
        if (!reviewed.meta.changes) return json({message:"This application has already been reviewed."},409);
        await event(user.id, user.id, application.user_id, null, decision === "approved" ? "moderator_application_approved" : "moderator_application_rejected", {applicationId}, now);
        return json({ok:true,decision});
      }

      if (action === "claim_place" && isSupervisor) {
        const placeId = typeof body.placeId === "string" ? body.placeId : "";
        if (!placeId) return json({message:"Choose a place to take in charge."},400);
        const inZone = await env.DB.prepare(`SELECT 1 AS ok FROM places p
          WHERE p.id = ? AND p.statut_publication IN ('en_attente','en_examen')
            AND p.source = 'soumission_utilisateur'
            AND NOT EXISTS (SELECT 1 FROM moderator_supervision_missions m
              WHERE m.place_id = p.id AND m.status IN ('pending','in_progress'))
            AND NOT EXISTS (SELECT 1 FROM place_supervisor_reviews r
              WHERE r.place_id = p.id AND r.status = 'pending')
            AND NOT EXISTS (SELECT 1 FROM moderator_place_assignments a WHERE a.place_id = p.id AND a.status = 'assigned')
            ${ZONE_CONDITION}`)
          .bind(placeId, user.id, user.id, user.id).first();
        if (!inZone) return json({message:"Ce lieu est déjà pris en charge ou hors de votre territoire."},409);
        const missionId = crypto.randomUUID();
        try {
          await env.DB.prepare(`
            INSERT INTO moderator_supervision_missions
              (id, supervisor_user_id, moderator_user_id, place_id, title, instructions, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, NULL, 'in_progress', ?, ?)
          `).bind(missionId, user.id, user.id, placeId, "Vérification personnelle", now, now).run();
        } catch {
          return json({message:"Ce lieu vient d'être pris en charge par un autre superviseur."},409);
        }
        await event(user.id, user.id, user.id, missionId, "place_claimed_personally", {placeId}, now);
        return json({ok:true,missionId},201);
      }

      if (action === "create_mission" && isSupervisor) {
        const moderatorId = typeof body.moderatorId === "string" ? body.moderatorId : "";
        const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) : "";
        const instructions = typeof body.instructions === "string" ? body.instructions.trim().slice(0, 2000) : "";
        const dueAt = typeof body.dueAt === "string" && !Number.isNaN(Date.parse(body.dueAt)) ? new Date(body.dueAt).toISOString() : null;
        const member = await env.DB.prepare(`
          SELECT 1 AS ok FROM moderator_supervision_members m
          WHERE m.supervisor_user_id = ? AND m.moderator_user_id = ?
            AND EXISTS (
              SELECT 1 FROM delegated_admins d, json_each(d.permissions_json) permission
              WHERE d.user_id = m.moderator_user_id AND d.active = 1 AND permission.value = 'moderation:write'
            )
        `).bind(user.id, moderatorId).first();
        if (!member || !title) return json({ message: "Choose a member and enter a mission title." }, 400);
        const placeId = typeof body.placeId === "string" && body.placeId ? body.placeId : null;
        if (placeId) {
          const inZone = await env.DB.prepare(`SELECT 1 AS ok FROM places p
            WHERE p.id = ? AND p.statut_publication IN ('en_attente','en_examen')
              AND p.source = 'soumission_utilisateur'
              AND NOT EXISTS (SELECT 1 FROM moderator_supervision_missions m
                WHERE m.place_id = p.id AND m.status IN ('pending','in_progress'))
              AND NOT EXISTS (SELECT 1 FROM place_supervisor_reviews r
                WHERE r.place_id = p.id AND r.status = 'pending')
              AND NOT EXISTS (SELECT 1 FROM moderator_place_assignments a WHERE a.place_id = p.id AND a.status = 'assigned')
              ${ZONE_CONDITION}`)
            .bind(placeId, user.id, user.id, user.id).first();
          if (!inZone) return json({ message: "This place is not pending in your zone." }, 404);
        }
        const missionId = crypto.randomUUID();
        try {
          await env.DB.prepare(`
            INSERT INTO moderator_supervision_missions
              (id, supervisor_user_id, moderator_user_id, place_id, title, instructions, due_at, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
          `).bind(missionId, user.id, moderatorId, placeId, title, instructions || null, dueAt, now, now).run();
        } catch {
          return json({message:"Ce lieu vient d'être pris en charge par un autre superviseur."},409);
        }
        await event(user.id, user.id, moderatorId, missionId, "mission_created", {title, dueAt}, now);
        return json({ok:true, missionId}, 201);
      }

      if (action === "update_mission" && !isSupervisor) {
        const missionId = typeof body.missionId === "string" ? body.missionId : "";
        const status = body.status;
        if (!["pending", "in_progress", "completed"].includes(String(status))) return json({message:"Invalid mission status."},400);
        const mission = await env.DB.prepare("SELECT id, place_id FROM moderator_supervision_missions WHERE id = ? AND moderator_user_id = ? AND supervisor_user_id = ? AND status != 'cancelled'").bind(missionId, user.id, supervisorId).first<{id:string;place_id:string|null}>();
        if (!mission) return json({message:"Mission not found."},404);
        if (status === "completed" && mission.place_id) {
          const place = await env.DB.prepare("SELECT statut_publication FROM places WHERE id = ?").bind(mission.place_id).first<{statut_publication:string}>();
          if (place && ["en_attente","en_examen"].includes(place.statut_publication)) {
            return json({message:"Cette mission sera terminée après la validation du superviseur."},409);
          }
        }
        await env.DB.prepare("UPDATE moderator_supervision_missions SET status = ?, updated_at = ?, completed_at = ? WHERE id = ?").bind(status, now, status === "completed" ? now : null, missionId).run();
        await event(user.id, supervisorId, user.id, missionId, "mission_status_changed", {status}, now);
        return json({ok:true});
      }

      if (action === "request_withdraw_mission" && !isSupervisor) {
        const missionId = typeof body.missionId === "string" ? body.missionId : "";
        const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
        const mission = await env.DB.prepare("SELECT id FROM moderator_supervision_missions WHERE id = ? AND moderator_user_id = ? AND supervisor_user_id = ? AND status != 'cancelled'").bind(missionId, user.id, supervisorId).first();
        if (!mission || reason.length < 5) return json({message:"Mission and reason are required."},400);
        const pendingRequest = await env.DB.prepare("SELECT id FROM moderator_supervision_requests WHERE requester_user_id = ? AND mission_id = ? AND request_type = 'withdraw_mission' AND status = 'pending' LIMIT 1").bind(user.id, missionId).first();
        if (pendingRequest) return json({message:"A withdrawal request is already pending for this mission."},409);
        await env.DB.prepare(`
          INSERT INTO moderator_supervision_requests (id, requester_user_id, supervisor_user_id, request_type, mission_id, reason, created_at)
          VALUES (?, ?, ?, 'withdraw_mission', ?, ?, ?)
        `).bind(crypto.randomUUID(), user.id, supervisorId, missionId, reason, now).run();
        await event(user.id, supervisorId, user.id, missionId, "mission_withdrawal_requested", {reason}, now);
        return json({ok:true},201);
      }

      if (action === "request_revoke_moderator" && isSupervisor) {
        const moderatorId = typeof body.moderatorId === "string" ? body.moderatorId : "";
        const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
        const member = await env.DB.prepare("SELECT 1 AS ok FROM moderator_supervision_members WHERE supervisor_user_id = ? AND moderator_user_id = ?").bind(user.id, moderatorId).first();
        if (!member || reason.length < 5) return json({message:"Team member and reason are required."},400);
        const pendingRequest = await env.DB.prepare("SELECT id FROM moderator_supervision_requests WHERE supervisor_user_id = ? AND moderator_user_id = ? AND request_type = 'revoke_moderator' AND status = 'pending' LIMIT 1").bind(user.id, moderatorId).first();
        if (pendingRequest) return json({message:"A revocation request is already pending for this moderator."},409);
        await env.DB.prepare(`
          INSERT INTO moderator_supervision_requests (id, requester_user_id, supervisor_user_id, request_type, moderator_user_id, reason, created_at)
          VALUES (?, ?, ?, 'revoke_moderator', ?, ?, ?)
        `).bind(crypto.randomUUID(), user.id, user.id, moderatorId, reason, now).run();
        await event(user.id, user.id, moderatorId, null, "moderator_revocation_requested", {reason}, now);
        return json({ok:true},201);
      }

      if (action === "review_withdrawal" && isSupervisor) {
        const requestId = typeof body.requestId === "string" ? body.requestId : "";
        const decision = body.decision;
        const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
        if (!["approved", "rejected"].includes(String(decision))) return json({message:"Invalid decision."},400);
        const item = await env.DB.prepare("SELECT id, mission_id FROM moderator_supervision_requests WHERE id = ? AND supervisor_user_id = ? AND request_type = 'withdraw_mission' AND status = 'pending'").bind(requestId, user.id).first<{id:string;mission_id:string|null}>();
        if (!item) return json({message:"Request not found."},404);
        const reviewed = await env.DB.prepare("UPDATE moderator_supervision_requests SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ? AND supervisor_user_id = ? AND status = 'pending'").bind(decision, user.id, now, note || null, requestId, user.id).run();
        if (!reviewed.meta.changes) return json({message:"Request has already been reviewed."},409);
        if (decision === "approved" && item.mission_id) await env.DB.prepare("UPDATE moderator_supervision_missions SET status = 'cancelled', updated_at = ? WHERE id = ? AND supervisor_user_id = ? AND status IN ('pending','in_progress')").bind(now, item.mission_id, user.id).run();
        await event(user.id, user.id, null, item.mission_id, "withdrawal_request_reviewed", {decision, note}, now);
        return json({ok:true});
      }
      return json({message:"Action not permitted."},403);
    },
  }},
});
