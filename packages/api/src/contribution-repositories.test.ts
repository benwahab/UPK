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
    "0010_search_indexes.sql",
    "0014_admin_boundaries.sql",
    "0016_place_alias_type.sql",
  ]) {
    const path = new URL(`../../db/migrations/${file}`, import.meta.url);
    sqlite.exec(readFileSync(path, "utf8"));
  }

  const now = new Date().toISOString();
  sqlite
    .prepare(
      "INSERT INTO countries (code, nom, phone_prefix, source, updated_at) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)",
    )
    .run(
      "NE",
      "Niger",
      "227",
      "test",
      now,
      "BF",
      "Burkina Faso",
      "226",
      "test",
      now,
    );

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
  insertBoundary("bf-adm0", "BF", "ADM0", "BF", "Burkina Faso", null, -2, 12, 0, 13);
  insertBoundary("bf-adm1", "BF", "ADM1", "BF13", "Kadiogo", "bf-adm0", -1.6, 12.3, -1.4, 12.45);
  insertBoundary("bf-adm2", "BF", "ADM2", "BF1300", "Kadiogo", "bf-adm1", -1.55, 12.33, -1.45, 12.42);
  insertBoundary("bf-adm3", "BF", "ADM3", "BF130004", "Ouagadougou", "bf-adm2", -1.53, 12.36, -1.51, 12.38);
  sqlite
    .prepare("INSERT INTO regions (id, nom, slug) VALUES (?, ?, ?), (?, ?, ?)")
    .run("r_ne", "Niamey", "niamey", "r_bf", "Centre", "centre");
  sqlite
    .prepare(
      "INSERT INTO departements (id, region_id, nom, slug) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
    )
    .run("d_ne", "r_ne", "Niamey", "niamey", "d_bf", "r_bf", "Kadiogo", "kadiogo");
  sqlite
    .prepare(
      "INSERT INTO communes (id, departement_id, nom, slug) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
    )
    .run("c_ne", "d_ne", "Niamey", "niamey", "c_bf", "d_bf", "Ouagadougou", "ouagadougou");
  sqlite
    .prepare(
      "INSERT INTO villes_zones (id, commune_id, nom, slug) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
    )
    .run("v_ne", "c_ne", "Niamey", "niamey", "v_bf", "c_bf", "Ouagadougou", "ouagadougou");
  sqlite
    .prepare("UPDATE villes_zones SET country_code = ?, latitude = ?, longitude = ? WHERE id = ?")
    .run("NE", 13.511, 2.112, "v_ne");
  sqlite
    .prepare("UPDATE villes_zones SET country_code = ?, latitude = ?, longitude = ? WHERE id = ?")
    .run("BF", 12.37, -1.52, "v_bf");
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
  telephone: "90000001",
  langue: "fr" as const,
};

describe("repositories contribution et modération", () => {
  it("crée une proposition invisible avant validation", async () => {
    const { db } = createTestDb();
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
    await expect(
      contributions.verifySubmission(created.id, created.submissionToken),
    ).resolves.toBe(true);
    await expect(contributions.verifySubmission(created.id, "mauvais")).resolves.toBe(false);
    await expect(places.byId(created.id)).resolves.toBeNull();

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

  it("enregistre le pays et normalise le téléphone selon ce pays", async () => {
    const { db, sqlite } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);

    const created = await contributions.create(
      {
        ...contributionInput,
        countryCode: "BF" as const,
        latitude: 12.371,
        longitude: -1.521,
        telephone: "70 00 00 00",
      },
      { userId: null },
    );

    const row = sqlite
      .prepare("SELECT country_code, telephone_normalise, metadata FROM places WHERE id = ?")
      .get(created.id) as {
        country_code: string;
        telephone_normalise: string;
        metadata: string;
      };
    expect(row.country_code).toBe("BF");
    expect(row.telephone_normalise).toBe("+22670000000");
    expect(JSON.parse(row.metadata).admin).toMatchObject({
      country: { code: "BF", name: "Burkina Faso" },
      adm1: { code: "BF13", name: "Kadiogo" },
      adm2: { code: "BF1300", name: "Kadiogo" },
      adm3: { code: "BF130004", name: "Ouagadougou" },
    });
  });

  it("refuse une position hors du pays sélectionné", async () => {
    const { db } = createTestDb();
    const contributions = createD1ContributionRepository(db as unknown as Database);

    await expect(
      contributions.create(
        {
          ...contributionInput,
          countryCode: "NE",
          latitude: 12.371,
          longitude: -1.521,
        },
        { userId: null },
      ),
    ).rejects.toThrow("LOCATION_COUNTRY_MISMATCH");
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
