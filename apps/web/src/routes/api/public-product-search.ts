import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { normalizeSearch } from "@upk/domain";

type ProductRow = {
  product_id: string;
  product_name: string;
  category: string | null;
  description: string | null;
  price_xof: number | null;
  stock_quantity: number | null;
  stock_unit: string | null;
  availability_updated_at: string | null;
  establishment_name: string;
  place_id: string;
  phone: string;
  address: string | null;
  city: string;
  commune: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

function coordinate(value: string | null, min: number, max: number): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
}

function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const radians = (value: number) => (value * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLng = radians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const Route = createFileRoute("/api/public-product-search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const query = normalizeSearch(params.get("q") ?? "").slice(0, 120);
        const lat = coordinate(params.get("lat"), -90, 90);
        const lng = coordinate(params.get("lng"), -180, 180);
        if (!query || query.length < 2 || lat === null || lng === null) {
          return json({ matchedCatalog: false, items: [] });
        }

        const tokens = query.split(/\\s+/).filter(Boolean).slice(0, 6);
        const tokenFilters = tokens.map(() =>
          "(ep.name_normalized LIKE ? OR lower(ep.name) LIKE ? OR lower(COALESCE(ep.category, '')) LIKE ? OR lower(COALESCE(ep.description, '')) LIKE ?)"
        );
        const tokenBindings = tokens.flatMap((token) => {
          const pattern = `%${token}%`;
          return [pattern, pattern, pattern, pattern];
        });
        const matchingWhere = tokenFilters.join(" AND ");
        const matchingFrom = `
          FROM establishment_products ep
          JOIN professional_establishments e ON e.id = ep.establishment_id
          JOIN places p ON p.id = e.place_id
          JOIN account_applications a ON a.user_id = e.owner_id
          WHERE ep.active = 1
            AND e.status = 'approved'
            AND a.account_type = 'professional'
            AND a.status = 'approved'
            AND p.statut_publication = 'valide'
            AND p.actif = 1
            AND ${matchingWhere}
        `;

        const match = await env.DB.prepare(`SELECT COUNT(*) AS total ${matchingFrom}`)
          .bind(...tokenBindings)
          .first<{ total: number }>();
        const matchedCatalog = (match?.total ?? 0) > 0;

        const available = await env.DB.prepare(`
          SELECT ep.id AS product_id, ep.name AS product_name, ep.category, ep.description,
            ep.price_xof, ep.stock_quantity, ep.stock_unit, ep.availability_updated_at,
            e.display_name AS establishment_name, p.id AS place_id, e.phone, e.address,
            e.city, e.commune, e.neighborhood, e.latitude, e.longitude
          ${matchingFrom}
            AND ep.availability = 'available'
          LIMIT 250
        `).bind(...tokenBindings).all<ProductRow>();

        const items = (available.results ?? [])
          .map((item) => ({
            ...item,
            distance_m: Math.round(distanceMeters(lat, lng, item.latitude, item.longitude)),
          }))
          .sort((a, b) => a.distance_m - b.distance_m)
          .slice(0, 10);

        return json({ matchedCatalog, items });
      },
    },
  },
});
