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
        env.DB.prepare("SELECT id, country_code, nom FROM regions WHERE country_code IN ('NE','ML','BF','BJ') ORDER BY nom").all(),
        env.DB.prepare("SELECT id, region_id, nom FROM departements ORDER BY nom").all(),
        env.DB.prepare("SELECT id, departement_id, nom FROM communes ORDER BY nom").all(),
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
