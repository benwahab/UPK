import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { getDb } from "../../../lib/repositories.server";
import { authorizeDelegatedPermission } from "../../../lib/delegated-access.server";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

type QueueSummary = { pending: number; done: number; failedAttempts: number };
type QueueTask = { id: string; status: "pending" | "done"; attempts: number; lastError: string | null; createdAt: string; updatedAt: string; deletedAt: string | null };

export const Route = createFileRoute("/api/admin/professional-r2-cleanup")({
  server: { handlers: {
    GET: async ({ request }) => {
      const auth = await authorizeDelegatedPermission(request, "professionals:write");
      if (auth.response) return auth.response;

      const [summary, tasks] = await Promise.all([
        env.DB.prepare(`
          SELECT
            SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
            SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done,
            SUM(attempts) AS failedAttempts
          FROM professional_r2_cleanup
        `).first<QueueSummary>(),
        env.DB.prepare(`
          SELECT id, status, attempts, last_error AS lastError,
                 created_at AS createdAt, updated_at AS updatedAt, deleted_at AS deletedAt
          FROM professional_r2_cleanup
          WHERE status = 'pending' OR attempts > 0
          ORDER BY updated_at DESC
          LIMIT 30
        `).all<QueueTask>(),
      ]);

      return json({
        summary: {
          pending: Number(summary?.pending ?? 0),
          done: Number(summary?.done ?? 0),
          failedAttempts: Number(summary?.failedAttempts ?? 0),
        },
        tasks: tasks.results ?? [],
        role: auth.manager.role,
      });
    },
  } },
});
