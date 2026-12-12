import { buildRouteInstruction } from "@upk/domain";
import type { RoadRouteInput, RoadRouteResult } from "@upk/api";

type ValhallaManeuver = {
  type?: number;
  street_names?: string[];
  length?: number;
  time?: number;
  roundabout_exit_count?: number;
};
type ValhallaNamespace = {
  getByName(id: string): {
    fetch(request: RequestInfo | URL, init?: RequestInit): Promise<Response>;
  };
};

type ValhallaResponse = {
  trip?: {
    summary?: { length?: number; time?: number };
    legs?: Array<{ shape?: string; maneuvers?: ValhallaManeuver[] }>;
  };
};

const MANEUVER_TO_UPK: Record<number, number> = {
  1: 11, 2: 11, 3: 11, 4: 10, 5: 10, 6: 10,
  7: 6, 8: 6, 9: 5, 10: 1, 11: 3, 12: 9, 13: 9,
  14: 2, 15: 0, 16: 4, 17: 6, 18: 1, 19: 0,
  20: 1, 21: 0, 22: 6, 23: 13, 24: 12, 25: 6,
  26: 7, 27: 8, 28: 6, 29: 6,
};

export function decodePolyline6(encoded: string): [number, number][] {
  if (typeof encoded !== "string" || encoded.length === 0 || encoded.length > 2_000_000) {
    throw new Error("VALHALLA_INVALID_GEOMETRY");
  }
  const coordinates: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lon = 0;

  const readValue = (): number => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      if (index >= encoded.length || shift > 30) throw new Error("VALHALLA_INVALID_GEOMETRY");
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) throw new Error("VALHALLA_INVALID_GEOMETRY");
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return (result & 1) ? ~(result >> 1) : (result >> 1);
  };

  while (index < encoded.length) {
    lat += readValue();
    lon += readValue();
    const latitude = lat / 1_000_000;
    const longitude = lon / 1_000_000;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new Error("VALHALLA_INVALID_GEOMETRY");
    }
    coordinates.push([longitude, latitude]);
    if (coordinates.length > 100_000) throw new Error("VALHALLA_INVALID_GEOMETRY");
  }
  if (coordinates.length < 2) throw new Error("VALHALLA_INVALID_GEOMETRY");
  return coordinates;
}

export function parseValhallaResponse(payload: ValhallaResponse, input: RoadRouteInput): RoadRouteResult {
  const summary = payload.trip?.summary;
  const legs = payload.trip?.legs;
  if (!summary || typeof summary.length !== "number" || !Number.isFinite(summary.length) ||
      typeof summary.time !== "number" || !Number.isFinite(summary.time) ||
      summary.length < 0 || summary.time < 0 || !Array.isArray(legs) || legs.length === 0) {
    throw new Error("VALHALLA_NO_ROUTE");
  }

  const coordinates: [number, number][] = [];
  const maneuvers: ValhallaManeuver[] = [];
  for (const leg of legs) {
    if (typeof leg.shape !== "string") throw new Error("VALHALLA_INVALID_GEOMETRY");
    const decoded = decodePolyline6(leg.shape);
    coordinates.push(...(coordinates.length ? decoded.slice(1) : decoded));
    if (Array.isArray(leg.maneuvers)) maneuvers.push(...leg.maneuvers);
  }
  if (coordinates.length < 2) throw new Error("VALHALLA_INVALID_GEOMETRY");

  const steps = maneuvers.slice(0, 120).map((maneuver) => {
    const type = maneuver.type === undefined ? undefined : MANEUVER_TO_UPK[maneuver.type] ?? 6;
    const name = Array.isArray(maneuver.street_names)
      ? maneuver.street_names.find((value) => typeof value === "string" && value.trim().length > 0)
      : undefined;
    return {
      instruction: buildRouteInstruction(input.locale, {
        type,
        name,
        exitNumber: maneuver.roundabout_exit_count,
      }),
      distanceM: Number.isFinite(maneuver.length) ? Math.max(0, Math.round(maneuver.length! * 1000)) : 0,
      durationS: Number.isFinite(maneuver.time) ? Math.max(0, Math.round(maneuver.time!)) : 0,
    };
  }).filter((step) => step.instruction.length > 0);

  return {
    distanceM: Math.round(summary.length * 1000),
    durationS: Math.round(summary.time),
    geometry: { type: "LineString", coordinates },
    steps,
    attribution: "© OpenStreetMap contributors",
  };
}

export async function requestValhallaRoute(
  namespace: ValhallaNamespace,
  input: RoadRouteInput,
): Promise<RoadRouteResult> {
  const poolSize = 3;
  const firstSlot = Math.floor(Math.random() * poolSize);
  const costing = input.profile === "driving-car"
    ? "auto"
    : input.profile === "foot-walking" ? "pedestrian" : "bicycle";
  const payload = JSON.stringify({
    locations: [
      { lat: input.origin.lat, lon: input.origin.lng },
      { lat: input.destination.lat, lon: input.destination.lng },
    ],
    costing,
    units: "kilometers",
    directions_options: {
      units: "kilometers",
      language: input.locale === "fr" ? "fr-FR" : input.locale === "ar" ? "ar" : "en-US",
    },
  });

  // Try each fixed pool member within one shared deadline. This is failover
  // between Valhalla instances only; HeiGIT remains an explicit provider choice.
  const deadline = Date.now() + 12_000;
  let sawBusyInstance = false;
  for (let offset = 0; offset < poolSize; offset += 1) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;
    const slot = (firstSlot + offset) % poolSize;
    try {
      const stub = namespace.getByName("niger-" + slot);
      const response = await stub.fetch("https://valhalla.internal/route", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: payload,
        signal: AbortSignal.timeout(Math.min(5_000, remainingMs)),
      });
      if (response.ok) return parseValhallaResponse(await response.json() as ValhallaResponse, input);
      if (response.status === 400 || response.status === 404) {
        await response.body?.cancel();
        throw new Error("VALHALLA_NO_ROUTE");
      }
      if (response.status === 429 || response.status === 503) {
        sawBusyInstance = true;
        await response.body?.cancel();
        continue;
      }
      await response.body?.cancel();
      if (response.status >= 500) continue;
      throw new Error("VALHALLA_UNAVAILABLE");
    } catch (error) {
      if (error instanceof Error && error.message === "VALHALLA_NO_ROUTE") throw error;
      // A stopped or unreachable pool member must not prevent trying the reserve.
      continue;
    }
  }
  if (sawBusyInstance) throw new Error("VALHALLA_BUSY");
  throw new Error("VALHALLA_UNAVAILABLE");
}
