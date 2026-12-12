import { describe, expect, it } from "vitest";
import { decodePolyline6, parseValhallaResponse } from "../../../apps/web/src/lib/routing-valhalla.server";

const sampleShape = "??AA";

describe("Valhalla route adapter", () => {
  it("decodes polyline6 into GeoJSON longitude/latitude pairs", () => {
    expect(decodePolyline6(sampleShape)).toEqual([[0, 0], [0.000001, 0.000001]]);
  });

  it("normalizes route distance, duration, geometry and localized maneuvers", () => {
    const result = parseValhallaResponse({
      trip: {
        summary: { length: 2.5, time: 300 },
        legs: [{
          shape: sampleShape,
          maneuvers: [
            { type: 1, length: 0.1, time: 10, street_names: ["Avenue de test"] },
            { type: 15, length: 2.4, time: 290, street_names: ["Rue principale"] },
            { type: 4, length: 0, time: 0 },
          ],
        }],
      },
    }, {
      origin: { lat: 0, lng: 0 },
      destination: { lat: 0.000001, lng: 0.000001 },
      profile: "driving-car",
      locale: "fr",
    });

    expect(result.distanceM).toBe(2500);
    expect(result.durationS).toBe(300);
    expect(result.geometry.type).toBe("LineString");
    expect(result.geometry.coordinates).toHaveLength(2);
    expect(result.steps[1]?.instruction).toContain("gauche");
  });

  it("rejects malformed geometry and missing routes", () => {
    expect(() => decodePolyline6("!")).toThrow("VALHALLA_INVALID_GEOMETRY");
    expect(() => parseValhallaResponse({}, {
      origin: { lat: 0, lng: 0 },
      destination: { lat: 1, lng: 1 },
      profile: "driving-car",
      locale: "fr",
    })).toThrow("VALHALLA_NO_ROUTE");
  });
});
