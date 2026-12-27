import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { createDb } from "@upk/db";
import { CONSUME_STORE_GRANT_SQL, INSERT_EXTRA_STORE_SQL, LINK_STORE_GRANT_SQL } from "@upk/domain";
import { createTestHarness } from "wrangler";

type TestEnv = { DB: Parameters<typeof createDb>[0] };
const harness = createTestHarness({
  root: new URL("../../../", import.meta.url).pathname,
  workers: [{ configPath: "infra/wrangler.d1-test.toml" }],
});
const NOW = "2026-06-15T12:00:00.000Z";

async function createStore(env: TestEnv, grantId: string, storeId: string) {
  const results = await env.DB.batch([
    env.DB.prepare(CONSUME_STORE_GRANT_SQL).bind(NOW, grantId),
    env.DB.prepare(INSERT_EXTRA_STORE_SQL).bind(storeId, "owner", "commerce", `Boutique ${storeId}`, "90000000",
      "Niamey", "Niamey I", "Plateau", 13.5, 2.1, "NE", null, 12, "{}", NOW, NOW),
    env.DB.prepare(LINK_STORE_GRANT_SQL).bind(storeId, grantId),
  ]);
  return Number(results[1]?.meta?.changes ?? 0);
}

describe("D1 réel — boutique supplémentaire par autorisation", () => {
  beforeAll(async () => { await harness.listen(); });
  beforeEach(async () => {
    await harness.reset();
    const worker = harness.getWorker();
    await worker.applyD1Migrations("DB");
    const env = await worker.getEnv() as TestEnv;
    await env.DB.prepare("INSERT INTO users (id, name, email, created_at, updated_at) VALUES ('owner','Owner','o@upk.test',1,1)").run();
    await env.DB.prepare(`INSERT INTO store_grants (id, owner_id, amount_xof, payment_reference, created_at) VALUES ('g1','owner',5000,'REF-1',?),('g2','owner',5000,'REF-2',?)`).bind(NOW, NOW).run();
  });
  afterAll(async () => { await harness.close(); });

  it("crée la boutique et consomme l'autorisation en un seul lot", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    expect(await createStore(env, "g1", "store-1")).toBe(1);
    const grant = await env.DB.prepare("SELECT consumed_at, consumed_establishment_id FROM store_grants WHERE id = 'g1'")
      .first<{ consumed_at: string | null; consumed_establishment_id: string | null }>();
    expect(grant).toEqual({ consumed_at: NOW, consumed_establishment_id: "store-1" });
  });

  it("une autorisation ne sert qu'une fois : le second essai ne crée aucune boutique", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    expect(await createStore(env, "g1", "store-1")).toBe(1);
    expect(await createStore(env, "g1", "store-2")).toBe(0);
    const stores = await env.DB.prepare("SELECT COUNT(*) AS n FROM professional_establishments").first<{ n: number }>();
    expect(stores?.n).toBe(1);
  });

  it("une autorisation révoquée ne crée rien", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await env.DB.prepare("UPDATE store_grants SET revoked_at = ? WHERE id = 'g2'").bind(NOW).run();
    expect(await createStore(env, "g2", "store-x")).toBe(0);
  });

  it("deux autorisations permettent deux boutiques pour le même propriétaire", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    expect(await createStore(env, "g1", "store-1")).toBe(1);
    expect(await createStore(env, "g2", "store-2")).toBe(1);
    const stores = await env.DB.prepare("SELECT COUNT(*) AS n FROM professional_establishments WHERE owner_id = 'owner'").first<{ n: number }>();
    expect(stores?.n).toBe(2);
  });
});
