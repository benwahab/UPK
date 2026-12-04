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
        const previousSince = new Date(now.getTime() - days * 2 * 24 * 60 * 60 * 1000).toISOString();

        const [summary, trend, pages, sources, devices, countries, firstVisits, interactionSummary, topClicks, campaigns, conversionActions, previousSummary, funnel, retention] = await Promise.all([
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
          env.DB.prepare(
            "SELECT visitor_id, MIN(created_at) AS first_seen FROM analytics_events GROUP BY visitor_id",
          ).all(),
          env.DB.prepare(
            "SELECT SUM(CASE WHEN event_type = 'click' THEN 1 ELSE 0 END) AS clicks, SUM(CASE WHEN event_type = 'search' THEN 1 ELSE 0 END) AS searches, SUM(CASE WHEN event_type = 'conversion' THEN 1 ELSE 0 END) AS conversions, AVG(CASE WHEN event_type = 'engagement' THEN CAST(event_value AS REAL) END) AS average_engagement, COUNT(DISTINCT CASE WHEN event_type = 'engagement' AND CAST(event_value AS INTEGER) >= 10 THEN session_id END) AS engaged_sessions FROM analytics_interactions WHERE created_at >= ?",
          ).bind(since).first(),
          env.DB.prepare(
            "SELECT event_key AS label, COUNT(*) AS total FROM analytics_interactions WHERE event_type = 'click' AND created_at >= ? GROUP BY event_key ORDER BY total DESC LIMIT 10",
          ).bind(since).all(),
          env.DB.prepare(
            "SELECT COALESCE(campaign_source, '—') AS source, COALESCE(campaign_medium, '—') AS medium, COALESCE(campaign_name, '—') AS campaign, COUNT(*) AS total FROM analytics_interactions WHERE event_type = 'campaign' AND created_at >= ? GROUP BY campaign_source, campaign_medium, campaign_name ORDER BY total DESC LIMIT 10",
          ).bind(since).all(),
          env.DB.prepare(
            "SELECT event_key AS label, COUNT(*) AS total FROM analytics_interactions WHERE event_type = 'conversion' AND created_at >= ? GROUP BY event_key ORDER BY total DESC LIMIT 10",
          ).bind(since).all(),
          env.DB.prepare(
            "SELECT COUNT(DISTINCT visitor_id) AS visitors, COUNT(DISTINCT session_id) AS sessions FROM analytics_events WHERE created_at >= ? AND created_at < ?",
          ).bind(previousSince, since).first(),
          env.DB.prepare(
            "SELECT COUNT(DISTINCT e.visitor_id) AS visitors, COUNT(DISTINCT CASE WHEN i.event_type = 'search' THEN i.visitor_id END) AS searchers, COUNT(DISTINCT CASE WHEN i.event_type = 'conversion' THEN i.visitor_id END) AS converters FROM analytics_events e LEFT JOIN analytics_interactions i ON i.visitor_id = e.visitor_id AND i.created_at >= ? WHERE e.created_at >= ? AND e.created_at < ?",
          ).bind(since, since, now.toISOString()).first(),
          env.DB.prepare(
            "WITH first_visits AS (SELECT visitor_id, MIN(created_at) AS first_seen FROM analytics_events GROUP BY visitor_id) SELECT substr(first_seen, 1, 10) AS cohort_day, COUNT(*) AS new_visitors, SUM(CASE WHEN EXISTS (SELECT 1 FROM analytics_events later WHERE later.visitor_id = first_visits.visitor_id AND julianday(later.created_at) > julianday(first_visits.first_seen) + 1 AND julianday(later.created_at) <= julianday(first_visits.first_seen) + 7) THEN 1 ELSE 0 END) AS returned_7d FROM first_visits WHERE first_seen >= ? AND first_seen <= ? GROUP BY cohort_day ORDER BY cohort_day DESC LIMIT 14",
          ).bind(since, new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()).all(),
        ]);

        const visitors = Number(summary?.visitors ?? 0);
        const newVisitors = (firstVisits.results ?? []).filter((row: Record<string, unknown>) => typeof row.first_seen === "string" && row.first_seen >= since).length;
        const sessions = Number(summary?.sessions ?? 0);
        const engagedSessions = Number(interactionSummary?.engaged_sessions ?? 0);
        const engagementRate = sessions > 0 ? Math.round((engagedSessions / sessions) * 1000) / 10 : 0;

        return json({
          periodDays: days,
          summary: {
            pageViews: Number(summary?.page_views ?? 0),
            visitors,
            sessions,
            activeNow: Number(summary?.active_now ?? 0),
          },
          comparison: {
            visitors: Number(previousSummary?.visitors ?? 0),
            sessions: Number(previousSummary?.sessions ?? 0),
            visitorChange: Number(previousSummary?.visitors ?? 0) > 0
              ? Math.round(((visitors - Number(previousSummary?.visitors ?? 0)) / Number(previousSummary?.visitors ?? 0)) * 1000) / 10
              : null,
          },
          funnel: {
            visitors: Number(funnel?.visitors ?? 0),
            searchers: Number(funnel?.searchers ?? 0),
            converters: Number(funnel?.converters ?? 0),
          },
          retention: retention.results ?? [],
          audience: {
            newVisitors,
            returningVisitors: Math.max(0, visitors - newVisitors),
            engagedSessions,
            engagementRate,
            averageEngagementSeconds: Math.round(Number(interactionSummary?.average_engagement ?? 0)),
          },
          behavior: {
            clicks: Number(interactionSummary?.clicks ?? 0),
            searches: Number(interactionSummary?.searches ?? 0),
            topClicks: topClicks.results ?? [],
          },
          conversions: {
            total: Number(interactionSummary?.conversions ?? 0),
            actions: conversionActions.results ?? [],
          },
          campaigns: campaigns.results ?? [],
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
