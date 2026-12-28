import { describe, expect, it } from "vitest";
import { deriveDemandSuggestions, searchCell } from "./search-demand";

const store = { id: "s1", lat: 13.51, lng: 2.11, productNames: ["Paracétamol 500mg"] };
const row = (query: string, lat: number, lng: number, count: number) => ({ query, cellLat: lat, cellLng: lng, count });

describe("demande locale", () => {
  it("arrondit la position à environ 1 km", () => {
    expect(searchCell(13.51234, 2.10987)).toEqual({ lat: 13.51, lng: 2.11 });
  });
  it("suggère d'ajouter un produit très recherché près de la boutique et absent du catalogue", () => {
    const s = deriveDemandSuggestions({ rows: [row("riz", 13.52, 2.11, 35), row("paracétamol", 13.52, 2.11, 70)], store, ownerStores: [store] });
    expect(s.map((x) => [x.kind, x.query])).toEqual([["demand_add_products", "riz"]]);
  });
  it("ignore sous 5 recherches par jour", () => {
    expect(deriveDemandSuggestions({ rows: [row("riz", 13.52, 2.11, 34)], store, ownerStores: [store] })).toEqual([]);
  });
  it("suggère d'ouvrir une boutique dans une zone éloignée à partir de 10 par jour", () => {
    const far = row("riz", 13.60, 2.30, 70);
    expect(deriveDemandSuggestions({ rows: [far], store, ownerStores: [store] })[0]?.kind).toBe("demand_new_zone");
    expect(deriveDemandSuggestions({ rows: [row("riz", 13.60, 2.30, 69)], store, ownerStores: [store] })).toEqual([]);
  });
  it("pas d'ouverture suggérée là où une autre boutique du propriétaire est déjà présente", () => {
    const other = { lat: 13.60, lng: 2.30 };
    expect(deriveDemandSuggestions({ rows: [row("riz", 13.60, 2.30, 70)], store, ownerStores: [store, other] })).toEqual([]);
  });
});
