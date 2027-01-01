import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { authorizeSuperAdmin } from "../../../lib/super-admin.server";
import { isSameOriginMutation } from "../../../lib/request-security.server";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

export const Route = createFileRoute("/api/admin/overview")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authorizeSuperAdmin(request);
        if (auth.response) return auth.response;

        const url = new URL(request.url);
        if (url.searchParams.has("maintenance")) {
          const row = await env.DB.prepare("SELECT enabled, updated_at FROM site_maintenance WHERE id = 'global'").first<{ enabled: number; updated_at: string }>();
          return json({ enabled: row?.enabled === 1, updatedAt: row?.updated_at ?? null });
        }
        const requestedMonths = Number(url.searchParams.get("months") ?? "6");
        const months = [3, 6, 12].includes(requestedMonths) ? requestedMonths : 6;
        const firstMonth = new Date();
        firstMonth.setUTCDate(1);
        firstMonth.setUTCMonth(firstMonth.getUTCMonth() - (months - 1));
        const trendStart = firstMonth.toISOString().slice(0, 10);

        const [places, professionals, moderators, pendingPlaces, pendingReports, pendingApplications, recentActivity, placeTrend, professionalTrend, moderatorTrend] = await Promise.all([
          env.DB.prepare("SELECT COUNT(*) AS total FROM places WHERE statut_publication = 'valide' AND actif = 1").first(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM account_applications WHERE account_type = 'professional' AND status = 'approved'").first(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM account_applications WHERE account_type = 'moderation' AND status = 'approved'").first(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM places WHERE statut_publication = 'en_attente'").first(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM signalements WHERE statut IN ('nouveau', 'en_cours')").first(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM account_applications WHERE status = 'pending'").first(),
          env.DB.prepare("SELECT j.id, j.acteur_role, j.action, j.section, j.cible_type, j.cible_id, j.resultat, j.created_at, u.name AS actor_name FROM journal_admin j LEFT JOIN users u ON u.id = j.acteur_id ORDER BY j.created_at DESC LIMIT 100").all(),
          env.DB.prepare("SELECT strftime('%Y-%m', created_at) AS month, COUNT(*) AS total FROM places WHERE created_at >= ? GROUP BY month").bind(trendStart).all(),
          env.DB.prepare("SELECT strftime('%Y-%m', created_at) AS month, COUNT(*) AS total FROM account_applications WHERE account_type = 'professional' AND created_at >= ? GROUP BY month").bind(trendStart).all(),
          env.DB.prepare("SELECT strftime('%Y-%m', created_at) AS month, COUNT(*) AS total FROM account_applications WHERE account_type = 'moderation' AND created_at >= ? GROUP BY month").bind(trendStart).all(),
        ]);

        const byMonth = new Map<string, { month: string; places: number; professionals: number; moderators: number }>();
        const now = new Date();
        for (let offset = months - 1; offset >= 0; offset -= 1) {
          const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
          const month = date.toISOString().slice(0, 7);
          byMonth.set(month, { month, places: 0, professionals: 0, moderators: 0 });
        }
        for (const row of placeTrend.results ?? []) {
          const month = byMonth.get(String(row.month));
          if (month) month.places = Number(row.total ?? 0);
        }
        for (const row of professionalTrend.results ?? []) {
          const month = byMonth.get(String(row.month));
          if (month) month.professionals = Number(row.total ?? 0);
        }
        for (const row of moderatorTrend.results ?? []) {
          const month = byMonth.get(String(row.month));
          if (month) month.moderators = Number(row.total ?? 0);
        }

        return json({
          statistics: { places: Number(places?.total ?? 0), professionals: Number(professionals?.total ?? 0), moderators: Number(moderators?.total ?? 0) },
          alerts: { pendingPlaces: Number(pendingPlaces?.total ?? 0), pendingReports: Number(pendingReports?.total ?? 0), pendingApplications: Number(pendingApplications?.total ?? 0) },
          activity: recentActivity.results ?? [],
          trends: Array.from(byMonth.values()),
          trendMonths: months,
        });
      },
      POST: async ({ request }) => {
        const auth = await authorizeSuperAdmin(request);
        if (auth.response) return auth.response;
        const url = new URL(request.url);
        if (!url.searchParams.has("maintenance")) return json({ message: "Not found." }, 404);
        if (!isSameOriginMutation(request)) return json({ message: "Invalid origin." }, 403);
        let body: { enabled?: unknown };
        try { body = await request.json() as { enabled?: unknown }; } catch { return json({ message: "Invalid body." }, 400); }
        if (typeof body.enabled !== "boolean") return json({ message: "Invalid maintenance status." }, 400);
        const now = new Date().toISOString();
        // Keep the maintenance switch and its audit event in one D1 transaction.
        const changed = await env.DB.batch([
          env.DB.prepare("INSERT INTO site_maintenance (id, enabled, updated_at, updated_by) VALUES ('global', ?, ?, ?) ON CONFLICT(id) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at, updated_by = excluded.updated_by").bind(body.enabled ? 1 : 0, now, auth.user.id),
          env.DB.prepare("INSERT INTO journal_admin (id, acteur_id, acteur_role, action, section, cible_type, cible_id, resultat, avant, apres, created_at) VALUES (?, ?, 'super_admin', ?, 'maintenance', 'site', 'global', ?, json_object('enabled', COALESCE((SELECT enabled FROM site_maintenance WHERE id = 'global'), 0) = 1), json_object('enabled', ? = 1), ?)").bind(crypto.randomUUID(), auth.user.id, body.enabled ? "maintenance.enable" : "maintenance.disable", body.enabled ? "enabled" : "disabled", body.enabled ? 1 : 0, now),
        ]);
        if (changed[0]?.meta?.changes !== 1 || changed[1]?.meta?.changes !== 1) {
          return json({ message: "Maintenance update could not be recorded." }, 500);
        }
        return json({ enabled: body.enabled, updatedAt: now });
      },
    },
  },
});
