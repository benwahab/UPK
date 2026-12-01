import type { Database } from "@upk/db";
import { haversineMetres } from "@upk/domain";
import { sql } from "drizzle-orm";

export type ResolvedCity = {
  countryCode: string;
  villeZoneId: string;
  ville: string;
  distanceKm: number;
};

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
