import { haversineMetres } from "./distance";

/**
 * Conservation locale des itinéraires déjà calculés (UPK Maps, phase 1).
 * Logique pure : le stockage (navigateur) est géré côté application.
 * Un itinéraire conservé ne sert qu'en secours quand le calcul en ligne échoue.
 */
export type RoutePoint = { lat: number; lng: number };

export type CachedRouteEntry<T> = {
  profile: string;
  locale: string;
  origin: RoutePoint;
  destination: RoutePoint;
  savedAt: number;
  route: T;
};

export const ROUTE_CACHE_MAX_ENTRIES = 10;
export const ROUTE_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const ROUTE_CACHE_DESTINATION_TOLERANCE_M = 50;
export const ROUTE_CACHE_ORIGIN_TOLERANCE_M = 500;

export type RouteCacheQuery = {
  profile: string;
  locale: string;
  origin: RoutePoint;
  destination: RoutePoint;
};

/** Meilleure entrée réutilisable : même destination, profil et langue, départ proche, pas périmée. */
export function findCachedRoute<T>(
  entries: readonly CachedRouteEntry<T>[],
  query: RouteCacheQuery,
  now: number,
): CachedRouteEntry<T> | null {
  let best: { entry: CachedRouteEntry<T>; distance: number } | null = null;
  for (const entry of entries) {
    if (entry.profile !== query.profile || entry.locale !== query.locale) continue;
    if (now - entry.savedAt > ROUTE_CACHE_MAX_AGE_MS || entry.savedAt > now) continue;
    if (haversineMetres(entry.destination, query.destination) > ROUTE_CACHE_DESTINATION_TOLERANCE_M) continue;
    const distance = haversineMetres(entry.origin, query.origin);
    if (distance > ROUTE_CACHE_ORIGIN_TOLERANCE_M) continue;
    if (!best || distance < best.distance) best = { entry, distance };
  }
  return best?.entry ?? null;
}

/** Ajoute une entrée en retirant les périmées et les doublons, et garde les plus récentes. */
export function addCachedRoute<T>(
  entries: readonly CachedRouteEntry<T>[],
  entry: CachedRouteEntry<T>,
  now: number,
  maxEntries = ROUTE_CACHE_MAX_ENTRIES,
): CachedRouteEntry<T>[] {
  const kept = entries.filter((existing) => {
    if (now - existing.savedAt > ROUTE_CACHE_MAX_AGE_MS) return false;
    const same =
      existing.profile === entry.profile &&
      existing.locale === entry.locale &&
      haversineMetres(existing.destination, entry.destination) <= ROUTE_CACHE_DESTINATION_TOLERANCE_M &&
      haversineMetres(existing.origin, entry.origin) <= ROUTE_CACHE_ORIGIN_TOLERANCE_M;
    return !same;
  });
  return [entry, ...kept].slice(0, maxEntries);
}
