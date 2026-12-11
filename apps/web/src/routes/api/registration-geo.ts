import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "public, max-age=3600" } });
}

export const Route = createFileRoute("/api/registration-geo")({
  server: { handlers: {
    GET: async ({ request }) => {
      const requestedLocale = new URL(request.url).searchParams.get("locale");
      const locale = requestedLocale === "en" || requestedLocale === "ar" ? requestedLocale : "fr";
      try {
        const [regions, departments, communes] = await Promise.all([
        env.DB.prepare(`SELECT ab.id, ab.country_code,
          COALESCE((SELECT tr.nom FROM geo_name_translations tr
            WHERE tr.entity_type = 'region' AND tr.entity_id = ab.id AND tr.langue = ?), ab.name) AS nom
          FROM admin_boundaries ab WHERE ab.level = 'ADM1' AND ab.country_code = 'NE' ORDER BY nom`).bind(locale).all(),
        env.DB.prepare(`SELECT ab.id, ab.country_code, ab.parent_id AS region_id,
          COALESCE((SELECT tr.nom FROM geo_name_translations tr
            WHERE tr.entity_type = 'departement' AND tr.entity_id = ab.id AND tr.langue = ?), ab.name) AS nom
          FROM admin_boundaries ab WHERE ab.level = 'ADM2' AND ab.country_code = 'NE' ORDER BY nom`).bind(locale).all(),
        env.DB.prepare(`SELECT ab.id, ab.country_code, ab.parent_id AS departement_id,
          COALESCE((SELECT tr.nom FROM geo_name_translations tr
            WHERE tr.entity_type = 'commune' AND tr.entity_id = ab.id AND tr.langue = ?), ab.name) AS nom
          FROM admin_boundaries ab WHERE ab.level = 'ADM3' AND ab.country_code = 'NE' ORDER BY nom`).bind(locale).all(),
      ]);
        return json({
          regions: regions.results ?? [],
          departments: departments.results ?? [],
          communes: communes.results ?? [],
        });
      } catch (error) {
        console.error("[registration-geo] Failed to load Niger administrative boundaries", error);
        return Response.json(
          { error: "Unable to load registration locations." },
          { status: 500, headers: { "cache-control": "no-store" } },
        );
      }
    },
  }},
});
