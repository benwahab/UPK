import { buildUpkMapStyle, UPK_MAP_FONT, UPK_POI_ICONS } from "@upk/domain";
import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl";
import { getTrpcClient } from "./trpc";
import { retryAsync } from "./lazy-retry";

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

/** Niger (0,1–16 °E ; 11,7–23,5 °N) avec une marge : on ne peut pas dériver loin du pays. */
const NIGER_MAX_BOUNDS: [[number, number], [number, number]] = [[-4, 8], [20, 27]];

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
    retryAsync(() => import("maplibre-gl")),
    retryAsync(() => import("pmtiles")),
    upkTilesAvailable(),
    retryAsync(() => import("maplibre-gl/dist/maplibre-gl.css")),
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
    // Niger entier visible à zoom 5 ; au-delà de ces limites la carte est vide (tuiles du Niger seulement).
    minZoom: 5,
    maxBounds: NIGER_MAX_BOUNDS,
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

  attachCatalogLayer(map, maplibre, upkAvailable);
  if (upkAvailable) attachNigerOutline(map, dark);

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

const OUTLINE_SOURCE = "niger-outline";

/**
 * Contour du Niger, chargé seulement quand on dézoome (zoom < 9) : sans lui, la carte
 * reculée n'est qu'un fond gris (les tuiles ne dessinent le terrain qu'à fort zoom).
 * Le fond blanc du pays passe sous les routes et l'eau ; la ligne sous les noms.
 */
function attachNigerOutline(map: MapLibreMap, dark: boolean) {
  let requested = false;
  const add = async () => {
    if (requested) return;
    requested = true;
    try {
      const response = await fetch("/api/niger-outline");
      if (!response.ok) throw new Error("outline");
      const data = await response.json();
      if (!map.getStyle() || map.getSource(OUTLINE_SOURCE)) return;
      map.addSource(OUTLINE_SOURCE, { type: "geojson", data });
      const first = map.getLayer("landcover") ? "landcover" : undefined;
      map.addLayer({ id: "niger-fill", type: "fill", source: OUTLINE_SOURCE, paint: { "fill-color": dark ? "#2a3547" : "#fbfaf7" } }, first);
      map.addLayer(
        { id: "niger-line", type: "line", source: OUTLINE_SOURCE, paint: { "line-color": dark ? "#7d8aa3" : "#8a8f98", "line-width": 1.4 } },
        map.getLayer("road-minor-casing") ? "road-minor-casing" : undefined,
      );
    } catch {
      requested = false; // nouvelle tentative au prochain mouvement de zoom
    }
  };
  const check = () => {
    if (map.getZoom() < 9) void add();
  };
  map.on("load", check);
  map.on("zoomend", check);
}

const CATALOG_SOURCE = "upk-catalog";
const CATALOG_MIN_ZOOM = 13;
/** Les noms des lieux du catalogue apparaissent dès ce zoom (les tuiles OSM : 15,5). */
const CATALOG_LABEL_ZOOM = 14.5;

type CatalogFeature = {
  type: "Feature";
  properties: { id: string; nom: string; icon: string };
  geometry: { type: "Point"; coordinates: [number, number] };
};

/**
 * Dessine sur la carte les lieux du catalogue UPK situés dans la zone visible
 * (en plus des lieux OpenStreetMap des tuiles, souvent moins nombreux que le
 * catalogue). Dès que le catalogue a répondu, ses pictogrammes remplacent ceux
 * des tuiles pour éviter les doublons ; en cas d'échec, les tuiles restent.
 */
function attachCatalogLayer(map: MapLibreMap, maplibre: typeof import("maplibre-gl"), withLabels: boolean) {
  let features: CatalogFeature[] = [];
  let loaded = false;
  let timer: number | undefined;
  let requestId = 0;

  const apply = () => {
    if (!map.getStyle()) return;
    if (!map.getSource(CATALOG_SOURCE)) {
      map.addSource(CATALOG_SOURCE, { type: "geojson", data: { type: "FeatureCollection", features } });
      map.addLayer({
        id: "upk-catalog-icons",
        type: "symbol",
        source: CATALOG_SOURCE,
        minzoom: CATALOG_MIN_ZOOM,
        layout: {
          "icon-image": ["get", "icon"],
          "icon-size": 0.5,
          "icon-padding": 2,
          ...(withLabels
            ? {
                "text-field": ["step", ["zoom"], "", CATALOG_LABEL_ZOOM, ["get", "nom"]],
                "text-font": [UPK_MAP_FONT],
                "text-size": 11,
                "text-anchor": "left",
                "text-offset": [1.1, 0],
                "text-optional": true,
              }
            : {}),
        },
        paint: { "text-color": "#3c4043", "text-halo-color": "#ffffff", "text-halo-width": 1.5 },
      });
    }
    (map.getSource(CATALOG_SOURCE) as import("maplibre-gl").GeoJSONSource).setData({ type: "FeatureCollection", features });
    if (loaded && map.getLayer("poi-icons")) map.setLayoutProperty("poi-icons", "visibility", "none");
  };

  const refresh = () => {
    if (map.getZoom() < CATALOG_MIN_ZOOM) return;
    const bounds = map.getBounds();
    // Zone arrondie vers l'extérieur (0,01°) : le cache serveur est réutilisé d'un petit déplacement à l'autre.
    const snap = (value: number, up: boolean) => (up ? Math.ceil(value * 100) / 100 : Math.floor(value * 100) / 100);
    const box = {
      south: snap(bounds.getSouth(), false),
      west: snap(bounds.getWest(), false),
      north: snap(bounds.getNorth(), true),
      east: snap(bounds.getEast(), true),
      limit: 300,
    };
    if (box.north - box.south > 0.6 || box.east - box.west > 0.6) return;
    const current = ++requestId;
    void getTrpcClient()
      .search.mapPlaces.query(box)
      .then((places) => {
        if (current !== requestId) return;
        features = places.map((place) => ({
          type: "Feature",
          properties: { id: place.id, nom: place.nom, icon: place.icon },
          geometry: { type: "Point", coordinates: [place.lng, place.lat] },
        }));
        loaded = true;
        apply();
      })
      .catch(() => undefined);
  };

  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(refresh, 350);
  };

  map.on("load", () => {
    apply();
    refresh();
  });
  map.on("style.load", apply);
  map.on("moveend", schedule);
  map.on("remove", () => window.clearTimeout(timer));

  map.on("click", "upk-catalog-icons", (event) => {
    const feature = event.features?.[0];
    if (!feature) return;
    const { id, nom } = feature.properties as { id: string; nom: string };
    const locale = window.location.pathname.split("/")[1] || "fr";
    const content = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = nom;
    const link = document.createElement("a");
    link.href = `/${encodeURIComponent(locale)}/places/${encodeURIComponent(id)}`;
    link.textContent = locale === "ar" ? "عرض البطاقة" : locale === "en" ? "View details" : "Voir la fiche";
    link.style.cssText = "display:block;margin-top:4px;color:#1769e0;font-weight:600";
    content.appendChild(title);
    content.appendChild(link);
    new maplibre.Popup({ offset: 14 })
      .setLngLat((feature.geometry as unknown as { coordinates: [number, number] }).coordinates)
      .setDOMContent(content)
      .addTo(map);
  });
  map.on("mouseenter", "upk-catalog-icons", () => {
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", "upk-catalog-icons", () => {
    map.getCanvas().style.cursor = "";
  });
}
