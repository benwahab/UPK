import { describe, expect, it } from "vitest";
import { mapIconForCategory, mapPlacesInputSchema } from "./map-places";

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
