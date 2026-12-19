import { describe, expect, it } from "vitest";
import { UPK_IMAGERY_SWITCH_ENABLED, imageryLayerPlan, isMapImageryMode, UPK_SATELLITE_MAX_ZOOM } from "./map-imagery";

describe("imageryLayerPlan", () => {
  it("plan : rien n'est masqué, pas de satellite", () => {
    expect(imageryLayerPlan("plan")).toEqual({ satellite: false, hidden: [] });
  });
  it("hybride : masque les aplats mais garde routes et noms", () => {
    const plan = imageryLayerPlan("hybrid");
    expect(plan.satellite).toBe(true);
    expect(plan.hidden).toContain("landcover");
    expect(plan.hidden).not.toContain("road-major");
    expect(plan.hidden).not.toContain("place");
  });
  it("satellite : masque aussi routes et noms", () => {
    const plan = imageryLayerPlan("satellite");
    expect(plan.hidden).toEqual(expect.arrayContaining(["landcover", "road-major", "place"]));
  });
  it("valide les modes", () => {
    expect(isMapImageryMode("hybrid")).toBe(true);
    expect(isMapImageryMode("terrain")).toBe(false);
    expect(UPK_SATELLITE_MAX_ZOOM).toBe(12);
  });
  it("le sélecteur de fond est masqué tant qu'aucune source nette n'est choisie", () => {
    expect(UPK_IMAGERY_SWITCH_ENABLED).toBe(false);
  });
});
