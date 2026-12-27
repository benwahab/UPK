import { createFileRoute } from "@tanstack/react-router";
import { isSameOriginMutation } from "../../lib/request-security.server";
import { env } from "cloudflare:workers";
import { getAuth } from "../../lib/auth.server";
import { authorizeProfessionalStore, listAccessibleProfessionalStores } from "../../lib/professional-store-access.server";

type OwnedReport = {
  id: string; place_id: string; place_name: string; report_type: string;
  description: string | null; status: string; report_reason: string | null; created_at: string;
};
type ResponseRow = {
  id: string; report_id: string; message: string; created_at: string;
  response_type: "response" | "review_request"; review_status?: string | null;
  admin_reply?: string | null; reviewed_at?: string | null;
};
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

async function professionalSession(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };
  return { user: session.user };
}
async function selectedStore(userId: string, requestedId: string | null, permission: "reports.read" | "reports.write") {
  let establishmentId = requestedId?.trim() ?? "";
  if (!establishmentId) {
    const stores = await listAccessibleProfessionalStores(env.DB, userId);
    if (stores.length !== 1) return null;
    establishmentId = stores[0]!.id;
  }
  return authorizeProfessionalStore(env.DB, userId, establishmentId, permission);
}

export const Route = createFileRoute("/api/professional-reports")({
  server: { handlers: {
    GET: async ({ request }) => {
      const access = await professionalSession(request);
      if ("response" in access) return access.response;
      const store = await selectedStore(access.user.id, new URL(request.url).searchParams.get("establishmentId"), "reports.read");
      if (!store) return json({ message: "Boutique introuvable ou accès non autorisé." }, 403);
      const reports = await env.DB.prepare(`
        SELECT s.id, s.place_id, p.nom AS place_name, s.type_probleme AS report_type,
               s.description, s.statut AS status, s.motif AS report_reason, s.created_at
        FROM signalements s
        JOIN places p ON p.id = s.place_id
        JOIN professional_establishments e ON e.place_id = p.id
        WHERE e.id = ? AND p.source = 'professional'
        ORDER BY s.created_at DESC LIMIT 100
      `).bind(store.establishmentId).all<OwnedReport>();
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
      return json({ reports: (reports.results ?? []).map((report) => ({
        ...report, responses: responses.filter((response) => response.report_id === report.id),
      })) });
    },
    POST: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const access = await professionalSession(request);
      if ("response" in access) return access.response;
      const body = await request.json().catch(() => null) as {
        reportId?: unknown; message?: unknown; responseType?: unknown; establishmentId?: unknown;
      } | null;
      const reportId = typeof body?.reportId === "string" ? body.reportId.trim() : "";
      const message = typeof body?.message === "string" ? body.message.trim() : "";
      const responseType = body?.responseType === undefined ? "response" : body.responseType;
      if (responseType !== "response" && responseType !== "review_request") return json({ message: "Type de réponse invalide." }, 400);
      if (!reportId || message.length < 5 || message.length > 2000) {
        return json({ message: "Un signalement et une réponse de 5 à 2 000 caractères sont requis." }, 400);
      }
      const report = await env.DB.prepare(`
        SELECT s.id, e.id AS establishment_id
        FROM signalements s
        JOIN places p ON p.id = s.place_id
        JOIN professional_establishments e ON e.place_id = p.id
        WHERE s.id = ? AND p.source = 'professional' LIMIT 1
      `).bind(reportId).first<{ id: string; establishment_id: string }>();
      if (!report) return json({ message: "Signalement introuvable pour ce compte." }, 404);
      const requestedId = typeof body?.establishmentId === "string" ? body.establishmentId : report.establishment_id;
      if (requestedId !== report.establishment_id) return json({ message: "Signalement hors de la boutique sélectionnée." }, 403);
      const store = await authorizeProfessionalStore(env.DB, access.user.id, report.establishment_id, "reports.write");
      if (!store) return json({ message: "Signalement introuvable pour ce compte." }, 404);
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
