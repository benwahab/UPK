import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../../lib/auth.server";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });
async function authorize(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  const admins = (env.ADMIN_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
  if (!session?.user || session.user.emailVerified !== true || !admins.includes(session.user.email.toLowerCase())) return null;
  return session.user;
}
export const Route = createFileRoute("/api/admin/maintenance")({
  server: { handlers: {
    GET: async ({ request }) => {
      if (!(await authorize(request))) return json({ message: "Forbidden." }, 403);
      const row = await env.DB.prepare("SELECT enabled, updated_at FROM site_maintenance WHERE id = 'global'").first<{ enabled: number; updated_at: string }>();
      return json({ enabled: row?.enabled === 1, updatedAt: row?.updated_at ?? null });
    },
    POST: async ({ request }) => {
      const user = await authorize(request);
      if (!user) return json({ message: "Forbidden." }, 403);
      const origin = request.headers.get("origin");
      if (origin && origin !== new URL(request.url).origin) return json({ message: "Invalid origin." }, 403);
      let body: { enabled?: unknown };
      try { body = await request.json() as { enabled?: unknown }; } catch { return json({ message: "Invalid body." }, 400); }
      if (typeof body.enabled !== "boolean") return json({ message: "Invalid maintenance status." }, 400);
      const now = new Date().toISOString();
      await env.DB.prepare("INSERT INTO site_maintenance (id, enabled, updated_at, updated_by) VALUES ('global', ?, ?, ?) ON CONFLICT(id) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at, updated_by = excluded.updated_by")
        .bind(body.enabled ? 1 : 0, now, user.id).run();
      await env.DB.prepare("INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at) VALUES (?, ?, 'super_admin', ?, 'maintenance', 'site', 'global', ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), user.id, body.enabled ? "maintenance.enable" : "maintenance.disable", body.enabled ? "enabled" : "disabled", JSON.stringify({ enabled: !body.enabled }), JSON.stringify({ enabled: body.enabled }), now).run();
      return json({ enabled: body.enabled, updatedAt: now });
    },
  } },
});
