import { describe, expect, it } from "vitest";
import { cardinalLabel, headingFromOrientation, normalizeHeading, shortestAngleDelta, smoothHeading } from "./compass";

describe("boussole", () => {
  it("normalise les caps", () => {
    expect(normalizeHeading(-90)).toBe(270);
    expect(normalizeHeading(725)).toBe(5);
  });
  it("donne le point cardinal", () => {
    expect(cardinalLabel(0)).toBe("N");
    expect(cardinalLabel(44)).toBe("NE");
    expect(cardinalLabel(270)).toBe("O");
    expect(cardinalLabel(270, "en")).toBe("W");
    expect(cardinalLabel(359)).toBe("N");
    expect(cardinalLabel(200)).toBe("S");
  });
  it("prend le chemin le plus court autour de 0°", () => {
    expect(shortestAngleDelta(350, 10)).toBe(20);
    expect(shortestAngleDelta(10, 350)).toBe(-20);
  });
  it("lisse sans sauter autour de 0°", () => {
    expect(smoothHeading(null, 123)).toBe(123);
    const v = smoothHeading(350, 10, 0.5);
    expect(Math.round(v)).toBe(0);
  });
  it("à plat : le haut de l'écran pointe vers 360 − alpha", () => {
    expect(headingFromOrientation(0, 0, 0)).toBe(0);
    expect(Math.round(headingFromOrientation(90, 5, -3))).toBe(270);
    expect(Math.round(headingFromOrientation(0, 0, 0, 90))).toBe(90);
  });
  it("debout : l'arrière de l'appareil pointe vers le cap (alpha 0 = nord)", () => {
    expect(Math.round(headingFromOrientation(0, 90, 0))).toBe(0);
    expect(Math.round(headingFromOrientation(90, 90, 0))).toBe(270);
    expect(Math.round(headingFromOrientation(180, 90, 0))).toBe(180);
  });
});
