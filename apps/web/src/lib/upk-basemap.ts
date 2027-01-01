import {
  buildUpkMapStyle,
  IMAGERY_MANAGED_LAYERS,
  imageryLayerPlan,
  isMapImageryMode,
  UPK_MAP_FONT,
  UPK_POI_ICONS,
  UPK_IMAGERY_SWITCH_ENABLED,
  UPK_SATELLITE_ATTRIBUTION,
  UPK_SATELLITE_MAX_ZOOM,
  UPK_SATELLITE_STREET_ZOOM,
  UPK_SATELLITE_MIN_ZOOM,
  UPK_SATELLITE_REVISION,
  type MapImageryMode,
  upkCatalogLabelPaint,
  mapPlacesLimitForZoom,
} from "@upk/domain";
import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl";
import { getTrpcClient } from "./trpc";
import { retryAsync } from "./lazy-retry";
import { popupHtml } from "./map-popup";
import { CompassControl } from "./map-compass";
import { familyFromIconId, pinSvg } from "./map-pin";

const UPK_TILES_PATH = "/tuiles/niger.pmtiles";
const GLYPHS_PATH = "/tuiles/polices/{fontstack}/{range}.pbf";
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

let availability: Promise<boolean> | undefined;

/** Les tuiles UPK sont-elles servies ? Mémorisé pour la durée de la visite. */
function upkTilesAvailable(): Promise<boolean> {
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

export type UpkMap = { map: MapLibreMap; maplibre: typeof import("maplibre-gl"); compass: CompassControl };

/** Niger (0,1–16 °E ; 11,7–23,5 °N) avec une marge : on ne peut pas dériver loin du pays. */
const NIGER_MAX_BOUNDS: [[number, number], [number, number]] = [[-2, 9.6], [18.1, 25.6]];
/** Emprise du pays : sert à calculer le dézoom maximal (le Niger entier remplit l'écran, pas plus). */
const NIGER_BOUNDS: [[number, number], [number, number]] = [[0.1, 11.6], [16.1, 23.6]];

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
    // Dézoom limité au Niger entier : voir updateMinZoom (dépend de la taille de l'écran).
    minZoom: 3,
    maxBounds: NIGER_MAX_BOUNDS,
    attributionControl: { compact: true },
    // Rotation libre à deux doigts ; pas d'inclinaison (carte à plat).
    dragRotate: true,
    pitchWithRotate: false,
    maxPitch: 0,
  });
  const updateMinZoom = () => {
    const camera = map.cameraForBounds(NIGER_BOUNDS, { padding: 8 });
    if (camera?.zoom !== undefined) map.setMinZoom(Math.max(3, camera.zoom - 0.3));
  };
  updateMinZoom();
  map.on("resize", updateMinZoom);
  map.touchZoomRotate.enableRotation();
  map.addControl(new maplibre.NavigationControl({ showCompass: false, showZoom: true, visualizePitch: false }), "top-right");
  const compass = new CompassControl();
  map.addControl(compass, "top-right");
  map.addControl(new maplibre.ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-left");

  map.on("styleimagemissing", (event: { id: string }) => {
    if (!UPK_POI_ICONS[event.id] || map.hasImage(event.id)) return;
    // Épingle en goutte colorée avec pictogramme blanc (maquette validée) ; ajoutée dès que l'image est décodée.
    const image = new Image(72, 92);
    image.onload = () => {
      if (!map.getStyle() || map.hasImage(event.id)) return;
      const canvas = document.createElement("canvas");
      canvas.width = 72;
      canvas.height = 92;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.drawImage(image, 0, 0, 72, 92);
      map.addImage(event.id, context.getImageData(0, 0, 72, 92), { pixelRatio: 2 });
    };
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pinSvg(familyFromIconId(event.id), 72, 92))}`;
  });

  attachCatalogLayer(map, maplibre, upkAvailable, dark);
  if (upkAvailable) {
    attachNigerOutline(map, dark);
    if (UPK_IMAGERY_SWITCH_ENABLED) attachImagerySwitch(map, origin);
  }

  // Le fond vectoriel est abandonné au profit d'OpenStreetMap s'il échoue à charger.
  if (upkAvailable) {
    let errors = 0;
    let fellBack = false;
    map.on("error", (event: { sourceId?: string }) => {
      // Les tuiles satellite n'existent que dans le Niger : un 404 hors du pays n'est pas une panne du fond.
      if (event.sourceId === SATELLITE_SOURCE) return;
      errors += 1;
      if (errors < 3 || fellBack) return;
      fellBack = true;
      map.setStyle(RASTER_STYLE);
    });
  }
  return { map, maplibre, compass };
}

/** Point bleu « vous êtes ici ». */
export function createPositionDot(): HTMLDivElement {
  const dot = document.createElement("div");
  dot.style.cssText =
    "width:18px;height:18px;border-radius:50%;background:#1677ff;border:3px solid #fff;box-shadow:0 0 0 2px rgba(22,119,255,.35)";
  return dot;
}

/**
 * Flèche de navigation : pointe vers le haut, bleue, contour blanc et halo lumineux.
 * Le sens est donné en tournant le premier enfant (voir `rotateNavigationArrow`).
 */
export function createNavigationArrow(): HTMLDivElement {
  const holder = document.createElement("div");
  holder.setAttribute("role", "img");
  holder.setAttribute("aria-label", "Ma position");
  holder.style.cssText = "width:52px;height:52px;pointer-events:none";
  holder.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="52" height="52" aria-hidden="true" style="display:block;transition:transform .15s linear;filter:drop-shadow(0 0 7px rgba(37,99,255,.75)) drop-shadow(0 2px 3px rgba(0,0,0,.3))">' +
    '<path d="M24 4 41 42 24 33 7 42z" fill="#2563ff" stroke="#fff" stroke-width="3.2" stroke-linejoin="round"/></svg>';
  return holder;
}

/** Tourne la flèche de `angleDeg` degrés (0 = vers le haut de l'écran). */
export function rotateNavigationArrow(arrow: HTMLElement, angleDeg: number): void {
  const svg = arrow.firstElementChild as SVGElement | null;
  if (svg) svg.style.transform = `rotate(${Math.round(angleDeg)}deg)`;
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
      map.fire("upk-outline-ready" as never);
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
function attachCatalogLayer(map: MapLibreMap, maplibre: typeof import("maplibre-gl"), withLabels: boolean, dark: boolean) {
  let features: CatalogFeature[] = [];
  let loaded = false;
  let timer: number | undefined;
  let retryTimer: number | undefined;
  let requestId = 0;

  const apply = () => {
    if (!map.getStyle()) return;
    if (!map.getSource(CATALOG_SOURCE)) {
      map.addSource(CATALOG_SOURCE, { type: "geojson", data: { type: "FeatureCollection", features } });
      // Zone de toucher indépendante du pictogramme : un nom peut rester visible
      // alors que MapLibre masque son icône à cause du chevauchement avec un autre POI.
      // Cette cible transparente permet quand même d'ouvrir la fiche du lieu.
      map.addLayer({
        id: "upk-catalog-hit-area",
        type: "circle",
        source: CATALOG_SOURCE,
        minzoom: CATALOG_MIN_ZOOM,
        paint: {
          "circle-radius": 24,
          "circle-color": "#1769e0",
          "circle-opacity": 0.001,
        },
      });
      map.addLayer({
        id: "upk-catalog-icons",
        type: "symbol",
        source: CATALOG_SOURCE,
        minzoom: CATALOG_MIN_ZOOM,
        layout: {
          "icon-image": ["get", "icon"],
          "icon-size": 0.8,
          "icon-anchor": "bottom",
          "icon-padding": 2,
          ...(withLabels
            ? {
                // Un point ne s'affiche jamais sans son nom : le nom apparaît dès que le point est visible.
                // Si le nom n'a pas la place (point voisin), le symbole entier est masqué, pas seulement le nom.
                "text-field": ["get", "nom"],
                "text-font": [UPK_MAP_FONT],
                "text-size": 11,
                "text-anchor": "left",
                "text-offset": [1.3, -1.5],
                "text-padding": 2,
              }
            : {}),
        },
        paint: upkCatalogLabelPaint(dark),
      });
    }
    (map.getSource(CATALOG_SOURCE) as import("maplibre-gl").GeoJSONSource).setData({ type: "FeatureCollection", features });
    if (map.getLayer("poi-icons")) map.setLayoutProperty("poi-icons", "visibility", loaded ? "none" : "visible");
  };

  const refresh = () => {
    if (map.getZoom() < CATALOG_MIN_ZOOM) return;
    const bounds = map.getBounds();
    // Zone arrondie vers l'extérieur (0,002°, environ 200 m) : assez fine pour ne pas gaspiller la limite
    // sur des lieux hors écran, assez large pour que le cache serveur serve les petits déplacements.
    const snap = (value: number, up: boolean) => (up ? Math.ceil(value * 500) / 500 : Math.floor(value * 500) / 500);
    const center = map.getCenter();
    const box = {
      south: snap(bounds.getSouth(), false),
      west: snap(bounds.getWest(), false),
      north: snap(bounds.getNorth(), true),
      east: snap(bounds.getEast(), true),
      limit: mapPlacesLimitForZoom(map.getZoom()),
      centerLat: Math.round(center.lat * 10_000) / 10_000,
      centerLng: Math.round(center.lng * 10_000) / 10_000,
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
      .catch(() => {
        if (current !== requestId) return;
        // Réseau coupé ou lent : on ne laisse pas la zone vide. Les lieux des tuiles reviennent
        // (voir apply) et on réessaie une fois un peu plus tard.
        loaded = false;
        apply();
        window.clearTimeout(retryTimer);
        retryTimer = window.setTimeout(refresh, 4000);
      });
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
  map.on("remove", () => {
    window.clearTimeout(timer);
    window.clearTimeout(retryTimer);
  });

  const openCatalogPlace = (event: import("maplibre-gl").MapLayerMouseEvent) => {
    const feature = event.features?.[0];
    if (!feature) return;
    const { id, nom } = feature.properties as { id: string; nom: string };
    const locale = window.location.pathname.split("/")[1] || "fr";
    // Bulle au style des cartes de résultats : nom et boutons tout de suite, puis catégorie, quartier et
    // vérification dès que la fiche est chargée (si le réseau échoue, la bulle reste utilisable).
    const popup = new maplibre.Popup({ offset: 14, maxWidth: "290px", className: "upk-map-popup", focusAfterOpen: false })
      .setLngLat((feature.geometry as unknown as { coordinates: [number, number] }).coordinates)
      .setHTML(popupHtml({ id, nom }, locale))
      .addTo(map);
    const placeLocale = locale === "en" || locale === "ar" ? locale : "fr";
    void getTrpcClient()
      .places.byId.query({ id, locale: placeLocale })
      .then((place) => {
        if (place && popup.isOpen()) popup.setHTML(popupHtml({ ...place, distanceM: null }, locale));
      })
      .catch(() => undefined);
  };
  // Le clic fonctionne sur l'icône comme sur sa grande zone tactile transparente.
  map.on("click", "upk-catalog-icons", openCatalogPlace);
  map.on("click", "upk-catalog-hit-area", openCatalogPlace);
  for (const layer of ["upk-catalog-icons", "upk-catalog-hit-area"]) {
    map.on("mouseenter", layer, () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", layer, () => {
      map.getCanvas().style.cursor = "";
    });
  }
}

const SATELLITE_SOURCE = "upk-satellite";
const SATELLITE_LAYER = "upk-satellite";
const IMAGERY_STORAGE_KEY = "upk-map-imagery";

const IMAGERY_LABELS: Record<string, Record<MapImageryMode, string>> = {
  fr: { plan: "Plan", satellite: "Satellite", hybrid: "Hybride" },
  en: { plan: "Map", satellite: "Satellite", hybrid: "Hybrid" },
  ar: { plan: "خريطة", satellite: "قمر صناعي", hybrid: "هجين" },
};

const STREET_NOTES: Record<string, string> = {
  fr: "De près : plan détaillé (l'image satellite gratuite est trop floue)",
  en: "Zoomed in: detailed map (the free satellite image is too blurry)",
  ar: "عند التقريب: الخريطة التفصيلية (صورة القمر الصناعي المجانية غير واضحة)",
};

function storedImagery(): MapImageryMode {
  try {
    const value = window.localStorage.getItem(IMAGERY_STORAGE_KEY);
    if (isMapImageryMode(value)) return value;
  } catch {
    /* stockage indisponible : on reste sur le plan */
  }
  return "plan";
}

/**
 * Sélecteur Plan / Satellite / Hybride. L'image Sentinel-2 (zooms 6 à 12, 38 m/pixel au maximum)
 * vient de R2 ; au-delà du zoom 12 elle est agrandie (la résolution d'origine est de 10 m).
 * Le fond choisi est mémorisé sur l'appareil.
 */
function attachImagerySwitch(map: MapLibreMap, origin: string) {
  const locale = window.location.pathname.split("/")[1] ?? "fr";
  const labels = IMAGERY_LABELS[locale] ?? IMAGERY_LABELS.fr!;
  let mode = storedImagery();
  let streetLevel = false;

  const apply = () => {
    if (!map.getStyle()) return;
    if (!map.getSource(SATELLITE_SOURCE)) {
      map.addSource(SATELLITE_SOURCE, {
        type: "raster",
        tiles: [`${origin}/tuiles/satellite/${UPK_SATELLITE_REVISION}/{z}/{x}/{y}.webp`],
        tileSize: 256,
        minzoom: UPK_SATELLITE_MIN_ZOOM,
        maxzoom: UPK_SATELLITE_MAX_ZOOM,
        attribution: UPK_SATELLITE_ATTRIBUTION,
      });
    }
    if (!map.getLayer(SATELLITE_LAYER)) {
      map.addLayer(
        { id: SATELLITE_LAYER, type: "raster", source: SATELLITE_SOURCE, paint: { "raster-fade-duration": 150 } },
        map.getLayer("boundary") ? "boundary" : undefined,
      );
    }
    // L'image Sentinel-2 (10 m par pixel) devient floue au-delà du zoom 13 : en rue, on revient au plan détaillé.
    const plan = imageryLayerPlan(streetLevel ? "plan" : mode);
    map.setLayoutProperty(SATELLITE_LAYER, "visibility", plan.satellite ? "visible" : "none");
    const hidden = new Set(plan.hidden);
    for (const layer of map.getStyle().layers ?? []) {
      if (layer.id === SATELLITE_LAYER) continue;
      if (hidden.has(layer.id)) map.setLayoutProperty(layer.id, "visibility", "none");
      else if (IMAGERY_MANAGED_LAYERS.has(layer.id)) map.setLayoutProperty(layer.id, "visibility", "visible");
    }
  };

  const wrapper = document.createElement("div");
  wrapper.style.cssText = "display:flex;flex-direction:column;align-items:flex-end;gap:4px";
  const note = document.createElement("div");
  note.style.cssText = "display:none;max-width:210px;padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.92);font:500 11px sans-serif;color:#374151;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.2)";
  note.textContent = STREET_NOTES[locale] ?? STREET_NOTES.fr!;
  const container = document.createElement("div");
  container.className = "maplibregl-ctrl maplibregl-ctrl-group";
  container.style.cssText = "display:flex;overflow:hidden;margin:0";
  wrapper.appendChild(container);
  wrapper.appendChild(note);
  const refreshNote = () => {
    note.style.display = streetLevel && mode !== "plan" ? "block" : "none";
  };
  container.setAttribute("role", "group");
  container.setAttribute("aria-label", labels.plan + " / " + labels.satellite);
  const buttons = new Map<MapImageryMode, HTMLButtonElement>();
  const refreshButtons = () => {
    refreshNote();
    buttons.forEach((button, key) => {
      const active = key === mode;
      button.setAttribute("aria-pressed", String(active));
      button.style.cssText = `width:auto;padding:0 10px;font:600 12px sans-serif;color:${active ? "#fff" : "#1f2937"};background:${active ? "#1677ff" : "#fff"}`;
    });
  };
  for (const key of ["plan", "satellite", "hybrid"] as const) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = labels[key];
    button.dataset.testid = `map-imagery-${key}`;
    button.addEventListener("click", () => {
      mode = key;
      try {
        window.localStorage.setItem(IMAGERY_STORAGE_KEY, key);
      } catch {
        /* sans mémoire */
      }
      apply();
      refreshButtons();
    });
    buttons.set(key, button);
    container.appendChild(button);
  }
  refreshButtons();
  map.addControl({ onAdd: () => wrapper, onRemove: () => wrapper.remove() }, "top-right");
  map.on("load", apply);
  map.on("style.load", apply);
  map.on("zoom", () => {
    // Hystérésis : bascule en plan à partir de 13,5 et revient au satellite sous 13.
    const zoom = map.getZoom();
    const next = streetLevel ? zoom >= 13 : zoom >= UPK_SATELLITE_STREET_ZOOM;
    if (next === streetLevel) return;
    streetLevel = next;
    apply();
    refreshNote();
  });
  // Les couches du contour du Niger arrivent plus tard : on réapplique le fond choisi.
  map.on("upk-outline-ready" as never, apply);
}
