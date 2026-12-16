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
  "bg" | "land" | "park" | "landuse" | "water" | "building" | "buildingLine" | "minorCase" | "minor" | "majorCase" | "major" | "road" | "poi" | "place" | "halo",
  string
>;

const LIGHT: Palette = {
  bg: "#e8eaed", land: "#e4e8e3", park: "#bfe3c0", landuse: "#eceef0", water: "#9ecbff",
  building: "#dfe2e6", buildingLine: "#d4d8dd", minorCase: "#dadde1", minor: "#ffffff",
  majorCase: "#f0c36d", major: "#fde9a5", road: "#5f6368", poi: "#3c4043", place: "#202124", halo: "#ffffff",
};
const DARK: Palette = {
  bg: "#212c3d", land: "#243044", park: "#1f3b36", landuse: "#273349", water: "#0f2236",
  building: "#2b3850", buildingLine: "#2b3850", minorCase: "#1a2332", minor: "#34435c",
  majorCase: "#1a2332", major: "#46587a", road: "#9fb3d1", poi: "#b9c6dc", place: "#e8eef9", halo: "#212c3d",
};

const MINOR = ["in", "class", "minor", "service", "track", "path"];
const MAJOR = ["in", "class", "primary", "secondary", "tertiary", "trunk", "motorway"];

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
      { id: "landcover", type: "fill", source: "upk", "source-layer": "landcover", paint: { "fill-color": c.land, "fill-opacity": 0.8 } },
      { id: "park", type: "fill", source: "upk", "source-layer": "park", paint: { "fill-color": c.park } },
      { id: "landuse", type: "fill", source: "upk", "source-layer": "landuse", paint: { "fill-color": c.landuse } },
      { id: "water", type: "fill", source: "upk", "source-layer": "water", paint: { "fill-color": c.water } },
      { id: "waterway", type: "line", source: "upk", "source-layer": "waterway", paint: { "line-color": c.water, "line-width": 2 } },
      { id: "building", type: "fill", source: "upk", "source-layer": "building", minzoom: 14, paint: { "fill-color": c.building, "fill-outline-color": c.buildingLine } },
      // Frontières (pays et régions) : donne un repère quand on dézoome. Sans effet si les tuiles n'ont pas cette couche.
      { id: "boundary", type: "line", source: "upk", "source-layer": "boundary", filter: ["<=", ["get", "admin_level"], 4], paint: { "line-color": c.road, "line-width": 1, "line-dasharray": [3, 2], "line-opacity": 0.6 } },
      { id: "road-minor-casing", type: "line", source: "upk", "source-layer": "transportation", filter: MINOR, paint: { "line-color": c.minorCase, "line-width": width(12, 1.5, 17, 9) } },
      { id: "road-minor", type: "line", source: "upk", "source-layer": "transportation", filter: MINOR, paint: { "line-color": c.minor, "line-width": width(12, 0.8, 17, 7) } },
      { id: "road-major-casing", type: "line", source: "upk", "source-layer": "transportation", filter: MAJOR, paint: { "line-color": c.majorCase, "line-width": width(8, 1.5, 17, 18) } },
      { id: "road-major", type: "line", source: "upk", "source-layer": "transportation", filter: MAJOR, paint: { "line-color": c.major, "line-width": width(8, 0.8, 17, 14) } },
      { id: "road-names", type: "symbol", source: "upk", "source-layer": "transportation_name", minzoom: 14, layout: { "symbol-placement": "line", "text-field": "{name}", "text-font": font, "text-size": 12 }, paint: { "text-color": c.road, "text-halo-color": c.halo, "text-halo-width": 1.5 } },
      { id: "poi-icons", type: "symbol", source: "upk", "source-layer": "poi", minzoom: 14, layout: { "icon-image": POI_ICON, "icon-size": 0.5, "icon-padding": 3, "text-field": ["step", ["zoom"], "", 15.5, ["get", "name"]], "text-font": font, "text-size": 11, "text-anchor": "left", "text-offset": [1.1, 0], "text-optional": true, "symbol-sort-key": ["coalesce", ["get", "rank"], 99] }, paint: { "text-color": c.poi, "text-halo-color": c.halo, "text-halo-width": 1.5 } },
      { id: "place", type: "symbol", source: "upk", "source-layer": "place", filter: ["!=", ["get", "class"], "state"], layout: { "text-field": "{name}", "text-font": font, "text-size": width(8, 12, 14, 18) }, paint: { "text-color": c.place, "text-halo-color": c.halo, "text-halo-width": 2 } },
    ],
  };
}
