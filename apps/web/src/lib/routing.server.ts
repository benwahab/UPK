import { env } from "cloudflare:workers";
import { pointInGeometry, type RoadRouteInput, type RoadRouteResult } from "@upk/api";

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

async function isInsideNiger(point: RoadRouteInput["origin"]): Promise<boolean> {
  const row = await env.DB.prepare(
    "SELECT geometry_json FROM admin_boundaries WHERE country_code = 'NE' AND level = 'ADM0' LIMIT 1",
  ).first<{ geometry_json: string }>();
  if (!row) throw new Error("Les limites géographiques du Niger sont momentanément indisponibles.");
  let geometry: GeoJson;
  try {
    geometry = JSON.parse(row.geometry_json) as GeoJson;
  } catch {
    throw new Error("Les limites géographiques du Niger sont momentanément indisponibles.");
  }
  return pointInGeometry(point.lng, point.lat, geometry);
}

export async function calculateRoadRoute(input: RoadRouteInput): Promise<RoadRouteResult> {
  const apiKey = (env as typeof env & { ORS_API_KEY?: string }).ORS_API_KEY;
  if (!apiKey) throw new Error("Le service d’itinéraire n’est pas encore configuré.");

  const [originInNiger, destinationInNiger] = await Promise.all([
    isInsideNiger(input.origin),
    isInsideNiger(input.destination),
  ]);
  if (!originInNiger || !destinationInNiger) {
    throw new Error("UPK calcule actuellement les itinéraires au Niger uniquement.");
  }

  let upstream: Response;
  try {
    upstream = await fetch("https://api.heigit.org/openrouteservice/v2/directions/" + input.profile + "/geojson", {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
        Accept: "application/geo+json, application/json",
      },
      body: JSON.stringify({
        coordinates: [
          [input.origin.lng, input.origin.lat],
          [input.destination.lng, input.destination.lat],
        ],
        instructions: true,
        instructions_format: "text",
        language: input.locale,
        units: "m",
      }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new Error("Le service d’itinéraire est momentanément indisponible.");
  }

  if (!upstream.ok) {
    console.error("UPK routing provider returned status " + upstream.status);
    if (upstream.status === 429) {
      throw new Error("Le service d’itinéraire est momentanément très sollicité.");
    }
    if (upstream.status === 400 || upstream.status === 404) {
      throw new Error("Aucun itinéraire routier exploitable n’a été trouvé.");
    }
    throw new Error("Le service d’itinéraire est momentanément indisponible.");
  }

  const payload = await upstream.json() as OrsResponse;
  const feature = payload.features?.[0];
  const summary = feature?.properties?.summary;
  const rawCoordinates = feature?.geometry?.coordinates;
  if (!summary || !Number.isFinite(summary.distance) || !Number.isFinite(summary.duration) ||
      !Array.isArray(rawCoordinates) || rawCoordinates.length < 2) {
    throw new Error("Aucun itinéraire routier exploitable n’a été trouvé.");
  }
  const coordinates = rawCoordinates.filter((item): item is [number, number] =>
    Array.isArray(item) && item.length >= 2 &&
    typeof item[0] === "number" && Number.isFinite(item[0]) &&
    typeof item[1] === "number" && Number.isFinite(item[1]),
  );
  if (coordinates.length < 2) throw new Error("La géométrie de l’itinéraire est invalide.");

  const steps = (feature.properties?.segments ?? []).flatMap((segment) => segment.steps ?? [])
    .slice(0, 120)
    .map((step) => ({
      instruction: typeof step.instruction === "string" ? step.instruction.slice(0, 240) : "",
      distanceM: Number.isFinite(step.distance) ? Math.max(0, Math.round(step.distance!)) : 0,
      durationS: Number.isFinite(step.duration) ? Math.max(0, Math.round(step.duration!)) : 0,
    }))
    .filter((step) => step.instruction.length > 0);

  return {
    distanceM: Math.round(summary.distance!),
    durationS: Math.round(summary.duration!),
    geometry: { type: "LineString", coordinates },
    steps,
    attribution: "© OpenStreetMap contributors",
  };
}
