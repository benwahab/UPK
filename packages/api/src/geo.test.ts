import { readFileSync } from "node:fs";
import { schema, type Database } from "@upk/db";
import Sqlite from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { describe, expect, it } from "vitest";
import {
  pointInGeometry,
  resolveAdminAreaAt,
  resolveAdminHierarchyAt,
  resolveCountryAt,
} from "./geo";

function createTestDb() {
  const sqlite = new Sqlite(":memory:");
  sqlite.pragma("foreign_keys = ON");
  for (const migration of [
    "0001_init.sql",
    "0004_sahel_geo.sql",
    "0014_admin_boundaries.sql",
  ]) {
    sqlite.exec(readFileSync(new URL(`../../db/migrations/${migration}`, import.meta.url), "utf8"));
  }
  sqlite
    .prepare(
      "INSERT INTO countries (code, nom, phone_prefix, source, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run("NE", "Niger", "227", "test", "2026-01-01T00:00:00.000Z");
  sqlite
    .prepare(
      `INSERT INTO admin_boundaries (
        id, country_code, level, code, name, name_normalise, parent_id, geometry_json,
        bbox_min_lat, bbox_min_lon, bbox_max_lat, bbox_max_lon,
        source, licence, dataset_version, imported_at
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      "ne-adm0",
      "NE",
      "ADM0",
      "NE",
      "Niger",
      "niger",
      JSON.stringify({
        type: "Polygon",
        coordinates: [
          [
            [0, 12],
            [4, 12],
            [4, 16],
            [0, 16],
            [0, 12],
          ],
        ],
      }),
      12,
      0,
      16,
      4,
      "test",
      "test",
      "1",
      "2026-01-01T00:00:00.000Z",
    );
  return drizzle(sqlite, { schema }) as unknown as Database;
}

describe("pointInGeometry", () => {
  const geometry = {
    type: "Polygon" as const,
    coordinates: [
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 0],
      ],
      [
        [4, 4],
        [6, 4],
        [6, 6],
        [4, 6],
        [4, 4],
      ],
    ],
  };

  it("accepte un point dans le polygone extérieur", () => {
    expect(pointInGeometry(2, 2, geometry)).toBe(true);
  });

  it("refuse un point dans un trou", () => {
    expect(pointInGeometry(5, 5, geometry)).toBe(false);
  });

  it("refuse un point extérieur", () => {
    expect(pointInGeometry(20, 20, geometry)).toBe(false);
  });
});

describe("resolveCountryAt", () => {
  it("résout le pays par point-in-polygon", async () => {
    const db = createTestDb();
    const result = await resolveCountryAt(db, 13.5, 2.1);
    expect(result?.countryCode).toBe("NE");
    expect(result?.level).toBe("ADM0");
  });

  it("ne résout rien hors des polygones", async () => {
    const db = createTestDb();
    expect(await resolveCountryAt(db, 5, 20)).toBeNull();
  });
});

describe("resolveAdminAreaAt", () => {
  it("résout un niveau administratif dans le pays demandé", async () => {
    const db = createTestDb();
    const result = await resolveAdminAreaAt(db, "NE", "ADM0", 13.5, 2.1);
    expect(result?.id).toBe("ne-adm0");
    expect(await resolveAdminAreaAt(db, "XX", "ADM0", 13.5, 2.1)).toBeNull();
  });
});

describe("resolveAdminHierarchyAt", () => {
  it("retourne le pays et les niveaux disponibles", async () => {
    const db = createTestDb();
    const result = await resolveAdminHierarchyAt(db, "NE", 13.5, 2.1);
    expect(result?.country.id).toBe("ne-adm0");
    expect(result?.adm1).toBeNull();
    expect(await resolveAdminHierarchyAt(db, "NE", 5, 20)).toBeNull();
  });
});
