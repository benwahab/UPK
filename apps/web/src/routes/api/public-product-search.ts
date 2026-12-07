import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { normalizeProductQuery } from "@upk/domain";
import { getRateLimitRepository } from "../../lib/repositories.server";

type ProductRow = {
  product_id: string;
  product_name: string;
  category: string | null;
  description: string | null;
  price_xof: number | null;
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

const SEARCH_RATE = { limit: 120, windowSeconds: 60 };

async function clientIpHash(request: Request): Promise<string> {
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  // Never fall back to a public constant: use the dedicated secret, or the required auth secret.
  const salt = env.RATE_LIMIT_SALT ?? env.BETTER_AUTH_SECRET;
  const value = new TextEncoder().encode(`${ip}|${salt}`);
  const digest = await crypto.subtle.digest("SHA-256", value);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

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
        const rate = await getRateLimitRepository().consume(
          "public-product-search",
          await clientIpHash(request),
          SEARCH_RATE.limit,
          SEARCH_RATE.windowSeconds,
        );
        if (!rate.allowed) {
          return json({ message: "Trop de recherches. Réessayez dans une minute.", matchedCatalog: false, items: [] }, 429);
        }

        const params = new URL(request.url).searchParams;
        const query = normalizeProductQuery(params.get("q") ?? "").slice(0, 120);
        const lat = coordinate(params.get("lat"), -90, 90);
        const lng = coordinate(params.get("lng"), -180, 180);
        if (!query || query.length < 2 || lat === null || lng === null) {
          return json({ matchedCatalog: false, items: [] });
        }

        const tokens = query.split(/\s+/).filter(Boolean).slice(0, 6);
        const tokenFilters = tokens.map(() =>
          "(ep.name_normalized LIKE ? OR lower(ep.name) LIKE ? OR replace(ep.name_normalized, ' ', '') LIKE ?)"
        );
        const tokenBindings = tokens.flatMap((token) => {
          const pattern = `%${token}%`;
          return [pattern, pattern, pattern];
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
            ep.price_xof, ep.availability_updated_at,
            e.display_name AS establishment_name, p.id AS place_id, e.phone, e.address,
            e.city, e.commune, e.neighborhood, e.latitude, e.longitude
          ${matchingFrom}
            AND ep.availability = 'available'
        `).bind(...tokenBindings).all<ProductRow>();

        const items = (available.results ?? [])
          .map((item) => ({
            ...item,
            distance_m: Math.round(distanceMeters(lat, lng, item.latitude, item.longitude)),
          }))
          .sort((a, b) => a.distance_m - b.distance_m)
          .slice(0, 5);

        return json({ matchedCatalog, items });
      },
    },
  },
});
