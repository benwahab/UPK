import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestHarness } from "wrangler";
import { applyPaymentEvent, createBillingOrder } from "./billing-repositories";

const harness = createTestHarness({
  root: new URL("../../../", import.meta.url).pathname,
  workers: [{ configPath: "infra/wrangler.d1-test.toml" }],
});

type TestEnv = { DB: Parameters<typeof createBillingOrder>[0] & { prepare(q: string): { bind(...v: unknown[]): { run(): Promise<unknown>; first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }> } } } };
const NOW = "2026-06-15T12:00:00.000Z";

async function setup(env: TestEnv) {
  await env.DB.prepare(
    "INSERT INTO users (id, name, email, created_at, updated_at) VALUES ('owner','Owner','owner@upk.test',1,1)",
  ).bind().run();
  await env.DB.prepare(`INSERT INTO professional_establishments
    (id, owner_id, establishment_kind, display_name, phone, city, commune, neighborhood, latitude, longitude, status, created_at, updated_at)
    VALUES ('s1', 'owner', 'commerce', 'Boutique', '90000000', 'Niamey', 'Niamey I', 'Plateau', 13.5, 2.1, 'approved', ?, ?)`).bind(NOW, NOW).run();
}

const event = (reference: string, over: Record<string, unknown> = {}) => ({
  eventId: "evt-1", orderReference: reference, status: "succeeded" as const, amountXof: 2500, currency: "XOF", providerTransactionId: "tx-1", ...over,
});

describe("paiement en ligne (D1 réel)", () => {
  beforeAll(async () => { await harness.listen(); });
  beforeEach(async () => {
    await harness.reset();
    const worker = harness.getWorker();
    await worker.applyD1Migrations("DB");
    await setup(await worker.getEnv() as TestEnv);
  });
  afterAll(async () => { await harness.close(); });

  async function order(env: TestEnv, amount = 2500) {
    return createBillingOrder(env.DB, { establishmentId: "s1", ownerId: "owner", provider: "test", quote: { planCode: "essentiel", period: "monthly", amountXof: amount, currency: "XOF" }, now: NOW });
  }
  const count = async (env: TestEnv, table: string, where = "1=1") =>
    (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).bind().first<{ n: number }>())?.n;

  it("un paiement confirmé active une seule période ; le rejeu ne la double pas", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    const o = await order(env);
    expect((await applyPaymentEvent(env.DB, "test", event(o.reference), NOW)).outcome).toBe("activated");
    expect((await applyPaymentEvent(env.DB, "test", event(o.reference), NOW)).outcome).toBe("ignored");
    expect((await applyPaymentEvent(env.DB, "test", event(o.reference, { eventId: "evt-2" }), NOW)).outcome).toBe("ignored");
    expect(await count(env, "store_subscriptions", "source = 'online'")).toBe(1);
    expect(await count(env, "billing_payments")).toBe(1);
    expect((await env.DB.prepare("SELECT state FROM billing_orders WHERE id = ?").bind(o.id).first<{ state: string }>())?.state).toBe("paid");
  });

  it("reprend un événement resté en cours après une panne D1", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    const o = await order(env);
    await env.DB.prepare("INSERT INTO payment_webhook_events (id, provider, event_id, order_reference, outcome, detail, received_at) VALUES ('stuck', 'test', 'evt-1', ?, 'ignored', 'en cours', ?)").bind(o.reference, NOW).run();

    await expect(applyPaymentEvent(env.DB, "test", event(o.reference), NOW)).rejects.toThrow("Interrupted payment event");
    expect(await count(env, "payment_webhook_events", "event_id = 'evt-1'")).toBe(0);

    expect((await applyPaymentEvent(env.DB, "test", event(o.reference), NOW)).outcome).toBe("activated");
    expect(await count(env, "store_subscriptions", "source = 'online'")).toBe(1);
  });

  it("refuse un montant différent et n'active rien", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    const o = await order(env);
    expect((await applyPaymentEvent(env.DB, "test", event(o.reference, { amountXof: 1 }), NOW)).outcome).toBe("rejected");
    expect(await count(env, "store_subscriptions")).toBe(0);
    expect((await env.DB.prepare("SELECT state FROM billing_orders WHERE id = ?").bind(o.id).first<{ state: string }>())?.state).toBe("pending");
  });

  it("refuse une commande inconnue ou un autre prestataire", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    const o = await order(env);
    expect((await applyPaymentEvent(env.DB, "test", event("UPK-INCONNUE"), NOW)).outcome).toBe("rejected");
    expect((await applyPaymentEvent(env.DB, "autre", event(o.reference, { eventId: "evt-9" }), NOW)).outcome).toBe("rejected");
    expect(await count(env, "store_subscriptions")).toBe(0);
  });

  it("un échec marque la commande en échec sans abonnement", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    const o = await order(env);
    expect((await applyPaymentEvent(env.DB, "test", event(o.reference, { status: "failed" }), NOW)).outcome).toBe("failed");
    expect(await count(env, "store_subscriptions")).toBe(0);
  });

  it("un renouvellement commence à l'échéance de l'abonnement en cours", async () => {
    const env = await harness.getWorker().getEnv() as TestEnv;
    await env.DB.prepare(`INSERT INTO store_subscriptions (id, establishment_id, plan_code, period, starts_at, ends_at, status, price_xof, source, created_at, updated_at)
      VALUES ('old', 's1', 'essentiel', 'monthly', '2026-06-01T00:00:00.000Z', '2026-07-01T00:00:00.000Z', 'active', 2500, 'manual', ?, ?)`).bind(NOW, NOW).run();
    const o = await order(env);
    await applyPaymentEvent(env.DB, "test", event(o.reference), NOW);
    const sub = await env.DB.prepare("SELECT starts_at, ends_at FROM store_subscriptions WHERE source = 'online'").bind().first<{ starts_at: string; ends_at: string }>();
    expect(sub).toEqual({ starts_at: "2026-07-01T00:00:00.000Z", ends_at: "2026-08-01T00:00:00.000Z" });
  });
});
