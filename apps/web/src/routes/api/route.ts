import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { pointInGeometry } from "@upk/api";
import { getRateLimitRepository } from "../../lib/repositories.server";

type RouteProfile = "driving-car" | "foot-walking" | "cycling-regular";
type RouteLocale = "fr" | "en" | "ar";
type Point = { lat: number; lng: number };
type GeoJson = { type: "Polygon" | "MultiPolygon"; coordinates: number[][][] | number[][][][] };
type OrsResponse = {
  features?: Array<{
    geometry?: { type?: string; coordinates?: unknown };
    properties?: {
      summary?: { distance?: number; duration?: number };
      segments?: Array<{ steps?: Array<{ instruction?: string; distance?: number; duration?: number }> }>;
    };
  }>;
};

const NO_STORE = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: NO_STORE });
const RATE = { limit: 10, windowSeconds: 60 };

function validPoint(value: unknown): value is Point {
  if (!value || typeof value !== "object") return false;
  const point = value as Record<string, unknown>;
  return typeof point.lat === "number" && Number.isFinite(point.lat) && point.lat >= -90 && point.lat <= 90 &&
    typeof point.lng === "number" && Number.isFinite(point.lng) && point.lng >= -180 && point.lng <= 180;
}

async function clientIpHash(request: Request): Promise<string> {
  const ip = request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const salt = env.RATE_LIMIT_SALT ?? env.BETTER_AUTH_SECRET;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip + "|" + salt));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function isInsideNiger(point: Point): Promise<boolean> {
  const row = await env.DB.prepare(
    "SELECT geometry_json FROM admin_boundaries WHERE country_code = 'NE' AND level = 'ADM0' LIMIT 1",
  ).first<{ geometry_json: string }>();
  if (!row) throw new Error("NIGER_BOUNDARY_UNAVAILABLE");
  let geometry: GeoJson;
  try {
    geometry = JSON.parse(row.geometry_json) as GeoJson;
  } catch {
    throw new Error("NIGER_BOUNDARY_INVALID");
  }
  return pointInGeometry(point.lng, point.lat, geometry);
}

function isLocale(value: unknown): value is RouteLocale {
  return value === "fr" || value === "en" || value === "ar";
}

function isProfile(value: unknown): value is RouteProfile {
  return value === "driving-car" || value === "foot-walking" || value === "cycling-regular";
}

export const Route = createFileRoute("/api/route")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const originHeader = request.headers.get("origin");
        if (originHeader && originHeader !== new URL(request.url).origin) {
          return json({ message: "Origine non autorisée." }, 403);
        }

        const rate = await getRateLimitRepository().consume(
          "public-route",
          await clientIpHash(request),
          RATE.limit,
          RATE.windowSeconds,
        );
        if (!rate.allowed) return json({ message: "Trop d’itinéraires demandés. Réessayez dans une minute." }, 429);

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ message: "Requête invalide." }, 400);
        }
        if (!body || typeof body !== "object") return json({ message: "Requête invalide." }, 400);
        const input = body as Record<string, unknown>;
        if (!validPoint(input.origin) || !validPoint(input.destination) ||
            (input.profile !== undefined && !isProfile(input.profile)) ||
            (input.locale !== undefined && !isLocale(input.locale))) {
          return json({ message: "Coordonnées ou paramètres invalides." }, 400);
        }

        const apiKey = (env as typeof env & { ORS_API_KEY?: string }).ORS_API_KEY;
        if (!apiKey) return json({ message: "Le service d’itinéraire n’est pas encore configuré." }, 503);

        try {
          const [originInNiger, destinationInNiger] = await Promise.all([
            isInsideNiger(input.origin),
            isInsideNiger(input.destination),
          ]);
          if (!originInNiger || !destinationInNiger) {
            return json({ message: "UPK calcule actuellement les itinéraires au Niger uniquement." }, 400);
          }

          const profile: RouteProfile = isProfile(input.profile) ? input.profile : "driving-car";
          const locale: RouteLocale = isLocale(input.locale) ? input.locale : "fr";
          const upstream = await fetch("https://api.heigit.org/v2/directions/" + profile + "/geojson", {
            method: "POST",
            headers: { Authorization: apiKey, "Content-Type": "application/json", Accept: "application/geo+json, application/json" },
            body: JSON.stringify({
              coordinates: [
                [input.origin.lng, input.origin.lat],
                [input.destination.lng, input.destination.lat],
              ],
              instructions: true,
              instructions_format: "text",
              language: locale,
              units: "m",
            }),
            signal: AbortSignal.timeout(12_000),
          });
          if (!upstream.ok) {
            console.error("UPK routing provider returned status " + upstream.status);
            return json({ message: upstream.status === 429
              ? "Le service d’itinéraire est momentanément très sollicité."
              : "Impossible de calculer cet itinéraire pour le moment." }, upstream.status === 429 ? 503 : 502);
          }

          const payload = await upstream.json() as OrsResponse;
          const feature = payload.features?.[0];
          const summary = feature?.properties?.summary;
          const rawCoordinates = feature?.geometry?.coordinates;
          if (!summary || !Number.isFinite(summary.distance) || !Number.isFinite(summary.duration) ||
              !Array.isArray(rawCoordinates) || rawCoordinates.length < 2) {
            return json({ message: "Aucun itinéraire routier exploitable n’a été trouvé." }, 422);
          }
          const coordinates = rawCoordinates.filter((item): item is [number, number] =>
            Array.isArray(item) && item.length >= 2 &&
            typeof item[0] === "number" && Number.isFinite(item[0]) &&
            typeof item[1] === "number" && Number.isFinite(item[1]),
          );
          if (coordinates.length < 2) return json({ message: "Géométrie d’itinéraire invalide." }, 502);

          const steps = (feature.properties?.segments ?? []).flatMap((segment) => segment.steps ?? [])
            .slice(0, 120)
            .map((step) => ({
              instruction: typeof step.instruction === "string" ? step.instruction.slice(0, 240) : "",
              distanceM: Number.isFinite(step.distance) ? Math.max(0, Math.round(step.distance!)) : 0,
              durationS: Number.isFinite(step.duration) ? Math.max(0, Math.round(step.duration!)) : 0,
            }))
            .filter((step) => step.instruction.length > 0);

          return json({
            provider: "OpenRouteService",
            attribution: "© OpenStreetMap contributors",
            profile,
            distanceM: Math.round(summary.distance!),
            durationS: Math.round(summary.duration!),
            geometry: { type: "LineString", coordinates },
            steps,
          });
        } catch (error) {
          console.error("UPK route calculation failed.", error);
          return json({ message: error instanceof Error &&
            (error.message === "NIGER_BOUNDARY_UNAVAILABLE" || error.message === "NIGER_BOUNDARY_INVALID")
            ? "Les limites géographiques du Niger sont momentanément indisponibles."
            : "Le calcul d’itinéraire est momentanément indisponible." }, 503);
        }
      },
    },
  },
});
