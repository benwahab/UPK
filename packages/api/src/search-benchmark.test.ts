import { readFileSync } from "node:fs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import Sqlite from "better-sqlite3";
import { schema, type Database } from "@upk/db";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { afterAll, describe, it } from "vitest";
import { firstLetterVariants, isFuzzyMatch, normalizeSearch, searchVariants } from "@upk/domain";
import { createD1PlaceRepository } from "./repositories";

const enabled = process.env.UPK_SEARCH_BENCHMARK === "1";
const sizes = (process.env.UPK_SEARCH_BENCHMARK_SIZES || "10000,50000,100000")
  .split(",")
  .map(Number)
  .filter((size) => Number.isInteger(size) && size > 0);
const iterations = Math.max(5, Number(process.env.UPK_SEARCH_BENCHMARK_ITERATIONS || 30));
const scratch = mkdtempSync(join(tmpdir(), "upk-search-benchmark-"));

function percentile(samples: number[], fraction: number): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)] ?? 0;
}

function createBenchmarkDb(size: number) {
  const benchmarkSqlStatements: Array<{ sql: string; params: unknown[] }> = [];
  const filename = join(scratch, `places-${size}.sqlite`);
  const sqlite = new Sqlite(filename);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("synchronous = NORMAL");
  sqlite.pragma("foreign_keys = ON");

  for (const migrationName of [
    "0001_init.sql",
    "0004_sahel_geo.sql",
    "0010_search_indexes.sql",
    "0015_place_aliases_index.sql",
    "0016_place_alias_type.sql",
    "0031_geo_name_translations.sql",
    "0034_assistant_learning_candidates.sql",
  ]) {
    const migration = new URL(`../../db/migrations/${migrationName}`, import.meta.url);
    sqlite.exec(readFileSync(migration, "utf8"));
  }

  const now = new Date().toISOString();
  const categories = [
    ["cat_pharmacie", "Pharmacie", "pharmacie"],
    ["cat_restaurant", "Restaurant", "restaurant"],
    ["cat_hotel", "Hôtel", "hotel"],
    ["cat_ecole", "École", "ecole"],
    ["cat_banque", "Banque", "banque"],
  ] as const;
  const insertCategory = sqlite.prepare(
    "INSERT INTO categories (id, nom, slug, ordre, created_at) VALUES (?, ?, ?, ?, ?)",
  );
  categories.forEach(([id, name, slug], index) => insertCategory.run(id, name, slug, index, now));

  sqlite.exec(`
    INSERT INTO regions (id, nom, slug, country_code) VALUES ('r-niamey', 'Niamey', 'niamey', 'NE');
    INSERT INTO departements (id, region_id, nom, slug) VALUES ('d-niamey', 'r-niamey', 'Niamey', 'niamey');
    INSERT INTO communes (id, departement_id, nom, slug) VALUES ('c-niamey', 'd-niamey', 'Niamey', 'niamey');
    INSERT INTO villes_zones (id, commune_id, nom, slug, nom_normalise, latitude, longitude, country_code)
      VALUES ('v-niamey', 'c-niamey', 'Niamey', 'niamey', 'niamey', 13.51, 2.11, 'NE');
  `);

  const insertPlace = sqlite.prepare(`
    INSERT INTO places (
      id, nom, nom_normalise, category_id, latitude, longitude, country_code,
      statut_publication, statut_verification, source, langue, actif, ville_zone_id,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'NE', 'valide', 'a_verifier', 'benchmark', 'fr', 1, 'v-niamey', ?, ?)
  `);
  const insertAlias = sqlite.prepare(`
    INSERT INTO place_aliases (id, place_id, alias, alias_normalise, langue, source, type)
    VALUES (?, ?, ?, ?, ?, 'benchmark', 'alias')
  `);

  const insertBatch = sqlite.transaction(() => {
    for (let index = 0; index < size; index += 1) {
      const id = `bench-${String(index + 1).padStart(7, "0")}`;
      const category = categories[index % categories.length]!;
      const suffix = String(index + 1).padStart(6, "0");
      const isArabic = index % 20 === 0;
      const name = isArabic
        ? `صيدلية النور ${suffix}`
        : `${category[1]} UPK ${suffix}`;
      const normalized = isArabic
        ? `صيدليه النور ${suffix}`
        : name.toLocaleLowerCase("fr");
      const latitude = 13.35 + ((index * 37) % 4000) / 10000;
      const longitude = 1.95 + ((index * 53) % 5000) / 10000;
      insertPlace.run(id, name, normalized, category[0], latitude, longitude, now, now);

      if (index % 5 === 0) {
        const alias = index % 20 === 0 ? `صيدلية نور ${suffix}` : `UPK service ${suffix}`;
        insertAlias.run(
          `alias-${suffix}`,
          id,
          alias,
          normalizeSearch(alias),
          index % 20 === 0 ? "ar" : "en",
        );
      }
    }
  });
  insertBatch();

  // Index expérimental réservé au benchmark : aucune migration ni table de production.
  sqlite.exec(`
    CREATE VIRTUAL TABLE place_aliases_fts_benchmark
    USING fts5(alias_normalise, place_id UNINDEXED, tokenize='unicode61 remove_diacritics 2');
    INSERT INTO place_aliases_fts_benchmark (alias_normalise, place_id)
      SELECT alias_normalise, place_id FROM place_aliases;
  `);

  const db = drizzle(sqlite, {
    schema,
    logger: {
      logQuery(query, params) {
        benchmarkSqlStatements.push({ sql: query, params });
      },
    },
  });
  return {
    sqlite,
    repo: createD1PlaceRepository(db as unknown as Database),
    filename,
    benchmarkSqlStatements,
  };
}

const queries = [
  { family: "catégorie", q: "pharmacie" },
  { family: "nom exact", q: "Pharmacie UPK 000006" },
  { family: "faute de frappe", q: "pharmachie" },
  { family: "alias", q: "UPK service 000006" },
  { family: "arabe", q: "صيدلية" },
  { family: "alias arabe", q: "صيدلية نور" },
  { family: "catégorie + ville", q: "pharmacie à Niamey" },
  { family: "proximité GPS", q: "pharmacie", lat: 13.51, lng: 2.11 },
] as const;

describe.skipIf(!enabled)("benchmark de recherche UPK (opt-in)", () => {
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));

  for (const size of sizes) {
    it(`mesure ${size.toLocaleString("fr-FR")} lieux`, async () => {
      const { sqlite, repo, filename, benchmarkSqlStatements } = createBenchmarkDb(size);
      const results = [];

      try {
        for (const query of queries) {
          const input = {
            q: query.q,
            countryCode: "NE",
            limit: 20,
            ...( "lat" in query ? { lat: query.lat, lng: query.lng } : {}),
          };

          for (let warmup = 0; warmup < 5; warmup += 1) {
            await repo.search(input);
          }

          const samples: number[] = [];
          let resultCount = 0;
          let firstResult: string | null = null;
          for (let run = 0; run < iterations; run += 1) {
            const start = performance.now();
            const result = await repo.search(input);
            samples.push(performance.now() - start);
            resultCount = result.items.length;
            firstResult = result.items[0]?.nom ?? null;
          }

          results.push({
            family: query.family,
            query: query.q,
            p50Ms: Number(percentile(samples, 0.5).toFixed(2)),
            p95Ms: Number(percentile(samples, 0.95).toFixed(2)),
            minMs: Number(Math.min(...samples).toFixed(2)),
            resultsReturned: resultCount,
            firstResult,
          });
        }

        const suggestionResults = [];
        for (const q of ["pha", "farmacie", "صيدلية"]) {
          for (let warmup = 0; warmup < 5; warmup += 1) {
            await repo.suggest({ q, lat: 13.51, lng: 2.11, limit: 6 });
          }
          const samples: number[] = [];
          let firstResult: string | null = null;
          let resultCount = 0;
          for (let run = 0; run < iterations; run += 1) {
            const start = performance.now();
            const suggestions = await repo.suggest({ q, lat: 13.51, lng: 2.11, limit: 6 });
            samples.push(performance.now() - start);
            resultCount = suggestions.length;
            firstResult = suggestions[0]?.nom ?? null;
          }
          suggestionResults.push({
            query: q,
            p50Ms: Number(percentile(samples, 0.5).toFixed(2)),
            p95Ms: Number(percentile(samples, 0.95).toFixed(2)),
            resultsReturned: resultCount,
            firstResult,
          });
        }

        const aliasProbe = "upk service 000006";
        const aliasStatements = {
          exact: {
            sql: "SELECT place_id FROM place_aliases WHERE alias_normalise = ?",
            params: [aliasProbe],
          },
          prefix: {
            sql: "SELECT place_id FROM place_aliases WHERE alias_normalise >= ? AND alias_normalise < ?",
            params: [aliasProbe, `${aliasProbe}\uffff`],
          },
          containsLike: {
            sql: "SELECT place_id FROM place_aliases WHERE alias_normalise LIKE ?",
            params: [`%${aliasProbe}%`],
          },
          fts5Prototype: {
            sql: "SELECT place_id FROM place_aliases_fts_benchmark WHERE alias_normalise MATCH ?",
            params: [`"upk" AND "service" AND "000006"`],
          },
          arabicExact: {
            sql: "SELECT place_id FROM place_aliases WHERE alias_normalise = ?",
            params: [normalizeSearch("صيدلية نور 000001")],
          },
          arabicPrefix: {
            sql: "SELECT place_id FROM place_aliases WHERE alias_normalise >= ? AND alias_normalise < ?",
            params: [normalizeSearch("صيدلية نور"), `${normalizeSearch("صيدلية نور")}\uffff`],
          },
          arabicContains: {
            sql: "SELECT place_id FROM place_aliases WHERE alias_normalise LIKE ?",
            params: [`%${normalizeSearch("صيدلية نور")}%`],
          },
          fts5Arabic: {
            sql: "SELECT place_id FROM place_aliases_fts_benchmark WHERE alias_normalise MATCH ?",
            params: [`"${normalizeSearch("صيدلية")}"* AND "${normalizeSearch("نور")}"*`],
          },
        };
        const aliasAccessPaths = Object.entries(aliasStatements).map(([name, statement]) => {
          const samples: number[] = [];
          for (let run = 0; run < iterations; run += 1) {
            const start = performance.now();
            sqlite.prepare(statement.sql).all(...statement.params);
            samples.push(performance.now() - start);
          }
          return {
            name,
            p50Ms: Number(percentile(samples, 0.5).toFixed(3)),
            p95Ms: Number(percentile(samples, 0.95).toFixed(3)),
            resultCount: sqlite.prepare(statement.sql).all(...statement.params).length,
            queryPlan: sqlite.prepare(`EXPLAIN QUERY PLAN ${statement.sql}`)
              .all(...statement.params),
          };
        });

        const aliasJoinQueries = {
          current: `
            SELECT p.id, p.nom, MIN(a.alias) AS alias_match,
              MIN(a.langue) AS alias_langue, MIN(a.source) AS alias_source,
              MIN(a.type) AS alias_type
            FROM places p
            JOIN place_aliases a ON a.place_id = p.id
            JOIN categories c ON c.id = p.category_id
            LEFT JOIN regions r ON r.id = p.region_id
            LEFT JOIN villes_zones v ON v.id = p.ville_zone_id
            WHERE p.statut_publication = 'valide' AND p.actif = 1
              AND p.country_code = 'NE' AND a.alias_normalise = ?
            GROUP BY p.id
            ORDER BY length(MIN(a.alias)), MIN(a.alias), p.nom, p.id
            LIMIT 20
          `,
          aliasesFirst: `
            WITH matched_aliases AS (
              SELECT place_id, MIN(alias) AS alias_match,
                MIN(langue) AS alias_langue, MIN(source) AS alias_source,
                MIN(type) AS alias_type
              FROM place_aliases
              WHERE alias_normalise = ?
              GROUP BY place_id
            )
            SELECT p.id, p.nom, a.alias_match, a.alias_langue,
              a.alias_source, a.alias_type
            FROM matched_aliases a
            JOIN places p ON p.id = a.place_id
            JOIN categories c ON c.id = p.category_id
            LEFT JOIN regions r ON r.id = p.region_id
            LEFT JOIN villes_zones v ON v.id = p.ville_zone_id
            WHERE p.statut_publication = 'valide' AND p.actif = 1
              AND p.country_code = 'NE'
            ORDER BY length(a.alias_match), a.alias_match, p.nom, p.id
            LIMIT 20
          `,
        };
        const aliasJoinComparison = Object.entries(aliasJoinQueries).map(([name, query]) => {
          const params = [aliasProbe];
          const samples: number[] = [];
          let rows: unknown[] = [];
          for (let run = 0; run < iterations; run += 1) {
            const start = performance.now();
            rows = sqlite.prepare(query).all(...params);
            samples.push(performance.now() - start);
          }
          return {
            name,
            p50Ms: Number(percentile(samples, 0.5).toFixed(3)),
            p95Ms: Number(percentile(samples, 0.95).toFixed(3)),
            rows,
            queryPlan: sqlite.prepare(`EXPLAIN QUERY PLAN ${query}`).all(...params),
          };
        });
        const currentAliasRows = aliasJoinComparison.find((item) => item.name === "current")?.rows;
        const aliasesFirstRows = aliasJoinComparison.find((item) => item.name === "aliasesFirst")?.rows;
        const aliasJoinEquivalent =
          JSON.stringify(currentAliasRows) === JSON.stringify(aliasesFirstRows);

        // Diagnostic only: isolate misspelled place names from suffixes/IDs.
        // This prevents unrelated tokens from making an OR strategy look artificially successful.
        // No production search behavior is changed by this experiment.
        const fallbackStrategyComparison = [];
        for (const probe of [
          { family: "phonétique première lettre", query: "farmacie", expectedId: "bench-0000001" },
          { family: "substitution", query: "pharmachie", expectedId: "bench-0000001" },
          { family: "transposition", query: "pharamcie", expectedId: "bench-0000001" },
          { family: "lettre manquante", query: "pharmcie", expectedId: "bench-0000001" },
          { family: "accent / casse", query: "PHARMACIE", expectedId: "bench-0000001" },
          { family: "nom composé avec faute", query: "farmacie upk", expectedId: "bench-0000001" },
          { family: "arabe sans diacritiques", query: "صيدلية النور", expectedId: "bench-0000021" },
          { family: "arabe avec diacritiques", query: "صَيْدَلِيَّة النُّور", expectedId: "bench-0000021" },
        ]) {
          const normalizedProbe = normalizeSearch(probe.query);
          const tokens = normalizedProbe.split(/\\s+/).filter((token) => token.length >= 3);
          const groups = tokens.map((token) => {
            const prefixes = new Set(
              [...searchVariants(token), ...firstLetterVariants(token)]
                .map((variant) => variant.slice(0, 3))
                .filter((prefix) => prefix.length >= 3),
            );
            return [...prefixes].map((prefix) => `"${prefix}"*`);
          });
          const variantsOnlyGroups = tokens.map((token) =>
            [...new Set(searchVariants(token).map((variant) => variant.slice(0, 3)).filter((prefix) => prefix.length >= 3))]
              .map((prefix) => `"${prefix}"*`),
          );
          const flatOr = [...new Set(groups.flat())].join(" OR ");
          const groupedAnd = groups.map((group) => `(${group.join(" OR ")})`).join(" AND ");
          const groupedAndWithoutFirstLetter = variantsOnlyGroups
            .map((group) => `(${group.join(" OR ")})`)
            .join(" AND ");
          const strategies = {
            currentFlatOr: flatOr,
            groupedAnd: groupedAnd,
            groupedAndWithoutFirstLetter,
          };
          const measurements = Object.entries(strategies).map(([name, matchQuery]) => {
            const statement = sqlite.prepare(`
              SELECT p.id, p.nom
              FROM places_fts
              JOIN places p ON p.rowid = places_fts.rowid
              WHERE p.statut_publication = 'valide'
                AND p.actif = 1
                AND p.country_code = 'NE'
                AND places_fts MATCH ?
              LIMIT 500
            `);
            for (let warmup = 0; warmup < 3; warmup += 1) statement.all(matchQuery);
            const samples: number[] = [];
            let rows: Array<{ id: string; nom: string }> = [];
            for (let run = 0; run < iterations; run += 1) {
              const start = performance.now();
              rows = statement.all(matchQuery) as Array<{ id: string; nom: string }>;
              samples.push(performance.now() - start);
            }
            const fuzzyRows = rows.filter((row) => isFuzzyMatch(normalizedProbe, row.nom));
            const targetIndex = rows.findIndex((row) => row.id === probe.expectedId);
            return {
              name,
              prefixCount: (matchQuery.match(/"[^"]+"\\*/g) ?? []).length,
              p50Ms: Number(percentile(samples, 0.5).toFixed(3)),
              p95Ms: Number(percentile(samples, 0.95).toFixed(3)),
              candidates: rows.length,
              fuzzyMatches: fuzzyRows.length,
              fuzzyPrecision: rows.length ? Number((fuzzyRows.length / rows.length).toFixed(4)) : 0,
              expectedTargetFound: targetIndex >= 0,
              expectedTargetRank: targetIndex >= 0 ? targetIndex + 1 : null,
            };
          });
          fallbackStrategyComparison.push({
            family: probe.family,
            query: probe.query,
            normalizedQuery: normalizedProbe,
            expectedId: probe.expectedId,
            measurements,
          });
        }

        benchmarkSqlStatements.length = 0;
        await repo.search({
          q: "UPK service 000006",
          countryCode: "NE",
          limit: 20,
        });
        const aliasSqlStatements = [...benchmarkSqlStatements];
        const statementTimings = aliasSqlStatements.map((statement, index) => {
          const samples: number[] = [];
          let rowCount = 0;
          let error: string | null = null;
          try {
            const prepared = sqlite.prepare(statement.sql);
            for (let run = 0; run < iterations; run += 1) {
              const start = performance.now();
              const rows = prepared.all(...statement.params);
              samples.push(performance.now() - start);
              rowCount = rows.length;
            }
          } catch (caught) {
            error = caught instanceof Error ? caught.message : String(caught);
          }
          return {
            index: index + 1,
            sql: statement.sql.replace(/\s+/g, " ").slice(0, 220),
            p50Ms: samples.length ? Number(percentile(samples, 0.5).toFixed(3)) : null,
            p95Ms: samples.length ? Number(percentile(samples, 0.95).toFixed(3)) : null,
            rowCount,
            ...(error ? { error } : {}),
          };
        });

        console.log(JSON.stringify({
          benchmark: "upk-search-local-sqlite",
          database: "better-sqlite3 file-backed",
          size,
          iterations,
          warmups: 5,
          sqliteVersion: sqlite.prepare("SELECT sqlite_version() AS version").get(),
          databaseBytes: Number(sqlite.pragma("page_count", { simple: true })) * Number(sqlite.pragma("page_size", { simple: true })),
          rssBytes: process.memoryUsage().rss,
          results,
          suggestions: suggestionResults,
          aliasAccessPaths,
          aliasJoinComparison: { equivalent: aliasJoinEquivalent, variants: aliasJoinComparison },
          fallbackStrategyComparison,
          aliasExecutionProfile: {
            statementCount: aliasSqlStatements.length,
            statements: aliasSqlStatements.map((statement) => ({
              ...statement,
              ...(statement.sql.includes("MIN(a.alias)")
                ? {
                    queryPlan: sqlite
                      .prepare(`EXPLAIN QUERY PLAN ${statement.sql}`)
                      .all(...statement.params),
                  }
                : {}),
            })),
          },
          statementTimings,
          note: "Mesure locale synthétique ; les timings SQL sont rejoués indépendamment après capture et ne représentent pas la latence Cloudflare D1 en production.",
        }, null, 2));
      } finally {
        sqlite.close();
        rmSync(filename, { force: true });
        rmSync(`${filename}-wal`, { force: true });
        rmSync(`${filename}-shm`, { force: true });
      }
    }, 300_000);
  }
});
