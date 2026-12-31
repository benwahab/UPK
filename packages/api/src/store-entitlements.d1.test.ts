import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { createDb } from "@upk/db";
import { buildPublicProductVisibility } from "@upk/domain";
import { createTestHarness } from "wrangler";
import {
  authorizeProfessionalStore,
  listAccessibleProfessionalStores,
} from "../../../apps/web/src/lib/professional-store-access.server";

type TestDatabase = Parameters<typeof createDb>[0];
type TestEnv = { DB: TestDatabase };

const harness = createTestHarness({
  root: new URL("../../../", import.meta.url).pathname,
  workers: [{ configPath: "infra/wrangler.d1-test.toml" }],
});

const NOW = "2026-06-15T12:00:00.000Z";
const limits = { decouverte: 10, essentiel: 30, croissance: 70, premium: 0 };

async function addStore(env: TestEnv, id: string, owner: string) {
  await env.DB.prepare(`INSERT INTO professional_establishments
    (id, owner_id, establishment_kind, display_name, phone, city, commune, neighborhood, latitude, longitude, status, created_at, updated_at)
    VALUES (?, ?, 'commerce', ?, '90000000', 'Niamey', 'Niamey I', 'Plateau', 13.5, 2.1, 'approved', ?, ?)`)
    .bind(id, owner, `Boutique ${id}`, NOW, NOW).run();
}

async function addProducts(env: TestEnv, store: string, count: number, active = 1) {
  const statements = [];
  for (let i = 0; i < count; i += 1) {
    const created = new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();
    statements.push(env.DB.prepare(`INSERT INTO establishment_products
      (id, establishment_id, name, name_normalized, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(`${store}-p${String(i).padStart(3, "0")}`, store, `Produit ${i}`, `produit ${i}`, active, created, created));
  }
  await env.DB.batch(statements);
}

async function addSubscription(env: TestEnv, store: string, plan: string, startsAt: string, endsAt: string, status = "active", period = "monthly", price?: number) {
  await env.DB.prepare(`INSERT INTO store_subscriptions
    (id, establishment_id, plan_code, period, starts_at, ends_at, status, price_xof, source, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?)`)
    .bind(crypto.randomUUID(), store, plan, period, startsAt, endsAt, status, price ?? (plan === "premium" ? 20000 : 2500), NOW, NOW).run();
}


async function tryPremiumSecondStoreInsert(env: TestEnv, owner: string, primary: string, id: string, now: string, graceThreshold: string) {
  const template = await env.DB.prepare("SELECT establishment_kind, details_json FROM professional_establishments WHERE id = ?").bind(primary).first<{ establishment_kind: string; details_json: string }>();
  if (!template) throw new Error("Primary store missing");
  return env.DB.prepare(
    "INSERT INTO professional_establishments (id, owner_id, establishment_kind, display_name, phone, city, commune, neighborhood, latitude, longitude, country_code, ville_zone_id, gps_accuracy_m, details_json, status, created_at, updated_at) " +
    "SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NE', NULL, 10, ?, 'draft', ?, ? " +
    "WHERE (SELECT COUNT(*) FROM professional_establishments WHERE owner_id = ?) = 1 " +
    "AND EXISTS (SELECT 1 FROM store_subscriptions ss WHERE ss.establishment_id = ? AND ss.plan_code = 'premium' AND ss.status = 'active' AND ss.starts_at <= ? AND ss.ends_at > ?)"
  ).bind(id, owner, template.establishment_kind, "Deuxième boutique", "90000001", "Niamey", "Niamey I", "Plateau", 13.51, 2.11,
    template.details_json || "{}", now, now, owner, primary, now, graceThreshold).run();
}

async function visibleCount(env: TestEnv, store: string, nowIso = NOW, graceDays = 7) {
  const visibility = buildPublicProductVisibility("ep", { limits, graceDays, nowIso });
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM establishment_products ep WHERE ep.establishment_id = ? AND ep.active = 1 AND ${visibility.sql}`,
  ).bind(store, ...visibility.params).first<{ n: number }>();
  return row?.n ?? 0;
}

describe("D1 réel — droits par boutique, visibilité publique et isolation", () => {
  beforeAll(async () => { await harness.listen(); });
  beforeEach(async () => {
    await harness.reset();
    const worker = harness.getWorker();
    await worker.applyD1Migrations("DB");
    const env = await worker.getEnv() as TestEnv;
    await env.DB.prepare(
      "INSERT INTO users (id, name, email, created_at, updated_at) VALUES ('owner','Owner','owner@upk.test',1,1),('other','Other','other@upk.test',1,1),('emp','Employé','emp@upk.test',1,1)",
    ).run();
  });
  afterAll(async () => { await harness.close(); });

  it("Découverte : seuls les 10 produits les plus anciens sont visibles, les autres sont conservés", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "s1", "owner");
    await addProducts(env, "s1", 60);
    expect(await visibleCount(env, "s1")).toBe(10);
    const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM establishment_products WHERE establishment_id = 's1'").first<{ n: number }>();
    expect(total?.n).toBe(60);
    const hidden = await env.DB.prepare(
      "SELECT id FROM establishment_products WHERE establishment_id = 's1' ORDER BY created_at, id LIMIT 1 OFFSET 10",
    ).first<{ id: string }>();
    expect(hidden?.id).toBe("s1-p010");
  });

  it("un abonnement Essentiel valide montre 30 produits (quota Essentiel) au-delà du quota Découverte", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "s1", "owner");
    await addProducts(env, "s1", 60);
    await addSubscription(env, "s1", "essentiel", "2026-06-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z");
    expect(await visibleCount(env, "s1")).toBe(30);
  });

  it("Premium valide conserve les produits illimités pour cette boutique", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "s1", "owner");
    await addProducts(env, "s1", 600);
    await addSubscription(env, "s1", "premium", "2026-06-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z");
    expect(await visibleCount(env, "s1")).toBe(600);
  });

  it("Croissance valide montre 70 produits, Premium reste illimité (plafonds distincts)", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "c", "owner");
    await addStore(env, "p", "other");
    await addProducts(env, "c", 100);
    await addProducts(env, "p", 100);
    await addSubscription(env, "c", "croissance", "2026-06-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z");
    await addSubscription(env, "p", "premium", "2026-06-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z");
    expect(await visibleCount(env, "c")).toBe(70);
    expect(await visibleCount(env, "p")).toBe(100);
  });

  it("la base accepte Premium annuel et un prix choisi par le Super Admin (aucune contrainte de prix figée)", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "s1", "owner");
    await addSubscription(env, "s1", "premium", "2026-06-01T00:00:00.000Z", "2027-06-01T00:00:00.000Z", "active", "annual", 234000);
    await addSubscription(env, "s1", "premium", "2026-06-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z", "active", "monthly", 25000);
    const rows = await env.DB.prepare("SELECT period, price_xof FROM store_subscriptions WHERE establishment_id = 's1' ORDER BY price_xof").all<{ period: string; price_xof: number }>();
    expect(rows.results).toEqual([{ period: "monthly", price_xof: 25000 }, { period: "annual", price_xof: 234000 }]);
  });

  it("Premium expiré hors grâce : retour à 10 produits visibles, rien n'est supprimé, et le renouvellement les rend", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "s1", "owner");
    await addProducts(env, "s1", 200);
    await addSubscription(env, "s1", "premium", "2026-05-01T00:00:00.000Z", "2026-06-01T00:00:00.000Z");
    expect(await visibleCount(env, "s1", "2026-06-05T00:00:00.000Z")).toBe(200);
    expect(await visibleCount(env, "s1", "2026-06-20T00:00:00.000Z")).toBe(10);
    const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM establishment_products WHERE establishment_id = 's1'").first<{ n: number }>();
    expect(total?.n).toBe(200);
    await addSubscription(env, "s1", "premium", "2026-06-20T00:00:00.000Z", "2026-07-20T00:00:00.000Z");
    expect(await visibleCount(env, "s1", "2026-06-21T00:00:00.000Z")).toBe(200);
  });

  it("grâce de 7 jours : droits conservés, puis retour à 10 sans suppression", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "s1", "owner");
    await addProducts(env, "s1", 60);
    await addSubscription(env, "s1", "essentiel", "2026-05-01T00:00:00.000Z", "2026-06-01T00:00:00.000Z");
    expect(await visibleCount(env, "s1", "2026-06-07T23:00:00.000Z")).toBe(30);
    expect(await visibleCount(env, "s1", "2026-06-08T00:00:01.000Z")).toBe(10);
  });

  it("un abonnement annulé ou futur n'ouvre aucun droit", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "s1", "owner");
    await addProducts(env, "s1", 60);
    await addSubscription(env, "s1", "croissance", "2026-06-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z", "cancelled");
    await addSubscription(env, "s1", "croissance", "2026-09-01T00:00:00.000Z", "2026-10-01T00:00:00.000Z");
    expect(await visibleCount(env, "s1")).toBe(10);
  });

  it("l'abonnement de la boutique A ne profite pas à la boutique B du même propriétaire", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "a", "owner");
    await addStore(env, "b", "owner");
    await addProducts(env, "a", 60);
    await addProducts(env, "b", 60);
    await addSubscription(env, "a", "essentiel", "2026-06-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z");
    expect(await visibleCount(env, "a")).toBe(30);
    expect(await visibleCount(env, "b")).toBe(10);
  });

  it("les produits archivés ne consomment pas de place visible", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "s1", "owner");
    await addProducts(env, "s1", 30, 0);
    await env.DB.prepare(`INSERT INTO establishment_products (id, establishment_id, name, name_normalized, active, created_at, updated_at)
      VALUES ('x', 's1', 'Seul', 'seul', 1, ?, ?)`).bind(NOW, NOW).run();
    expect(await visibleCount(env, "s1")).toBe(1);
  });

  it("isolation : un propriétaire gère plusieurs boutiques, jamais celles d'un autre", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "a", "owner");
    await addStore(env, "b", "owner");
    await addStore(env, "c", "other");
    const stores = await listAccessibleProfessionalStores(env.DB, "owner");
    expect(stores.map((s) => s.id)).toEqual(["a", "b"]);
    expect(await authorizeProfessionalStore(env.DB, "owner", "c")).toBeNull();
    expect(await authorizeProfessionalStore(env.DB, "other", "a")).toBeNull();
    expect((await authorizeProfessionalStore(env.DB, "owner", "b"))?.role).toBe("owner");
  });

  it("un employé n'accède qu'à sa boutique et sa révocation est immédiate", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "a", "owner");
    await addStore(env, "b", "owner");
    await env.DB.prepare(`INSERT INTO account_applications
      (id, user_id, account_type, phone, organization_name, establishment_type, city, commune, neighborhood, latitude, longitude, gps_accuracy, status, created_at, updated_at)
      VALUES ('app_owner','owner','professional','90000000','Org','pharmacie','Niamey','Niamey I','Plateau',13.5,2.1,10,'approved',?,?)`).bind(NOW, NOW).run();
    await env.DB.prepare(`INSERT INTO professional_establishment_members
      (id, establishment_id, user_id, role, permissions_json, active, created_at, updated_at)
      VALUES ('m1','a','emp','employee','["catalog.read","establishment.read"]',1,?,?)`).bind(NOW, NOW).run();
    expect((await authorizeProfessionalStore(env.DB, "emp", "a", "catalog.read"))?.role).toBe("employee");
    expect(await authorizeProfessionalStore(env.DB, "emp", "a", "catalog.write")).toBeNull();
    expect(await authorizeProfessionalStore(env.DB, "emp", "b", "catalog.read")).toBeNull();
    expect((await listAccessibleProfessionalStores(env.DB, "emp")).map((s) => s.id)).toEqual(["a"]);
    await env.DB.prepare("UPDATE professional_establishment_members SET active = 0 WHERE id = 'm1'").run();
    expect(await authorizeProfessionalStore(env.DB, "emp", "a", "catalog.read")).toBeNull();
    await env.DB.prepare("UPDATE professional_establishment_members SET active = 1 WHERE id = 'm1'").run();
    expect((await authorizeProfessionalStore(env.DB, "emp", "a", "catalog.read"))?.role).toBe("employee");
    // Propriétaire suspendu : tous ses collaborateurs perdent l'accès, le propriétaire garde le sien.
    await env.DB.prepare("UPDATE account_applications SET status = 'suspended' WHERE user_id = 'owner'").run();
    expect(await authorizeProfessionalStore(env.DB, "emp", "a", "catalog.read")).toBeNull();
    expect((await authorizeProfessionalStore(env.DB, "owner", "a"))?.role).toBe("owner");
  });
  it("Premium actif autorise une deuxième boutique en Découverte sans abonnement hérité", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "primary", "owner");
    await addSubscription(env, "primary", "premium", "2026-06-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z");
    const result = await tryPremiumSecondStoreInsert(env, "owner", "primary", "second", NOW, "2026-06-08T12:00:00.000Z");
    expect(Number(result.meta?.changes ?? 0)).toBe(1);
    const second = await env.DB.prepare("SELECT id, status FROM professional_establishments WHERE id = 'second'").first<{ id: string; status: string }>();
    expect(second).toEqual({ id: "second", status: "draft" });
    const inherited = await env.DB.prepare("SELECT COUNT(*) AS n FROM store_subscriptions WHERE establishment_id = 'second'").first<{ n: number }>();
    expect(inherited?.n).toBe(0);
  });

  it("Premium expiré dans la période de grâce autorise encore la deuxième boutique", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "primary", "owner");
    await addSubscription(env, "primary", "premium", "2026-05-01T00:00:00.000Z", "2026-06-12T12:00:00.000Z");
    const result = await tryPremiumSecondStoreInsert(env, "owner", "primary", "second", NOW, "2026-06-08T12:00:00.000Z");
    expect(Number(result.meta?.changes ?? 0)).toBe(1);
  });

  it("Premium hors période de grâce ne permet pas la deuxième boutique gratuite", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "primary", "owner");
    await addSubscription(env, "primary", "premium", "2026-05-01T00:00:00.000Z", "2026-06-01T00:00:00.000Z");
    const result = await tryPremiumSecondStoreInsert(env, "owner", "primary", "second", NOW, "2026-06-08T12:00:00.000Z");
    expect(Number(result.meta?.changes ?? 0)).toBe(0);
  });

  it("la gratuité Premium ne s'applique pas à une troisième boutique", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "primary", "owner");
    await addStore(env, "second", "owner");
    await addSubscription(env, "primary", "premium", "2026-06-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z");
    const result = await tryPremiumSecondStoreInsert(env, "owner", "primary", "third", NOW, "2026-06-08T12:00:00.000Z");
    expect(Number(result.meta?.changes ?? 0)).toBe(0);
  });

  it("isole les vidéos promotionnelles et les réservations TUS par boutique", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await addStore(env, "video-a", "owner");
    await addStore(env, "video-b", "owner");
    await env.DB.prepare(
      "INSERT INTO store_promotional_videos (id, establishment_id, stream_uid, title, href, active, status, created_at, updated_at) VALUES ('video-1', 'video-a', 'stream-uid-a', 'Vidéo A', '', 1, 'ready', ?, ?)",
    ).bind(NOW, NOW).run();
    await env.DB.prepare(
      "INSERT INTO store_promotional_video_uploads (id, establishment_id, stream_uid, upload_location, expires_at, created_at) VALUES ('upload-1', 'video-a', 'stream-uid-b', 'https://upload.videodelivery.net/private-a', '2026-07-01T00:00:00.000Z', ?)",
    ).bind(NOW).run();
    const videosA = await env.DB.prepare("SELECT COUNT(*) AS n FROM store_promotional_videos WHERE establishment_id = 'video-a'").first<{ n: number }>();
    const videosB = await env.DB.prepare("SELECT COUNT(*) AS n FROM store_promotional_videos WHERE establishment_id = 'video-b'").first<{ n: number }>();
    const reservationB = await env.DB.prepare("SELECT COUNT(*) AS n FROM store_promotional_video_uploads WHERE establishment_id = 'video-b' AND upload_location = 'https://upload.videodelivery.net/private-a'").first<{ n: number }>();
    expect(videosA?.n).toBe(1);
    expect(videosB?.n).toBe(0);
    expect(reservationB?.n).toBe(0);
    await env.DB.prepare("DELETE FROM professional_establishments WHERE id = 'video-a'").run();
    const cleanup = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM store_promotional_videos WHERE establishment_id = 'video-a') + (SELECT COUNT(*) FROM store_promotional_video_uploads WHERE establishment_id = 'video-a') AS n").first<{ n: number }>();
    expect(cleanup?.n).toBe(0);
  });

});
