import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { authorizeDelegatedPermission } from "../../../lib/delegated-access.server";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}
type Summary = { pending: number; done: number; failedAttempts: number; staged: number };
type Task = { id: string; scope: "partners" | "ads"; status: "pending" | "done"; attempts: number; createdAt: string; updatedAt: string; deletedAt: string | null };

export const Route = createFileRoute("/api/admin/r2-object-cleanup")({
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
          FROM r2_object_cleanup
        `).first<Summary>(),
        env.DB.prepare(`
          SELECT id, scope, status, attempts,
                 created_at AS createdAt, updated_at AS updatedAt, deleted_at AS deletedAt
          FROM r2_object_cleanup
          WHERE status = 'pending' OR attempts > 0
          ORDER BY updated_at DESC
          LIMIT 30
        `).all<Task>(),
      ]);
      const staged = await env.DB.prepare(
        "SELECT COUNT(*) AS count FROM r2_upload_staging WHERE finalized_at IS NULL",
      ).first<{ count: number }>();
      return json({
        summary: {
          pending: Number(summary?.pending ?? 0),
          done: Number(summary?.done ?? 0),
          failedAttempts: Number(summary?.failedAttempts ?? 0),
          staged: Number(staged?.count ?? 0),
        },
        tasks: tasks.results ?? [],
        role: auth.manager.role,
      });
    },
  } },
});
