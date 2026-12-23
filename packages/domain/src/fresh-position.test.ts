import { describe, expect, it } from "vitest";
import { readFreshPosition } from "./fresh-position";

const error = (code: number) => ({ code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) as GeolocationPositionError;
const position = { coords: { latitude: 13.5, longitude: 2.1, accuracy: 10 } } as GeolocationPosition;

function fakeGeolocation(outcomes: Array<"ok" | number>) {
  const options: PositionOptions[] = [];
  return {
    options,
    getCurrentPosition(success: PositionCallback, fail?: PositionErrorCallback | null, opts?: PositionOptions) {
      options.push({ ...opts });
      const outcome = outcomes[options.length - 1] ?? "ok";
      if (outcome === "ok") success(position);
      else fail?.(error(outcome));
    },
  };
}

describe("readFreshPosition", () => {
  it("réessaie une fois après un délai dépassé et reste en position fraîche et précise", async () => {
    const gps = fakeGeolocation([3, "ok"]);
    const result = await readFreshPosition(gps);
    expect("position" in result).toBe(true);
    expect(gps.options).toHaveLength(2);
    for (const options of gps.options) {
      expect(options).toEqual({ enableHighAccuracy: true, timeout: 30_000, maximumAge: 0 });
    }
  });
  it("réessaie aussi après une position indisponible", async () => {
    const gps = fakeGeolocation([2, "ok"]);
    expect("position" in (await readFreshPosition(gps))).toBe(true);
    expect(gps.options).toHaveLength(2);
  });
  it("ne réessaie jamais après un refus de permission", async () => {
    const gps = fakeGeolocation([1, "ok"]);
    const result = await readFreshPosition(gps);
    expect("error" in result && result.error.code).toBe(1);
    expect(gps.options).toHaveLength(1);
  });
  it("rend la seconde erreur si les deux essais échouent", async () => {
    const gps = fakeGeolocation([3, 2]);
    const result = await readFreshPosition(gps);
    expect("error" in result && result.error.code).toBe(2);
    expect(gps.options).toHaveLength(2);
  });
  it("ne tente qu'une fois quand le premier essai réussit", async () => {
    const gps = fakeGeolocation(["ok"]);
    await readFreshPosition(gps);
    expect(gps.options).toHaveLength(1);
  });
});
