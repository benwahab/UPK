import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@upk/db";
import { createTestHarness } from "wrangler";
import { createD1ProfessionalAccountRepository } from "./professional-accounts";
import { processProfessionalR2Cleanup } from "./professional-r2-cleanup";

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
const actor = { id: "boss", role: "super_admin" };

async function seed(env: TestEnv) {
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO users (id, name, email, created_at, updated_at) VALUES ('boss','Boss','boss@upk.test',1,1),('pro2','Pro 2','pro2@upk.test',1,1)",
  ).run();
  await env.DB.prepare(`INSERT INTO account_applications
    (id, user_id, account_type, phone, organization_name, establishment_type, city, commune, neighborhood, latitude, longitude, gps_accuracy, status, created_at, updated_at)
    VALUES ('app_pro2','pro2','professional','90000000','Org pro2','pharmacie','Niamey','Niamey I','Plateau',13.5,2.1,10,'approved',?,?)`).bind(now, now).run();
  await env.DB.prepare(
    "INSERT INTO categories (id, slug, nom, ordre, created_at) VALUES ('c1','pharmacie','Pharmacie',1,?)",
  ).bind(now).run();
  await env.DB.prepare(
    "INSERT OR IGNORE INTO countries (code, nom, source, updated_at) VALUES ('NE','Niger','test',?)",
  ).bind(now).run();
  await env.DB.prepare(`INSERT INTO places
    (id, nom, nom_normalise, category_id, latitude, longitude, source, owner_id, statut_publication, statut_verification, langue, actif, country_code, created_at, updated_at)
    VALUES ('pl-r2','Pharmacie avec photo','pharmacie avec photo','c1',13.5,2.1,'professional','pro2','valide','verifie','fr',1,'NE',?,?)`).bind(now, now).run();
  await env.DB.prepare(
    "INSERT INTO place_photos (id, place_id, cle_r2, created_at) VALUES ('photo-r2','pl-r2','professionals/pro2/photo.webp',?)",
  ).bind(now).run();
  await env.PHOTOS.put("professionals/pro2/photo.webp", "test-image");
}

describe("D1 réel dans workerd — suppression professionnelle et outbox R2", () => {
  beforeAll(async () => {
    await harness.listen();
  });

  beforeEach(async () => {
    await harness.reset();
    const worker = harness.getWorker();
    await worker.applyD1Migrations("DB");
    await seed(await worker.getEnv() as TestEnv);
  });

  afterAll(async () => {
    await harness.close();
  });

  it("enregistre les clés R2 dans D1, supprime le compte puis traite la file", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    const repo = createD1ProfessionalAccountRepository(createDb(env.DB));

    await expect(repo.remove("pro2", actor)).resolves.toEqual({ deleted: true });
    const queued = await env.DB.prepare(
      "SELECT object_key, status FROM professional_r2_cleanup",
    ).all<{ object_key: string; status: string }>();
    expect(queued.results).toEqual([
      { object_key: "professionals/pro2/photo.webp", status: "pending" },
    ]);
    expect(await env.PHOTOS.get("professionals/pro2/photo.webp")).not.toBeNull();

    await expect(processProfessionalR2Cleanup(env.DB, env.PHOTOS))
      .resolves.toEqual({ processed: 1, failed: 0 });
    const completed = await env.DB.prepare(
      "SELECT status FROM professional_r2_cleanup WHERE object_key = ?",
    ).bind("professionals/pro2/photo.webp").first<{ status: string }>();
    expect(completed).toEqual({ status: "done" });
    expect(await env.PHOTOS.get("professionals/pro2/photo.webp")).toBeNull();
  });

  it("annule le lot D1 entier si la suppression du compte échoue", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    const repo = createD1ProfessionalAccountRepository(createDb(env.DB));
    await env.DB.prepare(`CREATE TRIGGER reject_professional_user_delete
      BEFORE DELETE ON users WHEN OLD.id = 'pro2'
      BEGIN SELECT RAISE(ABORT, 'simulated user delete failure'); END;`).run();

    await expect(repo.remove("pro2", actor)).rejects.toThrow();
    const user = await env.DB.prepare(
      "SELECT id FROM users WHERE id = 'pro2'",
    ).first<{ id: string }>();
    const place = await env.DB.prepare(
      "SELECT id FROM places WHERE id = 'pl-r2'",
    ).first<{ id: string }>();
    const queue = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM professional_r2_cleanup",
    ).first<{ count: number }>();
    const audit = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM journal_admin WHERE action = 'professional.delete'",
    ).first<{ count: number }>();
    expect(user).toEqual({ id: "pro2" });
    expect(place).toEqual({ id: "pl-r2" });
    expect(queue).toEqual({ count: 0 });
    expect(audit).toEqual({ count: 0 });
  });
});
