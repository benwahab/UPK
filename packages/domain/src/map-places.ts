import { z } from "zod";

/** Zone visible de la carte (degrés). Limitée pour éviter de lire tout le catalogue. */
export const mapPlacesInputSchema = z
  .object({
    south: z.number().min(-90).max(90),
    west: z.number().min(-180).max(180),
    north: z.number().min(-90).max(90),
    east: z.number().min(-180).max(180),
    limit: z.number().int().min(1).max(400).default(300),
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
