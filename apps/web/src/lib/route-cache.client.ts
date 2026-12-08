import { addCachedRoute, findCachedRoute, type CachedRouteEntry, type RouteCacheQuery } from "@upk/domain";

const STORAGE_KEY = "upk-route-cache-v1";

function load<T>(): CachedRouteEntry<T>[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as CachedRouteEntry<T>[]) : [];
  } catch {
    return [];
  }
}

/** Conserve un itinéraire sur l'appareil uniquement (jamais envoyé au serveur). */
export function rememberRoute<T>(query: RouteCacheQuery, route: T): void {
  try {
    const next = addCachedRoute<T>(load<T>(), { ...query, savedAt: Date.now(), route }, Date.now());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Stockage plein ou indisponible : l'itinéraire reste simplement non conservé.
  }
}

export function recallRoute<T>(query: RouteCacheQuery): { route: T; savedAt: number } | null {
  const found = findCachedRoute<T>(load<T>(), query, Date.now());
  return found ? { route: found.route, savedAt: found.savedAt } : null;
}
