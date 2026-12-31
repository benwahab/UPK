import { describe, expect, it } from "vitest";
import {
  addCalendarMonths,
  buildPublicProductVisibility,
  canAddProducts,
  describeSubscriptionCycle,
  limitsForPlan,
  promotionalVideoLimitForPlan,
  resolveEffectivePlan,
  subscriptionEnd,
  visibleProductIds,
  type StoreSubscription,
} from "./entitlements";

const sub = (overrides: Partial<StoreSubscription> = {}): StoreSubscription => ({
  planCode: "essentiel",
  period: "monthly",
  startsAt: "2026-01-10T00:00:00.000Z",
  endsAt: "2026-02-10T00:00:00.000Z",
  status: "active",
  ...overrides,
});

describe("addCalendarMonths / subscriptionEnd", () => {
  it("ajoute un mois calendaire", () => {
    expect(addCalendarMonths("2026-01-10T08:00:00.000Z", 1)).toBe("2026-02-10T08:00:00.000Z");
  });
  it("ramène au dernier jour du mois (31 janvier + 1 mois)", () => {
    expect(addCalendarMonths("2026-01-31T00:00:00.000Z", 1)).toBe("2026-02-28T00:00:00.000Z");
    expect(addCalendarMonths("2028-01-31T00:00:00.000Z", 1)).toBe("2028-02-29T00:00:00.000Z");
  });
  it("l'annuel dure exactement 12 mois", () => {
    expect(subscriptionEnd("2026-03-15T00:00:00.000Z", "annual")).toBe("2027-03-15T00:00:00.000Z");
    expect(subscriptionEnd("2026-03-15T00:00:00.000Z", "monthly")).toBe("2026-04-15T00:00:00.000Z");
  });
  it("rejette une date invalide", () => {
    expect(() => addCalendarMonths("nope", 1)).toThrow();
  });
});

describe("resolveEffectivePlan", () => {
  it("sans abonnement : Découverte", () => {
    expect(resolveEffectivePlan(null, "2026-01-20T00:00:00.000Z", 7).planCode).toBe("decouverte");
  });
  it("abonnement en cours : plan payant", () => {
    const plan = resolveEffectivePlan(sub(), "2026-01-20T00:00:00.000Z", 7);
    expect(plan).toMatchObject({ planCode: "essentiel", state: "paid" });
  });
  it("pendant la grâce de 7 jours : droits payants conservés", () => {
    const plan = resolveEffectivePlan(sub(), "2026-02-16T23:59:59.000Z", 7);
    expect(plan).toMatchObject({ planCode: "essentiel", state: "grace" });
  });
  it("après la grâce : retour à Découverte", () => {
    expect(resolveEffectivePlan(sub(), "2026-02-17T00:00:00.000Z", 7).planCode).toBe("decouverte");
  });
  it("abonnement annulé ou pas encore commencé : Découverte", () => {
    expect(resolveEffectivePlan(sub({ status: "cancelled" }), "2026-01-20T00:00:00.000Z", 7).planCode).toBe("decouverte");
    expect(resolveEffectivePlan(sub(), "2026-01-01T00:00:00.000Z", 7).planCode).toBe("decouverte");
  });
  it("dates invalides : Découverte, jamais de droit payant par erreur", () => {
    expect(resolveEffectivePlan(sub({ endsAt: "x" }), "2026-01-20T00:00:00.000Z", 7).planCode).toBe("decouverte");
  });
  it("une grâce de 0 jour coupe immédiatement", () => {
    expect(resolveEffectivePlan(sub(), "2026-02-10T00:00:00.000Z", 0).planCode).toBe("decouverte");
  });
});

describe("limitsForPlan", () => {
  const plans = [
    { code: "decouverte" as const, productLimit: 10, photoLimit: 1 },
    { code: "essentiel" as const, productLimit: 30, photoLimit: 2 },
    { code: "croissance" as const, productLimit: 0, photoLimit: 3 },
    { code: "premium" as const, productLimit: 0, photoLimit: 3 },
  ];
  it("retourne les plafonds de la formule", () => {
    expect(limitsForPlan(plans, "essentiel")).toMatchObject({ productLimit: 30, photoLimit: 2 });
    expect(limitsForPlan(plans, "croissance")).toMatchObject({ productLimit: 0, photoLimit: 3 });
    expect(limitsForPlan(plans, "premium")).toMatchObject({ productLimit: 0, photoLimit: 3 });
  });
  it("retombe sur Découverte si la formule est inconnue", () => {
    expect(limitsForPlan([plans[0]!], "essentiel").productLimit).toBe(10);
  });
});

describe("visibleProductIds", () => {
  const products = [
    { id: "c", createdAt: "2026-01-03T00:00:00.000Z" },
    { id: "a", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "b", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "d", createdAt: "2026-01-04T00:00:00.000Z" },
  ];
  it("garde les plus anciens, départage par identifiant", () => {
    expect([...visibleProductIds(products, 3)].sort()).toEqual(["a", "b", "c"]);
  });
  it("est stable quel que soit l'ordre d'entrée", () => {
    expect([...visibleProductIds([...products].reverse(), 2)].sort()).toEqual(["a", "b"]);
  });
  it("tout reste visible sous le plafond et 0 signifie illimité", () => {
    expect(visibleProductIds(products, 50).size).toBe(4);
    expect(visibleProductIds(products, 0).size).toBe(4);
  });
});

describe("buildPublicProductVisibility", () => {
  it("gives Premium (unlimited) and Croissance (capped) their own limit, above Essentiel", () => {
    const visibility = buildPublicProductVisibility("ep", {
      limits: { decouverte: 10, essentiel: 30, croissance: 70, premium: 0 },
      graceDays: 7,
      nowIso: "2026-12-30T00:00:00.000Z",
    });
    expect(visibility.sql).toContain("SUM(CASE WHEN vs.plan_code = 'premium' THEN 1 ELSE 0 END) > 0");
    expect(visibility.sql).toContain("SUM(CASE WHEN vs.plan_code = 'croissance' THEN 1 ELSE 0 END) > 0");
    expect(visibility.sql).toContain(") = 0)");
    expect(visibility.params).toEqual([
      10, 0, 70, 30, "2026-12-30T00:00:00.000Z", "2026-12-23T00:00:00.000Z",
      10, 0, 70, 30, "2026-12-30T00:00:00.000Z", "2026-12-23T00:00:00.000Z",
    ]);
  });
});
describe("canAddProducts", () => {
  it("autorise jusqu'au plafond inclus, refuse au-delà", () => {
    expect(canAddProducts(9, 1, 10)).toBe(true);
    expect(canAddProducts(10, 1, 10)).toBe(false);
    expect(canAddProducts(0, 11, 10)).toBe(false);
    expect(canAddProducts(5000, 10000, 0)).toBe(true);
  });
});

describe("promotionalVideoLimitForPlan", () => {
  const plans = [
    { code: "decouverte" as const, productLimit: 10, photoLimit: 1, videoLimit: 0 },
    { code: "essentiel" as const, productLimit: 30, photoLimit: 2, videoLimit: 0 },
    { code: "croissance" as const, productLimit: 70, photoLimit: 2, videoLimit: 1 },
    { code: "premium" as const, productLimit: 0, photoLimit: 3, videoLimit: 3 },
  ];
  it("lit le quota vidéo dans la configuration publiée", () => {
    expect(promotionalVideoLimitForPlan(plans, "decouverte")).toBe(0);
    expect(promotionalVideoLimitForPlan(plans, "essentiel")).toBe(0);
    expect(promotionalVideoLimitForPlan(plans, "croissance")).toBe(1);
    expect(promotionalVideoLimitForPlan(plans, "premium")).toBe(3);
  });
  it("suit un changement de quota fait par le Super Admin", () => {
    expect(promotionalVideoLimitForPlan(plans.map((plan) => plan.code === "essentiel" ? { ...plan, videoLimit: 2 } : plan), "essentiel")).toBe(2);
  });
});

describe("describeSubscriptionCycle", () => {
  const sub = { endsAt: "2026-07-01T00:00:00.000Z" };
  const plan = (state: "free" | "paid" | "grace", graceEndsAt: string | null = "2026-07-08T00:00:00.000Z") => ({ planCode: "essentiel" as const, state, graceEndsAt });

  it("gratuit : aucune échéance", () => {
    expect(describeSubscriptionCycle({ planCode: "decouverte", state: "free", graceEndsAt: null }, null, "2026-06-10T00:00:00.000Z")).toEqual({ phase: "free", daysLeft: null, graceDaysLeft: null });
  });
  it("actif : jours restants arrondis au-dessus", () => {
    expect(describeSubscriptionCycle(plan("paid"), sub, "2026-06-10T00:00:00.000Z")).toEqual({ phase: "active", daysLeft: 21, graceDaysLeft: null });
    expect(describeSubscriptionCycle(plan("paid"), sub, "2026-06-10T12:00:00.000Z").daysLeft).toBe(21);
  });
  it("bientôt échu à 7 jours ou moins", () => {
    expect(describeSubscriptionCycle(plan("paid"), sub, "2026-06-24T00:00:00.000Z").phase).toBe("expiring_soon");
    expect(describeSubscriptionCycle(plan("paid"), sub, "2026-06-24T12:00:00.000Z")).toMatchObject({ phase: "expiring_soon", daysLeft: 7 });
    expect(describeSubscriptionCycle(plan("paid"), sub, "2026-06-23T23:00:00.000Z")).toMatchObject({ phase: "active", daysLeft: 8 });
  });
  it("grâce : jours avant retour à Découverte", () => {
    expect(describeSubscriptionCycle(plan("grace"), null, "2026-07-03T00:00:00.000Z")).toEqual({ phase: "grace", daysLeft: null, graceDaysLeft: 5 });
  });
});
