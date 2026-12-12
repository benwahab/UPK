import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodePolyline6, parseValhallaResponse } from "./routing-valhalla.server";

const sampleShape = "??AA";

describe("Valhalla route adapter", () => {
  it("decodes polyline6 into GeoJSON longitude/latitude pairs", () => {
    assert.deepEqual(decodePolyline6(sampleShape), [[0, 0], [0.000001, 0.000001]]);
  });

  it("normalizes a Valhalla route to the UPK route contract", () => {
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
    assert.equal(result.distanceM, 2500);
    assert.equal(result.durationS, 300);
    assert.equal(result.geometry.type, "LineString");
    assert.equal(result.geometry.coordinates.length, 2);
    assert.match(result.steps[1]?.instruction ?? "", /gauche/i);
  });

  it("rejects malformed geometry and missing routes", () => {
    assert.throws(() => decodePolyline6("!"), /VALHALLA_INVALID_GEOMETRY/);
    assert.throws(() => parseValhallaResponse({}, {
      origin: { lat: 0, lng: 0 },
      destination: { lat: 1, lng: 1 },
      profile: "driving-car",
      locale: "fr",
    }), /VALHALLA_NO_ROUTE/);
  });
});
