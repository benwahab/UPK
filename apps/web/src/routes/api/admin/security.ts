import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { authorizeSuperAdmin } from "../../../lib/super-admin.server";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

type CloudflareResult<T> = { success?: boolean; result?: T | null; errors?: unknown[] };

async function cloudflareGet<T>(path: string): Promise<{ ok: true; result: T | null } | { ok: false; reason: string }> {
  const token = env.CLOUDFLARE_SECURITY_API_TOKEN;
  const account = env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !account) return { ok: false, reason: "not_configured" };
  try {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/${path}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { ok: false, reason: response.status === 401 || response.status === 403 ? "permission_denied" : "upstream_error" };
    const body = await response.json() as CloudflareResult<T>;
    if (body.success === false) return { ok: false, reason: "upstream_error" };
    return { ok: true, result: body.result ?? null };
  } catch (error) {
    return { ok: false, reason: error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network_error" };
  }
}

function rows(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.filter((item): item is Record<string, unknown> => !!item && typeof item === "object");
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["issues", "alerts", "items", "data"]) {
      if (Array.isArray(record[key])) return rows(record[key]);
    }
  }
  return [];
}

export const Route = createFileRoute("/api/admin/security")({
  server: { handlers: { GET: async ({ request }) => {
    const auth = await authorizeSuperAdmin(request);
    if (auth.response) return auth.response;
    const now = Math.floor(Date.now() / 1000);
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const [limits, security, activity, alertHistory, workerIssues, workerSummary] = await Promise.all([
      env.DB.prepare("SELECT scope, SUM(count) AS hits, COUNT(*) AS windows FROM rate_limits WHERE expires_at > ? GROUP BY scope ORDER BY hits DESC LIMIT 12").bind(now).all(),
      env.DB.prepare("SELECT j.id, j.action, j.section, j.resultat, j.created_at, u.name AS actor_name FROM journal_admin j LEFT JOIN users u ON u.id = j.acteur_id WHERE j.created_at >= ? AND (LOWER(j.section) LIKE '%auth%' OR LOWER(j.section) LIKE '%security%' OR LOWER(j.action) LIKE '%login%' OR LOWER(j.action) LIKE '%auth%' OR LOWER(j.action) LIKE '%security%') ORDER BY j.created_at DESC LIMIT 30").bind(since).all(),
      env.DB.prepare("SELECT j.id, j.action, j.section, j.resultat, j.created_at, u.name AS actor_name FROM journal_admin j LEFT JOIN users u ON u.id = j.acteur_id ORDER BY j.created_at DESC LIMIT 20").all(),
      cloudflareGet<unknown>("alerting/v3/history?per_page=20&page=1"),
      cloudflareGet<unknown>("workers/observability/issues?perPage=20&page=1&order=desc&orderBy=lastObserved"),
      cloudflareGet<Record<string, unknown>>("workers/observability/issues/summary"),
    ]);
    const cloudflareReady = alertHistory.ok && workerIssues.ok && workerSummary.ok;
    return json({
      generatedAt: new Date().toISOString(),
      rateLimits: limits.results ?? [],
      securityAudit: security.results ?? [],
      recentAdminActivity: activity.results ?? [],
      cloudflare: {
        status: cloudflareReady ? "available" : "partial",
        alerts: alertHistory.ok ? rows(alertHistory.result) : [],
        workerIssues: workerIssues.ok ? rows(workerIssues.result) : [],
        workerSummary: workerSummary.ok ? workerSummary.result : null,
        sources: {
          alerts: alertHistory.ok ? "available" : alertHistory.reason,
          workerIssues: workerIssues.ok ? "available" : workerIssues.reason,
          workerSummary: workerSummary.ok ? "available" : workerSummary.reason,
        },
      },
      coverage: {
        rateLimits: "Les compteurs reflètent les requêtes limitées par UPK ; ils ne prouvent pas à eux seuls une attaque.",
        securityAudit: "Cette liste ne contient que les événements consignés dans le journal administratif. Une liste vide ne garantit pas l'absence de tentative malveillante.",
        cloudflare: cloudflareReady
          ? "Données récupérées directement depuis l'API Cloudflare. Un historique vide signifie qu'aucune alerte n'est retournée sur la période consultée ; cela ne garantit pas l'absence de menace."
          : "Certaines données Cloudflare sont indisponibles. Consultez l'état de chaque source : une erreur d'accès ou de réseau ne signifie pas qu'il n'y a aucun incident.",
      },
    });
  } } },
});
