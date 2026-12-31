import { readFileSync } from "node:fs";
import { schema, type Database } from "@upk/db";
import Sqlite from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { describe, expect, it } from "vitest";
import {
  createD1AuditRepository,
  createD1ContributionRepository,
  createD1ModerationRepository,
  createD1RateLimitRepository,
  createD1ReportRepository,
} from "./contribution-repositories";
import { createD1PlaceRepository } from "./repositories";

function createTestDb() {
  const sqlite = new Sqlite(":memory:");
  sqlite.pragma("foreign_keys = ON");
  for (const file of [
    "0001_init.sql",
    "0002_auth.sql",
    "0003_contribution_moderation.sql",
    "0004_sahel_geo.sql",
    "0005_account_applications.sql",
    "0006_optional_moderator_gps.sql",
    "0010_search_indexes.sql",
    "0014_admin_boundaries.sql",
    "0016_place_alias_type.sql",
    "0018_moderator_supervision.sql",
    "0019_moderator_supervision_missions.sql",
    "0020_moderator_application_territory.sql",
    "0021_official_admin_territories.sql",
    "0028_place_supervisor_reviews.sql",
    "0036_moderator_direct_place_assignments.sql",
    "0037_unique_active_place_mission.sql",
    "0038_unique_active_place_owner.sql",
  ]) {
    const path = new URL(`../../db/migrations/${file}`, import.meta.url);
    sqlite.exec(readFileSync(path, "utf8"));
  }

  const now = new Date().toISOString();
  sqlite
    .prepare(
      "INSERT INTO countries (code, nom, phone_prefix, source, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run("NE", "Niger", "227", "test", now);

  const insertBoundary = (
    id: string,
    countryCode: string,
    level: string,
    code: string,
    name: string,
    parentId: string | null,
    minLon: number,
    minLat: number,
    maxLon: number,
    maxLat: number,
  ) => {
    sqlite
      .prepare(
        `INSERT INTO admin_boundaries (
          id, country_code, level, code, name, name_normalise, parent_id, geometry_json,
          bbox_min_lat, bbox_min_lon, bbox_max_lat, bbox_max_lon,
          source, licence, dataset_version, imported_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'test', 'test', '1', ?)`,
      )
      .run(
        id,
        countryCode,
        level,
        code,
        name,
        name.toLowerCase(),
        parentId,
        JSON.stringify({
          type: "Polygon",
          coordinates: [
            [
              [minLon, minLat],
              [maxLon, minLat],
              [maxLon, maxLat],
              [minLon, maxLat],
              [minLon, minLat],
            ],
          ],
        }),
        minLat,
        minLon,
        maxLat,
        maxLon,
        now,
      );
  };

  insertBoundary("ne-adm0", "NE", "ADM0", "NE", "Niger", null, 0, 12, 4, 16);
  insertBoundary("ne-adm1", "NE", "ADM1", "NE008", "Niamey", "ne-adm0", 2.0, 13.4, 2.2, 13.6);
  insertBoundary("ne-adm2", "NE", "ADM2", "NE008001", "Ville de Niamey", "ne-adm1", 2.05, 13.45, 2.15, 13.55);
  insertBoundary("ne-adm3", "NE", "ADM3", "NE008001001", "Niamey I", "ne-adm2", 2.1, 13.5, 2.12, 13.52);
  sqlite
    .prepare("INSERT INTO regions (id, nom, slug) VALUES (?, ?, ?)")
    .run("r_ne", "Niamey", "niamey");
  sqlite
    .prepare("INSERT INTO departements (id, region_id, nom, slug) VALUES (?, ?, ?, ?)")
    .run("d_ne", "r_ne", "Niamey", "niamey");
  sqlite
    .prepare("INSERT INTO communes (id, departement_id, nom, slug) VALUES (?, ?, ?, ?)")
    .run("c_ne", "d_ne", "Niamey", "niamey");
  sqlite
    .prepare("INSERT INTO villes_zones (id, commune_id, nom, slug) VALUES (?, ?, ?, ?)")
    .run("v_ne", "c_ne", "Niamey", "niamey");
  sqlite
    .prepare("UPDATE villes_zones SET country_code = ?, latitude = ?, longitude = ? WHERE id = ?")
    .run("NE", 13.511, 2.112, "v_ne");
  sqlite
    .prepare("INSERT INTO categories (id, nom, slug, ordre, created_at) VALUES (?, ?, ?, ?, ?)")
    .run("cat_pharmacie", "Pharmacie", "pharmacie", 0, now);
  sqlite
    .prepare(
      `INSERT INTO places (
        id, nom, nom_normalise, category_id, quartier, latitude, longitude,
        statut_publication, statut_verification, source, langue, actif,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'valide', 'source_fiable', 'test', 'fr', 1, ?, ?)`,
    )
    .run(
      "p1",
      "Pharmacie du Plateau",
      "pharmacie du plateau",
      "cat_pharmacie",
      "Plateau",
      13.511,
      2.112,
      now,
      now,
    );

  return { sqlite, db: drizzle(sqlite, { schema }) };
}

const contributionInput = {
  nom: "Pharmacie test",
  categorySlug: "pharmacie",
  countryCode: "NE" as const,
  quartier: "Plateau",
  latitude: 13.512,
  longitude: 2.113,
  gpsPrecisionM: 8,
  telephone: "90000001",
  langue: "fr" as const,
};

describe("repositories contribution et modération", () => {
  it("publie immédiatement une proposition avec le statut à vérifier", async () => {
    const { db, sqlite } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);
    const places = createD1PlaceRepository(db as unknown as Database);
    const moderation = createD1ModerationRepository(db as unknown as Database);

    const created = await contributions.create(contributionInput, {
      userId: null,
      contactEmail: "test@example.com",
      gpsPrecisionM: 8,
    });

    expect(created.id.startsWith("usr_")).toBe(true);
    expect(created.submissionToken.length).toBeGreaterThan(20);
    const storedMetadata = JSON.parse(
      (sqlite.prepare("SELECT metadata FROM places WHERE id = ?").get(created.id) as { metadata: string }).metadata,
    ) as { submissionTokenHash?: string; submissionToken?: string };
    expect(storedMetadata.submissionTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedMetadata.submissionToken).toBeUndefined();
    await expect(
      contributions.verifySubmission(created.id, created.submissionToken),
    ).resolves.toBe(true);
    await expect(contributions.verifySubmission(created.id, "mauvais")).resolves.toBe(false);
    await expect(places.byId(created.id)).resolves.toMatchObject({ id: created.id, verifie: false });
    const visibleOnMap = await places.mapPlaces({
      south: 13.5, west: 2.1, north: 13.6, east: 2.2, limit: 100,
    });
    expect(visibleOnMap.some((place) => place.id === created.id)).toBe(true);

    const pending = await moderation.listPending();
    expect(pending.map((place) => place.id)).toContain(created.id);
    expect(pending.find((place) => place.id === created.id)?.contactEmail).toBe(
      "test@example.com",
    );
    expect(pending.find((place) => place.id === created.id)?.admin).toMatchObject({
      country: { code: "NE", name: "Niger" },
      adm1: { code: "NE008", name: "Niamey" },
      adm2: { code: "NE008001", name: "Ville de Niamey" },
      adm3: { code: "NE008001001", name: "Niamey I" },
    });
  });

  it("continue à vérifier les jetons historiques stockés en clair", async () => {
    const { db, sqlite } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);
    const token = "ancien-jeton-historique";
    const created = await contributions.create(contributionInput, { userId: null });
    sqlite.prepare("UPDATE places SET metadata = ? WHERE id = ?").run(
      JSON.stringify({ submissionToken: token, admin: {} }),
      created.id,
    );
    await expect(contributions.verifySubmission(created.id, token)).resolves.toBe(true);
  });

  it("n'envoie jamais en modération une boutique professionnelle publiée", async () => {
    const { db, sqlite } = createTestDb();
    const moderation = createD1ModerationRepository(db as unknown as Database);
    const now = new Date().toISOString();
    sqlite.prepare(`
      INSERT INTO places (
        id, nom, nom_normalise, category_id, latitude, longitude,
        statut_publication, statut_verification, source, country_code, langue, actif, created_at, updated_at
      ) VALUES ('pro_store_2', 'Deuxième boutique', 'deuxieme boutique', 'cat_pharmacie', 13.512, 2.113,
        'valide', 'a_verifier', 'professional', 'NE', 'fr', 1, ?, ?)
    `).run(now, now);
    expect((await moderation.listPending()).map((place) => place.id)).not.toContain("pro_store_2");
    expect((await moderation.listPendingPage({ page: 1, pageSize: 50 })).items.map((place) => place.id)).not.toContain("pro_store_2");
    await expect(moderation.findPending("pro_store_2")).resolves.toBeNull();
  });

  it("rend les fiches OpenStreetMap visibles dès import tout en les laissant à vérifier", async () => {
    const { db, sqlite } = createTestDb();
    const places = createD1PlaceRepository(db as unknown as Database);
    const moderation = createD1ModerationRepository(db as unknown as Database);
    const now = new Date().toISOString();
    sqlite.prepare(`
      INSERT INTO places (
        id, nom, nom_normalise, category_id, latitude, longitude,
        statut_publication, statut_verification, source, osm_id, osm_type,
        country_code, langue, actif, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'valide', 'a_verifier',
        'openstreetmap', ?, 'node', 'NE', 'fr', 1, ?, ?)
    `).run("osm_node_123", "Pharmacie OSM à vérifier", "pharmacie osm a verifier",
      "cat_pharmacie", 13.512, 2.113, "123", now, now);

    const pending = await moderation.listPending();
    expect(pending.map((place) => place.id)).toContain("osm_node_123");
    await expect(moderation.findPending("osm_node_123")).resolves.toMatchObject({
      id: "osm_node_123",
      statutPublication: "valide",
    });
    await expect(places.byId("osm_node_123")).resolves.toMatchObject({ id: "osm_node_123", verifie: false });
    await moderation.approve("osm_node_123", "admin");
    const verified = sqlite.prepare("SELECT statut_publication, statut_verification FROM places WHERE id = ?").get("osm_node_123") as { statut_publication: string; statut_verification: string };
    expect(verified).toEqual({ statut_publication: "valide", statut_verification: "verifie" });
  });

  it("retire de la publication un lieu OSM rejeté sans supprimer sa fiche", async () => {
    const { db, sqlite } = createTestDb();
    const moderation = createD1ModerationRepository(db as unknown as Database);
    const now = new Date().toISOString();
    sqlite.prepare(`
      INSERT INTO places (
        id, nom, nom_normalise, category_id, latitude, longitude,
        statut_publication, statut_verification, source, osm_id, osm_type,
        country_code, langue, actif, created_at, updated_at
      ) VALUES ('osm_reject_1', 'Lieu OSM rejeté', 'lieu osm rejete', 'cat_pharmacie',
        13.512, 2.113, 'valide', 'a_verifier', 'openstreetmap', '999', 'node',
        'NE', 'fr', 1, ?, ?)
    `).run(now, now);

    await moderation.reject("osm_reject_1", "admin", "Lieu inexistant");
    const row = sqlite.prepare("SELECT statut_publication, statut_verification, actif, motif_refus FROM places WHERE id = 'osm_reject_1'").get() as {
      statut_publication: string; statut_verification: string; actif: number; motif_refus: string;
    };
    expect(row).toEqual({
      statut_publication: "refuse",
      statut_verification: "a_verifier",
      actif: 0,
      motif_refus: "Lieu inexistant",
    });
    await expect(moderation.findPending("osm_reject_1")).resolves.toBeNull();
  });

  it("parcourt toutes les fiches en attente par pages sans en perdre", async () => {
    const { db, sqlite } = createTestDb();
    const moderation = createD1ModerationRepository(db as unknown as Database);
    const now = new Date().toISOString();
    const insert = sqlite.prepare(`
      INSERT INTO places (
        id, nom, nom_normalise, category_id, latitude, longitude,
        statut_publication, statut_verification, source, country_code,
        langue, actif, created_at, updated_at
       ) VALUES (?, ?, ?, 'cat_pharmacie', 13.512, 2.113,
        'valide', 'a_verifier', 'openstreetmap', 'NE', 'fr', 1, ?, ?)
    `);
    for (let index = 0; index < 123; index += 1) {
      const id = `osm_page_${String(index).padStart(3, "0")}`;
      insert.run(id, `Lieu OSM ${index}`, `lieu osm ${index}`, now, now);
    }

    const insertCitizen = sqlite.prepare(`
      INSERT INTO places (
        id, nom, nom_normalise, category_id, latitude, longitude,
        statut_publication, statut_verification, source, country_code,
        langue, actif, created_at, updated_at
      ) VALUES (?, ?, ?, 'cat_pharmacie', 13.512, 2.113,
        'en_attente', 'a_verifier', 'soumission_utilisateur', 'NE', 'fr', 1, ?, ?)
    `);
    for (let index = 0; index < 3; index += 1) {
      insertCitizen.run(`citizen_page_${index}`, `Soumission ${index}`, `soumission ${index}`, now, now);
    }

    const first = await moderation.listPendingPage({ page: 1, pageSize: 50 });
    const second = await moderation.listPendingPage({ page: 2, pageSize: 50 });
    const third = await moderation.listPendingPage({ page: 3, pageSize: 50 });
    expect(first.total).toBe(126);
    expect(first.items).toHaveLength(50);
    expect(second.items).toHaveLength(50);
    expect(third.items).toHaveLength(26);
    const allIds = [...first.items, ...second.items, ...third.items].map((place) => place.id);
    expect(new Set(allIds).size).toBe(126);
    const osmOnly = await moderation.listPendingPage({ page: 1, pageSize: 100, source: "openstreetmap" });
    const citizenOnly = await moderation.listPendingPage({ page: 1, pageSize: 100, source: "soumission_utilisateur" });
    expect(osmOnly.total).toBe(123);
    expect(citizenOnly.total).toBe(3);
    expect(osmOnly.items.every((place) => place.id.startsWith("osm_page_"))).toBe(true);
  });

  it("enregistre le Niger et normalise le téléphone avec le préfixe nigérien", async () => {
    const { db, sqlite } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);

    const created = await contributions.create(
      { ...contributionInput, telephone: "90 00 00 00" },
      { userId: null },
    );
    const row = sqlite
      .prepare("SELECT country_code, telephone_normalise, metadata FROM places WHERE id = ?")
      .get(created.id) as {
        country_code: string;
        telephone_normalise: string;
        metadata: string;
      };
    expect(row.country_code).toBe("NE");
    expect(row.telephone_normalise).toBe("+22790000000");
    expect(JSON.parse(row.metadata).admin.country).toMatchObject({ code: "NE", name: "Niger" });
  });

  it("rejette un code pays non activé, même avec une position au Niger", async () => {
    const { db } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);
    await expect(
      contributions.create(
        { ...contributionInput, countryCode: "XX" as never },
        { userId: null },
      ),
    ).rejects.toThrow("LOCATION_COUNTRY_MISMATCH");
  });

  it("refuse une position hors du pays sélectionné", async () => {
    const { db } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);

    await expect(
      contributions.create(
        {
          ...contributionInput,
          countryCode: "NE",
          latitude: 0,
          longitude: 0,
        },
        { userId: null },
      ),
    ).rejects.toThrow("LOCATION_NOT_RESOLVED");
  });

  it("refuse une position hors des polygones couverts", async () => {
    const { db } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);

    await expect(
      contributions.create(
        { ...contributionInput, latitude: 0, longitude: 0 },
        { userId: null },
      ),
    ).rejects.toThrow("LOCATION_NOT_RESOLVED");
  });

  it("double validation : le modérateur propose, le superviseur publie ou renvoie", async () => {
    const { db, sqlite } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);
    const places = createD1PlaceRepository(db as unknown as Database);
    const moderation = createD1ModerationRepository(db as unknown as Database);
    const now = new Date().toISOString();
    const addUser = (id: string) =>
      sqlite.prepare("INSERT INTO users (id, name, email, created_at, updated_at) VALUES (?, ?, ?, 1, 1)").run(id, id, `${id}@upk.test`);
    for (const id of ["sup", "mod", "mod2", "boss"]) addUser(id);
    sqlite.prepare("INSERT INTO moderator_supervisors (user_id, active, appointed_by, appointed_at, updated_at) VALUES ('sup', 1, 'boss', ?, ?)").run(now, now);
    sqlite.prepare("INSERT INTO moderator_supervision_members (moderator_user_id, supervisor_user_id, assigned_by, assigned_at) VALUES ('mod', 'sup', 'boss', ?)").run(now);
    sqlite.prepare("INSERT INTO moderator_supervisor_admin_territories (id, supervisor_user_id, boundary_id, country_code, boundary_level, created_at) VALUES ('t1', 'sup', 'ne-adm3', 'NE', 'ADM3', ?)").run(now);

    const created = await contributions.create(contributionInput, { userId: null, gpsPrecisionM: 8 });
    const modScope = { kind: "moderator" as const, userId: "mod" };
    const supScope = { kind: "supervisor" as const, userId: "sup" };

    // Le modérateur ne voit rien tant que le superviseur ne lui a pas confié le lieu.
    await expect(moderation.listPending(modScope)).resolves.toEqual([]);
    expect((await moderation.listPending(supScope)).map((p) => p.id)).toContain(created.id);
    sqlite.prepare("INSERT INTO moderator_supervision_missions (id, supervisor_user_id, moderator_user_id, place_id, title, status, created_at, updated_at) VALUES ('m1', 'sup', 'mod', ?, 'Vérifier', 'pending', ?, ?)").run(created.id, now, now);
    expect((await moderation.listPending(modScope)).map((p) => p.id)).toEqual([created.id]);
    // Une fois confié à l'équipe, le lieu sort de la file personnelle du superviseur.
    await expect(moderation.listPending(supScope)).resolves.toEqual([]);
    await expect(moderation.supervisorOf("mod")).resolves.toBe("sup");
    await expect(moderation.supervisorOf("mod2")).resolves.toBeNull();

    // Validation du modérateur : le lieu reste publié, avec son statut « à vérifier ».
    await moderation.submitReview({ placeId: created.id, moderatorId: "mod", supervisorId: "sup", forceGps: false });
    await expect(places.byId(created.id)).resolves.toMatchObject({ id: created.id, verifie: false });
    await expect(moderation.listPending(modScope)).resolves.toEqual([]);
    const reviews = await moderation.listReviews({ kind: "supervisor", userId: "sup" });
    expect(reviews.map((r) => r.place.id)).toEqual([created.id]);
    expect(reviews[0]?.moderatorName).toBe("mod");
    await expect(moderation.listReviews({ kind: "supervisor", userId: "autre" })).resolves.toEqual([]);

    // Retour du superviseur : le lieu reste visible et le modérateur reprend avec la note.
    await moderation.decideReview(created.id, "sup", "reject", "Téléphone à corriger");
    const returnedMission = sqlite.prepare("SELECT status FROM moderator_supervision_missions WHERE id = 'm1'").get() as { status: string };
    expect(returnedMission.status).toBe("pending");
    await expect(places.byId(created.id)).resolves.toMatchObject({ id: created.id, verifie: false });
    const retaken = await moderation.listPending(modScope);
    expect(retaken[0]?.supervisorNote).toBe("Téléphone à corriger");

    // Nouvelle validation puis approbation : le lieu est publié.
    await moderation.submitReview({ placeId: created.id, moderatorId: "mod", supervisorId: "sup", forceGps: false });
    await moderation.decideReview(created.id, "sup", "approve", null);
    const approvedMission = sqlite.prepare("SELECT status FROM moderator_supervision_missions WHERE id = 'm1'").get() as { status: string };
    expect(approvedMission.status).toBe("completed");
    await expect(moderation.listReviews({ kind: "all" })).resolves.toEqual([]);
    await expect(moderation.findPending(created.id)).resolves.toBeNull();
    const published = await places.byId(created.id);
    expect(published?.id).toBe(created.id);
  });

  it("réserve un lieu à un seul superviseur même lorsque plusieurs partagent le territoire", async () => {
    const { db, sqlite } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);
    const moderation = createD1ModerationRepository(db as unknown as Database);
    const now = new Date().toISOString();
    for (const id of ["sup-a", "sup-b", "admin"]) {
      sqlite.prepare("INSERT INTO users (id, name, email, created_at, updated_at) VALUES (?, ?, ?, 1, 1)").run(id, id, `${id}@upk.test`);
    }
    for (const id of ["sup-a", "sup-b"]) {
      sqlite.prepare("INSERT INTO moderator_supervisors (user_id, active, appointed_by, appointed_at, updated_at) VALUES (?, 1, 'admin', ?, ?)").run(id, now, now);
    }
    for (const id of ["sup-a", "sup-b"]) {
      sqlite.prepare("INSERT INTO moderator_supervisor_admin_territories (id, supervisor_user_id, boundary_id, country_code, boundary_level, created_at) VALUES (?, ?, 'ne-adm3', 'NE', 'ADM3', ?)").run(`territory-${id}`, id, now);
    }
    const created = await contributions.create(contributionInput, { userId: null });
    const supervisorA = { kind: "supervisor" as const, userId: "sup-a" };
    const supervisorB = { kind: "supervisor" as const, userId: "sup-b" };
    await expect(moderation.listPending(supervisorA)).resolves.toMatchObject([{ id: created.id }]);
    await expect(moderation.listPending(supervisorB)).resolves.toMatchObject([{ id: created.id }]);

    // Une prise en charge personnelle par A réserve le lieu à A, même pour B.
    sqlite.prepare("INSERT INTO moderator_supervision_missions (id, supervisor_user_id, moderator_user_id, place_id, title, status, created_at, updated_at) VALUES ('claim-a', 'sup-a', 'sup-a', ?, 'Vérification personnelle', 'in_progress', ?, ?)").run(created.id, now, now);
    await expect(moderation.listPending(supervisorA)).resolves.toMatchObject([{ id: created.id }]);
    await expect(moderation.listPending(supervisorB)).resolves.toEqual([]);
  });

  it("permet au Super Admin d'affecter directement un lieu à un modérateur sans équipe", async () => {
    const { db, sqlite } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);
    const moderation = createD1ModerationRepository(db as unknown as Database);
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO users (id, name, email, created_at, updated_at) VALUES ('direct-mod', 'Modérateur direct', 'direct@upk.test', 1, 1), ('direct-sup', 'Superviseur', 'sup@upk.test', 1, 1), ('super-admin', 'Super Admin', 'admin@upk.test', 1, 1)").run();

    const created = await contributions.create(contributionInput, { userId: null });
    const emptyScope = { kind: "moderator" as const, userId: "direct-mod" };
    const supervisorScope = { kind: "supervisor" as const, userId: "direct-sup" };
    sqlite.prepare("INSERT INTO moderator_supervisors (user_id, active, appointed_by, appointed_at, updated_at) VALUES ('direct-sup', 1, 'super-admin', ?, ?)").run(now, now);
    sqlite.prepare("INSERT INTO moderator_supervisor_admin_territories (id, supervisor_user_id, boundary_id, country_code, boundary_level, created_at) VALUES ('direct-territory', 'direct-sup', 'ne-adm3', 'NE', 'ADM3', ?)").run(now);
    await expect(moderation.listPending(emptyScope)).resolves.toEqual([]);

    sqlite.prepare("INSERT INTO moderator_place_assignments (place_id, moderator_user_id, assigned_by, assigned_at, status) VALUES (?, 'direct-mod', 'super-admin', ?, 'assigned')").run(created.id, now);
    await expect(moderation.listPending(emptyScope)).resolves.toMatchObject([{ id: created.id }]);
    await expect(moderation.listPending(supervisorScope)).resolves.toEqual([]);

    await moderation.approve(created.id, "direct-mod");
    const assignment = sqlite.prepare("SELECT status FROM moderator_place_assignments WHERE place_id = ?").get(created.id) as { status: string };
    expect(assignment.status).toBe("completed");
    await expect(moderation.listPending(emptyScope)).resolves.toEqual([]);
  });


  it("empêche les conflits entre missions territoriales et affectations directes", async () => {
    const { sqlite } = createTestDb();
    const now = new Date().toISOString();
    sqlite.prepare("INSERT INTO users (id, name, email, created_at, updated_at) VALUES ('owner-a', 'Owner A', 'a@upk.test', 1, 1), ('owner-b', 'Owner B', 'b@upk.test', 1, 1)").run();
    sqlite.prepare("INSERT INTO moderator_supervisors (user_id, active, appointed_by, appointed_at, updated_at) VALUES ('owner-b', 1, 'owner-a', ?, ?)").run(now, now);
    sqlite.prepare("UPDATE places SET statut_publication = 'en_attente', source = 'soumission_utilisateur' WHERE id = 'p1'").run();

    sqlite.prepare("INSERT INTO moderator_place_assignments (place_id, moderator_user_id, assigned_by, assigned_at, status) VALUES ('p1', 'owner-a', 'owner-b', ?, 'assigned')").run(now);
    expect(() => sqlite.prepare("INSERT INTO moderator_supervision_missions (id, supervisor_user_id, moderator_user_id, place_id, title, status, created_at, updated_at) VALUES ('blocked-mission', 'owner-b', 'owner-b', 'p1', 'Concurrent', 'in_progress', ?, ?)").run(now, now)).toThrow(/PLACE_ALREADY_DIRECTLY_ASSIGNED/);

    sqlite.prepare("UPDATE moderator_place_assignments SET status = 'cancelled' WHERE place_id = 'p1'").run();
    sqlite.prepare("INSERT INTO moderator_supervision_missions (id, supervisor_user_id, moderator_user_id, place_id, title, status, created_at, updated_at) VALUES ('active-mission', 'owner-b', 'owner-b', 'p1', 'Mission', 'in_progress', ?, ?)").run(now, now);
    expect(() => sqlite.prepare("INSERT INTO moderator_place_assignments (place_id, moderator_user_id, assigned_by, assigned_at, status) VALUES ('p1', 'owner-a', 'owner-b', ?, 'assigned')").run(now)).toThrow(/PLACE_ALREADY_HAS_ACTIVE_MISSION/);
  });

  it("ajoute une photo puis approuve la proposition", async () => {
    const { db } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);
    const places = createD1PlaceRepository(db as unknown as Database);
    const moderation = createD1ModerationRepository(db as unknown as Database);

    const created = await contributions.create(contributionInput, { userId: "u1" });
    await contributions.addPhoto(created.id, `places/${created.id}/photo.jpg`, "Façade");

    const pending = await moderation.findPending(created.id);
    expect(pending?.photos).toEqual([
      {
        key: `places/${created.id}/photo.jpg`,
        url: `/api/photos/places/${created.id}/photo.jpg`,
        alt: "Façade",
      },
    ]);

    await moderation.approve(created.id, "admin");
    await expect(moderation.findPending(created.id)).resolves.toBeNull();
    const published = await places.byId(created.id);
    expect(published?.nom).toBe("Pharmacie test");
    expect(published?.photos).toEqual([
      {
        key: `places/${created.id}/photo.jpg`,
        url: `/api/photos/places/${created.id}/photo.jpg`,
        alt: "Façade",
      },
    ]);
  });

  it("enregistre un rejet motivé", async () => {
    const { sqlite, db } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);
    const moderation = createD1ModerationRepository(db as unknown as Database);

    const created = await contributions.create(contributionInput, { userId: null });
    await moderation.reject(created.id, "admin", "Doublon existant");

    const row = sqlite
      .prepare("SELECT statut_publication, motif_refus FROM places WHERE id = ?")
      .get(created.id) as { statut_publication: string; motif_refus: string };
    expect(row.statut_publication).toBe("refuse");
    expect(row.motif_refus).toBe("Doublon existant");
    await expect(moderation.findPending(created.id)).resolves.toBeNull();
  });

  it("crée, liste et traite un signalement", async () => {
    const { db } = createTestDb();
    const reports = createD1ReportRepository(db as unknown as Database);
    const moderation = createD1ModerationRepository(db as unknown as Database);

    const created = await reports.create(
      { placeId: "p1", typeProbleme: "ferme", description: "Fermé" },
      { userId: null, email: "test@example.com" },
    );
    const open = await moderation.listReports();
    expect(open.map((report) => report.id)).toContain(created.id);
    expect(open[0]?.placeNom).toBe("Pharmacie du Plateau");

    await moderation.resolveReport(created.id, "traite", "Corrigé", "admin");
    await expect(moderation.listReports()).resolves.toEqual([]);
  });

  it("limite les écritures par fenêtre", async () => {
    const { db } = createTestDb();
    const limits = createD1RateLimitRepository(db as unknown as Database);

    const first = await limits.consume("contribution", "client", 2, 3600);
    const second = await limits.consume("contribution", "client", 2, 3600);
    const third = await limits.consume("contribution", "client", 2, 3600);

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
  });

  it("écrit un journal d'audit append-only", async () => {
    const { sqlite, db } = createTestDb();
    const audit = createD1AuditRepository(db as unknown as Database);

    await audit.append({
      actorId: "admin",
      actorRole: "admin",
      action: "contribution.approve",
      section: "moderation",
      targetType: "place",
      targetId: "usr_1",
      result: "valide",
      after: { forceGps: false },
    });

    const row = sqlite
      .prepare("SELECT action, apres FROM journal_admin")
      .get() as { action: string; apres: string };
    expect(row.action).toBe("contribution.approve");
    expect(JSON.parse(row.apres)).toEqual({ forceGps: false });
    expect(() =>
      sqlite.prepare("UPDATE journal_admin SET action = 'x'").run(),
    ).toThrow(/append-only/);
    expect(() => sqlite.prepare("DELETE FROM journal_admin").run()).toThrow(/append-only/);
  });
});
