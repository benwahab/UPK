import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

function json(status: number) {
  return new Response(null, { status, headers: { "cache-control": "no-store" } });
}

type AnalyticsRequest = {
  visitorId?: unknown;
  sessionId?: unknown;
  path?: unknown;
  referrer?: unknown;
};

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9-]{16,64}$/.test(value);
}

export const Route = createFileRoute("/api/analytics/event")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = new URL(request.url);
        const origin = request.headers.get("origin");
        if (origin && origin !== url.origin) return json(403);

        let body: AnalyticsRequest;
        try {
          body = await request.json() as AnalyticsRequest;
        } catch {
          return json(400);
        }

        if (!validId(body.visitorId) || !validId(body.sessionId)) return json(400);
        if (typeof body.path !== "string" || !body.path.startsWith("/") || body.path.length > 180 || body.path.startsWith("/api/")) return json(400);

        let source = "direct";
        if (typeof body.referrer === "string" && body.referrer.length <= 2048) {
          try {
            const referrer = new URL(body.referrer);
            const host = referrer.hostname.toLowerCase();
            if (host && host !== url.hostname && host !== "universpk.com" && !host.endsWith(".universpk.com")) source = host.slice(0, 253);
          } catch {
            // Ignore malformed referrers and keep the direct source.
          }
        }

        const userAgent = request.headers.get("user-agent") ?? "";
        const deviceType = /ipad|tablet|playbook|silk/i.test(userAgent)
          ? "tablet"
          : /mobile|android|iphone|ipod/i.test(userAgent)
            ? "mobile"
            : userAgent
              ? "desktop"
              : "unknown";
        const cf = (request as Request & { cf?: { country?: string; region?: string; city?: string } }).cf;
        const country = typeof cf?.country === "string" && /^[A-Z]{2}$/.test(cf.country) ? cf.country : null;
        const region = typeof cf?.region === "string" ? cf.region.slice(0, 100) : null;
        const city = typeof cf?.city === "string" ? cf.city.slice(0, 100) : null;
        const now = new Date().toISOString();

        await env.DB.prepare(
          "INSERT INTO analytics_events (id, visitor_id, session_id, event_name, page_path, source, device_type, country_code, region, city, created_at) VALUES (?, ?, ?, 'page_view', ?, ?, ?, ?, ?, ?, ?)",
        ).bind(
          crypto.randomUUID(),
          body.visitorId,
          body.sessionId,
          body.path,
          source,
          deviceType,
          country,
          region,
          city,
          now,
        ).run();

        return json(204);
      },
    },
  },
});
