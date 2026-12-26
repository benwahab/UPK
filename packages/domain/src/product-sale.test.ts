import { describe, expect, it } from "vitest";
import { activeProductSale, niameyToday } from "./product-sale";

describe("soldes des produits", () => {
  it("calcule la remise et inclut le jour de fin", () => {
    expect(activeProductSale(10000, 7500, "2026-12-31", "2026-12-31")).toEqual({ salePrice: 7500, percent: 25, endsOn: "2026-12-31" });
  });
  it("revient au prix normal après la date ou si le prix remisé n'est pas inférieur", () => {
    expect(activeProductSale(10000, 7500, "2026-12-31", "2027-01-01")).toBeNull();
    expect(activeProductSale(7000, 7500, null, "2026-12-27")).toBeNull();
    expect(activeProductSale(null, 7500, null, "2026-12-27")).toBeNull();
    expect(activeProductSale(10000, null, null, "2026-12-27")).toBeNull();
  });
  it("utilise l'heure de Niamey", () => {
    expect(niameyToday(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
});
