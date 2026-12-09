import { describe, expect, it } from "vitest";
import { buildUpkMapStyle, UPK_MAP_FONT, UPK_POI_ICONS } from "./map-style";

const options = {
  tilesUrl: "https://universpk.com/tuiles/niger.pmtiles",
  glyphsUrl: "https://universpk.com/tuiles/polices/{fontstack}/{range}.pbf",
};

describe("buildUpkMapStyle", () => {
  it("référence uniquement nos tuiles et nos polices (aucun service tiers)", () => {
    const style = buildUpkMapStyle({ ...options, dark: false });
    expect(style.sources.upk.url).toBe("pmtiles://https://universpk.com/tuiles/niger.pmtiles");
    expect(style.glyphs).toBe(options.glyphsUrl);
    expect(JSON.stringify(style)).not.toMatch(/carto|openstreetmap\.org\/|maptiler|mapbox|googleapis/i);
  });
  it("toutes les couches vectorielles pointent vers la source déclarée", () => {
    for (const dark of [false, true]) {
      const style = buildUpkMapStyle({ ...options, dark });
      for (const layer of style.layers) {
        if ("source" in layer) expect(Object.keys(style.sources)).toContain(layer.source);
      }
    }
  });
  it("les modes clair et sombre ont des fonds différents", () => {
    const light = buildUpkMapStyle({ ...options, dark: false }).layers[0];
    const dark = buildUpkMapStyle({ ...options, dark: true }).layers[0];
    expect(JSON.stringify(light)).not.toBe(JSON.stringify(dark));
  });
  it("toutes les couches de texte utilisent la police hébergée", () => {
    const style = buildUpkMapStyle({ ...options, dark: false });
    const symbols = style.layers.filter((layer) => layer.type === "symbol");
    expect(symbols.length).toBeGreaterThan(0);
    for (const layer of symbols) expect((layer as { layout: { "text-font": string[] } }).layout["text-font"]).toEqual([UPK_MAP_FONT]);
  });
  it("chaque icône utilisée par le style a un pictogramme défini", () => {
    const style = buildUpkMapStyle({ ...options, dark: false });
    const poi = style.layers.find((layer) => layer.id === "poi-icons") as { layout: { "icon-image": unknown[] } };
    const names = poi.layout["icon-image"].filter((v): v is string => typeof v === "string" && v in UPK_POI_ICONS);
    expect(new Set(names)).toEqual(new Set(Object.keys(UPK_POI_ICONS)));
  });
});
