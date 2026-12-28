import { describe, expect, it } from "vitest";
import {
  aggregateSearchTerms, deriveStoreAlerts, offerConfirmCutoff, offerFreshness, type AlertProduct,
} from "./offer-reliability";

const NOW = "2026-12-28T10:00:00.000Z";
const daysAgo = (n: number) => new Date(Date.parse(NOW) - n * 86_400_000).toISOString();
const product = (over: Partial<AlertProduct>): AlertProduct => ({
  id: "p1", name: "Paracétamol", availability: "available", availabilityUpdatedAt: daysAgo(0),
  stockQuantity: null, stockUnit: null, expiresOn: null, ...over,
});

describe("fraîcheur des offres", () => {
  it("fraîche jusqu'à 6 jours, rappel à 7, à confirmer à 14", () => {
    expect(offerFreshness(daysAgo(6), NOW)).toBe("fresh");
    expect(offerFreshness(daysAgo(7), NOW)).toBe("reminder");
    expect(offerFreshness(daysAgo(13), NOW)).toBe("reminder");
    expect(offerFreshness(daysAgo(14), NOW)).toBe("to_confirm");
  });
  it("une date absente ou invalide est à confirmer", () => {
    expect(offerFreshness(null, NOW)).toBe("to_confirm");
    expect(offerFreshness("n'importe quoi", NOW)).toBe("to_confirm");
  });
  it("la date limite SQL correspond à 14 jours", () => {
    expect(offerConfirmCutoff(NOW)).toBe(daysAgo(14));
  });
});

describe("alertes de boutique", () => {
  it("aucune alerte de stock faible sans quantité déclarée", () => {
    expect(deriveStoreAlerts({ products: [product({})], nowIso: NOW })).toEqual([]);
  });
  it("rupture, stock faible, offre à confirmer, rappel", () => {
    const alerts = deriveStoreAlerts({
      nowIso: NOW,
      products: [
        product({ id: "a", availability: "unavailable" }),
        product({ id: "b", stockQuantity: 3, stockUnit: "boîtes" }),
        product({ id: "c", availabilityUpdatedAt: daysAgo(20) }),
        product({ id: "d", availabilityUpdatedAt: daysAgo(8) }),
        product({ id: "e", stockQuantity: 0 }),
      ],
    });
    const kinds = Object.fromEntries(alerts.map((a) => [a.key, a.kind]));
    expect(kinds["out_of_stock:a"]).toBe("out_of_stock");
    expect(kinds["out_of_stock:e"]).toBe("out_of_stock");
    expect(kinds["low_stock:b"]).toBe("low_stock");
    expect(kinds["to_confirm:c"]).toBe("to_confirm");
    expect(kinds["reminder:d"]).toBe("reminder");
    expect(alerts[0]!.severity).toBe("critical");
  });
  it("un produit en rupture n'a pas de rappel de confirmation", () => {
    const alerts = deriveStoreAlerts({ nowIso: NOW, products: [product({ availability: "unavailable", availabilityUpdatedAt: daysAgo(30) })] });
    expect(alerts.map((a) => a.kind)).toEqual(["out_of_stock"]);
  });
  it("péremption proche et dépassée", () => {
    const alerts = deriveStoreAlerts({ nowIso: NOW, products: [
      product({ id: "x", expiresOn: "2026-12-30" }), product({ id: "y", expiresOn: "2026-12-01" }), product({ id: "z", expiresOn: "2027-06-01" }),
    ] });
    expect(alerts.find((a) => a.key === "expiring:x")?.severity).toBe("warning");
    expect(alerts.find((a) => a.key === "expiring:y")?.severity).toBe("critical");
    expect(alerts.find((a) => a.key === "expiring:z")).toBeUndefined();
  });
  it("alertes d'abonnement", () => {
    const grace = deriveStoreAlerts({ nowIso: NOW, products: [], subscription: { state: "grace", endsAt: daysAgo(2), graceEndsAt: daysAgo(-5) } });
    expect(grace[0]!.kind).toBe("subscription_grace");
    const soon = deriveStoreAlerts({ nowIso: NOW, products: [], subscription: { state: "active", endsAt: daysAgo(-3), graceEndsAt: null } });
    expect(soon[0]!.kind).toBe("subscription_expiring");
    expect(deriveStoreAlerts({ nowIso: NOW, products: [], subscription: { state: "active", endsAt: daysAgo(-40), graceEndsAt: null } })).toEqual([]);
    expect(deriveStoreAlerts({ nowIso: NOW, products: [], subscription: { state: "free", endsAt: null, graceEndsAt: null } })).toEqual([]);
  });
});

describe("agrégation des recherches", () => {
  it("masque les termes sous le seuil et trie par fréquence", () => {
    expect(aggregateSearchTerms([{ query: "a", count: 2 }, { query: "riz", count: 9 }, { query: "lait", count: 3 }]))
      .toEqual([{ query: "riz", count: 9 }, { query: "lait", count: 3 }]);
  });
});
