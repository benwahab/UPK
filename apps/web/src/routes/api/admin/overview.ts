import { createFileRoute } from "@tanstack/react-router";
import type { FileRoutesByPath } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../../lib/auth.server";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

export const Route = createFileRoute("/api/admin/overview" as keyof FileRoutesByPath)({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const session = await getAuth().api.getSession({ headers: request.headers });
        const email = session?.user?.email?.toLowerCase();
        const admins = (env.ADMIN_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
        if (!session?.user || !email || !admins.includes(email)) return json({ message: "Forbidden." }, 403);

        const [places, professionals, moderators, pendingPlaces, pendingReports, pendingApplications, recentActivity] = await Promise.all([
          env.DB.prepare("SELECT COUNT(*) AS total FROM places WHERE statut_publication = 'valide' AND actif = 1").first(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM account_applications WHERE account_type = 'professional' AND status = 'approved'").first(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM account_applications WHERE account_type = 'moderation' AND status = 'approved'").first(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM places WHERE statut_publication = 'en_attente'").first(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM signalements WHERE statut IN ('nouveau', 'en_cours')").first(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM account_applications WHERE status = 'pending'").first(),
          env.DB.prepare("SELECT j.id, j.acteur_role, j.action, j.section, j.cible_type, j.cible_id, j.resultat, j.created_at, u.name AS actor_name FROM journal_admin j LEFT JOIN users u ON u.id = j.acteur_id ORDER BY j.created_at DESC LIMIT 20").all(),
        ]);
        return json({
          statistics: { places: Number(places?.total ?? 0), professionals: Number(professionals?.total ?? 0), moderators: Number(moderators?.total ?? 0) },
          alerts: { pendingPlaces: Number(pendingPlaces?.total ?? 0), pendingReports: Number(pendingReports?.total ?? 0), pendingApplications: Number(pendingApplications?.total ?? 0) },
          activity: recentActivity.results ?? [],
        });
      },
    },
  },
});
