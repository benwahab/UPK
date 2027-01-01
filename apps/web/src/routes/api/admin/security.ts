import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { authorizeSuperAdmin } from "../../../lib/super-admin.server";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

export const Route = createFileRoute("/api/admin/security")({
  server: { handlers: { GET: async ({ request }) => {
    const auth = await authorizeSuperAdmin(request);
    if (auth.response) return auth.response;
    const now = Math.floor(Date.now() / 1000);
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const [limits, security, activity] = await Promise.all([
      env.DB.prepare("SELECT scope, SUM(count) AS hits, COUNT(*) AS windows FROM rate_limits WHERE expires_at > ? GROUP BY scope ORDER BY hits DESC LIMIT 12").bind(now).all(),
      env.DB.prepare("SELECT j.id, j.action, j.section, j.resultat, j.created_at, u.name AS actor_name FROM journal_admin j LEFT JOIN users u ON u.id = j.acteur_id WHERE j.created_at >= ? AND (LOWER(j.section) LIKE '%auth%' OR LOWER(j.section) LIKE '%security%' OR LOWER(j.action) LIKE '%login%' OR LOWER(j.action) LIKE '%auth%' OR LOWER(j.action) LIKE '%security%') ORDER BY j.created_at DESC LIMIT 30").bind(since).all(),
      env.DB.prepare("SELECT j.id, j.action, j.section, j.resultat, j.created_at, u.name AS actor_name FROM journal_admin j LEFT JOIN users u ON u.id = j.acteur_id ORDER BY j.created_at DESC LIMIT 20").all(),
    ]);
    return json({
      generatedAt: new Date().toISOString(),
      rateLimits: limits.results ?? [],
      securityAudit: security.results ?? [],
      recentAdminActivity: activity.results ?? [],
      coverage: {
        rateLimits: "Les compteurs reflètent les requêtes limitées par UPK ; ils ne prouvent pas à eux seuls une attaque.",
        securityAudit: "Cette liste ne contient que les événements consignés dans le journal administratif. Une liste vide ne garantit pas l'absence de tentative malveillante.",
        cloudflare: "Les alertes DDoS HTTP et incident Worker sont activées dans Cloudflare et envoyées par e-mail. Les événements Cloudflare détaillés ne sont pas encore intégrés à ce tableau.",
      },
    });
  } } },
});
