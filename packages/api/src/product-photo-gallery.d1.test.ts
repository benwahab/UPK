import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { createDb } from "@upk/db";
import { INSERT_PRODUCT_EXTRA_PHOTO_SQL } from "@upk/domain";
import { createTestHarness } from "wrangler";
import { createD1ProfessionalAccountRepository } from "./professional-accounts";
import { createDb as create } from "@upk/db";

type TestDatabase = Parameters<typeof createDb>[0];
type TestEnv = { DB: TestDatabase };

const harness = createTestHarness({
  root: new URL("../../../", import.meta.url).pathname,
  workers: [{ configPath: "infra/wrangler.d1-test.toml" }],
});
const NOW = "2026-06-15T12:00:00.000Z";

async function seed(env: TestEnv) {
  await env.DB.prepare(
    "INSERT INTO users (id, name, email, created_at, updated_at) VALUES ('boss','Boss','boss@upk.test',1,1),('pro','Pro','pro@upk.test',1,1)",
  ).run();
  await env.DB.prepare(`INSERT INTO account_applications
    (id, user_id, account_type, phone, organization_name, establishment_type, city, commune, neighborhood, latitude, longitude, gps_accuracy, status, created_at, updated_at)
    VALUES ('app_pro','pro','professional','90000000','Org','pharmacie','Niamey','Niamey I','Plateau',13.5,2.1,10,'approved',?,?)`).bind(NOW, NOW).run();
  for (const id of ["s1", "s2"]) {
    await env.DB.prepare(`INSERT INTO professional_establishments
      (id, owner_id, establishment_kind, display_name, phone, city, commune, neighborhood, latitude, longitude, status, created_at, updated_at)
      VALUES (?, 'pro', 'commerce', ?, '90000000', 'Niamey', 'Niamey I', 'Plateau', 13.5, 2.1, 'approved', ?, ?)`).bind(id, id, NOW, NOW).run();
    await env.DB.prepare(`INSERT INTO establishment_products
      (id, establishment_id, name, name_normalized, photo_key, active, created_at, updated_at)
      VALUES (?, ?, 'Produit', 'produit', ?, 1, ?, ?)`).bind(`${id}-prod`, id, `professional/${id}/main.webp`, NOW, NOW).run();
  }
}

async function addExtra(env: TestEnv, store: string, key: string, limit: number) {
  const productId = `${store}-prod`;
  const result = await env.DB.prepare(INSERT_PRODUCT_EXTRA_PHOTO_SQL)
    .bind(crypto.randomUUID(), productId, store, key, productId, NOW, productId, limit).run();
  return result.meta.changes;
}

describe("D1 réel — galerie photo par produit (1 / 3 / 5)", () => {
  beforeAll(async () => { await harness.listen(); });
  beforeEach(async () => {
    await harness.reset();
    const worker = harness.getWorker();
    await worker.applyD1Migrations("DB");
    await seed(await worker.getEnv() as TestEnv);
  });
  afterAll(async () => { await harness.close(); });

  it("Essentiel (3) : la photo principale + 2 supplémentaires, la 4e est refusée", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    expect(await addExtra(env, "s1", "k1", 3)).toBe(1);
    expect(await addExtra(env, "s1", "k2", 3)).toBe(1);
    expect(await addExtra(env, "s1", "k3", 3)).toBe(0);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM establishment_product_photos WHERE product_id = 's1-prod'").first<{ n: number }>();
    expect(n?.n).toBe(2);
  });

  it("Croissance (5) : 4 supplémentaires acceptées, la 5e refusée", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    for (let i = 0; i < 4; i += 1) expect(await addExtra(env, "s1", `k${i}`, 5)).toBe(1);
    expect(await addExtra(env, "s1", "k4", 5)).toBe(0);
  });

  it("Découverte (1) : aucune photo supplémentaire", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    expect(await addExtra(env, "s1", "k1", 1)).toBe(0);
  });

  it("le quota d'un produit ne dépend pas de celui d'une autre boutique", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    for (let i = 0; i < 4; i += 1) await addExtra(env, "s1", `a${i}`, 5);
    expect(await addExtra(env, "s2", "b0", 5)).toBe(1);
  });

  it("une même clé R2 ne peut pas être enregistrée deux fois", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    expect(await addExtra(env, "s1", "dup", 5)).toBe(1);
    await expect(addExtra(env, "s2", "dup", 5)).rejects.toThrow();
  });

  it("la suppression du compte met aussi en file le nettoyage des photos supplémentaires", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addExtra(env, "s1", "professional/s1/extra.webp", 5);
    const repo = createD1ProfessionalAccountRepository(create(env.DB));
    await expect(repo.remove("pro", { id: "boss", role: "super_admin" })).resolves.toEqual({ deleted: true });
    const queued = await env.DB.prepare("SELECT object_key FROM professional_r2_cleanup ORDER BY object_key")
      .all<{ object_key: string }>();
    expect(queued.results.map((row: { object_key: string }) => row.object_key)).toEqual([
      "professional/s1/extra.webp", "professional/s1/main.webp", "professional/s2/main.webp",
    ]);
  });
});
