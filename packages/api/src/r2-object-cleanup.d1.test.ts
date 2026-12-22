import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@upk/db";
import { createTestHarness } from "wrangler";
import { processR2ObjectCleanup } from "./r2-object-cleanup";

type TestDatabase = Parameters<typeof createDb>[0];
type TestBucket = {
  put(key: string, value: string): Promise<unknown>;
  get(key: string): Promise<unknown>;
  delete(key: string): Promise<void>;
};
type TestEnv = { DB: TestDatabase; PHOTOS: TestBucket };

const harness = createTestHarness({
  root: new URL("../../../", import.meta.url).pathname,
  workers: [{ configPath: "infra/wrangler.d1-test.toml" }],
});

describe("D1 réel dans workerd — outbox R2 partagée", () => {
  beforeAll(async () => {
    await harness.listen();
  });

  beforeEach(async () => {
    await harness.reset();
    const worker = harness.getWorker();
    await worker.applyD1Migrations("DB");
  });

  afterAll(async () => {
    await harness.close();
  });

  it("met en file et supprime un upload expiré non finalisé", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    const key = "partners/abandoned.webp";
    await env.PHOTOS.put(key, "test-image");
    await env.DB.prepare(
      "INSERT INTO r2_upload_staging (object_key, scope, created_at, expires_at) VALUES (?, 'partners', ?, ?)",
    ).bind(key, "2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z").run();

    await expect(processR2ObjectCleanup(env.DB, env.PHOTOS)).resolves.toEqual({
      processed: 1,
      failed: 0,
      expiredUploadsQueued: 1,
    });

    const staging = await env.DB.prepare(
      "SELECT object_key FROM r2_upload_staging WHERE object_key = ?",
    ).bind(key).first<{ object_key: string }>();
    const task = await env.DB.prepare(
      "SELECT object_key, status FROM r2_object_cleanup WHERE object_key = ?",
    ).bind(key).first<{ object_key: string; status: string }>();
    expect(staging).toBeNull();
    expect(task).toEqual({ object_key: key, status: "done" });
    expect(await env.PHOTOS.get(key)).toBeNull();
  });

  it("préserve un upload expiré déjà finalisé dans le contenu", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    const key = "partners/published.webp";
    await env.PHOTOS.put(key, "published-image");
    await env.DB.prepare(
      "INSERT INTO r2_upload_staging (object_key, scope, created_at, expires_at, finalized_at) VALUES (?, 'partners', ?, ?, ?)",
    ).bind(key, "2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z", "2026-01-01T01:00:00.000Z").run();

    await expect(processR2ObjectCleanup(env.DB, env.PHOTOS)).resolves.toEqual({
      processed: 0,
      failed: 0,
      expiredUploadsQueued: 0,
    });
    const staging = await env.DB.prepare(
      "SELECT object_key, finalized_at FROM r2_upload_staging WHERE object_key = ?",
    ).bind(key).first<{ object_key: string; finalized_at: string }>();
    expect(staging).toEqual({ object_key: key, finalized_at: "2026-01-01T01:00:00.000Z" });
    expect(await env.PHOTOS.get(key)).not.toBeNull();
  });

  it("annule l'insertion dans la file si le retrait du staging échoue", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    const key = "ads/rollback.webp";
    await env.PHOTOS.put(key, "test-image");
    await env.DB.prepare(
      "INSERT INTO r2_upload_staging (object_key, scope, created_at, expires_at) VALUES (?, 'ads', ?, ?)",
    ).bind(key, "2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z").run();
    await env.DB.prepare(`CREATE TRIGGER reject_staging_cleanup
      BEFORE DELETE ON r2_upload_staging
      BEGIN SELECT RAISE(ABORT, 'simulated staging cleanup failure'); END;`).run();

    const errors: string[] = [];
    await expect(processR2ObjectCleanup(env.DB, env.PHOTOS, (message) => errors.push(message)))
      .resolves.toMatchObject({ processed: 0, failed: 0, expiredUploadsQueued: 0 });

    const staging = await env.DB.prepare(
      "SELECT object_key FROM r2_upload_staging WHERE object_key = ?",
    ).bind(key).first<{ object_key: string }>();
    const queue = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM r2_object_cleanup WHERE object_key = ?",
    ).bind(key).first<{ count: number }>();
    expect(staging).toEqual({ object_key: key });
    expect(queue?.count).toBe(0);
    expect(await env.PHOTOS.get(key)).not.toBeNull();
    expect(errors).toContain("Expired R2 upload staging could not be queued.");
  });
});
