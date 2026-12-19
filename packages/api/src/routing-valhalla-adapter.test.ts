import { describe, expect, it } from "vitest";
import { decodePolyline6, parseValhallaResponse, requestValhallaRoute } from "../../../apps/web/src/lib/routing-valhalla.server";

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

  it("retries busy pool members and succeeds on a reserve instance", async () => {
    const statuses = [503, 429, 200];
    let attempts = 0;
    const namespace = {
      getByName: () => ({
        fetch: async (input: RequestInfo | URL) => {
          if (new URL(String(input)).pathname === "/_health") {
            return Response.json({ ready: true, activeRoutes: 0, capacity: 3 });
          }
          const status = statuses[attempts++];
          return status === 200
            ? Response.json({ trip: { summary: { length: 2.5, time: 300 }, legs: [{ shape: sampleShape }] } })
            : new Response(null, { status });
        },
      }),
    };
    const result = await requestValhallaRoute(namespace, {
      origin: { lat: 0, lng: 0 },
      destination: { lat: 0.000001, lng: 0.000001 },
      profile: "driving-car",
      locale: "fr",
    });

    expect(attempts).toBe(3);
    expect(result.distanceM).toBe(2500);
  });

  it("prefers the healthy instance with the fewest active routes", async () => {
    const routedTo: string[] = [];
    const namespace = {
      getByName: (id: string) => ({
        fetch: async (input: RequestInfo | URL) => {
          if (new URL(String(input)).pathname === "/_health") {
            const activeRoutes = id === "niger-1" ? 0 : id === "niger-0" ? 2 : 3;
            return Response.json({ ready: true, activeRoutes, capacity: 3 });
          }
          routedTo.push(id);
          return Response.json({
            trip: { summary: { length: 2.5, time: 300 }, legs: [{ shape: sampleShape }] },
          });
        },
      }),
    };

    await requestValhallaRoute(namespace, {
      origin: { lat: 0, lng: 0 },
      destination: { lat: 0.000001, lng: 0.000001 },
      profile: "driving-car",
      locale: "fr",
    });

    expect(routedTo).toEqual(["niger-1"]);
  });

  it("fails quickly with a busy error when every pool member is saturated", async () => {
    let attempts = 0;
    const namespace = {
      getByName: () => ({
        fetch: async (input: RequestInfo | URL) => {
          if (new URL(String(input)).pathname === "/_health") {
            return Response.json({ ready: true, activeRoutes: 0, capacity: 3 });
          }
          attempts += 1;
          return new Response(null, { status: 503 });
        },
      }),
    };

    await expect(requestValhallaRoute(namespace, {
      origin: { lat: 0, lng: 0 },
      destination: { lat: 1, lng: 1 },
      profile: "driving-car",
      locale: "fr",
    })).rejects.toThrow("VALHALLA_BUSY");
    expect(attempts).toBe(3);
  });

  it("ne tente aucune instance endormie : echec immediat et reveil d'une seule instance", async () => {
    const calls: string[] = [];
    let woken = 0;
    const namespace = {
      getByName: (id: string) => ({
        fetch: async (input: RequestInfo | URL) => {
          const path = new URL(String(input)).pathname;
          calls.push(id + path);
          if (path === "/_health") return Response.json({ ready: false, running: false }, { status: 503 });
          if (path === "/_wake") { woken += 1; return Response.json({ waking: true }, { status: 202 }); }
          throw new Error("une route ne doit pas etre demandee a un conteneur endormi");
        },
      }),
    };
    const pending: Promise<unknown>[] = [];
    const started = Date.now();
    await expect(requestValhallaRoute(namespace, {
      origin: { lat: 0, lng: 0 },
      destination: { lat: 1, lng: 1 },
      profile: "driving-car",
      locale: "fr",
    }, (promise) => pending.push(promise))).rejects.toThrow("VALHALLA_UNAVAILABLE");
    await Promise.all(pending);

    expect(Date.now() - started).toBeLessThan(1500);
    expect(woken).toBe(1);
    expect(calls).toContain("niger-0/_wake");
    expect(calls.filter((call) => call.endsWith("/route"))).toEqual([]);
  });

  it("instances eveillees saturees : une instance endormie est reveillee (montee en charge) et la demande part vers le secours", async () => {
    const woken: string[] = [];
    const namespace = {
      getByName: (id: string) => ({
        fetch: async (input: RequestInfo | URL) => {
          const path = new URL(String(input)).pathname;
          if (path === "/_wake") { woken.push(id); return Response.json({ waking: true }, { status: 202 }); }
          if (id === "niger-0") return Response.json({ ready: true, activeRoutes: 3, capacity: 3 });
          return Response.json({ ready: false }, { status: 503 });
        },
      }),
    };
    const pending: Promise<unknown>[] = [];
    await expect(requestValhallaRoute(namespace, {
      origin: { lat: 0, lng: 0 },
      destination: { lat: 1, lng: 1 },
      profile: "driving-car",
      locale: "fr",
    }, (promise) => pending.push(promise))).rejects.toThrow("VALHALLA_BUSY");
    await Promise.all(pending);
    expect(woken).toEqual(["niger-1"]);
  });

  it("toutes les instances eveillees et saturees : aucun reveil possible, secours HeiGIT", async () => {
    let woken = 0;
    const namespace = {
      getByName: () => ({
        fetch: async (input: RequestInfo | URL) => {
          const path = new URL(String(input)).pathname;
          if (path === "/_wake") woken += 1;
          return Response.json({ ready: true, activeRoutes: 3, capacity: 3 });
        },
      }),
    };
    await expect(requestValhallaRoute(namespace, {
      origin: { lat: 0, lng: 0 },
      destination: { lat: 1, lng: 1 },
      profile: "driving-car",
      locale: "fr",
    })).rejects.toThrow("VALHALLA_BUSY");
    expect(woken).toBe(0);
  });
});
