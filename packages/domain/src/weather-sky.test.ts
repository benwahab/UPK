import { describe, expect, it } from "vitest";
import { skyGradient, skyKind, windBlowsToward } from "./weather-sky";

describe("ciel météo", () => {
  it("classe les codes météo", () => {
    expect(skyKind(0)).toBe("clear");
    expect(skyKind(2)).toBe("partly");
    expect(skyKind(3)).toBe("cloudy");
    expect(skyKind(45)).toBe("fog");
    expect(skyKind(61)).toBe("rain");
    expect(skyKind(81)).toBe("rain");
    expect(skyKind(95)).toBe("storm");
    expect(skyKind(73)).toBe("snow");
    expect(skyKind(-1)).toBe("partly");
  });
  it("le dégradé change entre jour et nuit", () => {
    expect(skyGradient(0, true)).not.toBe(skyGradient(0, false));
    expect(skyGradient(95, true)).toContain("linear-gradient");
  });
  it("le vent venant du nord souffle vers le sud", () => {
    expect(windBlowsToward(0)).toBe(180);
    expect(windBlowsToward(270)).toBe(90);
  });
});
