import { describe, expect, it } from "vitest";
import { isAllowedTileKey, isSatelliteTileKey, parseByteRange, tileContentType } from "./http-range";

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

  it("identifie les tuiles satellite et leur type MIME", () => {
    const key = "satellite/2026-12-14/12/2048/1536.webp";
    expect(isSatelliteTileKey(key)).toBe(true);
    expect(isSatelliteTileKey("niger.pmtiles")).toBe(false);
    expect(tileContentType(key)).toBe("image/webp");
    expect(tileContentType("niger.pmtiles")).toBe("application/octet-stream");
    expect(tileContentType("polices/Noto Sans Medium/0-255.pbf")).toBe("application/x-protobuf");
  });
});

describe("isAllowedTileKey", () => {
  it("n'autorise que les ressources cartographiques connues et les coordonnées XYZ valides", () => {
    expect(isAllowedTileKey("niger.pmtiles")).toBe(true);
    expect(isAllowedTileKey("polices/Noto Sans Medium/0-255.pbf")).toBe(true);
    expect(isAllowedTileKey("../secret")).toBe(false);
    expect(isAllowedTileKey("polices/../x/0-255.pbf")).toBe(false);
    expect(isAllowedTileKey("autre.pmtiles")).toBe(false);
    expect(isAllowedTileKey("satellite/2026-12-14/12/2048/1536.webp")).toBe(true);
    expect(isAllowedTileKey("satellite/latest/15/0/0.webp")).toBe(false);
    expect(isAllowedTileKey("satellite/2026-12-14/12/2048/1536.png")).toBe(false);
    expect(isAllowedTileKey("satellite/2026-12-14/15/0/0.webp")).toBe(false);
    expect(isAllowedTileKey("satellite/2026-12-14/12/4096/1536.webp")).toBe(false);
    expect(isAllowedTileKey("satellite/2026-12-14/12/2048/4096.webp")).toBe(false);
    expect(isAllowedTileKey("satellite/2026-12-14/0/1/0.webp")).toBe(false);
    expect(isAllowedTileKey("satellite/../12/0/0.webp")).toBe(false);
  });
});
