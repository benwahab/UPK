/**
 * Style de carte UPK (UPK Maps, phase 2) pour les tuiles vectorielles du Niger
 * (schéma OpenMapTiles). Fonction pure : le navigateur lui donne l'adresse des
 * tuiles et des polices, servies par UPK lui-même.
 */
export type UpkMapStyleOptions = {
  /** Adresse complète du fichier de tuiles, par ex. `https://universpk.com/tuiles/niger.pmtiles`. */
  tilesUrl: string;
  /** Modèle d'adresse des polices, par ex. `https://universpk.com/tuiles/polices/{fontstack}/{range}.pbf`. */
  glyphsUrl: string;
  dark: boolean;
};

export const UPK_MAP_FONT = "Noto Sans Medium";

/** Pictogramme et couleur de chaque famille de lieux (`id` = nom d'image du style). */
export const UPK_POI_ICONS: Record<string, { color: string; glyph: string }> = {
  food: { color: "#f29900", glyph: "🍴" },
  shop: { color: "#4285f4", glyph: "🛒" },
  bed: { color: "#d56ad0", glyph: "🛏" },
  worship: { color: "#7b8aa3", glyph: "🕌" },
  school: { color: "#1e88e5", glyph: "🎓" },
  health: { color: "#e5484d", glyph: "✚" },
  bank: { color: "#2e9e5b", glyph: "$" },
  fuel: { color: "#3d8bfd", glyph: "⛽" },
  default: { color: "#9a8b80", glyph: "" },
};

type Palette = Record<
  "bg" | "land" | "park" | "landuse" | "water" | "building" | "buildingLine" | "minorCase" | "minor" | "majorCase" | "major" | "road" | "poi" | "place" | "halo" | "sand" | "wood" | "farm" | "rock" | "trunk" | "trunkCase" | "rail" | "waterText" | "placeMinor",
  string
>;

// Palette « Sahel chaud » (validée par le propriétaire, 2026-12-25) : sable crème, routes blanches,
// grandes routes aux oranges UPK, eau bleu doux, parcs vert sauge ; sombre : nuit violette, routes orange.
const LIGHT: Palette = {
  bg: "#f6efe4", land: "#f1e8da", park: "#cfe3c2", landuse: "#efe5d5", water: "#a9d3ea",
  building: "#eadfcf", buildingLine: "#ddcfbb", minorCase: "#e6d9c6", minor: "#ffffff",
  majorCase: "#f08a5a", major: "#ffc9a6", road: "#6b5548", poi: "#3b2a24", place: "#3b2a24", halo: "#fffaf4",
  sand: "#efe3c8", wood: "#c6dfb8", farm: "#e7e9c9", rock: "#e0d6c6", trunk: "#ff9a70", trunkCase: "#e0501f", rail: "#a8998a",
  waterText: "#2f6a8f", placeMinor: "#6b5548",
};
const DARK: Palette = {
  bg: "#17111f", land: "#1c1526", park: "#16322b", landuse: "#1e1728", water: "#0d2238",
  building: "#221a2d", buildingLine: "#2a2037", minorCase: "#120d19", minor: "#3a3047",
  majorCase: "#6e2510", major: "#c9552a", road: "#c9b9d6", poi: "#e6dcec", place: "#f1e9f5", halo: "#17111f",
  sand: "#2a2230", wood: "#1b3a30", farm: "#1f2a2e", rock: "#2a2230", trunk: "#ff7a45", trunkCase: "#8a3012", rail: "#7d6f8c",
  waterText: "#7fb8e6", placeMinor: "#c9b9d6",
};

/**
 * Couleurs des noms de lieux du catalogue UPK, par thème. En mode sombre, un texte foncé avec un
 * contour blanc donne des lettres blanches « autocollant » : on prend un texte clair et un contour
 * de la couleur du fond.
 */
export function upkCatalogLabelPaint(dark: boolean) {
  return dark
    ? { "text-color": "#f1e9f5", "text-halo-color": "#17111f", "text-halo-width": 1.4, "text-halo-blur": 0.4 }
    : { "text-color": "#3b2a24", "text-halo-color": "#fffaf4", "text-halo-width": 1.4, "text-halo-blur": 0.4 };
}

const MINOR = ["in", "class", "minor"];
const PATHS = ["in", "class", "service", "track", "path"];
const MAJOR = ["in", "class", "primary", "secondary", "tertiary"];
const TRUNK = ["in", "class", "trunk", "motorway"];

const POI_ICON = [
  "match", ["get", "class"],
  ["restaurant", "fast_food", "cafe", "bar", "food_court", "ice_cream"], "food",
  ["shop", "grocery", "clothing_store", "convenience", "supermarket", "marketplace", "mall", "department_store"], "shop",
  ["lodging", "hotel", "hostel", "guest_house"], "bed",
  ["place_of_worship", "museum", "attraction", "monument", "castle"], "worship",
  ["school", "college", "library", "kindergarten", "university"], "school",
  ["hospital", "pharmacy", "doctors", "dentist", "clinic", "veterinary"], "health",
  ["bank", "atm", "post"], "bank",
  ["fuel", "car_repair", "parking", "car"], "fuel",
  "default",
];

export function buildUpkMapStyle({ tilesUrl, glyphsUrl, dark }: UpkMapStyleOptions) {
  const c = dark ? DARK : LIGHT;
  const font = [UPK_MAP_FONT];
  const width = (a: number, b: number, c2: number, d: number) =>
    ["interpolate", ["linear"], ["zoom"], a, b, c2, d];
  return {
    version: 8 as const,
    glyphs: glyphsUrl,
    sources: {
      upk: {
        type: "vector" as const,
        url: `pmtiles://${tilesUrl}`,
        attribution: "© OpenStreetMap contributors © OpenMapTiles",
      },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": c.bg } },
      { id: "landcover", type: "fill", source: "upk", "source-layer": "landcover", paint: { "fill-color": ["match", ["get", "class"], "sand", c.sand, "wood", c.wood, "grass", c.park, "farmland", c.farm, "rock", c.rock, c.land], "fill-opacity": 0.85 } },
      { id: "park", type: "fill", source: "upk", "source-layer": "park", paint: { "fill-color": c.park } },
      { id: "landuse", type: "fill", source: "upk", "source-layer": "landuse", paint: { "fill-color": c.landuse } },
      { id: "water", type: "fill", source: "upk", "source-layer": "water", paint: { "fill-color": c.water } },
      { id: "waterway", type: "line", source: "upk", "source-layer": "waterway", paint: { "line-color": c.water, "line-width": width(8, 0.6, 16, 3) } },
      { id: "building", type: "fill", source: "upk", "source-layer": "building", minzoom: 14, paint: { "fill-color": c.building, "fill-outline-color": c.buildingLine, "fill-opacity": width(14, 0.6, 16, 1) } },
      // Frontières (pays et régions) : donne un repère quand on dézoome. Sans effet si les tuiles n'ont pas cette couche.
      { id: "boundary", type: "line", source: "upk", "source-layer": "boundary", filter: ["<=", ["get", "admin_level"], 4], paint: { "line-color": c.road, "line-width": 1, "line-dasharray": [3, 2], "line-opacity": 0.6 } },
      { id: "rail", type: "line", source: "upk", "source-layer": "transportation", minzoom: 10, filter: ["==", ["get", "class"], "rail"], paint: { "line-color": c.rail, "line-width": width(10, 0.6, 16, 2), "line-dasharray": [4, 3] } },
      { id: "road-path", type: "line", source: "upk", "source-layer": "transportation", minzoom: 15, filter: PATHS, paint: { "line-color": c.minorCase, "line-width": width(15, 0.8, 18, 3), "line-dasharray": [2, 1.5] } },
      { id: "road-minor-casing", type: "line", source: "upk", "source-layer": "transportation", minzoom: 12, filter: MINOR, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": c.minorCase, "line-width": width(12, 1.5, 17, 11) } },
      { id: "road-minor", type: "line", source: "upk", "source-layer": "transportation", minzoom: 12, filter: MINOR, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": c.minor, "line-width": width(12, 0.8, 17, 8) } },
      { id: "road-major-casing", type: "line", source: "upk", "source-layer": "transportation", minzoom: 7, filter: MAJOR, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": c.majorCase, "line-width": width(8, 1.5, 17, 20) } },
      { id: "road-major", type: "line", source: "upk", "source-layer": "transportation", minzoom: 7, filter: MAJOR, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": c.major, "line-width": width(8, 0.8, 17, 15) } },
      { id: "road-trunk-casing", type: "line", source: "upk", "source-layer": "transportation", filter: TRUNK, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": c.trunkCase, "line-width": width(5, 1.5, 17, 24) } },
      { id: "road-trunk", type: "line", source: "upk", "source-layer": "transportation", filter: TRUNK, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": c.trunk, "line-width": width(5, 0.9, 17, 19) } },
      { id: "road-names", type: "symbol", source: "upk", "source-layer": "transportation_name", minzoom: 14, layout: { "symbol-placement": "line", "text-field": "{name}", "text-font": font, "text-size": 12 }, paint: { "text-color": c.road, "text-halo-color": c.halo, "text-halo-width": 1.5 } },
      { id: "poi-icons", type: "symbol", source: "upk", "source-layer": "poi", minzoom: 14, filter: ["has", "name"], layout: { "icon-image": POI_ICON, "icon-size": 0.5, "icon-padding": 3, "text-field": ["get", "name"], "text-font": font, "text-size": 11, "text-anchor": "left", "text-offset": [1.1, 0], "text-padding": 2, "symbol-sort-key": ["coalesce", ["get", "rank"], 99] }, paint: { "text-color": c.poi, "text-halo-color": c.halo, "text-halo-width": 1.5 } },
      { id: "water-name", type: "symbol", source: "upk", "source-layer": "water_name", layout: { "text-field": "{name}", "text-font": font, "text-size": 12, "text-max-width": 6 }, paint: { "text-color": c.waterText, "text-halo-color": c.halo, "text-halo-width": 1.5 } },
      { id: "place-minor", type: "symbol", source: "upk", "source-layer": "place", minzoom: 12, filter: ["in", ["get", "class"], ["literal", ["suburb", "neighbourhood", "quarter", "hamlet", "isolated_dwelling"]]], layout: { "text-field": "{name}", "text-font": font, "text-size": width(12, 10, 17, 14), "text-max-width": 7 }, paint: { "text-color": c.placeMinor, "text-halo-color": c.halo, "text-halo-width": 1.6 } },
      { id: "place", type: "symbol", source: "upk", "source-layer": "place", filter: ["!", ["in", ["get", "class"], ["literal", ["state", "suburb", "neighbourhood", "quarter", "hamlet", "isolated_dwelling"]]]], layout: { "text-field": "{name}", "text-font": font, "text-size": ["interpolate", ["linear"], ["zoom"], 5, ["match", ["get", "class"], "country", 14, "city", 13, 11], 9, ["match", ["get", "class"], "country", 16, "city", 16, "town", 13, 11], 14, ["match", ["get", "class"], "country", 18, "city", 20, "town", 17, 14]], "text-max-width": 8, "symbol-sort-key": ["coalesce", ["get", "rank"], 99] }, paint: { "text-color": c.place, "text-halo-color": c.halo, "text-halo-width": 2 } },
    ],
  };
}
