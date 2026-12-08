import { describe, expect, it } from "vitest";
import { addCachedRoute, findCachedRoute, ROUTE_CACHE_MAX_AGE_MS, type CachedRouteEntry } from "./route-cache";

const NOW = 1_800_000_000_000;
const dest = { lat: 13.5116, lng: 2.1254 };
const near = { lat: 13.5130, lng: 2.1260 }; // ~170 m
const far = { lat: 13.6000, lng: 2.2000 };
const entry = (over: Partial<CachedRouteEntry<string>> = {}): CachedRouteEntry<string> => ({
  profile: "driving-car", locale: "fr", origin: near, destination: dest, savedAt: NOW - 1000, route: "A", ...over,
});
const query = { profile: "driving-car", locale: "fr", origin: { lat: 13.5128, lng: 2.1258 }, destination: dest };

describe("findCachedRoute", () => {
  it("retrouve un itinéraire proche pour la même destination", () => {
    expect(findCachedRoute([entry()], query, NOW)?.route).toBe("A");
  });
  it("refuse un autre profil, une autre langue ou un départ lointain", () => {
    expect(findCachedRoute([entry({ profile: "foot-walking" })], query, NOW)).toBeNull();
    expect(findCachedRoute([entry({ locale: "en" })], query, NOW)).toBeNull();
    expect(findCachedRoute([entry({ origin: far })], query, NOW)).toBeNull();
  });
  it("refuse une autre destination et une entrée périmée", () => {
    expect(findCachedRoute([entry({ destination: far })], query, NOW)).toBeNull();
    expect(findCachedRoute([entry({ savedAt: NOW - ROUTE_CACHE_MAX_AGE_MS - 1 })], query, NOW)).toBeNull();
  });
  it("choisit le départ le plus proche", () => {
    const closer = entry({ origin: { lat: 13.51281, lng: 2.12581 }, route: "B" });
    expect(findCachedRoute([entry(), closer], query, NOW)?.route).toBe("B");
  });
});

describe("addCachedRoute", () => {
  it("remplace un doublon et met l'entrée récente en tête", () => {
    const result = addCachedRoute([entry({ route: "old" })], entry({ route: "new" }), NOW);
    expect(result.map((e) => e.route)).toEqual(["new"]);
  });
  it("retire les périmées et plafonne le nombre d'entrées", () => {
    const stale = entry({ savedAt: NOW - ROUTE_CACHE_MAX_AGE_MS - 5, destination: far, route: "stale" });
    const many = Array.from({ length: 12 }, (_, i) => entry({ destination: { lat: 14 + i, lng: 3 }, route: String(i) }));
    const result = addCachedRoute([stale, ...many], entry({ route: "fresh" }), NOW, 5);
    expect(result).toHaveLength(5);
    expect(result[0]?.route).toBe("fresh");
    expect(result.some((e) => e.route === "stale")).toBe(false);
  });
});
