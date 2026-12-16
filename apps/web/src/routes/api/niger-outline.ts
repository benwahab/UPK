import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

/**
 * Contour officiel du Niger (limites administratives COD-AB IGNN, niveau ADM0,
 * déjà en base) : sert de repère visuel quand on dézoome, là où les tuiles
 * vectorielles n'ont presque rien à afficher. Donnée publique, mise en cache.
 */
export const Route = createFileRoute("/api/niger-outline")({
  server: {
    handlers: {
      GET: async () => {
        const row = await env.DB.prepare(
          "SELECT geometry_json FROM admin_boundaries WHERE country_code = 'NE' AND level = 'ADM0' LIMIT 1",
        ).first<{ geometry_json: string }>();
        if (!row?.geometry_json) return new Response("Not found", { status: 404 });
        let geometry: unknown;
        try {
          geometry = JSON.parse(row.geometry_json);
        } catch {
          return new Response("Not found", { status: 404 });
        }
        return Response.json(
          { type: "Feature", properties: { name: "Niger" }, geometry },
          { headers: { "cache-control": "public, max-age=86400, s-maxage=86400" } },
        );
      },
    },
  },
});
