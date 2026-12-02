import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "public, max-age=3600" } });
}

export const Route = createFileRoute("/api/registration-geo")({
  server: { handlers: {
    GET: async () => {
      const [countries, regions, departments, communes] = await Promise.all([
        env.DB.prepare("SELECT code, nom FROM countries WHERE code IN ('NE','ML','BF','BJ') ORDER BY nom").all(),
        env.DB.prepare("SELECT id, country_code, name AS nom FROM admin_boundaries WHERE level = 'ADM1' AND country_code IN ('NE','ML','BF','BJ') ORDER BY name").all(),
        env.DB.prepare("SELECT id, country_code, parent_id AS region_id, name AS nom FROM admin_boundaries WHERE level = 'ADM2' AND country_code IN ('NE','ML','BF','BJ') ORDER BY name").all(),
        env.DB.prepare("SELECT id, country_code, parent_id AS departement_id, name AS nom FROM admin_boundaries WHERE level = 'ADM3' AND country_code IN ('NE','ML','BF','BJ') ORDER BY name").all(),
      ]);
      return json({
        countries: countries.results ?? [],
        regions: regions.results ?? [],
        departments: departments.results ?? [],
        communes: communes.results ?? [],
      });
    },
  }},
});
