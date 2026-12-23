import { z } from "zod";

/** Zone visible de la carte (degrés). Limitée pour éviter de lire tout le catalogue. */
export const mapPlacesInputSchema = z
  .object({
    south: z.number().min(-90).max(90),
    west: z.number().min(-180).max(180),
    north: z.number().min(-90).max(90),
    east: z.number().min(-180).max(180),
    /** Plafond relevé : au centre de Niamey, un écran très zoomé contient plus de 700 lieux. */
    limit: z.number().int().min(1).max(1000).default(300),
    /** Centre de l'écran : à nombre limité, les lieux les plus proches du centre passent en premier. */
    centerLat: z.number().min(-90).max(90).optional(),
    centerLng: z.number().min(-180).max(180).optional(),
  })
  .refine((box) => box.north > box.south && box.east > box.west, "bbox invalide")
  .refine((box) => box.north - box.south <= 0.6 && box.east - box.west <= 0.6, "zone trop grande");

export type MapPlacesInput = z.infer<typeof mapPlacesInputSchema>;

export type MapPlace = {
  id: string;
  nom: string;
  lat: number;
  lng: number;
  /** Famille de pictogramme (clé de UPK_POI_ICONS). */
  icon: string;
};

const ICON_BY_CATEGORY: Record<string, string> = {
  pharmacie: "health",
  sante: "health",
  restaurant: "food",
  hotel: "bed",
  banque: "bank",
  distributeur: "bank",
  "station-service": "fuel",
  garage: "fuel",
  ecole: "school",
  marche: "shop",
  commerce: "shop",
  "lieu-culte": "worship",
};

export function mapIconForCategory(slug: string): string {
  return ICON_BY_CATEGORY[slug] ?? "default";
}

/**
 * Catégories affichées en priorité quand la zone contient plus de lieux que la limite.
 * Les points d'eau, sites patrimoniaux et toilettes (très nombreux, souvent sans nom) viennent après.
 */
export const MAP_PRIORITY_CATEGORIES = [
  "pharmacie",
  "sante",
  "hopital",
  "clinique",
  "banque",
  "distributeur",
  "transfert-argent",
  "ecole",
  "universite",
  "marche",
  "hotel",
  "restaurant",
  "station-service",
  "administration",
  "service-public",
  "commerce",
  "lieu-culte",
] as const;

/** Nombre de lieux demandés selon le zoom : plus on zoome, plus la zone est petite, plus on peut tout montrer. */
export function mapPlacesLimitForZoom(zoom: number): number {
  if (zoom >= 16) return 1000;
  if (zoom >= 15) return 800;
  if (zoom >= 14) return 500;
  return 300;
}
