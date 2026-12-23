import { createFileRoute } from "@tanstack/react-router";
import { isSameOriginMutation } from "../../lib/request-security.server";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";

type OwnedReport = {
  id: string;
  place_id: string;
  place_name: string;
  report_type: string;
  description: string | null;
  status: string;
  report_reason: string | null;
  created_at: string;
};

type ResponseRow = {
  id: string;
  report_id: string;
  message: string;
  created_at: string;
  response_type: "response" | "review_request";
  review_status?: string | null;
  admin_reply?: string | null;
  reviewed_at?: string | null;
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

async function professionalSession(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };
  const account = await env.DB.prepare(
    "SELECT account_type, status FROM account_applications WHERE user_id = ? LIMIT 1",
  ).bind(session.user.id).first<{ account_type: string; status: string }>();
  if (!account || account.account_type !== "professional" || !["approved", "suspended"].includes(account.status)) {
    return { response: json({ message: "Espace professionnel indisponible." }, 403) };
  }
  return { user: session.user };
}

export const Route = createFileRoute("/api/professional-reports")({
  server: { handlers: {
    GET: async ({ request }) => {
      const access = await professionalSession(request);
      if ("response" in access) return access.response;
      const reports = await env.DB.prepare(`
        SELECT s.id, s.place_id, p.nom AS place_name, s.type_probleme AS report_type,
               s.description, s.statut AS status, s.motif AS report_reason, s.created_at
        FROM signalements s
        JOIN places p ON p.id = s.place_id
        WHERE p.owner_id = ? AND p.source = 'professional'
        ORDER BY s.created_at DESC
        LIMIT 100
      `).bind(access.user.id).all<OwnedReport>();
      const ids = (reports.results ?? []).map((report) => report.id);
      let responses: ResponseRow[] = [];
      if (ids.length > 0) {
        const placeholders = ids.map(() => "?").join(",");
        const result = await env.DB.prepare(`
          SELECT r.id, r.report_id, r.message, r.created_at, r.response_type,
                 d.status AS review_status, d.admin_reply, d.reviewed_at
          FROM professional_report_responses r
          LEFT JOIN professional_review_decisions d ON d.response_id = r.id
          WHERE r.report_id IN (${placeholders}) AND r.professional_user_id = ?
          ORDER BY r.created_at ASC
        `).bind(...ids, access.user.id).all<ResponseRow>();
        responses = result.results ?? [];
      }
      return json({
        reports: (reports.results ?? []).map((report) => ({
          ...report,
          responses: responses.filter((response) => response.report_id === report.id),
        })),
      });
    },
    POST: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const access = await professionalSession(request);
      if ("response" in access) return access.response;
      const body = await request.json().catch(() => null) as { reportId?: unknown; message?: unknown; responseType?: unknown } | null;
      const reportId = typeof body?.reportId === "string" ? body.reportId.trim() : "";
      const message = typeof body?.message === "string" ? body.message.trim() : "";
      const responseType = body?.responseType === undefined ? "response" : body.responseType;
      if (responseType !== "response" && responseType !== "review_request") {
        return json({ message: "Type de réponse invalide." }, 400);
      }
      if (!reportId || message.length < 5 || message.length > 2000) {
        return json({ message: "Un signalement et une réponse de 5 à 2 000 caractères sont requis." }, 400);
      }
      const owned = await env.DB.prepare(`
        SELECT s.id
        FROM signalements s
        JOIN places p ON p.id = s.place_id
        WHERE s.id = ? AND p.owner_id = ? AND p.source = 'professional'
        LIMIT 1
      `).bind(reportId, access.user.id).first<{ id: string }>();
      if (!owned) return json({ message: "Signalement introuvable pour ce compte." }, 404);
      // Limite anti-abus : 20 messages par professionnel et par 24 h (réponses et demandes de réexamen confondues).
      const recent = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM professional_report_responses WHERE professional_user_id = ? AND created_at > ?",
      ).bind(access.user.id, new Date(Date.now() - 86_400_000).toISOString()).first<{ n: number }>();
      if ((recent?.n ?? 0) >= 20) return json({ message: "Limite de messages atteinte pour aujourd'hui. Réessayez demain." }, 429);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      await env.DB.prepare(`
        INSERT INTO professional_report_responses (id, report_id, professional_user_id, message, created_at, response_type)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(id, reportId, access.user.id, message, now, responseType).run();
      return json({ ok: true, response: { id, report_id: reportId, message, created_at: now, response_type: responseType } }, 201);
    },
  } },
});
