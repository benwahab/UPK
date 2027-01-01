import type { Database } from "@upk/db";
import {
  boundingBox,
  categorySlugForText,
  firstLetterVariants,
  fuzzyScore,
  haversineMetres,
  isFuzzyMatch,
  MAP_PRIORITY_CATEGORIES,
  mapIconForCategory,
  normalizeSearch,
  parseAssistantQuery,
  rankScore,
  searchVariants,
  type Locale,
  type LocalitySearchInput,
  type LocalitySearchResult,
  type MapPlace,
  type MapPlacesInput,
  type PlaceAlias,
  type PlaceAliasType,
  type PlacePhoto,
  type PlaceSuggestion,
  type PlaceSummary,
  type SearchInput,
  type SearchResult,
  type SuggestInput,
  type VerificationStatus,
} from "@upk/domain";
import { sql, type SQL } from "drizzle-orm";
import type { Category, CategoryRepository, PlaceRepository, SitemapGroup } from "./context";

const PUBLISHED = "valide";
const DEFAULT_NEARBY_RADIUS_KM = 25;
const UPK_COUNTRY_CODE = "NE";

function verificationStatus(value: string): VerificationStatus {
  if (value === "verifie" || value === "source_fiable") return value;
  return "a_verifier";
}

function verificationRank(value: string): number {
  if (value === "verifie") return 2;
  if (value === "source_fiable") return 1;
  return 0;
}

type PlaceRow = {
  id: string;
  nom: string;
  nom_normalise: string;
  categorie_slug: string;
  categorie_nom: string;
  quartier: string | null;
  quartier_normalise: string | null;
  ville: string | null;
  region: string | null;
  adresse: string | null;
  description: string | null;
  horaires: string | null;
  site_web: string | null;
  pays: string | null;
  latitude: number;
  longitude: number;
  telephone: string | null;
  statut_verification: string;
  alias_match?: string | null;
  alias_exact?: number | null;
  rank?: number | null;
  exact_key?: number | null;
  verified_key?: number | null;
  has_phone?: number | null;
  distance_key?: number | null;
  alias_langue?: string | null;
  alias_source?: string | null;
  alias_type?: string | null;
};

type SearchCursorMode = "fts" | "geo" | "relevance" | "alias";

type SearchCursor = {
  v: 1;
  m: SearchCursorMode;
  e: number;
  r?: number;
  vf?: number;
  hp?: number;
  d?: number;
  n: string;
  i: string;
  a?: string;
  am?: AliasMode;
};

const PLACE_COLUMNS = sql`
  p.id, p.nom, p.nom_normalise, c.slug AS categorie_slug, c.nom AS categorie_nom,
  p.quartier, p.quartier_normalise, v.nom AS ville, r.nom AS region, p.adresse,
  p.description, p.horaires, p.site_web, p.country_code AS pays,
  p.latitude, p.longitude, p.telephone, p.statut_verification
`;

const PLACE_JOINS = sql`
  JOIN categories c ON c.id = p.category_id
  LEFT JOIN regions r ON r.id = p.region_id
  LEFT JOIN villes_zones v ON v.id = p.ville_zone_id
`;

const CATEGORY_INTENTS: Record<string, string> = {
  pharmacie: "pharmacie",
  pharmacies: "pharmacie",
  sante: "sante",
  hopital: "sante",
  hopitaux: "sante",
  clinique: "sante",
  clinic: "sante",
  clinics: "sante",
  cliniques: "sante",
  dispensaire: "sante",
  dispensaires: "sante",
  medecin: "sante",
  medecins: "sante",
  docteur: "sante",
  docteurs: "sante",
  restaurant: "restaurant",
  restaurants: "restaurant",
  cafe: "restaurant",
  cafes: "restaurant",
  hotel: "hotel",
  hotels: "hotel",
  auberge: "hotel",
  auberges: "hotel",
  banque: "banque",
  banques: "banque",
  atm: "distributeur",
  dab: "distributeur",
  distributeur: "distributeur",
  distributeurs: "distributeur",
  "station-service": "station-service",
  "stations-service": "station-service",
  essence: "station-service",
  carburant: "station-service",
  garage: "garage",
  garages: "garage",
  ecole: "ecole",
  ecoles: "ecole",
  marche: "marche",
  marches: "marche",
  administration: "administration",
  administrations: "administration",
  commerce: "commerce",
  commerces: "commerce",
  boutique: "commerce",
  boutiques: "commerce",
  supermarche: "commerce",
  supermarches: "commerce",
  transport: "transport",
  transports: "transport",
  loisirs: "loisirs",
  "services-professionnels": "services-professionnels",
  mosquee: "lieu-culte",
  mosquees: "lieu-culte",
  eglise: "lieu-culte",
  eglises: "lieu-culte",
  culte: "lieu-culte",
};

type AliasMode = "exact" | "prefix" | "contains";
type AliasQueryOptions = {
  regionSlug?: string;
  villeSlug?: string;
  origin?: { lat: number; lng: number } | null;
  radiusKm?: number;
  after?: { alias: string; nom: string; id: string };
};

async function findAliasPlaces(
  db: Database,
  query: string,
  countryCode: string | undefined,
  limit: number,
  mode: AliasMode,
  categorySlug?: string | null,
  options: AliasQueryOptions = {},
): Promise<PlaceRow[]> {
  if (!query || (mode === "contains" && query.length > 40)) return [];
  const condition =
    mode === "exact"
      ? sql`a.alias_normalise = ${query}`
      : mode === "prefix"
        ? sql`a.alias_normalise >= ${query} AND a.alias_normalise < ${`${query}\uffff`}`
        : sql`a.alias_normalise LIKE ${`%${query}%`}`;
  const box =
    options.origin && options.radiusKm
      ? boundingBox(options.origin, options.radiusKm * 1000)
      : null;
  return db.all<PlaceRow>(sql`
    SELECT ${PLACE_COLUMNS},
      MIN(a.alias) AS alias_match,
      MIN(a.langue) AS alias_langue,
      MIN(a.source) AS alias_source,
      MIN(a.type) AS alias_type,
      MIN(CASE WHEN a.alias_normalise = ${query} THEN 0 ELSE 1 END) AS alias_exact
    FROM places p
    JOIN place_aliases a ON a.place_id = p.id
    ${PLACE_JOINS}
    WHERE p.statut_publication = ${PUBLISHED}
      AND p.actif = 1
      ${countryCode ? sql`AND p.country_code = ${countryCode}` : sql``}
      ${categorySlug ? sql`AND c.slug IN ${sqlList(categoryFamily(categorySlug))}` : sql``}
      ${options.regionSlug ? sql`AND r.slug = ${options.regionSlug}` : sql``}
      ${options.villeSlug ? sql`AND v.slug = ${options.villeSlug}` : sql``}
      ${box ? sql`AND p.latitude BETWEEN ${box.minLat} AND ${box.maxLat}` : sql``}
      ${box ? sql`AND p.longitude BETWEEN ${box.minLng} AND ${box.maxLng}` : sql``}
      AND ${condition}
    GROUP BY p.id
    ${
      options.after
        ? sql`HAVING (
            length(MIN(a.alias)) > length(${options.after.alias})
            OR (length(MIN(a.alias)) = length(${options.after.alias}) AND MIN(a.alias) > ${options.after.alias})
            OR (length(MIN(a.alias)) = length(${options.after.alias}) AND MIN(a.alias) = ${options.after.alias} AND p.nom > ${options.after.nom})
            OR (length(MIN(a.alias)) = length(${options.after.alias}) AND MIN(a.alias) = ${options.after.alias} AND p.nom = ${options.after.nom} AND p.id > ${options.after.id})
          )`
        : sql``
    }
    ORDER BY length(MIN(a.alias)) ASC, MIN(a.alias) ASC, p.nom ASC, p.id ASC
    LIMIT ${limit}
  `);
}

function toFtsQuery(query: string): string | null {
  const tokens = normalizeSearch(query)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  return tokens.length > 0 ? tokens.map((token) => `"${token}"*`).join(" ") : null;
}

function decodeSearchCursor(cursor: string | undefined): SearchCursor | null {
  if (!cursor) return null;
  try {
    const base64 = cursor.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const value = JSON.parse(new TextDecoder().decode(bytes)) as SearchCursor;
    if (value.v !== 1 || typeof value.n !== "string" || typeof value.i !== "string") return null;
    if (value.m === "alias" && typeof value.a !== "string") return null;
    return value;
  } catch {
    return null;
  }
}

function encodeSearchCursor(row: PlaceRow, mode: SearchCursorMode, aliasMode?: AliasMode): string {
  const cursor: SearchCursor = {
    v: 1,
    m: mode,
    e: row.exact_key ?? 0,
    n: row.nom,
    i: row.id,
  };
  if (mode === "alias") {
    cursor.a = row.alias_match ?? "";
    cursor.am = aliasMode ?? "exact";
  } else if (mode === "fts") {
    cursor.r = row.rank ?? 0;
    cursor.vf = row.verified_key ?? 0;
    cursor.hp = row.has_phone ?? 0;
    cursor.d = row.distance_key ?? 0;
  } else if (mode === "geo") {
    cursor.d = row.distance_key ?? 0;
  } else {
    cursor.vf = row.verified_key ?? 0;
    cursor.hp = row.has_phone ?? 0;
  }
  const binary = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(cursor)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function aliasType(value: string | null | undefined): PlaceAliasType {
  return value === "brand" ? "brand" : "alias";
}

function toSuggestion(row: PlaceRow, origin: { lat: number; lng: number } | null): PlaceSuggestion {
  return {
    id: row.id,
    nom: row.nom,
    categorieSlug: row.categorie_slug,
    categorieNom: row.categorie_nom,
    quartier: row.quartier,
    ville: row.ville,
    region: row.region,
    latitude: row.latitude,
    longitude: row.longitude,
    distanceM: origin ? haversineMetres(origin, { lat: row.latitude, lng: row.longitude }) : null,
    statutVerification: verificationStatus(row.statut_verification),
    verifie: row.statut_verification === "verifie",
    matchedAlias: row.alias_match ?? null,
    matchedAliasLangue: row.alias_langue ?? null,
    matchedAliasType: aliasType(row.alias_type),
  };
}

function toSummary(
  row: PlaceRow,
  origin: { lat: number; lng: number } | null,
  photos: PlacePhoto[] = [],
  aliases: PlaceAlias[] = [],
): PlaceSummary {
  return {
    id: row.id,
    nom: row.nom,
    categorieSlug: row.categorie_slug,
    categorieNom: row.categorie_nom,
    quartier: row.quartier,
    ville: row.ville,
    region: row.region,
    adresse: row.adresse,
    description: row.description,
    horaires: row.horaires,
    siteWeb: row.site_web,
    pays: row.pays,
    latitude: row.latitude,
    longitude: row.longitude,
    telephone: row.telephone,
    statutVerification: verificationStatus(row.statut_verification),
    verifie: row.statut_verification === "verifie",
    distanceM: origin ? haversineMetres(origin, { lat: row.latitude, lng: row.longitude }) : null,
    photos,
    aliases,
    matchedAlias: row.alias_match ?? null,
    matchedAliasLangue: row.alias_langue ?? null,
    matchedAliasType: aliasType(row.alias_type),
  };
}

function sqlList(values: string[]): SQL {
  return sql`(${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )})`;
}

type GeoMatch = { ids: string[]; label: string; intent: "quartier" | "ville" };

async function matchQuartier(
  db: Database,
  query: string,
  exactOnly = false,
  countryCode?: string,
): Promise<GeoMatch | null> {
  const allowPatterns = !exactOnly && query.length <= 40;
  const rows = await db.all<{ id: string; nom: string }>(sql`
    SELECT q.id, q.nom
    FROM quartiers q
    WHERE (q.nom_normalise = ${query}
       ${
         allowPatterns
           ? sql`OR q.nom_normalise LIKE ${`${query} %`}
       OR q.nom_normalise LIKE ${`% ${query} %`}
       OR q.nom_normalise LIKE ${`% ${query}`}`
           : sql``
       })
       ${
         countryCode
           ? sql`AND EXISTS (
               SELECT 1 FROM villes_zones vz
               WHERE vz.id = q.ville_zone_id AND vz.country_code = ${countryCode}
             )`
           : sql``
       }
    ORDER BY (q.nom_normalise = ${query}) DESC, length(q.nom) ASC, q.nom ASC
    LIMIT 8
  `);
  if (rows.length === 0) return null;
  return {
    ids: rows.map((row) => row.id),
    label: rows.map((row) => row.nom).join(", "),
    intent: "quartier",
  };
}

async function matchVille(
  db: Database,
  query: string,
  exactOnly = false,
  countryCode?: string,
): Promise<GeoMatch | null> {
  const allowPatterns = !exactOnly && query.length <= 40;
  const rows = await db.all<{ id: string; nom: string }>(sql`
    SELECT v.id, v.nom
    FROM villes_zones v
    WHERE (v.nom_normalise = ${query}
       ${allowPatterns ? sql`OR v.nom_normalise LIKE ${`${query} %`}` : sql``})
       ${countryCode ? sql`AND v.country_code = ${countryCode}` : sql``}
    ORDER BY (v.nom_normalise = ${query}) DESC, v.population DESC, length(v.nom) ASC
    LIMIT 3
  `);
  if (rows.length === 0) return null;
  return {
    ids: rows.map((row) => row.id),
    label: rows.map((row) => row.nom).join(", "),
    intent: "ville",
  };
}

async function matchQuartierFuzzy(
  db: Database,
  query: string,
  countryCode?: string,
): Promise<GeoMatch | null> {
  const prefix = query.slice(0, 3);
  if (prefix.length < 3) return null;
  const rows = await db.all<{ id: string; nom: string }>(sql`
    SELECT q.id, q.nom
    FROM quartiers q
    WHERE q.nom_normalise LIKE ${`${prefix}%`}
      ${
        countryCode
          ? sql`AND EXISTS (
            SELECT 1 FROM villes_zones vz
            WHERE vz.id = q.ville_zone_id AND vz.country_code = ${countryCode}
          )`
          : sql``
      }
    LIMIT 60
  `);
  const matches = rows.filter((row) => isFuzzyMatch(query, row.nom));
  if (matches.length === 0) return null;
  return {
    ids: matches.map((row) => row.id),
    label: matches.map((row) => row.nom).join(", "),
    intent: "quartier",
  };
}

async function matchVilleFuzzy(
  db: Database,
  query: string,
  countryCode?: string,
): Promise<GeoMatch | null> {
  const prefix = query.slice(0, 3);
  if (prefix.length < 3) return null;
  const rows = await db.all<{ id: string; nom: string }>(sql`
    SELECT v.id, v.nom
    FROM villes_zones v
    WHERE v.nom_normalise LIKE ${`${prefix}%`}
      ${countryCode ? sql`AND v.country_code = ${countryCode}` : sql``}
    ORDER BY v.population DESC
    LIMIT 40
  `);
  const matches = rows.filter((row) => isFuzzyMatch(query, row.nom));
  if (matches.length === 0) return null;
  return {
    ids: matches.map((row) => row.id),
    label: matches.map((row) => row.nom).join(", "),
    intent: "ville",
  };
}

async function findGeoMatch(
  db: Database,
  query: string,
  countryCode?: string,
): Promise<GeoMatch | null> {
  const exactQuartier = await matchQuartier(db, query, true, countryCode);
  const exactVille = exactQuartier ? null : await matchVille(db, query, true, countryCode);
  if (exactQuartier) return exactQuartier;
  if (exactVille) return exactVille;
  return (
    (await matchQuartier(db, query, false, countryCode)) ??
    (await matchQuartierFuzzy(db, query, countryCode)) ??
    (await matchVille(db, query, false, countryCode)) ??
    (await matchVilleFuzzy(db, query, countryCode))
  );
}

async function findExactGeoMatch(
  db: Database,
  query: string,
  countryCode?: string,
): Promise<GeoMatch | null> {
  return (
    (await matchQuartier(db, query, true, countryCode)) ??
    (await matchVille(db, query, true, countryCode))
  );
}

/** Nombre de lieux portant exactement ce nom (borné à 2 : « un » ou « plusieurs »). */
async function countExactPlaceNames(
  db: Database,
  query: string,
  countryCode?: string,
): Promise<number> {
  const rows = await db.all<{ id: string }>(sql`
    SELECT id FROM places
    WHERE nom_normalise = ${query}
      AND statut_publication = ${PUBLISHED}
      AND actif = 1
      ${countryCode ? sql`AND country_code = ${countryCode}` : sql``}
    LIMIT 2
  `);
  return rows.length;
}

async function categoryNameBySlug(db: Database, slug: string): Promise<string | null> {
  const row = await db.get<{ nom: string }>(sql`
    SELECT nom FROM categories WHERE slug = ${slug} LIMIT 1
  `);
  return row?.nom ?? null;
}

/**
 * Catégories équivalentes du point de vue de l'utilisateur : chercher « hôpital » ou « santé »
 * doit aussi remonter cliniques, maternités, laboratoires… qui ont leur propre rubrique.
 * Sans cela une recherche par catégorie n'affichait qu'une partie des lieux (59 hôpitaux et
 * 10 cliniques restaient invisibles derrière la rubrique « Santé »).
 */
export const CATEGORY_FAMILIES: Record<string, string[]> = {
  sante: ["sante", "hopital", "clinique", "maternite", "centre-sante-integre", "laboratoire-analyses", "cabinet-medical"],
  ecole: ["ecole", "etablissement-scolaire"],
  hotel: ["hotel", "hotel-auberge"],
  "station-service": ["station-service", "station-service-detail"],
  transport: ["transport", "gare-routiere", "arret-bus", "station-taxi"],
  commerce: ["commerce", "boutique", "supermarche"],
  loisirs: ["loisirs", "parc-loisirs", "sport"],
  administration: ["administration", "service-public"],
  garage: ["garage", "garage-automobile", "garage-moto"],
};

export function categoryFamily(slug: string): string[] {
  return CATEGORY_FAMILIES[slug] ?? [slug];
}

async function matchCategory(
  db: Database,
  query: string,
): Promise<{ slug: string; nom: string } | null> {
  const slug =
    CATEGORY_INTENTS[query] ??
    CATEGORY_INTENTS[query.replace(/s$/, "")] ??
    categorySlugForText(query);
  if (slug) {
    const row = await db.get<{ slug: string; nom: string }>(sql`
      SELECT slug, nom FROM categories WHERE slug = ${slug} LIMIT 1
    `);
    if (row) return row;
  }
  return db.get<{ slug: string; nom: string }>(sql`
    SELECT c.slug, c.nom
    FROM categories c
    WHERE c.slug = ${query}
       OR lower(c.nom) = ${query}
       OR EXISTS (
         SELECT 1 FROM category_translations ct
         WHERE ct.category_id = c.id AND lower(ct.nom) = ${query}
       )
    LIMIT 1
  `);
}


type ZoneNamed = { categorieSlug: string; categorieNom: string; quartier: string | null; ville: string | null; region: string | null };

/**
 * Remplace le nom de catégorie, de ville et de région par leur traduction
 * (category_translations, geo_name_translations) quand elle existe. Sans
 * traduction connue, le nom d'origine est conservé : rien n'est inventé.
 * Toute erreur de lecture laisse les noms d'origine (migration non appliquée).
 */
async function localizeZoneNames<T extends ZoneNamed>(db: Database, locale: Locale | undefined, items: T[]): Promise<T[]> {
  if (!locale || locale === "fr" || items.length === 0) return items;
  try {
    const slugs = [...new Set(items.map((item) => item.categorieSlug))];
    const quartiers = [...new Set(items.map((item) => item.quartier).filter((value): value is string => Boolean(value)))];
    const villes = [...new Set(items.map((item) => item.ville).filter((value): value is string => Boolean(value)))];
    const regions = [...new Set(items.map((item) => item.region).filter((value): value is string => Boolean(value)))];
    const categoryRows = await db.all<{ key: string; nom: string }>(sql`
      SELECT c.slug AS key, ct.nom AS nom
      FROM categories c
      JOIN category_translations ct ON ct.category_id = c.id AND ct.langue = ${locale}
      WHERE c.slug IN (${sql.join(slugs.map((slug) => sql`${slug}`), sql`, `)})
    `);
    const zoneRows = async (table: "villes_zones" | "regions", type: "ville" | "region", names: string[]) =>
      names.length === 0
        ? []
        : db.all<{ key: string; nom: string }>(sql`
            SELECT z.nom AS key, t.nom AS nom
            FROM ${sql.raw(table)} z
            JOIN geo_name_translations t
              ON t.entity_type = ${type} AND t.entity_id = z.id AND t.langue = ${locale}
            WHERE z.nom IN (${sql.join(names.map((name) => sql`${name}`), sql`, `)})
          `);
    const [quartierRows, villeRows, regionRows] = await Promise.all([
      quartiers.length === 0
        ? []
        : db.all<{ key: string; nom: string }>(sql`
            SELECT q.nom AS key, t.nom AS nom
            FROM quartiers q
            JOIN geo_name_translations t
              ON t.entity_type = 'quartier' AND t.entity_id = q.id AND t.langue = ${locale}
            WHERE q.nom IN (${sql.join(quartiers.map((name) => sql`${name}`), sql`, `)})
          `),
      zoneRows("villes_zones", "ville", villes),
      zoneRows("regions", "region", regions),
    ]);
    // Deux zones de même nom d'origine mais de traductions différentes : on garde le nom d'origine.
    const toMap = (rows: { key: string; nom: string }[]) => {
      const map = new Map<string, string | null>();
      for (const row of rows) map.set(row.key, map.has(row.key) && map.get(row.key) !== row.nom ? null : row.nom);
      return map;
    };
    const categories = toMap(categoryRows);
    const quartierNames = toMap(quartierRows);
    const villeNames = toMap(villeRows);
    const regionNames = toMap(regionRows);
    return items.map((item) => ({
      ...item,
      categorieNom: categories.get(item.categorieSlug) ?? item.categorieNom,
      quartier: (item.quartier && quartierNames.get(item.quartier)) || item.quartier,
      ville: (item.ville && villeNames.get(item.ville)) || item.ville,
      region: (item.region && regionNames.get(item.region)) || item.region,
    }));
  } catch {
    return items;
  }
}

export function createD1PlaceRepository(db: Database): PlaceRepository {
  const base = createBasePlaceRepository(db);
  return {
    ...base,
    async search(request: SearchInput) {
      const result = await base.search(request);
      return { ...result, items: await localizeZoneNames(db, request.locale, result.items) };
    },
    async suggest(request: SuggestInput) {
      return localizeZoneNames(db, request.locale, await base.suggest(request));
    },
    async byId(id: string, locale?: Locale) {
      const place = await base.byId(id);
      if (!place) return place;
      const [localized] = await localizeZoneNames(db, locale, [place]);
      return localized ?? place;
    },
  };
}

function createBasePlaceRepository(db: Database): PlaceRepository {
  // UPK est temporairement exclusivement consacré au Niger.
  // Aucun GPS, filtre fourni par le client ou résultat de secours ne peut
  // déclencher une lecture de lieux d'un autre pays.

  return {
    async mapPlaces(request: MapPlacesInput): Promise<MapPlace[]> {
      // Lieux publiés dans la zone visible (index places_geo_idx), Niger seulement.
      // Quand la zone contient plus de lieux que la limite (centre de Niamey : plus de 700 par écran),
      // l'ordre décide de ce qui s'affiche : propositions d'utilisateurs non revues d'abord (publiées sans
      // approbation), puis lieux vérifiés, puis catégories utiles, lieux nommés avant « sans nom »,
      // et enfin les plus proches du centre de l'écran.
      const centerLat = request.centerLat ?? (request.south + request.north) / 2;
      const centerLng = request.centerLng ?? (request.west + request.east) / 2;
      const priority = sql.join(MAP_PRIORITY_CATEGORIES.map((slug) => sql`${slug}`), sql`, `);
      const rows = await db.all<{ id: string; nom: string; latitude: number; longitude: number; slug: string }>(sql`
        SELECT p.id, p.nom, p.latitude, p.longitude, c.slug
        FROM places p
        JOIN categories c ON c.id = p.category_id
        WHERE p.statut_publication = ${PUBLISHED}
          AND p.actif = 1
          AND p.country_code = ${UPK_COUNTRY_CODE}
          AND p.latitude BETWEEN ${request.south} AND ${request.north}
          AND p.longitude BETWEEN ${request.west} AND ${request.east}
        ORDER BY (p.source = 'soumission_utilisateur' AND p.statut_verification = 'a_verifier') DESC,
          (p.statut_verification = 'verifie') DESC,
          (c.slug IN (${priority})) DESC,
          (p.nom_normalise LIKE '%sans nom%') ASC,
          ((p.latitude - ${centerLat}) * (p.latitude - ${centerLat})
            + (p.longitude - ${centerLng}) * (p.longitude - ${centerLng})) ASC
        LIMIT ${request.limit}
      `);
      return rows.map((row) => ({
        id: row.id,
        nom: row.nom,
        lat: row.latitude,
        lng: row.longitude,
        icon: mapIconForCategory(row.slug),
      }));
    },
    async searchLocalities(request: LocalitySearchInput): Promise<LocalitySearchResult[]> {
      const normalized = normalizeSearch(request.q);
      if (!normalized) return [];
      const prefixEnd = `${normalized}\uffff`;
      const rows = await db.all<{
        id: string;
        nom: string;
        type_administratif: string;
        region_name: string;
        departement_nom_source: string;
        commune_nom_source: string;
        latitude: number;
        longitude: number;
        nom_normalise: string;
      }>(sql`
        SELECT l.id, l.nom, l.type_administratif, o.region_name,
          l.departement_nom_source, l.commune_nom_source,
          l.latitude, l.longitude, l.nom_normalise
        FROM localites_administratives l
        JOIN localites_osm_details o ON o.localite_id = l.id
        WHERE l.nom_normalise >= ${normalized}
          AND l.nom_normalise < ${prefixEnd}
        UNION ALL
        SELECT l.id, l.nom, l.type_administratif, o.region_name,
          l.departement_nom_source, l.commune_nom_source,
          l.latitude, l.longitude, l.nom_normalise
        FROM localites_administratives l
        JOIN localites_osm_details o ON o.localite_id = l.id
        WHERE l.nom_normalise LIKE ${`%${normalized}%`}
          AND l.nom_normalise NOT LIKE ${`${normalized}%`}
        LIMIT 200
      `);
      const origin = { lat: request.lat, lng: request.lng };
      return rows
        .map((row) => ({
          id: row.id,
          nom: row.nom,
          type: row.type_administratif,
          region: row.region_name,
          departement: row.departement_nom_source,
          commune: row.commune_nom_source,
          latitude: row.latitude,
          longitude: row.longitude,
          distanceM: haversineMetres(origin, { lat: row.latitude, lng: row.longitude }),
          exact: row.nom_normalise === normalized ? 0 : row.nom_normalise.startsWith(normalized) ? 1 : 2,
        }))
        .sort((a, b) => a.exact - b.exact || a.distanceM - b.distanceM || a.nom.localeCompare(b.nom))
        .slice(0, request.limit)
        .map((locality) => ({
          id: locality.id,
          nom: locality.nom,
          type: locality.type,
          region: locality.region,
          departement: locality.departement,
          commune: locality.commune,
          latitude: locality.latitude,
          longitude: locality.longitude,
          distanceM: locality.distanceM,
        }));
    },
    async suggest(request: SuggestInput): Promise<PlaceSuggestion[]> {
      const normalized = normalizeSearch(request.q);
      if (!normalized) return [];
      const origin =
        request.lat !== undefined && request.lng !== undefined
          ? { lat: request.lat, lng: request.lng }
          : null;
      // Le périmètre est fixe : aucune requête ne lit de lieux hors du Niger.
      const input: SuggestInput = { ...request, countryCode: UPK_COUNTRY_CODE };
      const candidates = new Map<string, PlaceRow>();
      const addRows = (rows: PlaceRow[]) => {
        for (const row of rows) candidates.set(row.id, row);
      };
      const candidateLimit = Math.max(input.limit * 4, 16);
      const prefixEnd = `${normalized}\uffff`;
      const countryCondition = input.countryCode
        ? sql`AND p.country_code = ${input.countryCode}`
        : sql``;

      // Requête indexée : les noms qui commencent exactement par la saisie.
      addRows(
        await db.all<PlaceRow>(sql`
          SELECT ${PLACE_COLUMNS}
          FROM places p INDEXED BY places_nom_normalise_idx
          ${PLACE_JOINS}
          WHERE p.statut_publication = ${PUBLISHED}
            AND p.actif = 1
            ${countryCondition}
            AND p.nom_normalise >= ${normalized}
            AND p.nom_normalise < ${prefixEnd}
          ORDER BY (p.nom_normalise = ${normalized}) DESC, length(p.nom) ASC, p.nom ASC
          LIMIT ${candidateLimit}
        `),
      );

      // Les alias OSM (traductions, anciens noms, variantes) complètent le
      // préfixe du nom canonique.
      addRows(await findAliasPlaces(db, normalized, input.countryCode, candidateLimit, "prefix"));

      // Requête FTS : les mots d'un nom composé, sans compter les résultats.
      const ftsQuery = normalized.length >= 2 ? toFtsQuery(normalized) : null;
      if (ftsQuery && candidates.size < candidateLimit) {
        addRows(
          await db.all<PlaceRow>(sql`
            SELECT ${PLACE_COLUMNS}, bm25(places_fts) AS rank
            FROM places_fts
            JOIN places p ON p.rowid = places_fts.rowid
            ${PLACE_JOINS}
            WHERE p.statut_publication = ${PUBLISHED}
              AND p.actif = 1
              ${countryCondition}
              AND places_fts MATCH ${ftsQuery}
            ORDER BY rank ASC, p.nom ASC
            LIMIT ${candidateLimit}
          `),
        );
      }

      // Les variantes phonétiques/phonotactiques rattrapent les fautes de
      // frappe qui cassent le début du mot (« farmacie » → « pharmacie »).
      const addVariantRows = async (variants: string[]) => {
        const query = variants
          .map((variant) => toFtsQuery(variant))
          .filter((value): value is string => Boolean(value))
          .map((value) => `(${value})`)
          .join(" OR ");
        if (!query) return;
        addRows(
          await db.all<PlaceRow>(sql`
            SELECT ${PLACE_COLUMNS}, bm25(places_fts) AS rank
            FROM places_fts
            JOIN places p ON p.rowid = places_fts.rowid
            ${PLACE_JOINS}
            WHERE p.statut_publication = ${PUBLISHED}
              AND p.actif = 1
              ${countryCondition}
              AND places_fts MATCH ${query}
            ORDER BY rank ASC, p.nom ASC
            LIMIT ${candidateLimit}
          `),
        );
      };

      if (normalized.length >= 3 && candidates.size < candidateLimit) {
        await addVariantRows(searchVariants(normalized));
      }
      if (normalized.length >= 4 && candidates.size < candidateLimit) {
        await addVariantRows(firstLetterVariants(normalized));
      }

      const categorySlug = categorySlugForText(normalized);
      if (categorySlug && candidates.size < candidateLimit) {
        addRows(
          await db.all<PlaceRow>(sql`
            SELECT ${PLACE_COLUMNS}
            FROM places p
            ${PLACE_JOINS}
            WHERE p.statut_publication = ${PUBLISHED}
              AND p.actif = 1
              ${countryCondition}
              AND c.slug IN ${sqlList(categoryFamily(categorySlug))}
            ORDER BY CASE p.statut_verification
                WHEN 'verifie' THEN 0 WHEN 'source_fiable' THEN 1 ELSE 2 END,
              (p.telephone IS NOT NULL) DESC, p.nom ASC
            LIMIT ${candidateLimit}
          `),
        );
      }

      return [...candidates.values()]
        .map((row) => {
          const nameScore = Math.max(
            fuzzyScore(normalized, row.nom),
            row.alias_match ? fuzzyScore(normalized, row.alias_match) : 0,
          );
          const categoryScore = categorySlug && row.categorie_slug === categorySlug ? 650 : 0;
          return { row, score: Math.max(nameScore, categoryScore) };
        })
        .filter((candidate) => candidate.score > 0)
        .sort(
          (a, b) =>
            // Avec une position, les vraies correspondances (nom exact, début de
            // mot, contient) sont classées du plus proche au plus lointain ; seules
            // les fautes de frappe passent après.
            (origin ? Number(b.score >= 700) - Number(a.score >= 700) : b.score - a.score) ||
            (origin
              ? haversineMetres(origin, {
                  lat: a.row.latitude,
                  lng: a.row.longitude,
                }) -
                haversineMetres(origin, {
                  lat: b.row.latitude,
                  lng: b.row.longitude,
                })
              : 0) ||
            verificationRank(b.row.statut_verification) -
              verificationRank(a.row.statut_verification) ||
            a.row.nom.localeCompare(b.row.nom),
        )
        .slice(0, input.limit)
        .map(({ row }) => toSuggestion(row, origin));
    },

    async search(request: SearchInput): Promise<SearchResult> {
      const origin =
        request.lat !== undefined && request.lng !== undefined
          ? { lat: request.lat, lng: request.lng }
          : null;
      // Le périmètre est fixe : aucune requête ne lit de lieux hors du Niger.
      const input: SearchInput = { ...request, countryCode: UPK_COUNTRY_CODE };
      const normalizedQuery = input.q ? normalizeSearch(input.q) : "";
      if (input.q && !normalizedQuery) {
        return {
          items: [],
          total: 0,
          nextCursor: null,
          intent: "texte",
          label: null,
          exactNameMatch: false,
        };
      }
      const ftsQuery = normalizedQuery ? toFtsQuery(normalizedQuery) : null;
      const exactNameCount = normalizedQuery
        ? await countExactPlaceNames(db, normalizedQuery, input.countryCode)
        : 0;
      const exactPlaceName = exactNameCount > 0;
      // Un nom porté par plusieurs lieux (« Garage Auto ») est un terme générique :
      // la recherche reste là où se trouve la personne. Un nom unique reste
      // trouvable partout dans le pays.
      const sharedPlaceName = exactNameCount > 1;
      let intent: SearchResult["intent"] = "texte";
      let label: string | null = null;
      let categorySlug = input.categorySlug ?? null;
      let geoFilter: SQL | null = null;
      let useFts = Boolean(ftsQuery);

      if (normalizedQuery && !exactPlaceName) {
        const geo = await findGeoMatch(db, normalizedQuery, input.countryCode);
        if (geo) {
          intent = geo.intent;
          label = geo.label;
          geoFilter =
            geo.intent === "quartier"
              ? sql`p.quartier_id IN ${sqlList(geo.ids)}`
              : sql`p.ville_zone_id IN ${sqlList(geo.ids)}`;
          useFts = false;
        } else {
          const category = await matchCategory(db, normalizedQuery);
          if (category) {
            intent = "categorie";
            label = category.nom;
            categorySlug = category.slug;
            useFts = false;
          } else {
            const parsed = parseAssistantQuery(normalizedQuery);
            if (parsed.kind === "search" && parsed.categorySlug) {
              if (parsed.query) {
                const location = await findExactGeoMatch(db, parsed.query, input.countryCode);
                if (location) {
                  categorySlug = parsed.categorySlug;
                  intent = location.intent;
                  label = location.label;
                  geoFilter =
                    location.intent === "quartier"
                      ? sql`p.quartier_id IN ${sqlList(location.ids)}`
                      : sql`p.ville_zone_id IN ${sqlList(location.ids)}`;
                  useFts = false;
                }
              } else {
                categorySlug = parsed.categorySlug;
                intent = "categorie";
                label = await categoryNameBySlug(db, parsed.categorySlug);
                useFts = false;
              }
            }
          }
        }
      }

      if (input.categorySlug) {
        const inferredSlug = categorySlug;
        categorySlug = input.categorySlug;
        // Un filtre de catégorie explicite gagne toujours. Si le texte de
        // recherche désignait une autre catégorie, il redevient un critère
        // textuel pour ne pas afficher un libellé trompeur.
        if (inferredSlug && inferredSlug !== input.categorySlug) {
          intent = "texte";
          label = null;
          useFts = Boolean(ftsQuery);
        }
        // Une recherche catégorie + critère descriptif reste une recherche de catégorie :
        // l'interface assistant doit afficher les lieux trouvés au lieu de les traiter
        // comme un nom exact introuvable.
        if (intent === "texte") intent = "categorie";
      }

      const useFtsQuery = useFts && Boolean(ftsQuery);
      const boundedSearch =
        Boolean(origin) &&
        !input.radiusKm &&
        (!exactPlaceName || sharedPlaceName) &&
        !geoFilter &&
        !input.regionSlug &&
        !input.villeSlug &&
        intent !== "ville" &&
        intent !== "quartier";
      const nearbyMode =
        Boolean(origin) &&
        !input.radiusKm &&
        !useFtsQuery &&
        !exactPlaceName &&
        !geoFilter &&
        (!normalizedQuery || intent === "categorie");
      let effectiveRadiusKm =
        input.radiusKm ?? (boundedSearch ? DEFAULT_NEARBY_RADIUS_KM : undefined);

      const baseConditions: SQL[] = [sql`p.statut_publication = ${PUBLISHED}`, sql`p.actif = 1`];
      if (categorySlug) baseConditions.push(sql`c.slug IN ${sqlList(categoryFamily(categorySlug))}`);
      if (input.countryCode) baseConditions.push(sql`p.country_code = ${input.countryCode}`);
      if (input.regionSlug) baseConditions.push(sql`r.slug = ${input.regionSlug}`);
      if (input.villeSlug) baseConditions.push(sql`v.slug = ${input.villeSlug}`);
      if (geoFilter) baseConditions.push(geoFilter);
      let radiusConditions: SQL[] = [];
      if (origin && effectiveRadiusKm) {
        const box = boundingBox(origin, effectiveRadiusKm * 1000);
        radiusConditions = [
          sql`p.latitude BETWEEN ${box.minLat} AND ${box.maxLat}`,
          sql`p.longitude BETWEEN ${box.minLng} AND ${box.maxLng}`,
        ];
        baseConditions.push(...radiusConditions);
      }

      const cursor = decodeSearchCursor(input.cursor);
      const aliasCursor = cursor?.m === "alias" ? cursor : null;
      let cursorMode: SearchCursorMode = useFtsQuery ? "fts" : origin ? "geo" : "relevance";
      // La pertinence textuelle doit primer sur la proximité : un résultat
      // correspondant réellement à la recherche ne doit pas être relégué derrière
      // un lieu plus proche mais moins pertinent. La distance départage ensuite
      // les résultats de pertinence équivalente.
      const exactKey =
        normalizedQuery && !origin
          ? sql`CASE WHEN p.nom_normalise = ${normalizedQuery} THEN 0 ELSE 1 END`
          : sql`CAST(0 AS INTEGER)`;
      const verifiedKey = sql`CASE WHEN p.statut_verification = 'verifie' THEN 1 ELSE 0 END`;
      const phoneKey = sql`CASE WHEN p.telephone IS NOT NULL THEN 1 ELSE 0 END`;
      const distanceKey = origin
        ? sql`((p.latitude - ${origin.lat}) * (p.latitude - ${origin.lat}) +
            (p.longitude - ${origin.lng}) * (p.longitude - ${origin.lng}) *
            ${Math.cos((origin.lat * Math.PI) / 180) ** 2})`
        : sql`CAST(0 AS INTEGER)`;

      const cursorCondition = (value: SearchCursor): SQL => {
        if (cursorMode === "alias") return sql`1 = 1`;
        const exact = value.e;
        const rank = value.r ?? 0;
        const verified = value.vf ?? 0;
        const phone = value.hp ?? 0;
        const distance = value.d ?? 0;
        if (cursorMode === "fts" && origin) {
          const rankKey = sql`COALESCE(bm25(places_fts), 0)`;
          return sql`(
            ${distanceKey} > ${distance}
            OR (${distanceKey} = ${distance} AND ${rankKey} > ${rank})
            OR (${distanceKey} = ${distance} AND ${rankKey} = ${rank} AND ${verifiedKey} < ${verified})
            OR (${distanceKey} = ${distance} AND ${rankKey} = ${rank} AND ${verifiedKey} = ${verified} AND ${phoneKey} < ${phone})
            OR (${distanceKey} = ${distance} AND ${rankKey} = ${rank} AND ${verifiedKey} = ${verified} AND ${phoneKey} = ${phone} AND p.nom > ${value.n})
            OR (${distanceKey} = ${distance} AND ${rankKey} = ${rank} AND ${verifiedKey} = ${verified} AND ${phoneKey} = ${phone} AND p.nom = ${value.n} AND p.id > ${value.i})
          )`;
        }
        if (cursorMode === "fts") {
          return sql`(
            ${exactKey} > ${exact}
            OR (${exactKey} = ${exact} AND COALESCE(bm25(places_fts), 0) > ${rank})
            OR (${exactKey} = ${exact} AND COALESCE(bm25(places_fts), 0) = ${rank} AND ${verifiedKey} < ${verified})
            OR (${exactKey} = ${exact} AND COALESCE(bm25(places_fts), 0) = ${rank} AND ${verifiedKey} = ${verified} AND ${phoneKey} < ${phone})
            OR (${exactKey} = ${exact} AND COALESCE(bm25(places_fts), 0) = ${rank} AND ${verifiedKey} = ${verified} AND ${phoneKey} = ${phone} AND ${distanceKey} > ${distance})
            OR (${exactKey} = ${exact} AND COALESCE(bm25(places_fts), 0) = ${rank} AND ${verifiedKey} = ${verified} AND ${phoneKey} = ${phone} AND ${distanceKey} = ${distance} AND p.nom > ${value.n})
            OR (${exactKey} = ${exact} AND COALESCE(bm25(places_fts), 0) = ${rank} AND ${verifiedKey} = ${verified} AND ${phoneKey} = ${phone} AND ${distanceKey} = ${distance} AND p.nom = ${value.n} AND p.id > ${value.i})
          )`;
        }
        if (cursorMode === "geo") {
          return sql`(
            ${exactKey} > ${exact}
            OR (${exactKey} = ${exact} AND ${distanceKey} > ${distance})
            OR (${exactKey} = ${exact} AND ${distanceKey} = ${distance} AND p.nom > ${value.n})
            OR (${exactKey} = ${exact} AND ${distanceKey} = ${distance} AND p.nom = ${value.n} AND p.id > ${value.i})
          )`;
        }
        return sql`(
          ${exactKey} > ${exact}
          OR (${exactKey} = ${exact} AND ${verifiedKey} < ${verified})
          OR (${exactKey} = ${exact} AND ${verifiedKey} = ${verified} AND ${phoneKey} < ${phone})
          OR (${exactKey} = ${exact} AND ${verifiedKey} = ${verified} AND ${phoneKey} = ${phone} AND p.nom > ${value.n})
          OR (${exactKey} = ${exact} AND ${verifiedKey} = ${verified} AND ${phoneKey} = ${phone} AND p.nom = ${value.n} AND p.id > ${value.i})
        )`;
      };

      const queryRows = async (
        conditions: SQL[],
        fromFts: boolean,
        countOnly = false,
        skipCount = false,
        forceGeoIndex = false,
        useCursor = true,
      ) => {
        const from = fromFts
          ? sql`places_fts JOIN places p ON p.rowid = places_fts.rowid`
          : forceGeoIndex
            ? sql`places p INDEXED BY places_geo_idx`
            : sql`places p`;
        const rank = fromFts ? sql`COALESCE(bm25(places_fts), 0)` : sql`CAST(0 AS INTEGER)`;
        const order =
          cursorMode === "fts" && origin
            ? sql`${distanceKey} ASC, ${rank} ASC, ${verifiedKey} DESC, ${phoneKey} DESC, p.nom ASC, p.id ASC`
            : cursorMode === "fts"
            ? sql`${exactKey} ASC, ${rank} ASC, ${verifiedKey} DESC, ${phoneKey} DESC, ${distanceKey} ASC, p.nom ASC, p.id ASC`
            : cursorMode === "geo"
              ? sql`${exactKey} ASC, ${distanceKey} ASC, p.nom ASC, p.id ASC`
              : sql`${exactKey} ASC, ${verifiedKey} DESC, ${phoneKey} DESC, p.nom ASC, p.id ASC`;
        const dataConditions =
          useCursor && cursor ? [...conditions, cursorCondition(cursor)] : conditions;
        const rows = countOnly
          ? []
          : await db.all<PlaceRow>(sql`
              SELECT ${PLACE_COLUMNS}, ${rank} AS rank, ${exactKey} AS exact_key,
                ${verifiedKey} AS verified_key, ${phoneKey} AS has_phone,
                ${distanceKey} AS distance_key
              FROM ${from}
              ${PLACE_JOINS}
              WHERE ${sql.join(dataConditions, sql` AND `)}
              ORDER BY ${order}
              LIMIT ${input.limit + 1}
            `);
        if (skipCount) return { rows, total: 0 };
        // Le comptage n'a pas besoin des jointures d'affichage.
        // Les filtres géographiques et de catégorie sont résolus par sous-requêtes.
        const countConditions: SQL[] = [sql`p.statut_publication = ${PUBLISHED}`, sql`p.actif = 1`];
        if (categorySlug) {
          countConditions.push(sql`p.category_id IN (
            SELECT id FROM categories WHERE slug IN ${sqlList(categoryFamily(categorySlug))}
          )`);
        }
        if (input.countryCode) countConditions.push(sql`p.country_code = ${input.countryCode}`);
        if (input.regionSlug) {
          countConditions.push(sql`p.region_id IN (
            SELECT id FROM regions WHERE slug = ${input.regionSlug}
          )`);
        }
        if (input.villeSlug) {
          countConditions.push(sql`p.ville_zone_id IN (
            SELECT id FROM villes_zones WHERE slug = ${input.villeSlug}
          )`);
        }
        if (geoFilter) countConditions.push(geoFilter);
        if (origin && effectiveRadiusKm) {
          const box = boundingBox(origin, effectiveRadiusKm * 1000);
          countConditions.push(sql`p.latitude BETWEEN ${box.minLat} AND ${box.maxLat}`);
          countConditions.push(sql`p.longitude BETWEEN ${box.minLng} AND ${box.maxLng}`);
        }
        // Inclure aussi les conditions propres aux replis (ex. recherche tolérante).
        // Elles suivent toujours les filtres de base dans le tableau transmis.
        countConditions.push(...conditions.slice(baseConditions.length));
        const count = await db.get<{ total: number }>(sql`
          SELECT COUNT(*) AS total FROM ${from} WHERE ${sql.join(countConditions, sql` AND `)}
        `);
        return { rows, total: Number(count?.total ?? 0) };
      };

      // Une recherche GPS commence au rayon par défaut. Les recherches de
      // proximité sans rayon explicite peuvent ensuite élargir leur périmètre
      // si la première fenêtre ne fournit pas assez de résultats pertinents.
      let rows: PlaceRow[] = [];
      let total = 0;
      let hasMore = false;
      let cursorRow: PlaceRow | null = null;
      const runPage = async (
        conditions: SQL[],
        fromFts: boolean,
        forceGeoIndex = false,
      ): Promise<PlaceRow[]> => {
        const result = await queryRows(conditions, fromFts, false, true, forceGeoIndex);
        hasMore = result.rows.length > input.limit;
        const page = result.rows.slice(0, input.limit);
        cursorRow = page.at(-1) ?? null;
        return page;
      };

      if (aliasCursor) {
        rows = [];
        total = 0;
      } else if (normalizedQuery && intent === "texte" && !useFtsQuery) {
        rows = [];
        total = 0;
      } else if (nearbyMode) {
        rows = await runPage(baseConditions, false, true);
        total = hasMore ? rows.length + 1 : (await queryRows(baseConditions, false, true)).total;
      } else {
        const conditions = useFtsQuery
          ? [...baseConditions, sql`places_fts MATCH ${ftsQuery}`]
          : baseConditions;
        rows = await runPage(conditions, useFtsQuery);
        total = hasMore ? rows.length + 1 : (await queryRows(conditions, useFtsQuery, true)).total;
      }

      // Une recherche de proximité commence à 25 km. Si elle ne remplit
      // pas la page, on élargit progressivement à 50 puis 100 km.
      // Le pays, le GPS, les rayons explicites et la pagination restent prioritaires.
      if (
        nearbyMode &&
        !cursor &&
        input.radiusKm === undefined &&
        origin &&
        effectiveRadiusKm === DEFAULT_NEARBY_RADIUS_KM &&
        rows.length <= input.limit
      ) {
        for (const nextRadiusKm of [50, 100]) {
          const withinCurrentRadius = rows.filter(
            (row) =>
              haversineMetres(origin, { lat: row.latitude, lng: row.longitude }) <=
              (effectiveRadiusKm ?? DEFAULT_NEARBY_RADIUS_KM) * 1000,
          ).length;
          if (withinCurrentRadius >= input.limit) break;

          effectiveRadiusKm = nextRadiusKm;
          const nextBox = boundingBox(origin, nextRadiusKm * 1000);
          const nextRadiusConditions: SQL[] = [
            sql`p.latitude BETWEEN ${nextBox.minLat} AND ${nextBox.maxLat}`,
            sql`p.longitude BETWEEN ${nextBox.minLng} AND ${nextBox.maxLng}`,
          ];
          const searchConditions = [
            ...baseConditions.filter((condition) => !radiusConditions.includes(condition)),
            ...nextRadiusConditions,
          ];
          rows = await runPage(searchConditions, false, true);
          total = (await queryRows(searchConditions, false, true)).total;
        }
      }

      let exactNameMatch =
        intent !== "texte" || !normalizedQuery
          ? true
          : rows.some((row) => row.nom_normalise === normalizedQuery);

      let fuzzyRows: PlaceRow[] = [];
      // Le repli flou n'est exécuté que sur la première page : une page
      // suivante doit rester strictement keyset et ne jamais recalculer un
      // classement déjà consommé.
      if (normalizedQuery && intent === "texte" && !exactNameMatch && !cursor) {
        const stopwords = new Set(["de", "du", "des", "la", "le", "les", "et", "a", "au", "aux"]);
        const tokens = normalizedQuery
          .split(" ")
          .filter((token) => token.length >= 3 && !stopwords.has(token));
        if (tokens.length > 0) {
          // FTS5 prefix search narrows fuzzy candidates without scanning every
          // published place with leading-wildcard LIKE predicates.
          const fallbackPrefixes = new Set(
            tokens.flatMap((token) =>
              [...searchVariants(token), ...firstLetterVariants(token)]
                .map((variant) => variant.slice(0, 3))
                .filter((prefix) => prefix.length >= 3),
            ),
          );
          const fallbackFtsQuery = [...fallbackPrefixes]
            .map((prefix) => `"${prefix}"*`)
            .join(" OR ");
          const fallback = await queryRows(
            [...baseConditions, sql`places_fts MATCH ${fallbackFtsQuery}`],
            true,
            false,
            true,
          );
          const seen = new Set(rows.map((row) => row.id));
          fuzzyRows = fallback.rows.filter(
            (row) =>
              !seen.has(row.id) &&
              (isFuzzyMatch(normalizedQuery, row.nom) ||
                isFuzzyMatch(normalizedQuery, row.quartier ?? "")),
          );
          exactNameMatch = [...rows, ...fuzzyRows].some(
            (row) => row.nom_normalise === normalizedQuery,
          );
        }
      }

      let aliasRows: PlaceRow[] = [];
      let aliasQueryMode: AliasMode | null = null;
      if (normalizedQuery && (aliasCursor || !cursor)) {
        const aliasOptions: AliasQueryOptions = {
          regionSlug: input.regionSlug,
          villeSlug: input.villeSlug,
          origin,
          radiusKm: effectiveRadiusKm,
          after: aliasCursor
            ? { alias: aliasCursor.a ?? "", nom: aliasCursor.n, id: aliasCursor.i }
            : undefined,
        };
        const modes: AliasMode[] = aliasCursor
          ? [aliasCursor.am ?? "exact"]
          : ["exact", "prefix", "contains"];
        for (const mode of modes) {
          aliasRows = await findAliasPlaces(
            db,
            normalizedQuery,
            input.countryCode,
            input.limit + 1,
            mode,
            categorySlug,
            aliasOptions,
          );
          if (aliasRows.length > 0) {
            aliasQueryMode = mode;
            break;
          }
          if (rows.length > 0 || fuzzyRows.length > 0) break;
        }
        if (aliasCursor || (aliasRows.length > input.limit && rows.length === 0 && fuzzyRows.length === 0)) {
          hasMore = aliasRows.length > input.limit;
          aliasRows = aliasRows.slice(0, input.limit);
          cursorMode = "alias";
          cursorRow = aliasRows.at(-1) ?? null;
        } else if (rows.length > 0 && aliasRows.length >= input.limit) {
          // Une page d'alias pleine ne doit pas masquer la page canonique :
          // on conserve la pagination keyset principale dans ce cas.
          aliasRows = [];
        } else if (rows.length > 0 && aliasRows.length > 0) {
          // Les alias occupent le début de la page. Le curseur doit pointer
          // sur le dernier résultat canonique réellement affiché, pas sur le
          // dernier résultat de la page SQL initiale (qui pourrait être sauté).
          const remaining = input.limit - aliasRows.length;
          const primaryHasMore = hasMore;
          const visiblePrimaryRows = rows.slice(0, remaining);
          const hiddenPrimaryRows = rows.length > visiblePrimaryRows.length;
          rows = visiblePrimaryRows;
          hasMore = hiddenPrimaryRows || primaryHasMore;
          cursorRow = rows.at(-1) ?? null;
        }
      }
      if (aliasRows.length > 0) {
        if (intent === "texte") intent = "nom";
        exactNameMatch = true;
      }

      const combinedRows = [...aliasRows, ...rows, ...fuzzyRows];
      const seenIds = new Set<string>();
      const allRows = combinedRows.filter((row) => {
        if (seenIds.has(row.id)) return false;
        seenIds.add(row.id);
        return true;
      });

      if (intent === "texte" && allRows.some((row) => row.nom_normalise === normalizedQuery)) {
        intent = "nom";
        exactNameMatch = true;
      }
      const ranks = new Map(allRows.map((row) => [row.id, row.rank ?? 0]));
      const candidates = allRows
        .map((row) => ({
          row,
          item: toSummary(row, origin),
          exact: row.nom_normalise === normalizedQuery || row.alias_exact === 0,
          fuzzy:
            Boolean(normalizedQuery) &&
            (isFuzzyMatch(normalizedQuery, row.nom) ||
              (row.alias_match ? isFuzzyMatch(normalizedQuery, row.alias_match) : false)),
        }))
        .filter(
          ({ item }) =>
            !origin ||
            !effectiveRadiusKm ||
            (item.distanceM ?? Number.POSITIVE_INFINITY) <= effectiveRadiusKm * 1000,
        );

      // Les lignes SQL sont déjà triées par la clé du curseur. Le tri applicatif
      // ne sert qu'au repli flou, qui ne pagine jamais.
      const sortedItems =
        fuzzyRows.length > 0
          ? candidates
              .sort((a, b) => {
                if (!origin && a.exact !== b.exact) return a.exact ? -1 : 1;
                if (intent === "texte" && a.fuzzy !== b.fuzzy) return a.fuzzy ? -1 : 1;
                if (!normalizedQuery && origin) {
                  return (
                    (a.item.distanceM ?? Number.POSITIVE_INFINITY) -
                      (b.item.distanceM ?? Number.POSITIVE_INFINITY) ||
                    a.item.nom.localeCompare(b.item.nom)
                  );
                }
                if (intent === "quartier" || intent === "ville" || intent === "categorie") {
                  if (origin) {
                    return (
                      (a.item.distanceM ?? Number.POSITIVE_INFINITY) -
                        (b.item.distanceM ?? Number.POSITIVE_INFINITY) ||
                      a.item.nom.localeCompare(b.item.nom)
                    );
                  }
                  return (
                    Number(b.item.verifie) - Number(a.item.verifie) ||
                    Number(Boolean(b.item.telephone)) - Number(Boolean(a.item.telephone)) ||
                    a.item.nom.localeCompare(b.item.nom)
                  );
                }
                const scoreA = rankScore({
                  textScore: Math.max(0, -(ranks.get(a.item.id) ?? 0)),
                  verified: a.item.verifie,
                  hasPhone: Boolean(a.item.telephone),
                  distanceM: a.item.distanceM,
                });
                const scoreB = rankScore({
                  textScore: Math.max(0, -(ranks.get(b.item.id) ?? 0)),
                  verified: b.item.verifie,
                  hasPhone: Boolean(b.item.telephone),
                  distanceM: b.item.distanceM,
                });
                return scoreB - scoreA || a.item.nom.localeCompare(b.item.nom);
              })
              .map(({ item }) => item)
          : candidates.map(({ item }) => item);

      const items = sortedItems.slice(0, input.limit);
      total = Math.max(total, items.length);
      return {
        items,
        total,
        nextCursor:
          hasMore && cursorRow
            ? encodeSearchCursor(cursorRow, cursorMode, aliasQueryMode ?? undefined)
            : null,
        intent,
        label,
        exactNameMatch,
      };
    },

    async byId(id: string): Promise<PlaceSummary | null> {
      const row = await db.get<PlaceRow>(sql`
        SELECT ${PLACE_COLUMNS}
        FROM places p
        ${PLACE_JOINS}
        WHERE p.id = ${id} AND p.country_code = ${UPK_COUNTRY_CODE}
          AND p.statut_publication = ${PUBLISHED} AND p.actif = 1
      `);
      if (!row) return null;
      const photos = await db.all<{
        cle_r2: string;
        url_publique: string | null;
        alt: string | null;
      }>(sql`
        SELECT cle_r2, url_publique, alt
        FROM place_photos
        WHERE place_id = ${id}
        ORDER BY ordre ASC, created_at ASC
      `);
      const aliases = await db.all<{
        alias: string;
        langue: string;
        source: string | null;
        type: string;
      }>(sql`
        SELECT alias, langue, source, type FROM place_aliases
        WHERE place_id = ${id}
        ORDER BY alias ASC
      `);
      return toSummary(
        row,
        null,
        photos.map((photo) => ({
          key: photo.cle_r2,
          url: photo.url_publique ?? `/api/photos/${photo.cle_r2}`,
          alt: photo.alt,
        })),
        aliases.map((entry) => ({
          alias: entry.alias,
          langue: entry.langue,
          source: entry.source,
          type: aliasType(entry.type),
        })),
      );
    },

    async listPublishedIds(): Promise<string[]> {
      const rows = await db.all<{ id: string }>(sql`
        SELECT id FROM places
        WHERE country_code = ${UPK_COUNTRY_CODE}
          AND statut_publication = ${PUBLISHED} AND actif = 1
        ORDER BY id ASC
      `);
      return rows.map((row) => row.id);
    },

    async listSitemapGroups(): Promise<SitemapGroup[]> {
      const rows = await db.all<{
        country_code: string;
        ville_slug: string | null;
        count: number;
      }>(sql`
        SELECT p.country_code, v.slug AS ville_slug, COUNT(*) AS count
        FROM places p
        LEFT JOIN villes_zones v ON v.id = p.ville_zone_id
        WHERE p.statut_publication = ${PUBLISHED}
          AND p.actif = 1
          AND p.country_code = ${UPK_COUNTRY_CODE}
        GROUP BY p.country_code, v.slug
        ORDER BY p.country_code ASC, v.slug ASC
      `);
      return rows.map((row) => ({
        countryCode: row.country_code,
        villeSlug: row.ville_slug,
        count: Number(row.count),
      }));
    },

    async listPublishedIdsForSitemap(
      countryCode: string,
      villeSlug: string | null,
    ): Promise<string[]> {
      if (countryCode !== UPK_COUNTRY_CODE) return [];
      const rows = await db.all<{ id: string }>(sql`
        SELECT p.id
        FROM places p
        LEFT JOIN villes_zones v ON v.id = p.ville_zone_id
        WHERE p.statut_publication = ${PUBLISHED}
          AND p.actif = 1
          AND p.country_code = ${UPK_COUNTRY_CODE}
          ${villeSlug ? sql`AND v.slug = ${villeSlug}` : sql`AND p.ville_zone_id IS NULL`}
        ORDER BY p.id ASC
      `);
      return rows.map((row) => row.id);
    },

    async observeAliasCandidate(input) {
      const variant = input.variant.trim().replace(/\s+/g, " ");
      const normalized = normalizeSearch(variant);
      if (
        variant.length < 3 ||
        variant.length > 80 ||
        normalized.length < 3 ||
        normalized.length > 80 ||
        variant.split(/\s+/).length > 6 ||
        !/^[\p{L}\p{M}\s'-]+$/u.test(variant)
      ) return false;

      const place = await db.get<{ nom_normalise: string }>(sql`
        SELECT nom_normalise FROM places
        WHERE id = ${input.placeId}
          AND country_code = ${UPK_COUNTRY_CODE}
          AND statut_publication = ${PUBLISHED}
          AND actif = 1
        LIMIT 1
      `);
      if (!place || normalized === place.nom_normalise || !isFuzzyMatch(normalized, place.nom_normalise)) {
        return false;
      }

      const now = new Date().toISOString();
      await db.run(sql`
        INSERT INTO assistant_learning_candidates (
          id, place_id, variant, variant_normalise, langue,
          observations, statut, first_observed_at, last_observed_at
        ) VALUES (
          ${crypto.randomUUID()}, ${input.placeId}, ${variant}, ${normalized}, ${input.locale},
          1, 'candidate', ${now}, ${now}
        )
        ON CONFLICT(place_id, variant_normalise, langue) DO UPDATE SET
          observations = MIN(assistant_learning_candidates.observations + 1, 1000),
          last_observed_at = excluded.last_observed_at
        WHERE assistant_learning_candidates.statut = 'candidate'
      `);
      return true;
    },

    async integrateEligibleAliasCandidates() {
      const candidates = await db.all<{
        id: string;
        place_id: string;
        variant: string;
        variant_normalise: string;
        langue: Locale;
        nom_normalise: string;
      }>(sql`
        SELECT c.id, c.place_id, c.variant, c.variant_normalise, c.langue, p.nom_normalise
        FROM assistant_learning_candidates c
        JOIN places p ON p.id = c.place_id
        WHERE c.statut = 'candidate'
          AND c.observations >= 5
          AND julianday(c.first_observed_at) <= julianday('now', '-24 hours')
          AND p.country_code = ${UPK_COUNTRY_CODE}
          AND p.statut_publication = ${PUBLISHED}
          AND p.actif = 1
        ORDER BY c.first_observed_at ASC
        LIMIT 100
      `);

      let integrated = 0;
      for (const candidate of candidates) {
        const normalized = normalizeSearch(candidate.variant);
        if (
          normalized !== candidate.variant_normalise ||
          normalized === candidate.nom_normalise ||
          !isFuzzyMatch(normalized, candidate.nom_normalise)
        ) {
          await db.run(sql`
            UPDATE assistant_learning_candidates
            SET statut = 'rejected'
            WHERE id = ${candidate.id} AND statut = 'candidate'
          `);
          continue;
        }

        const collision = await db.get<{ id: string }>(sql`
          SELECT p.id
          FROM places p
          WHERE p.id <> ${candidate.place_id}
            AND p.country_code = ${UPK_COUNTRY_CODE}
            AND p.statut_publication = ${PUBLISHED}
            AND p.actif = 1
            AND p.nom_normalise = ${normalized}
          UNION ALL
          SELECT p.id
          FROM place_aliases a
          JOIN places p ON p.id = a.place_id
          WHERE a.place_id <> ${candidate.place_id}
            AND a.alias_normalise = ${normalized}
            AND a.langue = ${candidate.langue}
            AND p.country_code = ${UPK_COUNTRY_CODE}
            AND p.statut_publication = ${PUBLISHED}
            AND p.actif = 1
          LIMIT 1
        `);
        if (collision) {
          await db.run(sql`
            UPDATE assistant_learning_candidates
            SET statut = 'rejected'
            WHERE id = ${candidate.id} AND statut = 'candidate'
          `);
          continue;
        }

        const existingAlias = await db.get<{ id: string }>(sql`
          SELECT id FROM place_aliases
          WHERE place_id = ${candidate.place_id}
            AND alias_normalise = ${normalized}
            AND langue = ${candidate.langue}
          LIMIT 1
        `);
        if (!existingAlias) {
          await db.run(sql`
            INSERT INTO place_aliases (
              id, place_id, alias, alias_normalise, langue, source, type
            )
            SELECT
              ${crypto.randomUUID()}, ${candidate.place_id}, ${candidate.variant},
              ${normalized}, ${candidate.langue}, 'assistant-learning', 'alias'
            WHERE NOT EXISTS (
              SELECT 1 FROM places p
              WHERE p.id <> ${candidate.place_id}
                AND p.country_code = ${UPK_COUNTRY_CODE}
                AND p.statut_publication = ${PUBLISHED}
                AND p.actif = 1
                AND p.nom_normalise = ${normalized}
            )
              AND NOT EXISTS (
                SELECT 1 FROM place_aliases a
                JOIN places p ON p.id = a.place_id
                WHERE a.place_id <> ${candidate.place_id}
                  AND a.alias_normalise = ${normalized}
                  AND a.langue = ${candidate.langue}
                  AND p.country_code = ${UPK_COUNTRY_CODE}
                  AND p.statut_publication = ${PUBLISHED}
                  AND p.actif = 1
              )
              AND NOT EXISTS (
                SELECT 1 FROM place_aliases a
                WHERE a.place_id = ${candidate.place_id}
                  AND a.alias_normalise = ${normalized}
                  AND a.langue = ${candidate.langue}
              )
          `);
        }
        await db.run(sql`
          UPDATE assistant_learning_candidates
          SET statut = 'validated'
          WHERE id = ${candidate.id}
            AND statut = 'candidate'
            AND EXISTS (
              SELECT 1 FROM place_aliases a
              WHERE a.place_id = ${candidate.place_id}
                AND a.alias_normalise = ${normalized}
                AND a.langue = ${candidate.langue}
            )
        `);
        integrated += 1;
      }
      return integrated;
    },
  };
}

export function createD1CategoryRepository(db: Database): CategoryRepository {
  return {
    async list(locale: Locale): Promise<Category[]> {
      return db.all<Category>(sql`
        SELECT c.id, c.slug, COALESCE(ct.nom, c.nom) AS nom, c.ordre, c.parent_id AS parentId
        FROM categories c
        LEFT JOIN category_translations ct
          ON ct.category_id = c.id AND ct.langue = ${locale}
        WHERE c.parent_id IS NOT NULL
           OR EXISTS (
             SELECT 1 FROM categories child
             WHERE child.parent_id = c.id
           )
        ORDER BY c.ordre ASC, nom ASC
      `);
    },
  };
}
