import { buildUpkMapStyle, UPK_POI_ICONS } from "@upk/domain";
import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl";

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

export function webglSupported(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

const RASTER_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: OSM_ATTRIBUTION,
    },
  },
  layers: [{ id: "osm", type: "raster", source: "osm" }],
};

let protocolRegistered = false;

export type UpkMap = { map: MapLibreMap; maplibre: typeof import("maplibre-gl") };

/**
 * Crée une carte MapLibre (rotation à deux doigts, boussole pour remettre le
 * nord en haut). Fond : tuiles vectorielles UPK, avec repli automatique sur
 * OpenStreetMap si elles sont absentes ou échouent à charger. Retourne null
 * si WebGL n'est pas disponible ou si la carte a été annulée entre-temps.
 */
export async function createUpkMap(
  container: HTMLElement,
  options: { center: [number, number]; zoom: number },
  isCancelled: () => boolean,
): Promise<UpkMap | null> {
  if (!webglSupported()) return null;
  const [maplibre, pmtiles, upkAvailable] = await Promise.all([
    import("maplibre-gl"),
    import("pmtiles"),
    upkTilesAvailable(),
    import("maplibre-gl/dist/maplibre-gl.css"),
  ]);
  if (isCancelled()) return null;
  if (!protocolRegistered) {
    maplibre.addProtocol("pmtiles", new pmtiles.Protocol().tile);
    protocolRegistered = true;
  }
  const origin = window.location.origin;
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  const style = upkAvailable
    ? (buildUpkMapStyle({
        tilesUrl: `${origin}${UPK_TILES_PATH}`,
        glyphsUrl: `${origin}${GLYPHS_PATH}`,
        dark,
      }) as unknown as StyleSpecification)
    : RASTER_STYLE;
  const map = new maplibre.Map({
    container,
    style,
    center: options.center,
    zoom: options.zoom,
    attributionControl: { compact: true },
    // Rotation libre à deux doigts ; pas d'inclinaison (carte à plat).
    dragRotate: true,
    pitchWithRotate: false,
    maxPitch: 0,
  });
  map.touchZoomRotate.enableRotation();
  map.addControl(new maplibre.NavigationControl({ showCompass: true, showZoom: true, visualizePitch: false }), "top-right");
  map.addControl(new maplibre.ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-left");

  map.on("styleimagemissing", (event: { id: string }) => {
    const spec = UPK_POI_ICONS[event.id];
    if (!spec || map.hasImage(event.id)) return;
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
    map.addImage(event.id, context.getImageData(0, 0, size, size), { pixelRatio: 2 });
  });

  // Le fond vectoriel est abandonné au profit d'OpenStreetMap s'il échoue à charger.
  if (upkAvailable) {
    let errors = 0;
    let fellBack = false;
    map.on("error", () => {
      errors += 1;
      if (errors < 3 || fellBack) return;
      fellBack = true;
      map.setStyle(RASTER_STYLE);
    });
  }
  return { map, maplibre };
}

/** Point bleu « vous êtes ici ». */
export function createPositionDot(): HTMLDivElement {
  const dot = document.createElement("div");
  dot.style.cssText =
    "width:18px;height:18px;border-radius:50%;background:#1677ff;border:3px solid #fff;box-shadow:0 0 0 2px rgba(22,119,255,.35)";
  return dot;
}
