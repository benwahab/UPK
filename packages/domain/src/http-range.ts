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

/** Clés autorisées sous `/tuiles/` : carte vectorielle, polices et tuiles satellite versionnées. */
export function isAllowedTileKey(key: string): boolean {
  return key === "niger.pmtiles" ||
    /^polices\/[A-Za-z0-9 ]{1,40}\/\d{1,6}-\d{1,6}\.pbf$/.test(key) ||
    /^satellite\/[a-z0-9][a-z0-9-]{0,39}\/(?:[0-9]|1[0-4])\/\d{1,5}\/\d{1,5}\.webp$/.test(key);
}

/** Type de contenu explicite pour les objets autorisés du bucket cartographique. */
export function tileContentType(key: string): string {
  if (key.endsWith(".pmtiles")) return "application/octet-stream";
  if (key.endsWith(".webp")) return "image/webp";
  return "application/x-protobuf";
}

/** Les tuiles satellite sont immuables : leur version est incluse dans leur chemin. */
export function isSatelliteTileKey(key: string): boolean {
  return /^satellite\/[a-z0-9][a-z0-9-]{0,39}\/(?:[0-9]|1[0-4])\/\d{1,5}\/\d{1,5}\.webp$/.test(key);
}
