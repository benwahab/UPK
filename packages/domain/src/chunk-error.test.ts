import { describe, expect, it } from "vitest";
import { isChunkLoadError, shouldAutoReload } from "./chunk-error";

describe("isChunkLoadError", () => {
  it("reconnaît les erreurs de fichier JS introuvable", () => {
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://universpk.com/assets/a.js"))).toBe(true);
    expect(isChunkLoadError(new Error("error loading dynamically imported module: x"))).toBe(true);
    expect(isChunkLoadError("Importing a module script failed.")).toBe(true);
    expect(isChunkLoadError({ message: "Loading chunk 12 failed." })).toBe(true);
  });
  it("ignore les autres erreurs", () => {
    expect(isChunkLoadError(new Error("Cannot read properties of undefined"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError(undefined)).toBe(false);
  });
});

describe("shouldAutoReload", () => {
  it("autorise le premier rechargement", () => {
    expect(shouldAutoReload(null, 1000)).toBe(true);
  });
  it("refuse un second rechargement dans la minute", () => {
    expect(shouldAutoReload(1000, 30_000)).toBe(false);
  });
  it("réautorise après une minute, ou si l'horloge a reculé", () => {
    expect(shouldAutoReload(1000, 61_001)).toBe(true);
    expect(shouldAutoReload(50_000, 1000)).toBe(true);
  });
});
