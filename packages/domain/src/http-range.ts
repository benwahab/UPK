/**
 * Lecture d'un en-tête HTTP `Range` (octets), pour servir le fichier de tuiles
 * PMTiles par morceaux. Gère `bytes=début-fin`, `bytes=début-` et `bytes=-n`.
 */
export type ByteRange = { offset: number; length: number };

export function parseByteRange(header: string | null | undefined, size: number): ByteRange | "invalid" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return "invalid";
  const [, startText, endText] = match;
  if (startText === "" && endText === "") return "invalid";
  if (startText === "") {
    const suffix = Number(endText);
    if (suffix <= 0) return "invalid";
    const length = Math.min(suffix, size);
    return { offset: size - length, length };
  }
  const start = Number(startText);
  if (start >= size) return "invalid";
  const end = endText === "" ? size - 1 : Math.min(Number(endText), size - 1);
  if (end < start) return "invalid";
  return { offset: start, length: end - start + 1 };
}

/** Les chemins XYZ satellite sont validés avant toute lecture R2. */
export function isSatelliteTileKey(key: string): boolean {
  const match = /^satellite\/([a-z0-9][a-z0-9-]{0,39})\/(0|[1-9]|1[0-4])\/(\d{1,5})\/(\d{1,5})\.webp$/.exec(key);
  if (!match) return false;
  const zoom = Number(match[2]);
  const x = Number(match[3]);
  const y = Number(match[4]);
  const dimension = 2 ** zoom;
  return x < dimension && y < dimension;
}

/** Clés autorisées sous `/tuiles/` : carte vectorielle, polices et tuiles satellite versionnées. */
export function isAllowedTileKey(key: string): boolean {
  return key === "niger.pmtiles" ||
    /^polices\/[A-Za-z0-9 ]{1,40}\/\d{1,6}-\d{1,6}\.pbf$/.test(key) ||
    isSatelliteTileKey(key);
}

/** Type de contenu explicite pour les objets autorisés du bucket cartographique. */
export function tileContentType(key: string): string {
  if (key.endsWith(".pmtiles")) return "application/octet-stream";
  if (key.endsWith(".webp")) return "image/webp";
  return "application/x-protobuf";
}

