import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { aggregateSearchTerms, STATS_MIN_COUNT } from "@upk/domain";
import { getAuth } from "../../lib/auth.server";
import { isSameOriginMutation } from "../../lib/request-security.server";
import { getStoreEntitlements } from "../../lib/store-entitlements.server";
import { getCommercialConfig } from "../../lib/commercial-config.server";
import { authorizeProfessionalStore, listAccessibleProfessionalStores } from "../../lib/professional-store-access.server";
import {
  completeStoreTask, confirmProductOffer, createStoreTask, dismissAlert, listStoreTasks,
  loadDemandAlerts, loadSearchTrends, loadStoreAlerts, loadStoreStats,
} from "../../lib/store-alerts.server";

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });
const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

async function resolveStore(request: Request, body: Record<string, unknown> | null, permission: "catalog.read" | "catalog.write" | "establishment.write") {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return { response: json({ message: "Connexion requise." }, 401) };
  let establishmentId = text(body?.establishmentId ?? new URL(request.url).searchParams.get("establishmentId"), 80);
  if (!establishmentId) {
    const stores = await listAccessibleProfessionalStores(env.DB, session.user.id);
    if (stores.length !== 1) return { response: json({ message: "Sélectionnez explicitement une boutique.", code: "ESTABLISHMENT_REQUIRED" }, 400) };
    establishmentId = stores[0]!.id;
  }
  const access = await authorizeProfessionalStore(env.DB, session.user.id, establishmentId, permission);
  if (!access) return { response: json({ message: "Boutique introuvable ou accès non autorisé." }, 403) };
  return { user: session.user, access };
}

export const Route = createFileRoute("/api/professional-alerts")({
  server: { handlers: {
    GET: async ({ request }) => {
      const resolved = await resolveStore(request, null, "catalog.read");
      if ("response" in resolved) return resolved.response;
      const { user, access } = resolved;
      const now = new Date();
      const nowIso = now.toISOString();
      const config = await getCommercialConfig();
      const canSeeAll = access.role === "owner" || access.permissions.includes("catalog.write");
      const place = await env.DB.prepare("SELECT place_id FROM professional_establishments WHERE id = ?")
        .bind(access.establishmentId).first<{ place_id: string | null }>();
      const since = new Date(now.getTime() - 30 * 86_400_000).toISOString();
      // Tendances et alertes de demande : réservées aux abonnements payants (valides ou en période de grâce).
      const paid = (await getStoreEntitlements(access.establishmentId, now)).plan.state !== "free";
      const demand = paid ? await loadDemandAlerts(env.DB, access.ownerId, access.establishmentId, nowIso) : [];
      const [alerts, tasks, stats, trends] = await Promise.all([
        loadStoreAlerts(env.DB, user.id, access.establishmentId, nowIso, config.gracePeriodDays, demand),
        listStoreTasks(env.DB, access.establishmentId, user.id, canSeeAll),
        place?.place_id ? loadStoreStats(env.DB, access.establishmentId, place.place_id, since) : Promise.resolve(null),
        paid ? loadSearchTrends(env.DB, since) : Promise.resolve({ top: [], missing: [] }),
      ]);
      return json({
        alerts, tasks, stats,
        // Pas de registre de ventes : jamais de « produits les plus vendus ».
        salesDataAvailable: false,
        trendsAvailable: paid,
        trends: {
          windowDays: 30, minCount: STATS_MIN_COUNT,
          topSearches: aggregateSearchTerms(trends.top).slice(0, 10),
          unmetSearches: aggregateSearchTerms(trends.missing).slice(0, 10),
        },
        canManageTasks: access.role === "owner" || access.permissions.includes("establishment.write"),
      });
    },
    POST: async ({ request }) => {
      if (!isSameOriginMutation(request)) return json({ message: "Origine invalide." }, 403);
      const body = await request.json().catch(() => null) as Record<string, unknown> | null;
      const action = text(body?.action, 30);
      const needed = action === "create_task" ? "establishment.write"
        : action === "confirm_product" || action === "complete_task" ? "catalog.write" : "catalog.read";
      if (!["dismiss", "confirm_product", "create_task", "complete_task"].includes(action)) return json({ message: "Action invalide." }, 400);
      // Terminer sa propre tâche ne demande que la lecture ; la règle fine est appliquée dans completeStoreTask.
      const resolved = await resolveStore(request, body, action === "complete_task" ? "catalog.read" : needed);
      if ("response" in resolved) return resolved.response;
      const { user, access } = resolved;
      const nowIso = new Date().toISOString();
      if (action === "dismiss") {
        const key = text(body?.alertKey, 120);
        if (!key) return json({ message: "Alerte manquante." }, 400);
        await dismissAlert(env.DB, user.id, access.establishmentId, key, nowIso);
        return json({ ok: true });
      }
      if (action === "confirm_product") {
        const productId = text(body?.productId, 80);
        if (!productId || !(await confirmProductOffer(env.DB, access.establishmentId, productId, nowIso))) return json({ message: "Produit introuvable." }, 404);
        await env.DB.prepare("INSERT INTO professional_activity_log (id, establishment_id, actor_user_id, action, target_type, target_id, created_at) VALUES (?, ?, ?, 'product.confirm', 'product', ?, ?)")
          .bind(crypto.randomUUID(), access.establishmentId, user.id, productId, nowIso).run();
        return json({ ok: true });
      }
      if (action === "create_task") {
        const result = await createStoreTask(env.DB, access.establishmentId, access.ownerId, user.id, {
          title: text(body?.title, 160), details: text(body?.details, 1000) || null,
          productId: text(body?.productId, 80) || null, assignedToUserId: text(body?.assignedToUserId, 80) || null,
          dueOn: text(body?.dueOn, 10) || null,
        }, nowIso);
        if ("error" in result) return json({ message: result.error }, 400);
        return json({ ok: true, id: result.id }, 201);
      }
      const canSeeAll = access.role === "owner" || access.permissions.includes("catalog.write");
      const done = await completeStoreTask(env.DB, access.establishmentId, text(body?.taskId, 80), user.id, canSeeAll, nowIso);
      return done ? json({ ok: true }) : json({ message: "Tâche introuvable." }, 404);
    },
  } },
});
