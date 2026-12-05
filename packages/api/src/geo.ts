import type { Database } from "@upk/db";
import { haversineMetres } from "@upk/domain";
import { sql } from "drizzle-orm";

export type ResolvedCity = {
  countryCode: string;
  villeZoneId: string;
  ville: string;
  distanceKm: number;
};

export type GeoJsonGeometry = {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
};

export type ResolvedAdminArea = {
  id: string;
  countryCode: string;
  level: "ADM0" | "ADM1" | "ADM2" | "ADM3";
  name: string;
  code: string | null;
};

export function pointInRing(
  longitude: number,
  latitude: number,
  ring: number[][],
): boolean {
  let inside = false;
  for (let index = 0; index < ring.length; index += 1) {
    const point = ring[index]!;
    const next = ring[(index + 1) % ring.length]!;
    const x1 = point[0]!;
    const y1 = point[1]!;
    const x2 = next[0]!;
    const y2 = next[1]!;
    if ((y1 > latitude) !== (y2 > latitude)) {
      const crossing = ((x2 - x1) * (latitude - y1)) / (y2 - y1) + x1;
      if (longitude < crossing) inside = !inside;
    }
  }
  return inside;
}

export function pointInGeometry(
  longitude: number,
  latitude: number,
  geometry: GeoJsonGeometry,
): boolean {
  const polygons =
    geometry.type === "Polygon"
      ? [geometry.coordinates as number[][][]]
      : (geometry.coordinates as number[][][][]);
  for (const polygon of polygons) {
    const outer = polygon[0];
    if (!outer || !pointInRing(longitude, latitude, outer)) continue;
    const inHole = polygon.slice(1).some((hole) => pointInRing(longitude, latitude, hole));
    if (!inHole) return true;
  }
  return false;
}

function parseGeometry(value: string): GeoJsonGeometry | null {
  try {
    const parsed = JSON.parse(value) as Partial<GeoJsonGeometry>;
    if (parsed.type !== "Polygon" && parsed.type !== "MultiPolygon") return null;
    if (!Array.isArray(parsed.coordinates)) return null;
    return parsed as GeoJsonGeometry;
  } catch {
    return null;
  }
}

export async function resolveAdminAreaAt(
  db: Database,
  countryCode: string,
  level: ResolvedAdminArea["level"],
  latitude: number,
  longitude: number,
): Promise<ResolvedAdminArea | null> {
  const rows = await db.all<{
    id: string;
    country_code: string;
    level: ResolvedAdminArea["level"];
    name: string;
    code: string | null;
    geometry_json: string;
  }>(sql`
    SELECT id, country_code, level, name, code, geometry_json
    FROM admin_boundaries
    WHERE country_code = ${countryCode}
      AND level = ${level}
      AND bbox_min_lat <= ${latitude}
      AND bbox_max_lat >= ${latitude}
      AND bbox_min_lon <= ${longitude}
      AND bbox_max_lon >= ${longitude}
  `);

  for (const row of rows) {
    const geometry = parseGeometry(row.geometry_json);
    if (!geometry) continue;
    if (pointInGeometry(longitude, latitude, geometry)) {
      return {
        id: row.id,
        countryCode: row.country_code,
        level: row.level,
        name: row.name,
        code: row.code,
      };
    }
  }
  return null;
}

export type ResolvedAdminHierarchy = {
  country: ResolvedAdminArea;
  adm1: ResolvedAdminArea | null;
  adm2: ResolvedAdminArea | null;
  adm3: ResolvedAdminArea | null;
};

export async function resolveAdminHierarchyAt(
  db: Database,
  countryCode: string,
  latitude: number,
  longitude: number,
): Promise<ResolvedAdminHierarchy | null> {
  const country = await resolveAdminAreaAt(db, countryCode, "ADM0", latitude, longitude);
  if (!country) return null;
  const adm1 = await resolveAdminAreaAt(db, countryCode, "ADM1", latitude, longitude);
  const adm2 = await resolveAdminAreaAt(db, countryCode, "ADM2", latitude, longitude);
  const adm3 = await resolveAdminAreaAt(db, countryCode, "ADM3", latitude, longitude);
  return { country, adm1, adm2, adm3 };
}

export async function resolveCountryAt(
  db: Database,
  latitude: number,
  longitude: number,
): Promise<ResolvedAdminArea | null> {
  const rows = await db.all<{
    id: string;
    country_code: string;
    level: "ADM0";
    name: string;
    code: string | null;
    geometry_json: string;
  }>(sql`
    SELECT id, country_code, level, name, code, geometry_json
    FROM admin_boundaries
    WHERE level = 'ADM0'
      AND bbox_min_lat <= ${latitude}
      AND bbox_max_lat >= ${latitude}
      AND bbox_min_lon <= ${longitude}
      AND bbox_max_lon >= ${longitude}
  `);

  for (const row of rows) {
    const geometry = parseGeometry(row.geometry_json);
    if (!geometry) continue;
    if (pointInGeometry(longitude, latitude, geometry)) {
      return {
        id: row.id,
        countryCode: row.country_code,
        level: row.level,
        name: row.name,
        code: row.code,
      };
    }
  }
  return null;
}

type CityRow = {
  id: string;
  nom: string;
  country_code: string;
  latitude: number;
  longitude: number;
};

export async function resolveNearestCity(
  db: Database,
  latitude: number,
  longitude: number,
  options: { countryCode?: string; maxDistanceKm?: number } = {},
): Promise<ResolvedCity | null> {
  const maxDistanceKm = options.maxDistanceKm ?? 150;
  const latDelta = maxDistanceKm / 111;
  const lngDelta =
    maxDistanceKm / (111 * Math.max(0.2, Math.cos((latitude * Math.PI) / 180)));

  const rows = await db.all<CityRow>(sql`
    SELECT id, nom, country_code, latitude, longitude
    FROM villes_zones
    WHERE latitude BETWEEN ${latitude - latDelta} AND ${latitude + latDelta}
      AND longitude BETWEEN ${longitude - lngDelta} AND ${longitude + lngDelta}
      AND country_code IS NOT NULL
      ${options.countryCode ? sql`AND country_code = ${options.countryCode}` : sql``}
    LIMIT 500
  `);

  let best: ResolvedCity | null = null;
  for (const row of rows) {
    const distanceM = haversineMetres(
      { lat: latitude, lng: longitude },
      { lat: row.latitude, lng: row.longitude },
    );
    if (distanceM > maxDistanceKm * 1000) continue;
    if (!best || distanceM < best.distanceKm * 1000) {
      best = {
        countryCode: row.country_code,
        villeZoneId: row.id,
        ville: row.nom,
        distanceKm: distanceM / 1000,
      };
    }
  }
  return best;
}
