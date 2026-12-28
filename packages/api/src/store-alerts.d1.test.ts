import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { createDb } from "@upk/db";
import { offerConfirmCutoff } from "@upk/domain";
import { createTestHarness } from "wrangler";
import {
  completeStoreTask, confirmProductOffer, createStoreTask, dismissAlert, listStoreTasks,
  loadDemandAlerts, loadSearchTrends, loadStoreAlerts, loadStoreStats,
} from "../../../apps/web/src/lib/store-alerts.server";

type TestDatabase = Parameters<typeof createDb>[0];
type TestEnv = { DB: TestDatabase };
const harness = createTestHarness({
  root: new URL("../../../", import.meta.url).pathname,
  workers: [{ configPath: "infra/wrangler.d1-test.toml" }],
});

const NOW = "2026-12-28T10:00:00.000Z";
const daysAgo = (n: number) => new Date(Date.parse(NOW) - n * 86_400_000).toISOString();

async function seed(env: TestEnv) {
  for (const [id, owner] of [["s1", "owner1"], ["s2", "owner2"]] as const) {
    await env.DB.prepare(`INSERT INTO users (id, name, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)`)
      .bind(owner, owner, `${owner}@x.ne`, NOW, NOW).run();
    await env.DB.prepare(`INSERT INTO professional_establishments
      (id, owner_id, establishment_kind, display_name, phone, city, commune, neighborhood, latitude, longitude, status, created_at, updated_at)
      VALUES (?, ?, 'commerce', ?, '90000000', 'Niamey', 'Niamey I', 'Plateau', 13.5, 2.1, 'approved', ?, ?)`)
      .bind(id, owner, `Boutique ${id}`, NOW, NOW).run();
  }
  await env.DB.prepare(`INSERT INTO users (id, name, email, email_verified, created_at, updated_at) VALUES ('emp1','Awa','emp1@x.ne',1,?,?)`).bind(NOW, NOW).run();
  await env.DB.prepare(`INSERT INTO professional_establishment_members (id, establishment_id, user_id, permissions_json, active, created_at, updated_at)
    VALUES ('m1','s1','emp1','["catalog.read"]',1,?,?)`).bind(NOW, NOW).run();
}
async function product(env: TestEnv, id: string, store: string, over: { avail?: string; updated?: string; qty?: number | null; expires?: string | null } = {}) {
  await env.DB.prepare(`INSERT INTO establishment_products
    (id, establishment_id, name, name_normalized, availability, availability_updated_at, stock_quantity, expires_on, active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
    .bind(id, store, `Produit ${id}`, `produit ${id}`, over.avail ?? "available", over.updated ?? NOW, over.qty ?? null, over.expires ?? null, NOW, NOW).run();
}

describe("D1 réel — alertes, tâches, confirmation et statistiques", () => {
  beforeAll(async () => { await harness.listen(); });
  beforeEach(async () => {
    await harness.reset();
    const worker = harness.getWorker();
    await worker.applyD1Migrations("DB");
    await seed(await worker.getEnv() as TestEnv);
  });
  afterAll(async () => { await harness.close(); });

  it("calcule les alertes de stock et de fraîcheur, et écarte celles que l'utilisateur ferme", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await product(env, "a", "s1", { avail: "unavailable" });
    await product(env, "b", "s1", { qty: 2 });
    await product(env, "c", "s1", { updated: daysAgo(20) });
    await product(env, "d", "s1", { updated: daysAgo(8) });
    await product(env, "e", "s1");
    let alerts = await loadStoreAlerts(env.DB, "owner1", "s1", NOW, 7);
    expect(alerts.map((a) => a.key).sort()).toEqual(["low_stock:b", "out_of_stock:a", "reminder:d", "to_confirm:c"]);
    await dismissAlert(env.DB, "owner1", "s1", "low_stock:b", NOW);
    alerts = await loadStoreAlerts(env.DB, "owner1", "s1", NOW, 7);
    expect(alerts.find((a) => a.key === "low_stock:b")).toBeUndefined();
    // Elle revient après 3 jours si le problème persiste, et reste visible pour un autre utilisateur.
    expect((await loadStoreAlerts(env.DB, "owner1", "s1", daysAgo(-4), 7)).some((a) => a.key === "low_stock:b")).toBe(true);
    expect((await loadStoreAlerts(env.DB, "emp1", "s1", NOW, 7)).some((a) => a.key === "low_stock:b")).toBe(true);
  });

  it("isole les alertes entre boutiques", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await product(env, "a", "s1", { avail: "unavailable" });
    expect(await loadStoreAlerts(env.DB, "owner2", "s2", NOW, 7)).toEqual([]);
  });

  it("confirmer une offre la remet à jour sans toucher au reste, et reste limité à sa boutique", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await product(env, "c", "s1", { updated: daysAgo(20), qty: 9 });
    expect(await confirmProductOffer(env.DB, "s2", "c", NOW)).toBe(false);
    expect(await confirmProductOffer(env.DB, "s1", "c", NOW)).toBe(true);
    const row = await env.DB.prepare("SELECT availability_updated_at AS u, stock_quantity AS q, price_xof AS p FROM establishment_products WHERE id = 'c'").first<{ u: string; q: number; p: number | null }>();
    expect(row).toEqual({ u: NOW, q: 9, p: null });
    expect(await loadStoreAlerts(env.DB, "owner1", "s1", NOW, 7)).toEqual([]);
  });

  it("une offre non confirmée depuis 14 jours est écartée du filtre de recherche publique", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await product(env, "fresh", "s1", { updated: daysAgo(13) });
    await product(env, "stale", "s1", { updated: daysAgo(14) });
    await product(env, "never", "s1", { updated: "" });
    const rows = await env.DB.prepare("SELECT id FROM establishment_products WHERE availability = 'available' AND availability_updated_at > ? ORDER BY id")
      .bind(offerConfirmCutoff(NOW)).all<{ id: string }>();
    expect((rows.results ?? []).map((r: { id: string }) => r.id)).toEqual(["fresh"]);
  });

  it("tâches : création, affectation limitée aux collaborateurs de la boutique, visibilité et clôture", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await product(env, "a", "s1");
    expect(await createStoreTask(env.DB, "s1", "owner1", "owner1", { title: "ab" }, NOW)).toHaveProperty("error");
    expect(await createStoreTask(env.DB, "s1", "owner1", "owner1", { title: "Recompter", assignedToUserId: "owner2" }, NOW)).toHaveProperty("error");
    expect(await createStoreTask(env.DB, "s1", "owner1", "owner1", { title: "Recompter", productId: "inconnu" }, NOW)).toHaveProperty("error");
    const mine = await createStoreTask(env.DB, "s1", "owner1", "owner1", { title: "Recompter le stock", assignedToUserId: "emp1", productId: "a" }, NOW);
    const other = await createStoreTask(env.DB, "s1", "owner1", "owner1", { title: "Appeler le fournisseur" }, NOW);
    if ("error" in mine || "error" in other) throw new Error("création attendue");
    expect((await listStoreTasks(env.DB, "s1", "emp1", false)).map((t) => t.id)).toEqual([mine.id]);
    expect((await listStoreTasks(env.DB, "s1", "owner1", true)).length).toBe(2);
    expect(await listStoreTasks(env.DB, "s2", "owner2", true)).toEqual([]);
    expect(await completeStoreTask(env.DB, "s1", other.id, "emp1", false, NOW)).toBe(false);
    expect(await completeStoreTask(env.DB, "s2", mine.id, "owner2", true, NOW)).toBe(false);
    expect(await completeStoreTask(env.DB, "s1", mine.id, "emp1", false, NOW)).toBe(true);
    expect(await completeStoreTask(env.DB, "s1", mine.id, "emp1", false, NOW)).toBe(false);
  });

  it("alerte d'abonnement : fin proche puis période de grâce", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await env.DB.prepare(`INSERT INTO store_subscriptions (id, establishment_id, plan_code, period, starts_at, ends_at, status, price_xof, source, created_at, updated_at)
      VALUES ('sub1','s1','essentiel','monthly',?,?,'active',2500,'manual',?,?)`).bind(daysAgo(27), daysAgo(-3), NOW, NOW).run();
    expect((await loadStoreAlerts(env.DB, "owner1", "s1", NOW, 7)).map((a) => a.kind)).toEqual(["subscription_expiring"]);
    expect((await loadStoreAlerts(env.DB, "owner1", "s1", daysAgo(-5), 7)).map((a) => a.kind)).toEqual(["subscription_grace"]);
    expect(await loadStoreAlerts(env.DB, "owner1", "s1", daysAgo(-12), 7)).toEqual([]);
  });

  it("statistiques : visites réelles de la fiche, jamais de ventes, tendances sous seuil masquées", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await env.DB.prepare(`INSERT INTO places (id, nom, source, statut_publication, actif, created_at, updated_at) VALUES ('pl1','Boutique s1','professional','valide',1,?,?)`).bind(NOW, NOW).run().catch(() => undefined);
    for (const [i, v] of ["v1", "v1", "v2"].entries()) {
      await env.DB.prepare(`INSERT INTO analytics_events (id, visitor_id, session_id, event_name, page_path, device_type, created_at) VALUES (?, ?, 's', 'page_view', '/fr/places/pl1', 'mobile', ?)`)
        .bind(`e${i}`, v.padEnd(16, "0"), daysAgo(2)).run();
    }
    await product(env, "a", "s1"); await product(env, "b", "s1", { avail: "unavailable" });
    const stats = await loadStoreStats(env.DB, "s1", "pl1", daysAgo(30));
    expect(stats).toEqual({ pageViews: 3, uniqueVisitors: 2, products: 2, available: 1, unavailable: 1 });
    expect(stats).not.toHaveProperty("sold");
    for (let i = 0; i < 4; i += 1) await env.DB.prepare("INSERT INTO product_search_log (id, query_normalized, result_count, created_at) VALUES (?, 'riz', 0, ?)").bind(`q${i}`, daysAgo(1)).run();
    await env.DB.prepare("INSERT INTO product_search_log (id, query_normalized, result_count, created_at) VALUES ('q9', 'lait', 2, ?)").bind(daysAgo(1)).run();
    const trends = await loadSearchTrends(env.DB, daysAgo(30));
    expect(trends.top[0]).toEqual({ query: "riz", count: 4 });
    expect(trends.missing).toEqual([{ query: "riz", count: 4 }]);
  });

  async function logSearches(env: TestEnv, query: string, lat: number, lng: number, count: number, ageDays = 1) {
    const stmts = [];
    for (let i = 0; i < count; i += 1) {
      stmts.push(env.DB.prepare("INSERT INTO product_search_log (id, query_normalized, result_count, created_at, cell_lat, cell_lng) VALUES (?, ?, 0, ?, ?, ?)")
        .bind(crypto.randomUUID(), query, daysAgo(ageDays), lat, lng));
    }
    await env.DB.batch(stmts);
  }

  it("alerte de demande : ajouter un produit près de la boutique, ouvrir une boutique dans une zone éloignée", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await product(env, "a", "s1");
    await logSearches(env, "riz", 13.51, 2.1, 35);        // 5/jour, zone de la boutique (13.5, 2.1)
    await logSearches(env, "produit a", 13.51, 2.1, 70);  // déjà au catalogue
    await logSearches(env, "huile", 13.6, 2.3, 70);       // 10/jour, zone éloignée
    await logSearches(env, "sucre", 13.6, 2.3, 69);       // sous le seuil
    await logSearches(env, "mil", 13.51, 2.1, 34);        // sous le seuil
    await logSearches(env, "sel", 13.51, 2.1, 100, 20);   // hors fenêtre de 7 jours
    const alerts = await loadDemandAlerts(env.DB, "owner1", "s1", NOW);
    expect(alerts.map((a) => a.kind).sort()).toEqual(["demand_add_products", "demand_new_zone"]);
    expect(alerts.find((a) => a.kind === "demand_add_products")?.title).toContain("« riz »");
    expect(alerts.find((a) => a.kind === "demand_new_zone")?.title).toContain("« huile »");
    expect(alerts.find((a) => a.kind === "demand_add_products")?.title).toContain("Plateau");
    // Une autre boutique du propriétaire déjà présente dans la zone éloignée supprime l'ouverture suggérée.
    await env.DB.prepare(`INSERT INTO professional_establishments (id, owner_id, establishment_kind, display_name, phone, city, commune, neighborhood, latitude, longitude, status, created_at, updated_at)
      VALUES ('s3','owner1','commerce','Annexe','90000001','Niamey','Niamey V','Nord',13.6,2.3,'approved',?,?)`).bind(NOW, NOW).run();
    expect((await loadDemandAlerts(env.DB, "owner1", "s1", NOW)).map((a) => a.kind)).toEqual(["demand_add_products"]);
  });
});
