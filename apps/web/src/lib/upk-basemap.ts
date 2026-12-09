import { buildUpkMapStyle, UPK_POI_ICONS } from "@upk/domain";
import type L from "leaflet";

export const UPK_TILES_PATH = "/tuiles/niger.pmtiles";
const GLYPHS_PATH = "/tuiles/polices/{fontstack}/{range}.pbf";
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

let availability: Promise<boolean> | undefined;

/** Les tuiles UPK sont-elles servies ? Mémorisé pour la durée de la visite. */
export function upkTilesAvailable(): Promise<boolean> {
  availability ??= fetch(UPK_TILES_PATH, { headers: { Range: "bytes=0-0" }, cache: "no-store" })
    .then((response) => response.status === 206 || response.status === 200)
    .catch(() => false);
  return availability;
}

function webglSupported(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function addRasterFallback(leaflet: typeof L, map: L.Map): L.TileLayer {
  return leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: OSM_ATTRIBUTION,
    maxZoom: 19,
    updateWhenIdle: true,
    updateWhenZooming: false,
    keepBuffer: 4,
  }).addTo(map);
}

let protocolRegistered = false;

/**
 * Fond de carte UPK : tuiles vectorielles servies par UPK (MapLibre dans Leaflet).
 * Repli automatique sur les tuiles OpenStreetMap si les tuiles UPK sont absentes,
 * si WebGL n'est pas disponible ou si le fond vectoriel échoue à charger.
 */
export async function addUpkBasemap(
  leaflet: typeof L,
  map: L.Map,
  isCancelled: () => boolean,
): Promise<void> {
  if (!(await upkTilesAvailable()) || !webglSupported()) {
    if (!isCancelled()) addRasterFallback(leaflet, map);
    return;
  }
  try {
    const [maplibre, pmtiles, plugin] = await Promise.all([
      import("maplibre-gl"),
      import("pmtiles"),
      import("@maplibre/maplibre-gl-leaflet"),
    ]);
    if (isCancelled()) return;
    if (!protocolRegistered) {
      maplibre.addProtocol("pmtiles", new pmtiles.Protocol().tile);
      protocolRegistered = true;
    }
    const origin = window.location.origin;
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    const style = buildUpkMapStyle({
      tilesUrl: `${origin}${UPK_TILES_PATH}`,
      glyphsUrl: `${origin}${GLYPHS_PATH}`,
      dark,
    });
    const layer = plugin.maplibreGL({
      style: style as unknown as string,
      attribution: "&copy; OpenStreetMap contributors &copy; OpenMapTiles",
    } as never).addTo(map);
    const gl = layer.getMaplibreMap();
    gl.on("styleimagemissing", (event: { id: string }) => {
      const spec = UPK_POI_ICONS[event.id];
      if (!spec || gl.hasImage(event.id)) return;
      const size = 64;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.beginPath();
      context.arc(32, 32, 28, 0, Math.PI * 2);
      context.fillStyle = spec.color;
      context.fill();
      context.lineWidth = 4;
      context.strokeStyle = "#ffffff";
      context.stroke();
      if (spec.glyph) {
        context.fillStyle = "#ffffff";
        context.font = "30px sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(spec.glyph, 32, 34);
      }
      gl.addImage(event.id, context.getImageData(0, 0, size, size), { pixelRatio: 2 });
    });
    // Le fond vectoriel est abandonné au profit d'OpenStreetMap s'il échoue à charger.
    let errors = 0;
    let fellBack = false;
    gl.on("error", () => {
      errors += 1;
      if (errors < 3 || fellBack) return;
      fellBack = true;
      map.removeLayer(layer);
      addRasterFallback(leaflet, map);
    });
  } catch {
    if (!isCancelled()) addRasterFallback(leaflet, map);
  }
}
