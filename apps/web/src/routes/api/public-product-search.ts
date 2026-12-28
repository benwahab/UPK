import { createFileRoute } from "@tanstack/react-router";
import { publicProductVisibility } from "../../lib/store-entitlements.server";
import { env } from "cloudflare:workers";
import { activeProductSale, normalizeProductQuery, offerConfirmCutoff, searchCell, searchStem } from "@upk/domain";
import { getRateLimitRepository } from "../../lib/repositories.server";

type ProductRow = {
  product_id: string;
  product_name: string;
  category: string | null;
  description: string | null;
  price_xof: number | null;
  sale_price_xof: number | null;
  sale_ends_on: string | null;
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
  rank_in_establishment: number;
};

type ServiceRow = {
  service_name: string;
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
const MAX_PRODUCT_RESULTS = 50;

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
          return json({ matchedCatalog: false, items: [], services: { matched: false, items: [] } });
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
        const visibility = await publicProductVisibility("ep");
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
            AND ${visibility.sql}
        `;

        const match = await env.DB.prepare(`SELECT COUNT(*) AS total ${matchingFrom}`)
          .bind(...tokenBindings, ...visibility.params)
          .first<{ total: number }>();
        const matchedCatalog = (match?.total ?? 0) > 0;

        // Un seul résultat par établissement : une pharmacie qui déclare des centaines
        // de produits ne doit pas occuper tous les résultats. On garde le produit dont
        // le nom est le plus proche de la recherche (nom le plus court), puis le moins cher.
        const available = await env.DB.prepare(`
          SELECT * FROM (
            SELECT ep.id AS product_id, ep.name AS product_name, ep.category, ep.description,
              ep.price_xof, ep.sale_price_xof, ep.sale_ends_on, ep.availability_updated_at,
              e.display_name AS establishment_name, p.id AS place_id, e.phone, e.address,
              e.city, e.commune, e.neighborhood, e.latitude, e.longitude,
              ROW_NUMBER() OVER (
                PARTITION BY ep.establishment_id
                ORDER BY length(ep.name_normalized), ep.price_xof IS NULL,
                  CASE WHEN ep.sale_price_xof < ep.price_xof AND (ep.sale_ends_on IS NULL OR ep.sale_ends_on >= date('now', '+1 hour'))
                    THEN ep.sale_price_xof ELSE ep.price_xof END, ep.id
              ) AS rank_in_establishment
            ${matchingFrom}
              AND ep.availability = 'available'
              AND ep.availability_updated_at > ?
          ) WHERE rank_in_establishment = 1
        `).bind(...tokenBindings, ...visibility.params, offerConfirmCutoff(new Date().toISOString())).all<ProductRow>();

        // Par défaut : les plus proches d'abord. Le mode « meilleur prix » reste dans un
        // périmètre borné et ne remplace jamais le classement par proximité par défaut.
        const bestPrice = params.get("sort") === "price";
        const radiusParam = Number(params.get("radius"));
        const radius = Number.isFinite(radiusParam) && radiusParam > 0 ? Math.min(radiusParam, 50_000) : 5_000;
        const effectivePrice = (item: { price_xof: number | null; sale_price_xof: number | null }) =>
          item.sale_price_xof ?? item.price_xof;
        const items = (available.results ?? [])
          .map((row) => {
            const { rank_in_establishment, ...item } = row;
            void rank_in_establishment;
            const sale = activeProductSale(item.price_xof, item.sale_price_xof, item.sale_ends_on);
            return { ...item, sale_price_xof: sale?.salePrice ?? null, sale_ends_on: sale?.endsOn ?? null, distance_m: Math.round(distanceMeters(lat, lng, item.latitude, item.longitude)) };
          })
          .filter((item) => !bestPrice || item.distance_m <= radius)
          .sort((a, b) => {
            if (!bestPrice) return a.distance_m - b.distance_m;
            const pa = effectivePrice(a);
            const pb = effectivePrice(b);
            // Sans prix déclaré, une offre passe après celles qui en ont un (jamais de prix inventé).
            if (pa === null || pb === null) return pa === pb ? a.distance_m - b.distance_m : pa === null ? 1 : -1;
            return pa - pb || a.distance_m - b.distance_m;
          })
          .slice(0, MAX_PRODUCT_RESULTS);
        // Journal anonyme (terme et nombre de résultats seulement) pour les statistiques agrégées.
        const cell = searchCell(lat, lng);
        try {
          await env.DB.prepare("INSERT INTO product_search_log (id, query_normalized, result_count, created_at, cell_lat, cell_lng) VALUES (?, ?, ?, ?, ?, ?)")
            .bind(crypto.randomUUID(), query, items.length, new Date().toISOString(), cell.lat, cell.lng).run();
        } catch { /* la recherche ne doit jamais échouer à cause des statistiques */ }

        // Services et spécialités (ex. « cardiologue » → cliniques qui proposent la cardiologie).
        // La racine du mot rapproche « cardiologue » de « cardiologie ».
        const stems = tokens.map(searchStem);
        const serviceFilters = stems.map(() =>
          "(COALESCE(s.name_normalized, lower(s.name)) LIKE ? OR lower(COALESCE(s.description, '')) LIKE ?)"
        ).join(" AND ");
        const serviceBindings = stems.flatMap((stem) => [`%${stem}%`, `%${stem}%`]);
        const serviceRows = await env.DB.prepare(`
          SELECT s.name AS service_name, e.display_name AS establishment_name, p.id AS place_id,
            e.phone, e.address, e.city, e.commune, e.neighborhood, e.latitude, e.longitude
          FROM establishment_services s
          JOIN professional_establishments e ON e.id = s.establishment_id
          JOIN places p ON p.id = e.place_id
          JOIN account_applications a ON a.user_id = e.owner_id
          WHERE s.active = 1
            AND e.status = 'approved'
            AND a.account_type = 'professional'
            AND a.status = 'approved'
            AND p.statut_publication = 'valide'
            AND p.actif = 1
            AND ${serviceFilters}
        `).bind(...serviceBindings).all<ServiceRow>();
        const byPlace = new Map<string, Omit<ServiceRow, "service_name"> & { services: string[]; distance_m: number }>();
        for (const row of serviceRows.results ?? []) {
          const existing = byPlace.get(row.place_id);
          if (existing) {
            if (!existing.services.includes(row.service_name)) existing.services.push(row.service_name);
            continue;
          }
          const { service_name, ...rest } = row;
          byPlace.set(row.place_id, {
            ...rest,
            services: [service_name],
            distance_m: Math.round(distanceMeters(lat, lng, row.latitude, row.longitude)),
          });
        }
        // Plusieurs établissements : toujours les plus proches, quelle que soit la distance.
        const serviceItems = [...byPlace.values()].sort((a, b) => a.distance_m - b.distance_m).slice(0, 5);

        return json({ matchedCatalog, sort: bestPrice ? "price" : "distance", items, services: { matched: serviceItems.length > 0, items: serviceItems } });
      },
    },
  },
});
