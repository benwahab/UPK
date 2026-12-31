import { env, waitUntil } from "cloudflare:workers";
import { buildRouteInstruction } from "@upk/domain";
import { pointInGeometry, runWithHeiGitFallback, type RoadRouteInput, type RoadRouteResult } from "@upk/api";
import { requestValhallaRoute } from "./routing-valhalla.server";

type GeoJson = { type: "Polygon" | "MultiPolygon"; coordinates: number[][][] | number[][][][] };
type OrsResponse = {
  features?: Array<{
    geometry?: { type?: string; coordinates?: unknown };
    properties?: {
      summary?: { distance?: number; duration?: number };
      segments?: Array<{ steps?: Array<{ instruction?: string; name?: string; type?: number; exit_number?: number; distance?: number; duration?: number }> }>;
    };
  }>;
};

type RoutingEnv = typeof env & {
  ORS_API_KEY?: string;
  ROUTING_PROVIDER?: string;
  VALHALLA?: DurableObjectNamespace;
};

type Msg = "limits" | "notConfigured" | "nigerOnly" | "unavailable" | "busy" | "noRoute" | "invalid";
const MESSAGES: Record<RoadRouteInput["locale"], Record<Msg, string>> = {
  fr: {
    limits: "Les limites géographiques du Niger sont momentanément indisponibles.",
    notConfigured: "Le service d’itinéraire n’est pas encore configuré.",
    nigerOnly: "UPK calcule actuellement les itinéraires au Niger uniquement.",
    unavailable: "Le service d’itinéraire est momentanément indisponible.",
    busy: "Le service d’itinéraire est momentanément très sollicité.",
    noRoute: "Aucun itinéraire routier exploitable n’a été trouvé.",
    invalid: "La géométrie de l’itinéraire est invalide.",
  },
  en: {
    limits: "Niger's geographic boundaries are temporarily unavailable.",
    notConfigured: "The route service is not configured yet.",
    nigerOnly: "UPK currently calculates routes within Niger only.",
    unavailable: "The route service is temporarily unavailable.",
    busy: "The route service is temporarily overloaded.",
    noRoute: "No usable road route was found.",
    invalid: "The route geometry is invalid.",
  },
  ar: {
    limits: "حدود النيجر الجغرافية غير متاحة مؤقتًا.",
    notConfigured: "خدمة المسارات لم تُهيَّأ بعد.",
    nigerOnly: "يحسب UPK المسارات داخل النيجر فقط حاليًا.",
    unavailable: "خدمة المسارات غير متاحة مؤقتًا.",
    busy: "خدمة المسارات مشغولة مؤقتًا.",
    noRoute: "لم يُعثر على مسار طرقي صالح.",
    invalid: "هندسة المسار غير صالحة.",
  },
};

async function isInsideNiger(point: RoadRouteInput["origin"], locale: RoadRouteInput["locale"]): Promise<boolean> {
  const row = await env.DB.prepare(
    "SELECT geometry_json FROM admin_boundaries WHERE country_code = 'NE' AND level = 'ADM0' LIMIT 1",
  ).first<{ geometry_json: string }>();
  if (!row) throw new Error(MESSAGES[locale].limits);
  let geometry: GeoJson;
  try {
    geometry = JSON.parse(row.geometry_json) as GeoJson;
  } catch {
    throw new Error(MESSAGES[locale].limits);
  }
  return pointInGeometry(point.lng, point.lat, geometry);
}

async function calculateHeiGitRoute(input: RoadRouteInput): Promise<RoadRouteResult> {
  const apiKey = (env as RoutingEnv).ORS_API_KEY;
  if (!apiKey) throw new Error(MESSAGES[input.locale].notConfigured);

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
        // Minimize road distance to avoid unnecessary arterial-road detours; live obstacles are handled by GPS rerouting.
        preference: "shortest",
        instructions: true,
        instructions_format: "text",
        language: "en",
        units: "m",
      }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new Error(MESSAGES[input.locale].unavailable);
  }

  if (!upstream.ok) {
    console.error("UPK routing provider returned status " + upstream.status);
    if (upstream.status === 429) throw new Error(MESSAGES[input.locale].busy);
    if (upstream.status === 400 || upstream.status === 404) throw new Error(MESSAGES[input.locale].noRoute);
    throw new Error(MESSAGES[input.locale].unavailable);
  }

  const payload = await upstream.json() as OrsResponse;
  const feature = payload.features?.[0];
  const summary = feature?.properties?.summary;
  const rawCoordinates = feature?.geometry?.coordinates;
  if (!summary || !Number.isFinite(summary.distance) || !Number.isFinite(summary.duration) ||
      !Array.isArray(rawCoordinates) || rawCoordinates.length < 2) {
    throw new Error(MESSAGES[input.locale].noRoute);
  }
  const coordinates = rawCoordinates.filter((item): item is [number, number] =>
    Array.isArray(item) && item.length >= 2 &&
    typeof item[0] === "number" && Number.isFinite(item[0]) &&
    typeof item[1] === "number" && Number.isFinite(item[1]),
  );
  if (coordinates.length < 2) throw new Error(MESSAGES[input.locale].invalid);

  const steps = (feature.properties?.segments ?? []).flatMap((segment) => segment.steps ?? [])
    .slice(0, 120)
    .map((step) => ({
      instruction: buildRouteInstruction(input.locale, { type: step.type, name: step.name, exitNumber: step.exit_number }),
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

export async function calculateRoadRoute(input: RoadRouteInput): Promise<RoadRouteResult> {
  const [originInNiger, destinationInNiger] = await Promise.all([
    isInsideNiger(input.origin, input.locale),
    isInsideNiger(input.destination, input.locale),
  ]);
  if (!originInNiger || !destinationInNiger) {
    throw new Error(MESSAGES[input.locale].nigerOnly);
  }

  const configuration = env as RoutingEnv;
  const provider = configuration.ROUTING_PROVIDER ?? "heigit";
  if (provider === "valhalla") {
    const namespace = configuration.VALHALLA;
    if (!namespace) {
      console.warn("UPK Valhalla unavailable; using HeiGT backup for this request.");
      return calculateHeiGitRoute(input);
    }
    // Journal de performance (sans coordonnées) : quel moteur a répondu et en combien de temps.
    const startedAt = Date.now();
    let valhallaMs = 0;
    const log = (provider: string, outcome: string) =>
      console.log(JSON.stringify({ event: "routing", provider, outcome, valhallaMs, totalMs: Date.now() - startedAt, profile: input.profile }));
    return runWithHeiGitFallback({
      primary: () => requestValhallaRoute(namespace, input, (promise) => waitUntil(promise))
        .then((result) => { valhallaMs = Date.now() - startedAt; log("valhalla", "ok"); return result; })
        .catch((error) => { valhallaMs = Date.now() - startedAt; throw error; }),
      backup: () => calculateHeiGitRoute(input)
        .then((result) => { log("heigit", "fallback"); return result; }),
      noRouteMessage: MESSAGES[input.locale].noRoute,
      unavailableMessage: MESSAGES[input.locale].unavailable,
      warn: (message) => console.warn(message),
    });
  }
  if (provider !== "heigit") throw new Error(MESSAGES[input.locale].unavailable);
  return calculateHeiGitRoute(input);
}
