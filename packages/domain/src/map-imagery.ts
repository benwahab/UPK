/** Fond de carte : plan (vectoriel UPK), satellite (Sentinel-2) ou hybride (satellite + routes et noms). */
export type MapImageryMode = "plan" | "satellite" | "hybrid";

export const MAP_IMAGERY_MODES: readonly MapImageryMode[] = ["plan", "satellite", "hybrid"];

/**
 * Sélecteur Plan / Satellite / Hybride affiché dans l'application. Désactivé le 19/12/2026 : l'image gratuite (Sentinel-2,
 * 10 m/pixel) est trop floue de près ; on le réactive quand une source nette est choisie.
 */
export const UPK_IMAGERY_SWITCH_ENABLED = false;

/** Révision publiée dans R2 (upk-tiles/satellite/<révision>/z/x/y.webp), zooms 6 à 12. */
export const UPK_SATELLITE_REVISION = "s2-2026-12";
export const UPK_SATELLITE_MIN_ZOOM = 6;
export const UPK_SATELLITE_MAX_ZOOM = 12;
/** Au-delà, l'image satellite (10 m/pixel) est trop floue : la carte revient au plan détaillé. */
export const UPK_SATELLITE_STREET_ZOOM = 13.5;
export const UPK_SATELLITE_ATTRIBUTION = "Contains modified Copernicus Sentinel data 2026";

const FILLS = ["landcover", "park", "landuse", "water", "waterway", "building", "niger-fill"];
const ROADS_AND_NAMES = [
  "boundary", "rail", "road-path", "road-minor-casing", "road-minor", "road-major-casing", "road-major", "road-trunk-casing", "road-trunk",
  "road-names", "water-name", "place-minor", "place", "niger-line",
];

/** Toutes les couches que le sélecteur de fond peut masquer ou réafficher. */
export const IMAGERY_MANAGED_LAYERS: ReadonlySet<string> = new Set([...FILLS, ...ROADS_AND_NAMES]);

export function isMapImageryMode(value: unknown): value is MapImageryMode {
  return value === "plan" || value === "satellite" || value === "hybrid";
}

/** Quelles couches afficher : l'image satellite et la liste des couches vectorielles à masquer. */
export function imageryLayerPlan(mode: MapImageryMode): { satellite: boolean; hidden: string[] } {
  if (mode === "plan") return { satellite: false, hidden: [] };
  if (mode === "hybrid") return { satellite: true, hidden: FILLS };
  return { satellite: true, hidden: [...FILLS, ...ROADS_AND_NAMES] };
}
