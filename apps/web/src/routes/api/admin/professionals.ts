import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { createD1ProfessionalAccountRepository } from "@upk/api";
import { getDb } from "../../../lib/repositories.server";
import { authorizeDelegatedPermission } from "../../../lib/delegated-access.server";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

function superAdminEmails(): string[] {
  return (env.ADMIN_EMAILS ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean);
}

export const Route = createFileRoute("/api/admin/professionals")({
  server: { handlers: {
    GET: async ({ request }) => {
      const auth = await authorizeDelegatedPermission(request, "professionals:write");
      if (auth.response) return auth.response;
      const accounts = await createD1ProfessionalAccountRepository(getDb()).list();
      const isSuperAdmin = auth.manager.role === "super_admin";
      const requests = await env.DB.prepare(`
        SELECT id, target_user_id AS targetUserId, target_name AS targetName,
               target_email AS targetEmail, requested_by_id AS requestedById,
               requested_by_role AS requestedByRole, reason, status,
               decided_by_id AS decidedById, decided_by_role AS decidedByRole,
               decision_note AS decisionNote, created_at AS createdAt, decided_at AS decidedAt
        FROM professional_account_deletion_requests
        ${isSuperAdmin ? "" : "WHERE requested_by_id = ?"}
        ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC
        LIMIT 100
      `).bind(...(isSuperAdmin ? [] : [auth.manager.id])).all();
      return json({ accounts, requests: requests.results ?? [], role: auth.manager.role, isSuperAdmin });
    },
    POST: async ({ request }) => {
      const auth = await authorizeDelegatedPermission(request, "professionals:write");
      if (auth.response) return auth.response;
      const body = await request.json().catch(() => null) as Record<string, unknown> | null;
      const userId = typeof body?.userId === "string" ? body.userId : "";
      const action = typeof body?.action === "string" ? body.action : "";
      const repo = createD1ProfessionalAccountRepository(getDb());
      const isSuperAdmin = auth.manager.role === "super_admin";
      const actor = { id: auth.manager.id, role: isSuperAdmin ? "super_admin" : "professional_manager" };

      if (action === "resume_deletion") {
        if (!isSuperAdmin) return json({ message: "Super Admin approval is required." }, 403);
        const requestId = typeof body?.requestId === "string" ? body.requestId : "";
        if (!requestId) return json({ message: "Missing deletion request." }, 400);
        const approved = await env.DB.prepare("SELECT * FROM professional_account_deletion_requests WHERE id = ? AND status = 'approved'").bind(requestId).first<Record<string, unknown>>();
        if (!approved) return json({ message: "No approved deletion request was found." }, 409);
        const targetId = String(approved.target_user_id);
        const target = await env.DB.prepare("SELECT email FROM users WHERE id = ?").bind(targetId).first<{ email: string }>();
        if (!target) {
          await env.DB.prepare("INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at) VALUES (?, ?, 'super_admin', 'professional.delete_request.reconcile_missing', 'professionnels', 'user', ?, 'already_absent', ?, ?, ?)").bind(crypto.randomUUID(), auth.manager.id, targetId, JSON.stringify({ requestId, status: "approved" }), JSON.stringify({ requestId, outcome: "target_already_absent" }), new Date().toISOString()).run();
          return json({ ok: true, alreadyDeleted: true });
        }
        if (superAdminEmails().includes(target.email.toLowerCase())) return json({ message: "The target account is no longer eligible for deletion." }, 409);
        const now = new Date().toISOString();
        const leaseCutoff = new Date(Date.now() - 5 * 60 * 1000).toISOString();
        const claimed = await env.DB.batch([
          env.DB.prepare("UPDATE professional_account_deletion_requests SET decided_at = ? WHERE id = ? AND status = 'approved' AND decided_at <= ?").bind(now, requestId, leaseCutoff),
          env.DB.prepare("INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at) SELECT ?, ?, 'super_admin', 'professional.delete_request.resume_started', 'professionnels', 'user', ?, 'processing', ?, ?, ? WHERE EXISTS (SELECT 1 FROM professional_account_deletion_requests WHERE id = ? AND status = 'approved' AND decided_by_id = ? AND decided_at = ?)").bind(crypto.randomUUID(), auth.manager.id, targetId, JSON.stringify({ requestId, status: "approved" }), JSON.stringify({ requestId, outcome: "resumed_deletion" }), now, requestId, approved.decided_by_id, now),
        ]);
        if ((claimed[0]?.meta?.changes ?? 0) !== 1) return json({ message: "This deletion was recently started. Wait five minutes before retrying." }, 409);
        try {
          const result = await repo.remove(targetId, actor);
          if (!result.deleted) return json({ message: "The account was not deleted. Retry after five minutes." }, 500);
          return json({ ok: true, cleanup: "queued" });
        } catch {
          return json({ message: "Deletion could not be completed. The approved request can be retried after five minutes." }, 500);
        }
      }

      if (action === "approve_deletion" || action === "reject_deletion") {
        if (!isSuperAdmin) return json({ message: "Super Admin approval is required." }, 403);
        const requestId = typeof body?.requestId === "string" ? body.requestId : "";
        if (!requestId) return json({ message: "Missing deletion request." }, 400);
        const pending = await env.DB.prepare(
          "SELECT * FROM professional_account_deletion_requests WHERE id = ? AND status = 'pending'"
        ).bind(requestId).first<Record<string, unknown>>();
        if (!pending) return json({ message: "This request is no longer pending." }, 409);
        const now = new Date().toISOString();
        if (action === "reject_deletion") {
          const rejectionNote = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
          const rejected = await env.DB.batch([
            env.DB.prepare(`
              UPDATE professional_account_deletion_requests
              SET status = 'rejected', decided_by_id = ?, decided_by_role = 'super_admin',
                  decision_note = ?, decided_at = ?
              WHERE id = ? AND status = 'pending'
            `).bind(auth.manager.id, rejectionNote, now, requestId),
            env.DB.prepare(`
              INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
              SELECT ?, ?, 'super_admin', 'professional.delete_request.reject', 'professionnels', 'user', ?, 'rejected', ?, ?, ?
              WHERE EXISTS (
                SELECT 1 FROM professional_account_deletion_requests
                WHERE id = ? AND status = 'rejected' AND decided_by_id = ? AND decided_at = ?
              )
            `).bind(crypto.randomUUID(), auth.manager.id, String(pending.target_user_id),
              JSON.stringify({ status: "pending" }), JSON.stringify({ status: "rejected", requestId }),
              now, requestId, auth.manager.id, now),
          ]);
          if ((rejected[0]?.meta?.changes ?? 0) !== 1) return json({ message: "This request is no longer pending." }, 409);
          return json({ ok: true });
        }
        const currentTarget = await env.DB.prepare("SELECT email FROM users WHERE id = ?").bind(String(pending.target_user_id)).first<{ email: string }>();
        if (!currentTarget || superAdminEmails().includes(currentTarget.email.toLowerCase())) {
          return json({ message: "The target account is no longer eligible for deletion." }, 409);
        }
        const approvalNote = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
        const claimed = await env.DB.batch([
          env.DB.prepare(`
            UPDATE professional_account_deletion_requests
            SET status = 'approved', decided_by_id = ?, decided_by_role = 'super_admin',
                decision_note = ?, decided_at = ?
            WHERE id = ? AND status = 'pending'
          `).bind(auth.manager.id, approvalNote, now, requestId),
          env.DB.prepare(`
            INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
            SELECT ?, ?, 'super_admin', 'professional.delete_request.approval_started', 'professionnels', 'user', ?, 'processing', ?, ?, ?
            WHERE EXISTS (
              SELECT 1 FROM professional_account_deletion_requests
              WHERE id = ? AND status = 'approved' AND decided_by_id = ? AND decided_at = ?
            )
          `).bind(crypto.randomUUID(), auth.manager.id, String(pending.target_user_id),
            JSON.stringify({ status: "pending" }),
            JSON.stringify({ status: "approved", requestId, outcome: "deletion_processing" }),
            now, requestId, auth.manager.id, now),
        ]);
        if ((claimed[0]?.meta?.changes ?? 0) !== 1) return json({ message: "This request is no longer pending." }, 409);
        let result: { deleted: boolean };
        try {
          result = await repo.remove(String(pending.target_user_id), actor);
        } catch {
          const stillExists = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(String(pending.target_user_id)).first<{ id: string }>();
          if (stillExists) {
            await env.DB.batch([
              env.DB.prepare(`
                UPDATE professional_account_deletion_requests
                SET status = 'pending', decided_by_id = NULL, decided_by_role = NULL,
                    decision_note = NULL, decided_at = NULL
                WHERE id = ? AND status = 'approved' AND decided_by_id = ?
              `).bind(requestId, auth.manager.id),
              env.DB.prepare(`
                INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
                SELECT ?, ?, 'super_admin', 'professional.delete_request.approval_failed', 'professionnels', 'user', ?, 'failed', ?, ?, ?
                WHERE EXISTS (
                  SELECT 1 FROM professional_account_deletion_requests
                  WHERE id = ? AND status = 'pending' AND decided_at IS NULL
                )
              `).bind(crypto.randomUUID(), auth.manager.id, String(pending.target_user_id),
                JSON.stringify({ status: "approved", requestId }),
                JSON.stringify({ status: "pending", outcome: "deletion_failed" }),
                new Date().toISOString(), requestId),
            ]);
          }
          return json({ message: "Deletion could not be completed. The request remains available for review if the account still exists." }, 500);
        }
        if (!result.deleted) {
          await env.DB.batch([
            env.DB.prepare(`
              UPDATE professional_account_deletion_requests
              SET status = 'pending', decided_by_id = NULL, decided_by_role = NULL,
                  decision_note = NULL, decided_at = NULL
              WHERE id = ? AND status = 'approved' AND decided_by_id = ?
            `).bind(requestId, auth.manager.id),
            env.DB.prepare(`
              INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
              SELECT ?, ?, 'super_admin', 'professional.delete_request.approval_failed', 'professionnels', 'user', ?, 'failed', ?, ?, ?
              WHERE EXISTS (
                SELECT 1 FROM professional_account_deletion_requests
                WHERE id = ? AND status = 'pending' AND decided_at IS NULL
              )
            `).bind(crypto.randomUUID(), auth.manager.id, String(pending.target_user_id),
              JSON.stringify({ status: "approved", requestId }),
              JSON.stringify({ status: "pending", outcome: "target_missing" }),
              new Date().toISOString(), requestId),
          ]);
          return json({ message: "The professional account no longer exists; no deletion was performed." }, 409);
        }
        return json({ ok: true, cleanup: "queued" });
      }

      if (!userId) return json({ message: "Missing account." }, 400);
      const target = await env.DB.prepare(`
        SELECT u.email, u.name
        FROM users u
        WHERE u.id = ?
          AND EXISTS (
            SELECT 1 FROM account_applications a
            WHERE a.user_id = u.id AND a.account_type = 'professional'
          )
      `).bind(userId).first<{ email: string; name: string }>();
      if (!target || superAdminEmails().includes(target.email.toLowerCase())) return json({ message: "Account not found." }, 404);

      if (action === "review_request") {
        const responseId = typeof body?.responseId === "string" ? body.responseId.trim() : "";
        const decision = body?.decision;
        const reply = typeof body?.reply === "string" ? body.reply.trim() : "";
        if (!responseId || !["examined", "accepted", "rejected"].includes(String(decision)) || reply.length < 5 || reply.length > 2000) {
          return json({ message: "A valid review decision and an administrative reply of 5 to 2,000 characters are required." }, 400);
        }
        const ok = await repo.reviewRequest(userId, responseId, decision as "examined" | "accepted" | "rejected", reply, actor);
        return ok ? json({ ok: true }) : json({ message: "This review request was not found or has already been decided." }, 409);
      }
      if (action === "approve" || action === "reject") {
        const ok = await repo.review(userId, action, actor);
        return ok ? json({ ok: true }) : json({ message: "Only a pending application can be reviewed." }, 409);
      }
      if (action === "alert") {
        const message = typeof body?.message === "string" ? body.message.trim().slice(0, 500) : "";
        if (message.length < 5) return json({ message: "Write a clear alert message." }, 400);
        const ok = await repo.alert(userId, message, actor);
        return ok ? json({ ok: true }) : json({ message: "Only an active account without an alert can be alerted." }, 409);
      }
      if (action === "clear_alert") {
        const ok = await repo.clearAlert(userId, actor);
        return ok ? json({ ok: true }) : json({ message: "No active alert found." }, 409);
      }
      if (action === "suspend") {
        const message = typeof body?.message === "string" ? body.message.trim().slice(0, 500) : "";
        if (message.length < 5) return json({ message: "Write a clear message for the suspended account." }, 400);
        const ok = await repo.suspend(userId, message, actor);
        return ok ? json({ ok: true }) : json({ message: "Only an approved account can be suspended." }, 409);
      }
      if (action === "reactivate") {
        const ok = await repo.reactivate(userId, actor);
        return ok ? json({ ok: true }) : json({ message: "Only a suspended account can be reactivated." }, 409);
      }
      if (action === "delete") {
        if (body?.confirm !== true) return json({ message: "Deletion must be confirmed." }, 400);
        if (isSuperAdmin) {
          const result = await repo.remove(userId, actor);
          if (!result.deleted) return json({ message: "Professional account not found." }, 404);
          return json({ ok: true, cleanup: "queued" });
        }
        const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
        if (reason.length < 5) return json({ message: "A deletion reason of at least 5 characters is required." }, 400);
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        try {
          const created = await env.DB.batch([
            env.DB.prepare(`
              INSERT INTO professional_account_deletion_requests
                (id, target_user_id, target_name, target_email, requested_by_id, requested_by_role, reason, status, created_at)
              VALUES (?, ?, ?, ?, ?, 'professional_manager', ?, 'pending', ?)
            `).bind(id, userId, target.name, target.email, auth.manager.id, reason, now),
            env.DB.prepare(`
              INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at)
              SELECT ?, ?, 'professional_manager', 'professional.delete_request.create', 'professionnels', 'user', ?, 'pending', NULL, ?, ?
              WHERE EXISTS (
                SELECT 1 FROM professional_account_deletion_requests
                WHERE id = ? AND target_user_id = ? AND requested_by_id = ? AND status = 'pending'
              )
            `).bind(crypto.randomUUID(), auth.manager.id, userId,
              JSON.stringify({ requestId: id, reason }), now, id, userId, auth.manager.id),
          ]);
          if ((created[0]?.meta?.changes ?? 0) !== 1) {
            return json({ message: "A pending deletion request already exists for this account." }, 409);
          }
        } catch {
          return json({ message: "A pending deletion request already exists for this account." }, 409);
        }
        return json({ ok: true, requestId: id, status: "pending" });
      }
      return json({ message: "Unknown action." }, 400);
    },
  } },
});
