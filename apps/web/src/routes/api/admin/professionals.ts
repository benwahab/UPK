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
      return json({ accounts, role: auth.manager.role });
    },
    POST: async ({ request }) => {
      const auth = await authorizeDelegatedPermission(request, "professionals:write");
      if (auth.response) return auth.response;
      const body = await request.json().catch(() => null) as Record<string, unknown> | null;
      const userId = typeof body?.userId === "string" ? body.userId : "";
      const action = typeof body?.action === "string" ? body.action : "";
      if (!userId) return json({ message: "Missing account." }, 400);
      const repo = createD1ProfessionalAccountRepository(getDb());
      const actor = { id: auth.manager.id, role: auth.manager.role === "super_admin" ? "super_admin" : "professional_manager" };
      // Le compte du super admin n'est jamais modifiable depuis cet espace.
      const target = await env.DB.prepare("SELECT email FROM users WHERE id = ?").bind(userId).first<{ email: string }>();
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
        const result = await repo.remove(userId, actor);
        if (!result.deleted) return json({ message: "Professional account not found." }, 404);
        const bucket = env.PHOTOS;
        if (bucket) await Promise.allSettled(result.photoKeys.map((key) => bucket.delete(key)));
        return json({ ok: true });
      }
      return json({ message: "Unknown action." }, 400);
    },
  } },
});
