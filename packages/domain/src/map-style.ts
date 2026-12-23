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
  default: { color: "#8e99a8", glyph: "" },
};

type Palette = Record<
  "bg" | "land" | "park" | "landuse" | "water" | "building" | "buildingLine" | "minorCase" | "minor" | "majorCase" | "major" | "road" | "poi" | "place" | "halo" | "sand" | "wood" | "farm" | "rock" | "trunk" | "trunkCase" | "rail" | "waterText" | "placeMinor",
  string
>;

const LIGHT: Palette = {
  bg: "#e8eaed", land: "#e4e8e3", park: "#bfe3c0", landuse: "#eceef0", water: "#9ecbff",
  building: "#dfe2e6", buildingLine: "#d4d8dd", minorCase: "#dadde1", minor: "#ffffff",
  majorCase: "#f0c36d", major: "#fde9a5", road: "#5f6368", poi: "#3c4043", place: "#202124", halo: "#ffffff",
  sand: "#efe6cf", wood: "#cfe6c4", farm: "#e3ebcf", rock: "#dcdad4", trunk: "#f9b872", trunkCase: "#e08a3c", rail: "#9aa0a6",
  waterText: "#3a6ea5", placeMinor: "#4a4f55",
};
const DARK: Palette = {
  bg: "#212c3d", land: "#243044", park: "#1f3b36", landuse: "#273349", water: "#0f2236",
  building: "#2b3850", buildingLine: "#2b3850", minorCase: "#1a2332", minor: "#34435c",
  majorCase: "#1a2332", major: "#46587a", road: "#9fb3d1", poi: "#b9c6dc", place: "#e8eef9", halo: "#212c3d",
  sand: "#2e3748", wood: "#22403a", farm: "#27384a", rock: "#2d3748", trunk: "#7a5a3a", trunkCase: "#1a2332", rail: "#6b7a92",
  waterText: "#7fb0e6", placeMinor: "#b9c6dc",
};

/**
 * Couleurs des noms de lieux du catalogue UPK, par thème. En mode sombre, un texte foncé avec un
 * contour blanc donne des lettres blanches « autocollant » : on prend un texte clair et un contour
 * de la couleur du fond.
 */
export function upkCatalogLabelPaint(dark: boolean) {
  return dark
    ? { "text-color": "#dbe4f3", "text-halo-color": "#1b2434", "text-halo-width": 1.4, "text-halo-blur": 0.4 }
    : { "text-color": "#3c4043", "text-halo-color": "#ffffff", "text-halo-width": 1.4, "text-halo-blur": 0.4 };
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
