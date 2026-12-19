import { z } from "zod";

export const localeSchema = z.enum(["fr", "en", "ar"]);
export type Locale = z.infer<typeof localeSchema>;

export const verificationStatusSchema = z.enum(["a_verifier", "source_fiable", "verifie"]);
export type VerificationStatus = z.infer<typeof verificationStatusSchema>;

export const searchInputSchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    categorySlug: z.string().max(60).optional(),
    countryCode: z
      .string()
      .trim()
      .length(2)
      .regex(/^[A-Za-z]{2}$/)
      .transform((value) => value.toUpperCase())
      .optional(),
    allCountries: z.boolean().optional(),
    regionSlug: z.string().max(60).optional(),
    villeSlug: z.string().max(60).optional(),
    radiusKm: z.number().min(1).max(100).optional(),
    limit: z.number().int().min(1).max(50).default(20),
    cursor: z.string().max(1024).optional(),
    locale: z.enum(["fr", "en", "ar"]).optional(),
  })
  .refine((value) => (value.lat === undefined) === (value.lng === undefined), {
    message: "lat et lng doivent être fournis ensemble",
  })
  .refine((value) => value.lat !== undefined && value.lng !== undefined, {
    message: "La position GPS est obligatoire pour rechercher un lieu",
  })
  .refine((value) => Boolean(value.countryCode) || value.allCountries, {
    message: "Choisissez un pays ou activez explicitement tous les pays",
  });

export type SearchInput = z.infer<typeof searchInputSchema>;

export const suggestInputSchema = z
  .object({
    q: z.string().trim().min(1).max(80),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    countryCode: z
      .string()
      .trim()
      .length(2)
      .regex(/^[A-Za-z]{2}$/)
      .transform((value) => value.toUpperCase())
      .optional(),
    allCountries: z.boolean().optional(),
    limit: z.number().int().min(1).max(10).default(6),
    locale: z.enum(["fr", "en", "ar"]).optional(),
  })
  .refine((value) => (value.lat === undefined) === (value.lng === undefined), {
    message: "lat et lng doivent être fournis ensemble",
  })
  .refine((value) => value.lat !== undefined && value.lng !== undefined, {
    message: "La position GPS est obligatoire pour rechercher un lieu",
  })
  .refine((value) => Boolean(value.countryCode) || value.allCountries, {
    message: "Choisissez un pays ou activez explicitement tous les pays",
  });

export type SuggestInput = z.infer<typeof suggestInputSchema>;

export type PlaceSuggestion = {
  id: string;
  nom: string;
  categorieSlug: string;
  categorieNom: string;
  quartier: string | null;
  ville: string | null;
  region: string | null;
  latitude: number;
  longitude: number;
  distanceM: number | null;
  statutVerification: VerificationStatus;
  verifie: boolean;
  matchedAlias?: string | null;
  matchedAliasLangue?: string | null;
  matchedAliasType?: PlaceAliasType | null;
};

export type PlacePhoto = {
  key: string;
  url: string;
  alt: string | null;
};

export type PlaceSummary = {
  id: string;
  nom: string;
  categorieSlug: string;
  categorieNom: string;
  quartier: string | null;
  ville: string | null;
  region: string | null;
  adresse: string | null;
  description: string | null;
  horaires: string | null;
  siteWeb: string | null;
  pays: string | null;
  latitude: number;
  longitude: number;
  telephone: string | null;
  statutVerification: VerificationStatus;
  verifie: boolean;
  distanceM: number | null;
  photos: PlacePhoto[];
  aliases?: PlaceAlias[];
  matchedAlias?: string | null;
  matchedAliasLangue?: string | null;
  matchedAliasType?: PlaceAliasType | null;
};

export type PlaceAliasType = "alias" | "brand";

export type PlaceAlias = {
  alias: string;
  langue: string;
  source?: string | null;
  type: PlaceAliasType;
};

export type SearchIntent = "nom" | "categorie" | "quartier" | "ville" | "texte";

export type SearchResult = {
  items: PlaceSummary[];
  nextCursor: string | null;
  total: number;
  intent: SearchIntent;
  label: string | null;
  exactNameMatch: boolean;
};

export const placeIdSchema = z.object({ id: z.string().min(1), locale: z.enum(["fr", "en", "ar"]).optional() });


export const localitySearchInputSchema = z.object({
  q: z.string().trim().min(1).max(100),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  limit: z.number().int().min(1).max(30).default(20),
});
export type LocalitySearchInput = z.infer<typeof localitySearchInputSchema>;

export type LocalitySearchResult = {
  id: string;
  nom: string;
  type: string;
  region: string;
  departement: string;
  commune: string;
  latitude: number;
  longitude: number;
  distanceM: number;
};
