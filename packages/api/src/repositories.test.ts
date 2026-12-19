import { readFileSync } from "node:fs";
import { schema, type Database } from "@upk/db";
import Sqlite from "better-sqlite3";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { describe, expect, it } from "vitest";
import { createD1CategoryRepository, createD1PlaceRepository } from "./repositories";

function createTestDb() {
  const sqlite = new Sqlite(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const migration = new URL("../../db/migrations/0001_init.sql", import.meta.url);
  sqlite.exec(readFileSync(migration, "utf8"));
  const geoMigration = new URL("../../db/migrations/0004_sahel_geo.sql", import.meta.url);
  sqlite.exec(readFileSync(geoMigration, "utf8"));
  const searchIndexes = new URL("../../db/migrations/0010_search_indexes.sql", import.meta.url);
  sqlite.exec(readFileSync(searchIndexes, "utf8"));
  const aliasesIndex = new URL("../../db/migrations/0015_place_aliases_index.sql", import.meta.url);
  sqlite.exec(readFileSync(aliasesIndex, "utf8"));
  const aliasType = new URL("../../db/migrations/0016_place_alias_type.sql", import.meta.url);
  sqlite.exec(readFileSync(aliasType, "utf8"));

  const geoNames = new URL("../../db/migrations/0031_geo_name_translations.sql", import.meta.url);
  sqlite.exec(readFileSync(geoNames, "utf8"));
  const assistantLearning = new URL("../../db/migrations/0034_assistant_learning_candidates.sql", import.meta.url);
  sqlite.exec(readFileSync(assistantLearning, "utf8"));
  // The locality migration references the legacy arrondissement table, which is not part of the baseline migrations.
  sqlite.exec("CREATE TABLE arrondissements (id TEXT PRIMARY KEY)");
  const localityMigration = new URL("../../db/migrations/0039_hot_niger_localities.sql", import.meta.url);
  sqlite.exec(readFileSync(localityMigration, "utf8"));

  const db = drizzle(sqlite, { schema });
  const now = new Date().toISOString();
  const insertCategory = sqlite.prepare(
    "INSERT INTO categories (id, nom, slug, ordre, created_at) VALUES (?, ?, ?, ?, ?)",
  );
  insertCategory.run("cat_pharmacie", "Pharmacie", "pharmacie", 0, now);
  insertCategory.run("cat_ecole", "École", "ecole", 1, now);
  insertCategory.run("cat_banque_vide", "Banque", "banque", 2, now);
  sqlite.prepare(
    "INSERT INTO categories (id, nom, slug, icone, ordre, parent_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run("grp-sante", "Santé", "rubrique-sante", "heart-pulse", 1, null, now);
  sqlite.prepare("UPDATE categories SET parent_id = ? WHERE id = ?").run("grp-sante", "cat_pharmacie");
  sqlite.prepare(
    "INSERT INTO categories (id, nom, slug, icone, ordre, parent_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run("cat-clinique", "Clinique", "clinique", "hospital", 2, "grp-sante", now);

  const insertPlace = sqlite.prepare(`
    INSERT INTO places (
      id, nom, nom_normalise, category_id, quartier, latitude, longitude,
      telephone, telephone_normalise, country_code, statut_publication, statut_verification,
      source, langue, actif, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valide', ?, 'test', 'fr', 1, ?, ?)
  `);
  insertPlace.run(
    "p1",
    "Pharmacie du Plateau",
    "pharmacie du plateau",
    "cat_pharmacie",
    "Plateau",
    13.511,
    2.112,
    "+22790000001",
    "+22790000001",
    "NE",
    "source_fiable",
    now,
    now,
  );
  insertPlace.run(
    "p2",
    "École primaire Bobiel",
    "ecole primaire bobiel",
    "cat_ecole",
    "Bobiel",
    13.52,
    2.12,
    null,
    null,
    "NE",
    "a_verifier",
    now,
    now,
  );
  insertPlace.run(
    "p3",
    "صيدلية النور",
    "صيدليه النور",
    "cat_pharmacie",
    "Yantala",
    13.53,
    2.13,
    null,
    null,
    "NE",
    "a_verifier",
    now,
    now,
  );
  insertPlace.run(
    "p4",
    "Pharmacie lointaine de test",
    "pharmacie lointaine de test",
    "cat_pharmacie",
    "Agadez",
    16.97,
    7.98,
    null,
    null,
    null,
    "source_fiable",
    now,
    now,
  );

  sqlite.exec(`
    INSERT INTO regions (id, nom, slug, country_code) VALUES ('r1', 'Niamey', 'niamey', 'NE');
    INSERT INTO departements (id, region_id, nom, slug) VALUES ('d1', 'r1', 'Niamey', 'niamey');
    INSERT INTO communes (id, departement_id, nom, slug) VALUES ('c1', 'd1', 'Niamey', 'niamey');
    INSERT INTO villes_zones (id, commune_id, nom, slug, nom_normalise, latitude, longitude, country_code)
      VALUES ('v1', 'c1', 'Niamey', 'niamey', 'niamey', 13.51, 2.11, 'NE');
    INSERT INTO quartiers (id, ville_zone_id, commune_id, nom, slug, nom_normalise, latitude, longitude, source, created_at)
      VALUES ('q1', 'v1', 'c1', 'Plateau', 'plateau', 'plateau', 13.511, 2.112, 'test', '2026-01-01'),
             ('q2', 'v1', 'c1', 'Yantala', 'yantala', 'yantala', 13.53, 2.13, 'test', '2026-01-01');
    INSERT INTO geo_name_translations (entity_type, entity_id, langue, nom, source)
      VALUES ('region', 'r1', 'ar', 'نيامي (منطقة)', 'test'),
             ('ville', 'v1', 'ar', 'نيامي', 'test'),
             ('ville', 'v1', 'en', 'Niamey City', 'test'),
             ('quartier', 'q1', 'ar', 'بلاتو', 'test'),
             ('quartier', 'q1', 'en', 'Plateau District', 'test');
    INSERT INTO category_translations (category_id, langue, nom) VALUES ('cat_pharmacie', 'ar', 'صيدلية'), ('cat_pharmacie', 'en', 'Pharmacy');
    UPDATE places SET quartier_id = 'q1', region_id = 'r1', ville_zone_id = 'v1' WHERE id = 'p1';
    UPDATE places SET quartier_id = 'q2' WHERE id = 'p3';
    INSERT INTO place_aliases (id, place_id, alias, alias_normalise, langue, source, type)
      VALUES ('a1', 'p1', 'Comptoir de santé Plateau', 'comptoir de sante plateau', 'fr', 'test', 'alias'),
             ('a2', 'p1', 'Plateau Pharmacy', 'plateau pharmacy', 'en', 'test', 'alias'),
             ('a3', 'p3', 'صيدلية نور', 'صيدليه نور', 'ar', 'test', 'alias'),
             ('a5', 'p1', 'Dispensaire Central', 'dispensaire central', 'fr', 'test', 'alias'),
             ('a6', 'p3', 'Dispensaire Central', 'dispensaire central', 'fr', 'test', 'alias'),
             ('a7', 'p2', 'Relais Central', 'relais central', 'fr', 'test', 'alias'),
             ('a8', 'p3', 'Relais Central', 'relais central', 'fr', 'test', 'alias'),
             ('a9', 'p1', 'BOA', 'boa', 'fr', 'test', 'brand');
  `);

  sqlite.exec(`
    INSERT INTO localites_administratives (
      id, code_geographique, nom, nom_normalise, type_administratif,
      departement_nom_source, commune_nom_source, latitude, longitude,
      source, source_url, licence_source, dataset_version, importe_le
    ) VALUES
      ('loc_niamey', 'NE0001', 'Niamey', 'niamey', 'ville', 'Ville de Niamey', 'Niamey I', 13.524834, 2.109823, 'HOT / OpenStreetMap', 'https://www.openstreetmap.org/node/1', 'ODbL-1.0', '2026-12-01', '2026-12-19'),
      ('loc_niamey_far', 'NE0002', 'Niamey', 'niamey', 'village', 'Dosso', 'Tibiri', 13.8, 3.0, 'HOT / OpenStreetMap', 'https://www.openstreetmap.org/node/2', 'ODbL-1.0', '2026-12-01', '2026-12-19'),
      ('loc_tibiri', 'NE0003', 'Tibiri', 'tibiri', 'village', 'Dosso', 'Tibiri', 13.7, 3.1, 'HOT / OpenStreetMap', 'https://www.openstreetmap.org/node/3', 'ODbL-1.0', '2026-12-01', '2026-12-19');
    INSERT INTO localites_osm_details (
      localite_id, osm_type, osm_id, osm_place_type, region_code, region_name,
      departement_code, commune_code, geometry_type
    ) VALUES
      ('loc_niamey', 'node', '1', 'city', 'NE008', 'Niamey', 'NE008001', 'NE008001001', 'Point'),
      ('loc_niamey_far', 'node', '2', 'village', 'NE003', 'Dosso', 'NE003001', 'NE003001001', 'Point'),
      ('loc_tibiri', 'node', '3', 'village', 'NE003', 'Dosso', 'NE003001', 'NE003001001', 'Point');
  `);

  return db;
}

describe("repositories D1", () => {
  const db = createTestDb();
  const places = createD1PlaceRepository(db as unknown as Database);
  const categories = createD1CategoryRepository(db as unknown as Database);

  it("recherche les localités sans les mélanger aux établissements et classe par distance", async () => {
    const result = await places.searchLocalities({ q: "Niamey", lat: 13.5, lng: 2.1, limit: 10 });
    expect(result.map((locality) => locality.id)).toEqual(["loc_niamey", "loc_niamey_far"]);
    expect(result[0]).toMatchObject({ nom: "Niamey", type: "ville", commune: "Niamey I" });
  });

  it("recherche une localité par fragment de nom", async () => {
    const result = await places.searchLocalities({ q: "biri", lat: 13.5, lng: 2.1, limit: 10 });
    expect(result.map((locality) => locality.id)).toContain("loc_tibiri");
  });

  it("retourne toutes les sous-catégories même sans lieu publié", async () => {
    const listed = await categories.list("fr");
    const health = listed.filter((category) => category.parentId === "grp-sante");
    expect(listed.some((category) => category.slug === "rubrique-sante")).toBe(true);
    expect(health.map((category) => category.slug)).toEqual(
      expect.arrayContaining(["pharmacie", "clinique"]),
    );
    expect(listed.find((category) => category.slug === "clinique")?.parentId).toBe("grp-sante");
  });

  it("recherche latine via FTS5", async () => {
    const result = await places.search({ q: "pharmacie", limit: 20 });
    expect(result.items.map((place) => place.id)).toContain("p1");
    expect(result.total).toBeGreaterThanOrEqual(1);
  });

  it("privilégie le nom exact même si un autre lieu est plus proche", async () => {
    const result = await places.search({
      q: "Pharmacie du Plateau",
      lat: 13.53,
      lng: 2.13,
      limit: 20,
    });
    expect(result.intent).toBe("nom");
    expect(result.exactNameMatch).toBe(true);
    expect(result.items[0]?.id).toBe("p1");
  });

  it("classe du plus proche au plus lointain, même si un nom exact est plus loin", async () => {
    const distanceDb = createTestDb();
    const now = new Date().toISOString();
    for (const [id, nom, lat, lng] of [
      ["g_far", "Zorbo", 13.9, 2.5],
      ["g_mid", "Zorbo Alfa", 13.53, 2.13],
      ["g_near", "Zorbo Auto", 13.512, 2.113],
    ] as const) {
      distanceDb.run(sql`
        INSERT INTO places (
          id, nom, nom_normalise, category_id, latitude, longitude, country_code,
          statut_publication, statut_verification, source, langue, actif, created_at, updated_at
        ) VALUES (${id}, ${nom}, ${nom.toLowerCase()}, 'cat_pharmacie', ${lat}, ${lng}, 'NE',
          'valide', 'a_verifier', 'test', 'fr', 1, ${now}, ${now})`);
    }
    const repo = createD1PlaceRepository(distanceDb as unknown as Database);
    const origin = { lat: 13.511, lng: 2.112 };

    const found = await repo.search({ q: "zorbo", ...origin, limit: 20 });
    expect(found.items.map((place) => place.id)).toEqual(["g_near", "g_mid", "g_far"]);

    const suggested = await repo.suggest({ q: "zorbo", ...origin, limit: 6 });
    expect(suggested.map((place) => place.id)).toEqual(["g_near", "g_mid", "g_far"]);
  });

  it("garde un nom partagé dans la zone de la personne, mais retrouve un nom unique partout", async () => {
    const scopeDb = createTestDb();
    const now = new Date().toISOString();
    for (const [id, nom, lat, lng] of [
      ["s_near", "Atelier Dune", 13.52, 2.12],
      ["s_far", "Atelier Dune", 14.9, 8.0],
      ["u_far", "Atelier Rare", 14.9, 8.0],
    ] as const) {
      scopeDb.run(sql`
        INSERT INTO places (
          id, nom, nom_normalise, category_id, latitude, longitude, country_code,
          statut_publication, statut_verification, source, langue, actif, created_at, updated_at
        ) VALUES (${id}, ${nom}, ${nom.toLowerCase()}, 'cat_pharmacie', ${lat}, ${lng}, 'NE',
          'valide', 'a_verifier', 'test', 'fr', 1, ${now}, ${now})`);
    }
    const repo = createD1PlaceRepository(scopeDb as unknown as Database);
    const origin = { lat: 13.511, lng: 2.112 };

    const shared = await repo.search({ q: "atelier dune", ...origin, limit: 20 });
    expect(shared.items.map((place) => place.id)).toEqual(["s_near"]);

    const unique = await repo.search({ q: "atelier rare", ...origin, limit: 20 });
    expect(unique.items.map((place) => place.id)).toEqual(["u_far"]);
  });

  it("combine une catégorie et une ville", async () => {
    const result = await places.search({ q: "pharmacie à Niamey", limit: 20 });
    expect(result.intent).toBe("ville");
    expect(result.label).toBe("Niamey");
    expect(result.items.map((place) => place.id)).toEqual(["p1"]);
  });

  it("combine une catégorie fautive et une ville", async () => {
    const result = await places.search({ q: "farmacie à Niamey", limit: 20 });
    expect(result.intent).toBe("ville");
    expect(result.items.map((place) => place.id)).toEqual(["p1"]);
  });

  it("combine une catégorie et un quartier", async () => {
    const result = await places.search({ q: "pharmacie au Plateau", limit: 20 });
    expect(result.intent).toBe("quartier");
    expect(result.items.map((place) => place.id)).toEqual(["p1"]);
  });

  it("ne mélange pas le libellé de la catégorie avec le texte", async () => {
    const result = await places.search({
      q: "pharmacie",
      categorySlug: "ecole",
      limit: 20,
    });
    expect(result.label).toBeNull();
    expect(result.items.every((place) => place.categorieSlug === "ecole")).toBe(true);
  });

  it("ignore les modificateurs sans perdre la catégorie", async () => {
    const result = await places.search({ q: "pharmacie ouverte", limit: 20 });
    expect(result.intent).toBe("categorie");
    expect(result.label).toBe("Pharmacie");
    expect(result.items.map((place) => place.id)).toEqual(
      expect.arrayContaining(["p1", "p3"]),
    );
  });

  it("recherche un quartier sans le remplacer par la proximité", async () => {
    const result = await places.search({ q: "Yantala", lat: 13.511, lng: 2.112, limit: 20 });
    expect(result.intent).toBe("quartier");
    expect(result.items.map((place) => place.id)).toEqual(["p3"]);
  });

  it("suggère des lieux dès une lettre et tolère les fautes", async () => {
    const oneLetter = await places.suggest({ q: "p", limit: 6 });
    expect(oneLetter.map((place) => place.id)).toContain("p1");

    const prefix = await places.suggest({ q: "pha", limit: 6 });
    expect(prefix[0]?.id).toBe("p1");

    const typo = await places.suggest({ q: "farmacie", limit: 6 });
    expect(typo.map((place) => place.id)).toContain("p1");
  });

  it("suggère un lieu par son alias OSM", async () => {
    const result = await places.suggest({ q: "comptoir de sante", limit: 6 });
    expect(result[0]?.id).toBe("p1");
    expect(result[0]?.matchedAlias).toBe("Comptoir de santé Plateau");
    expect(result[0]?.matchedAliasLangue).toBe("fr");
    expect(result[0]?.matchedAliasType).toBe("alias");
  });

  it("recherche un alias exact et expose l'alias correspondant", async () => {
    const result = await places.search({ q: "comptoir de sante plateau", limit: 20 });
    expect(result.intent).toBe("nom");
    expect(result.exactNameMatch).toBe(true);
    expect(result.items[0]?.id).toBe("p1");
    expect(result.items[0]?.matchedAlias).toBe("Comptoir de santé Plateau");
    expect(result.items[0]?.matchedAliasLangue).toBe("fr");
    expect(result.items[0]?.matchedAliasType).toBe("alias");
  });

  it("distingue un alias de marque", async () => {
    const result = await places.search({ q: "boa", limit: 20 });
    expect(result.items[0]?.id).toBe("p1");
    expect(result.items[0]?.matchedAlias).toBe("BOA");
    expect(result.items[0]?.matchedAliasType).toBe("brand");
  });

  it("ne saute pas les résultats canoniques quand un alias partage la première page", async () => {
    const ids: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const result = await places.search({ q: "pharmacie", limit: 1, cursor });
      ids.push(...result.items.map((place) => place.id));
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    expect(ids).toContain("p1");
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("pagine les résultats trouvés uniquement par alias", async () => {
    const first = await places.search({ q: "dispensaire central", limit: 1 });
    expect(first.items).toHaveLength(1);
    expect(first.items[0]?.matchedAlias).toBe("Dispensaire Central");
    expect(first.nextCursor).not.toBeNull();

    const second = await places.search({
      q: "dispensaire central",
      limit: 1,
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    expect(second.items[0]?.id).not.toBe(first.items[0]?.id);
    expect(second.nextCursor).toBeNull();
  });

  it("pagine les alias par préfixe et sous-chaîne", async () => {
    for (const q of ["relais", "elais"]) {
      const first = await places.search({ q, limit: 1 });
      expect(first.items).toHaveLength(1);
      expect(first.items[0]?.matchedAlias).toBe("Relais Central");
      expect(first.nextCursor).not.toBeNull();
      const second = await places.search({ q, limit: 1, cursor: first.nextCursor ?? undefined });
      expect(second.items).toHaveLength(1);
      expect(second.items[0]?.id).not.toBe(first.items[0]?.id);
      expect(second.nextCursor).toBeNull();
    }
  });

  it("recherche un alias arabe normalisé", async () => {
    const result = await places.search({ q: "صيدلية نور", limit: 20 });
    expect(result.items.map((place) => place.id)).toContain("p3");
  });

  it("accepte une requête plus longue que la limite des motifs LIKE", async () => {
    const result = await places.search({
      q: "national hospital and university center of pneumo phtisiology",
      limit: 20,
    });
    expect(result.items).toEqual([]);
  });

  it("garde les alias dans le périmètre nigérien même si le client demande un pays inconnu", async () => {
    const ne = await places.search({
      q: "dispensaire central",
      countryCode: "NE",
      limit: 20,
    });
    const unknownCountry = await places.search({
      q: "dispensaire central",
      countryCode: "ZZ",
      limit: 20,
    });
    expect(ne.items.map((place) => place.id)).toEqual(["p1", "p3"]);
    expect(unknownCountry.items.map((place) => place.id)).toEqual(["p1", "p3"]);
  });

  it("suggère aussi les lieux d'une catégorie", async () => {
    const result = await places.suggest({ q: "pharmacie", limit: 6 });
    expect(result.map((place) => place.id)).toEqual(expect.arrayContaining(["p1", "p3"]));
  });

  it("ne dépasse jamais la limite après le repli flou", async () => {
    const result = await places.search({ q: "pharmachie du plateu", limit: 1 });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.id).toBe("p1");
  });

  it("tolère une faute de frappe", async () => {
    const result = await places.search({ q: "pharmachie du plateu", limit: 20 });
    expect(result.items.map((place) => place.id)).toContain("p1");
  });

  it("propose le nom exact sans remplacer le lieu recherché", async () => {
    const result = await places.search({ q: "pharmacie du plateu", limit: 20 });
    expect(result.intent).toBe("texte");
    expect(result.exactNameMatch).toBe(false);
    expect(result.items[0]?.nom).toBe("Pharmacie du Plateau");
  });

  it("reconnaît les catégories anglaises", async () => {
    const result = await places.search({ q: "pharmacy", limit: 20 });
    expect(result.intent).toBe("categorie");
    expect(result.items.map((place) => place.id)).toContain("p1");
  });

  it("tolère une faute sur un quartier sans changer l'intention", async () => {
    const result = await places.search({ q: "Yantalaa", limit: 20 });
    expect(result.intent).toBe("quartier");
    expect(result.items.map((place) => place.id)).toEqual(["p3"]);
  });

  it("ne liste pas tout le catalogue pour une requête sans jeton", async () => {
    const result = await places.search({ q: "...", limit: 20 });
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
  });

  it("recherche arabe normalisée", async () => {
    const result = await places.search({ q: "صيدلية", limit: 20 });
    expect(result.items.map((place) => place.id)).toContain("p3");
  });

  it("filtre par catégorie", async () => {
    const result = await places.search({ categorySlug: "ecole", limit: 20 });
    expect(result.items.map((place) => place.id)).toEqual(["p2"]);
  });

  it("conserve le comptage exact avec un filtre par région", async () => {
    const result = await places.search({ regionSlug: "niamey", limit: 20 });
    expect(result.items.map((place) => place.id)).toEqual(["p1"]);
    expect(result.total).toBe(1);
  });

  it("conserve le comptage exact avec un filtre par ville", async () => {
    const result = await places.search({ villeSlug: "niamey", limit: 20 });
    expect(result.items.map((place) => place.id)).toEqual(["p1"]);
    expect(result.total).toBe(1);
  });

  it("tronque après le tri par distance, pas avant", async () => {
    const result = await places.search({
      categorySlug: "pharmacie",
      lat: 13.511,
      lng: 2.112,
      limit: 1,
    });
    expect(result.items[0]?.id).toBe("p1");
  });

  it("calcule la distance et applique le rayon", async () => {
    const result = await places.search({ lat: 13.511, lng: 2.112, radiusKm: 1, limit: 20 });
    expect(result.items[0]?.id).toBe("p1");
    expect(result.items[0]?.distanceM).toBeLessThan(100);
    expect(
      result.items.every((place) => (place.distanceM ?? Number.POSITIVE_INFINITY) <= 1000),
    ).toBe(true);
  });

  it("élargit progressivement une recherche de proximité insuffisante", async () => {
    const expansionDb = createTestDb();
    const now = new Date().toISOString();
    expansionDb.run(sql`
      INSERT INTO places (
        id, nom, nom_normalise, category_id, latitude, longitude, country_code,
        statut_publication, statut_verification, source, langue, actif, created_at, updated_at
      ) VALUES ('p5', 'Pharmacie à 40 km', 'pharmacie a 40 km', 'cat_pharmacie',
        13.87, 2.112, 'NE', 'valide', 'a_verifier', 'test', 'fr', 1, ${now}, ${now})
    `);
    const repo = createD1PlaceRepository(expansionDb as unknown as Database);
    const result = await repo.search({
      categorySlug: "pharmacie",
      lat: 13.511,
      lng: 2.112,
      limit: 20,
    });
    expect(result.items.map((place) => place.id)).toContain("p5");
    expect(result.items.every((place) => (place.distanceM ?? Infinity) <= 100_000)).toBe(true);
  });

  it("classe les résultats du plus proche au plus éloigné sans sortir du rayon", async () => {
    const result = await places.search({ lat: 13.53, lng: 2.13, limit: 20 });
    expect(result.items.map((place) => place.id)).toEqual(["p3", "p2", "p1"]);
    expect(result.items.some((place) => place.id === "p4")).toBe(false);
    const distances = result.items.map((place) => place.distanceM ?? Number.POSITIVE_INFINITY);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(distances.every((distance) => distance <= 25_000)).toBe(true);
  });

  it("n'élargit pas automatiquement la recherche au-delà du rayon demandé", async () => {
    const result = await places.search({
      categorySlug: "pharmacie",
      lat: 13.511,
      lng: 2.112,
      radiusKm: 1,
      limit: 20,
    });
    expect(result.items.map((place) => place.id)).toEqual(["p1"]);
  });

  it("borne une recherche textuelle GPS au rayon par défaut", async () => {
    const result = await places.search({
      q: "pharmacie",
      lat: 13.53,
      lng: 2.13,
      limit: 20,
    });
    expect(result.items.map((place) => place.id)).toEqual(["p3", "p1"]);
    expect(result.items.some((place) => place.id === "p4")).toBe(false);
  });

  it("respecte un rayon explicite plus large", async () => {
    const result = await places.search({
      lat: 13.511,
      lng: 2.112,
      radiusKm: 1000,
      limit: 20,
    });
    // Le rayon s'élargit, mais le pays de la personne reste la limite.
    expect(result.items.map((place) => place.id)).toContain("p3");
    expect(result.items.map((place) => place.id)).not.toContain("p4");
  });

  it("filtre les résultats par pays", async () => {
    const ne = await places.search({ q: "pharmacie", countryCode: "NE", limit: 20 });
    expect(ne.items.map((place) => place.id)).toEqual(expect.arrayContaining(["p1", "p3"]));
    expect(ne.items.some((place) => place.id === "p4")).toBe(false);

    const unknownCountry = await places.search({ q: "pharmacie", countryCode: "ZZ", limit: 20 });
    expect(unknownCountry.items.map((place) => place.id)).toEqual(expect.arrayContaining(["p1", "p3"]));
  });

  it("conserve le catalogue nigérien lorsque le GPS est hors de la zone couverte", async () => {
    const result = await places.search({
      q: "pharmacie à Niamey",
      lat: 0,
      lng: 0,
      limit: 20,
    });
    expect(result.items.map((place) => place.id)).toContain("p1");
  });

  it("filtre les suggestions par pays", async () => {
    const result = await places.suggest({ q: "pharmacie", countryCode: "ZZ", limit: 6 });
    expect(result.map((place) => place.id)).toEqual(expect.arrayContaining(["p1", "p3"]));
  });

  it("limite la lecture GPS aux lieux proches sans compter tout le catalogue", async () => {
    const result = await places.search({ lat: 13.53, lng: 2.13, limit: 1 });
    expect(result.items.map((place) => place.id)).toEqual(["p3"]);
    expect(result.total).toBeGreaterThanOrEqual(1);
    expect(result.nextCursor).not.toBeNull();
  });

  it("pagine en keyset sans doublon ni saut", async () => {
    const ids: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const result = await places.search({ countryCode: "NE", limit: 1, cursor });
      ids.push(...result.items.map((place) => place.id));
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual(["p1", "p2", "p3"]);
  });

  it("pagine en keyset une recherche FTS", async () => {
    const ids: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const result = await places.search({ q: "pharmacie", countryCode: "NE", limit: 1, cursor });
      ids.push(...result.items.map((place) => place.id));
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(["p1", "p3"]));
  });

  it("pagine correctement une recherche FTS combinée au GPS", async () => {
    const ids: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const result = await places.search({
        q: "pharmacie",
        lat: 13.53,
        lng: 2.13,
        limit: 1,
        cursor,
      });
      ids.push(...result.items.map((place) => place.id));
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(["p1", "p3"]));
  });

  it("pagine en keyset une recherche géographique", async () => {
    const ids: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const result = await places.search({ lat: 13.53, lng: 2.13, limit: 1, cursor });
      ids.push(...result.items.map((place) => place.id));
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids[0]).toBe("p3");
  });

  it("lit un lieu par identifiant avec ses alias", async () => {
    const place = await places.byId("p1");
    expect(place?.nom).toBe("Pharmacie du Plateau");
    expect(place?.aliases).toEqual([
      { alias: "BOA", langue: "fr", source: "test", type: "brand" },
      { alias: "Comptoir de santé Plateau", langue: "fr", source: "test", type: "alias" },
      { alias: "Dispensaire Central", langue: "fr", source: "test", type: "alias" },
      { alias: "Plateau Pharmacy", langue: "en", source: "test", type: "alias" },
    ]);
  });

  it("ne lit jamais de lieux non rattachés au Niger, quelle que soit la position ou le filtre demandé", async () => {
    const countryDb = createTestDb();
    countryDb.run(sql`UPDATE places SET country_code = NULL WHERE id = 'p4'`);
    const scoped = createD1PlaceRepository(countryDb as unknown as Database);

    const inNiger = await scoped.search({ q: "pharmacie", lat: 13.511, lng: 2.112, limit: 20 });
    expect(inNiger.items.map((place) => place.id)).toContain("p1");
    expect(inNiger.items.map((place) => place.id)).not.toContain("p4");

    const suggestedInNiger = await scoped.suggest({
      q: "aaa",
      lat: 13.511,
      lng: 2.112,
      limit: 6,
    });
    expect(suggestedInNiger.map((place) => place.id)).not.toContain("p4");

    const outsideNiger = await scoped.search({ q: "pharmacie", lat: 0, lng: 0, limit: 20 });
    expect(outsideNiger.items.map((place) => place.id)).not.toContain("p4");

    // Un filtre client ne peut jamais élargir le périmètre national.
    const requestedUnknownCountry = await scoped.search({ q: "pharmacie", countryCode: "ZZ", limit: 20 });
    expect(requestedUnknownCountry.items.map((place) => place.id)).not.toContain("p4");

    const anywhere = await scoped.search({ q: "pharmacie", limit: 20 });
    expect(anywhere.items.map((place) => place.id)).not.toContain("p4");
  });

  it("lit un lieu par identifiant", async () => {
    expect((await places.byId("p1"))?.nom).toBe("Pharmacie du Plateau");
    expect(await places.byId("absent")).toBeNull();
  });

  it("enregistre uniquement une variante floue d'un lieu publié au Niger", async () => {
    const recorded = await places.observeAliasCandidate({
      placeId: "p1",
      variant: "Pharmacie du Plateu",
      locale: "fr",
    });
    expect(recorded).toBe(true);
    const candidate = await db.get<{ observations: number; statut: string; variant: string }>(sql`
      SELECT observations, statut, variant
      FROM assistant_learning_candidates
      WHERE place_id = 'p1'
    `);
    expect(candidate).toEqual({ observations: 1, statut: "candidate", variant: "Pharmacie du Plateu" });

    expect(await places.observeAliasCandidate({
      placeId: "p1",
      variant: "nom@example.com",
      locale: "fr",
    })).toBe(false);
    expect(await places.observeAliasCandidate({
      placeId: "p4",
      variant: "Pharmacie lointaine de test",
      locale: "fr",
    })).toBe(false);
  });

  it("intègre automatiquement une variante après cinq observations étalées sur 24 heures", async () => {
    const integrationDb = createTestDb();
    const repository = createD1PlaceRepository(integrationDb as unknown as Database);
    await repository.observeAliasCandidate({
      placeId: "p1",
      variant: "Pharmacie du Plateu",
      locale: "fr",
    });
    integrationDb.run(sql`
      UPDATE assistant_learning_candidates
      SET observations = 5,
          first_observed_at = datetime('now', '-25 hours'),
          last_observed_at = datetime('now')
      WHERE place_id = 'p1'
    `);

    expect(await repository.integrateEligibleAliasCandidates()).toBe(1);
    const alias = await integrationDb.get<{ alias: string; source: string; type: string }>(sql`
      SELECT alias, source, type FROM place_aliases
      WHERE place_id = 'p1' AND alias_normalise = 'pharmacie du plateu'
    `);
    expect(alias).toEqual({
      alias: "Pharmacie du Plateu",
      source: "assistant-learning",
      type: "alias",
    });
    const candidate = await integrationDb.get<{ statut: string }>(sql`
      SELECT statut FROM assistant_learning_candidates WHERE place_id = 'p1'
    `);
    expect(candidate?.statut).toBe("validated");
    expect(await repository.integrateEligibleAliasCandidates()).toBe(0);
  });

  it("n'intègre pas une variante sous le seuil ou observée depuis moins de 24 heures", async () => {
    const integrationDb = createTestDb();
    const repository = createD1PlaceRepository(integrationDb as unknown as Database);
    await repository.observeAliasCandidate({
      placeId: "p1",
      variant: "Pharmacie du Plateu",
      locale: "fr",
    });
    integrationDb.run(sql`
      UPDATE assistant_learning_candidates
      SET observations = 4,
          first_observed_at = datetime('now', '-25 hours')
      WHERE place_id = 'p1'
    `);
    expect(await repository.integrateEligibleAliasCandidates()).toBe(0);

    integrationDb.run(sql`
      UPDATE assistant_learning_candidates
      SET observations = 5, first_observed_at = datetime('now', '-1 hour')
      WHERE place_id = 'p1'
    `);
    expect(await repository.integrateEligibleAliasCandidates()).toBe(0);
  });

  it("rejette automatiquement une variante qui entre en collision avec un autre lieu", async () => {
    const integrationDb = createTestDb();
    const repository = createD1PlaceRepository(integrationDb as unknown as Database);
    await repository.observeAliasCandidate({
      placeId: "p1",
      variant: "Pharmacie du Plateu",
      locale: "fr",
    });
    integrationDb.run(sql`
      INSERT INTO place_aliases (
        id, place_id, alias, alias_normalise, langue, source, type
      ) VALUES (
        'collision-alias', 'p2', 'Pharmacie du Plateu',
        'pharmacie du plateu', 'fr', 'test', 'alias'
      )
    `);
    integrationDb.run(sql`
      UPDATE assistant_learning_candidates
      SET observations = 5, first_observed_at = datetime('now', '-25 hours')
      WHERE place_id = 'p1'
    `);
    expect(await repository.integrateEligibleAliasCandidates()).toBe(0);
    const candidate = await integrationDb.get<{ statut: string }>(sql`
      SELECT statut FROM assistant_learning_candidates WHERE place_id = 'p1'
    `);
    expect(candidate?.statut).toBe("rejected");
    expect(await integrationDb.get(sql`
      SELECT id FROM place_aliases
      WHERE place_id = 'p1' AND alias_normalise = 'pharmacie du plateu'
    `)).toBeFalsy();
  });

  it("liste les catégories", async () => {
    const list = await categories.list("fr");
    expect(list.map((category) => category.slug)).toContain("pharmacie");
    expect(list.map((category) => category.slug)).not.toContain("banque");
  });

  it("liste les identifiants publiés", async () => {
    expect(await places.listPublishedIds()).toEqual(["p1", "p2", "p3"]);
  });

  it("traduit catégorie, ville et région selon la langue, sans rien inventer", async () => {
    const sample = { lat: 13.511, lng: 2.112, countryCode: "NE", limit: 10 } as const;
    const ar = await places.search({ ...sample, q: "Pharmacie du Plateau", locale: "ar" });
    const arPlace = ar.items.find((item) => item.id === "p1");
    expect(arPlace?.categorieNom).toBe("صيدلية");
    expect(arPlace?.ville).toBe("نيامي");
    expect(arPlace?.region).toBe("نيامي (منطقة)");
    expect(arPlace?.quartier).toBe("بلاتو");
    expect(arPlace?.nom).toBe("Pharmacie du Plateau");

    const en = await places.byId("p1", "en");
    expect(en?.categorieNom).toBe("Pharmacy");
    expect(en?.ville).toBe("Niamey City");
    expect(en?.region).toBe("Niamey"); // pas de traduction anglaise connue : nom d'origine
    expect(en?.quartier).toBe("Plateau District");

    const fr = await places.byId("p1", "fr");
    expect(fr?.categorieNom).toBe("Pharmacie");
    expect(fr?.ville).toBe("Niamey");
    expect(fr?.quartier).toBe("Plateau");
  });
});
