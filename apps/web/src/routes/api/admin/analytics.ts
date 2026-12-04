import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getAuth } from "../../../lib/auth.server";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

export const Route = createFileRoute("/api/admin/analytics")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const session = await getAuth().api.getSession({ headers: request.headers });
        const email = session?.user?.email?.toLowerCase();
        const admins = (env.ADMIN_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
        if (!session?.user || session.user.emailVerified !== true || !email || !admins.includes(email)) {
          return json({ message: "Forbidden." }, 403);
        }

        const url = new URL(request.url);
        const requestedDays = Number(url.searchParams.get("days") ?? "28");
        const days = [7, 28, 90, 365].includes(requestedDays) ? requestedDays : 28;
        const now = new Date();
        const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
        const activeSince = new Date(now.getTime() - 5 * 60 * 1000).toISOString();

        const [summary, trend, pages, sources, devices, countries] = await Promise.all([
          env.DB.prepare(
            "SELECT COUNT(*) AS page_views, COUNT(DISTINCT visitor_id) AS visitors, COUNT(DISTINCT session_id) AS sessions, COUNT(DISTINCT CASE WHEN created_at >= ? THEN visitor_id END) AS active_now FROM analytics_events WHERE created_at >= ?",
          ).bind(activeSince, since).first(),
          env.DB.prepare(
            "SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS page_views, COUNT(DISTINCT visitor_id) AS visitors FROM analytics_events WHERE created_at >= ? GROUP BY day ORDER BY day",
          ).bind(since).all(),
          env.DB.prepare(
            "SELECT page_path AS label, COUNT(*) AS total FROM analytics_events WHERE created_at >= ? GROUP BY page_path ORDER BY total DESC LIMIT 10",
          ).bind(since).all(),
          env.DB.prepare(
            "SELECT source AS label, COUNT(*) AS total FROM analytics_events WHERE created_at >= ? GROUP BY source ORDER BY total DESC LIMIT 10",
          ).bind(since).all(),
          env.DB.prepare(
            "SELECT device_type AS label, COUNT(*) AS total FROM analytics_events WHERE created_at >= ? GROUP BY device_type ORDER BY total DESC",
          ).bind(since).all(),
          env.DB.prepare(
            "SELECT COALESCE(country_code, '—') AS label, COUNT(*) AS total FROM analytics_events WHERE created_at >= ? GROUP BY country_code ORDER BY total DESC LIMIT 10",
          ).bind(since).all(),
        ]);

        return json({
          periodDays: days,
          summary: {
            pageViews: Number(summary?.page_views ?? 0),
            visitors: Number(summary?.visitors ?? 0),
            sessions: Number(summary?.sessions ?? 0),
            activeNow: Number(summary?.active_now ?? 0),
          },
          trend: trend.results ?? [],
          pages: pages.results ?? [],
          sources: sources.results ?? [],
          devices: devices.results ?? [],
          countries: countries.results ?? [],
          collectedSince: since,
        });
      },
    },
  },
});
