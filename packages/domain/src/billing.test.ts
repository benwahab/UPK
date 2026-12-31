import { describe, expect, it } from "vitest";
import { decidePaymentEvent, quoteOrder, renewalWindow, signHmacSha256, verifyHmacSha256, type PaymentEvent } from "./billing";

const plans = [
  { code: "essentiel", monthlyPriceXof: 2500, annualPriceXof: 24000, active: true },
  { code: "croissance", monthlyPriceXof: 10000, annualPriceXof: 114000, active: false },
  { code: "premium", monthlyPriceXof: 20000, annualPriceXof: 234000, active: true },
];

describe("quoteOrder", () => {
  it("prend le prix dans la configuration, jamais dans la requête", () => {
    expect(quoteOrder(plans, "essentiel", "annual")).toEqual({ planCode: "essentiel", period: "annual", amountXof: 24000, currency: "XOF" });
  });
  it("accepte Premium au mois et à l'année, selon le prix publié", () => {
    expect(quoteOrder(plans, "premium", "monthly")).toMatchObject({ amountXof: 20000 });
    expect(quoteOrder(plans, "premium", "annual")).toMatchObject({ amountXof: 234000 });
    expect(quoteOrder(plans.map((plan) => plan.code === "premium" ? { ...plan, annualPriceXof: 0 } : plan), "premium", "annual")).toHaveProperty("error");
  });
  it("refuse formule inconnue, inactive et période inconnue", () => {
    expect(quoteOrder(plans, "decouverte", "monthly")).toHaveProperty("error");
    expect(quoteOrder(plans, "croissance", "monthly")).toHaveProperty("error");
    expect(quoteOrder(plans, "essentiel", "weekly")).toHaveProperty("error");
  });
});

describe("renewalWindow", () => {
  it("renouvelle à l'échéance d'un abonnement encore valide", () => {
    expect(renewalWindow("2026-07-01T00:00:00.000Z", "2026-06-20T10:00:00.000Z", "monthly")).toEqual({ startsAt: "2026-07-01T00:00:00.000Z", endsAt: "2026-08-01T00:00:00.000Z" });
  });
  it("commence au paiement si l'abonnement est échu ou absent", () => {
    expect(renewalWindow("2026-06-01T00:00:00.000Z", "2026-06-05T10:00:00.000Z", "monthly").startsAt).toBe("2026-06-05T10:00:00.000Z");
    expect(renewalWindow(null, "2026-06-05T10:00:00.000Z", "annual").endsAt).toBe("2027-06-05T10:00:00.000Z");
  });
});

describe("decidePaymentEvent", () => {
  const event: PaymentEvent = { eventId: "e1", orderReference: "UPK-1", status: "succeeded", amountXof: 2500, currency: "XOF", providerTransactionId: "t1" };
  const order = { state: "pending" as const, amountXof: 2500, currency: "XOF" };
  it("active seulement si le montant et la devise correspondent", () => {
    expect(decidePaymentEvent(order, event)).toEqual({ action: "activate" });
    expect(decidePaymentEvent(order, { ...event, amountXof: 100 }).action).toBe("reject");
    expect(decidePaymentEvent(order, { ...event, currency: "EUR" }).action).toBe("reject");
  });
  it("ne double jamais une commande déjà payée et refuse une commande inconnue ou clôturée", () => {
    expect(decidePaymentEvent({ ...order, state: "paid" }, event).action).toBe("ignore");
    expect(decidePaymentEvent(null, event).action).toBe("reject");
    expect(decidePaymentEvent({ ...order, state: "expired" }, event).action).toBe("reject");
  });
  it("un échec marque la commande en échec", () => {
    expect(decidePaymentEvent(order, { ...event, status: "failed" })).toEqual({ action: "mark_failed" });
  });
});

describe("signature HMAC", () => {
  it("accepte la bonne signature et refuse toute autre", async () => {
    const body = '{"a":1}';
    const sig = await signHmacSha256("secret", body);
    expect(await verifyHmacSha256("secret", body, sig)).toBe(true);
    expect(await verifyHmacSha256("secret", body, `sha256=${sig}`)).toBe(true);
    expect(await verifyHmacSha256("autre", body, sig)).toBe(false);
    expect(await verifyHmacSha256("secret", body + " ", sig)).toBe(false);
    expect(await verifyHmacSha256("secret", body, "zz")).toBe(false);
    expect(await verifyHmacSha256("", body, sig)).toBe(false);
  });
});
