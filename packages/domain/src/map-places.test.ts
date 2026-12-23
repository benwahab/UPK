import { describe, expect, it } from "vitest";
import { MAP_PRIORITY_CATEGORIES, mapIconForCategory, mapPlacesInputSchema, mapPlacesLimitForZoom } from "./map-places";

describe("mapPlacesInputSchema", () => {
  it("accepte une zone de quartier et fixe la limite par défaut", () => {
    const parsed = mapPlacesInputSchema.parse({ south: 13.5, west: 2.1, north: 13.52, east: 2.12 });
    expect(parsed.limit).toBe(300);
  });

  it("refuse une zone inversée ou trop grande", () => {
    expect(() => mapPlacesInputSchema.parse({ south: 13.6, west: 2.1, north: 13.5, east: 2.2 })).toThrow();
    expect(() => mapPlacesInputSchema.parse({ south: 13, west: 2, north: 14, east: 3 })).toThrow();
  });
});

describe("mapIconForCategory", () => {
  it("associe les catégories aux pictogrammes de la carte", () => {
    expect(mapIconForCategory("pharmacie")).toBe("health");
    expect(mapIconForCategory("station-service")).toBe("fuel");
    expect(mapIconForCategory("inconnue")).toBe("default");
  });
});

describe("affichage de tous les lieux d'une zone dense", () => {
  const zone = { south: 13.5, west: 2.1, north: 13.52, east: 2.12 };
  it("accepte jusqu'à 1000 lieux et un centre d'écran", () => {
    expect(mapPlacesInputSchema.parse({ ...zone, limit: 1000, centerLat: 13.51, centerLng: 2.11 }).limit).toBe(1000);
    expect(() => mapPlacesInputSchema.parse({ ...zone, limit: 1001 })).toThrow();
  });
  it("le centre est facultatif (anciens clients)", () => {
    const parsed = mapPlacesInputSchema.parse(zone);
    expect(parsed.centerLat).toBeUndefined();
  });
  it("la limite demandée augmente avec le zoom", () => {
    expect(mapPlacesLimitForZoom(13)).toBe(300);
    expect(mapPlacesLimitForZoom(14)).toBe(500);
    expect(mapPlacesLimitForZoom(15)).toBe(800);
    expect(mapPlacesLimitForZoom(17)).toBe(1000);
  });
  it("les catégories utiles sont prioritaires, pas les points d'eau ni le patrimoine", () => {
    expect(MAP_PRIORITY_CATEGORIES).toContain("pharmacie");
    expect(MAP_PRIORITY_CATEGORIES).not.toContain("point-eau");
    expect(MAP_PRIORITY_CATEGORIES).not.toContain("patrimoine");
  });
});
