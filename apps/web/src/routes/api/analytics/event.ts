import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { allowPublicWrite } from "../../../lib/request-security.server";

function json(status: number) {
  return new Response(null, { status, headers: { "cache-control": "no-store" } });
}

type AnalyticsRequest = {
  visitorId?: unknown;
  sessionId?: unknown;
  path?: unknown;
  referrer?: unknown;
  eventType?: unknown;
  eventKey?: unknown;
  eventValue?: unknown;
  campaignSource?: unknown;
  campaignMedium?: unknown;
  campaignName?: unknown;
};

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9-]{16,64}$/.test(value);
}

function safeLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 80);
  return normalized || null;
}

function safeCampaign(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/[^a-zA-Z0-9 _.-]/g, "").slice(0, 100);
  return normalized || null;
}

export const Route = createFileRoute("/api/analytics/event")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = new URL(request.url);
        const origin = request.headers.get("origin");
        if (origin && origin !== url.origin) return json(403);
        if (!(await allowPublicWrite(request, "analytics-event", 1200, 600))) return json(429);

        let body: AnalyticsRequest;
        try {
          body = await request.json() as AnalyticsRequest;
        } catch {
          return json(400);
        }

        if (!validId(body.visitorId) || !validId(body.sessionId)) return json(400);
        if (typeof body.path !== "string" || !body.path.startsWith("/") || body.path.length > 180 || body.path.startsWith("/api/")) return json(400);

        const now = new Date().toISOString();
        const baseId = crypto.randomUUID();

        if (!body.eventType || body.eventType === "page_view") {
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

          await env.DB.prepare(
            "INSERT INTO analytics_events (id, visitor_id, session_id, event_name, page_path, source, device_type, country_code, region, city, created_at) VALUES (?, ?, ?, 'page_view', ?, ?, ?, ?, ?, ?, ?)",
          ).bind(baseId, body.visitorId, body.sessionId, body.path, source, deviceType, country, region, city, now).run();

          const campaignSource = safeCampaign(body.campaignSource);
          const campaignMedium = safeCampaign(body.campaignMedium);
          const campaignName = safeCampaign(body.campaignName);
          if (campaignSource || campaignMedium || campaignName) {
            await env.DB.prepare(
              "INSERT INTO analytics_interactions (id, visitor_id, session_id, event_type, event_key, event_value, page_path, campaign_source, campaign_medium, campaign_name, created_at) VALUES (?, ?, ?, 'campaign', 'utm', ?, ?, ?, ?, ?, ?)",
            ).bind(crypto.randomUUID(), body.visitorId, body.sessionId, campaignName, body.path, campaignSource, campaignMedium, campaignName, now).run();
          }
          return json(204);
        }

        const eventType = body.eventType;
        if (!["click", "search", "engagement", "conversion", "custom"].includes(String(eventType))) return json(400);
        const eventKey = safeLabel(body.eventKey);
        if (!eventKey) return json(400);
        const eventValue = safeLabel(body.eventValue);
        if (eventType === "engagement") {
          const seconds = Number(body.eventValue);
          if (!Number.isInteger(seconds) || seconds < 0 || seconds > 86400) return json(400);
          await env.DB.prepare(
            "INSERT INTO analytics_interactions (id, visitor_id, session_id, event_type, event_key, event_value, page_path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          ).bind(baseId, body.visitorId, body.sessionId, eventType, eventKey, String(seconds), body.path, now).run();
          return json(204);
        }

        await env.DB.prepare(
          "INSERT INTO analytics_interactions (id, visitor_id, session_id, event_type, event_key, event_value, page_path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        ).bind(baseId, body.visitorId, body.sessionId, eventType, eventKey, eventValue, body.path, now).run();

        return json(204);
      },
    },
  },
});
