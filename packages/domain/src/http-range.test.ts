import { describe, expect, it } from "vitest";
import { isAllowedTileKey, parseByteRange } from "./http-range";

describe("parseByteRange", () => {
  it("sans en-tête : pas de plage", () => {
    expect(parseByteRange(null, 1000)).toBeNull();
    expect(parseByteRange("", 1000)).toBeNull();
  });
  it("plages usuelles", () => {
    expect(parseByteRange("bytes=0-0", 1000)).toEqual({ offset: 0, length: 1 });
    expect(parseByteRange("bytes=100-199", 1000)).toEqual({ offset: 100, length: 100 });
    expect(parseByteRange("bytes=900-", 1000)).toEqual({ offset: 900, length: 100 });
    expect(parseByteRange("bytes=-200", 1000)).toEqual({ offset: 800, length: 200 });
  });
  it("borne la fin au fichier", () => {
    expect(parseByteRange("bytes=900-5000", 1000)).toEqual({ offset: 900, length: 100 });
    expect(parseByteRange("bytes=-5000", 1000)).toEqual({ offset: 0, length: 1000 });
  });
  it("refuse les plages invalides", () => {
    expect(parseByteRange("bytes=1000-1001", 1000)).toBe("invalid");
    expect(parseByteRange("bytes=500-100", 1000)).toBe("invalid");
    expect(parseByteRange("bytes=-", 1000)).toBe("invalid");
    expect(parseByteRange("items=0-1", 1000)).toBe("invalid");
    expect(parseByteRange("bytes=0-1,5-6", 1000)).toBe("invalid");
  });
});

describe("isAllowedTileKey", () => {
  it("n'autorise que le fichier de carte et les polices", () => {
    expect(isAllowedTileKey("niger.pmtiles")).toBe(true);
    expect(isAllowedTileKey("polices/Noto Sans Medium/0-255.pbf")).toBe(true);
    expect(isAllowedTileKey("../secret")).toBe(false);
    expect(isAllowedTileKey("polices/../x/0-255.pbf")).toBe(false);
    expect(isAllowedTileKey("autre.pmtiles")).toBe(false);
  });
});
