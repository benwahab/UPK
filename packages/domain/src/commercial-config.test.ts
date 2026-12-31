import { describe, expect, it } from "vitest";
import {
  annualPriceWithDiscount,
  DEFAULT_COMMERCIAL_CONFIG,
  parseCommercialConfig,
  readStoredCommercialConfig,
  type CommercialConfig,
} from "./commercial-config";

const clone = (): CommercialConfig => JSON.parse(JSON.stringify(DEFAULT_COMMERCIAL_CONFIG)) as CommercialConfig;

describe("annualPriceWithDiscount", () => {
  it("retire 500 FCFA par mois sur chaque formule payante", () => {
    expect(annualPriceWithDiscount(2500)).toBe(24000);
    expect(annualPriceWithDiscount(10000)).toBe(114000);
    expect(annualPriceWithDiscount(20000)).toBe(234000);
    expect(annualPriceWithDiscount(300)).toBe(0);
  });
  it("les prix annuels par défaut appliquent cette réduction", () => {
    for (const plan of DEFAULT_COMMERCIAL_CONFIG.plans.filter((item) => item.monthlyPriceXof > 0)) {
      expect(plan.annualPriceXof).toBe(annualPriceWithDiscount(plan.monthlyPriceXof));
    }
  });
});

describe("parseCommercialConfig", () => {
  it("accepte la configuration par défaut", () => {
    expect(parseCommercialConfig(DEFAULT_COMMERCIAL_CONFIG)).toEqual(DEFAULT_COMMERCIAL_CONFIG);
  });
  it("laisse le Super Admin changer prix, quotas, vidéos, grâce et activation", () => {
    const config = clone();
    const premium = config.plans[3]!;
    premium.monthlyPriceXof = 25000;
    premium.annualPriceXof = annualPriceWithDiscount(25000);
    premium.videoLimit = 5;
    config.plans[2]!.productLimit = 100;
    config.plans[1]!.active = false;
    config.gracePeriodDays = 10;
    expect(parseCommercialConfig(config)).toEqual(config);
  });
  it("accepte une formule sans offre annuelle (prix annuel 0)", () => {
    const config = clone();
    config.plans[3]!.annualPriceXof = 0;
    expect(parseCommercialConfig(config)).not.toBeNull();
  });
  it("refuse les incohérences", () => {
    const bad = (change: (config: CommercialConfig) => void) => {
      const config = clone();
      change(config);
      return parseCommercialConfig(config);
    };
    expect(bad((c) => { c.plans[0]!.monthlyPriceXof = 500; })).toBeNull();
    expect(bad((c) => { c.plans[0]!.active = false; })).toBeNull();
    expect(bad((c) => { c.plans[0]!.productLimit = 0; })).toBeNull();
    expect(bad((c) => { c.plans[1]!.monthlyPriceXof = 0; })).toBeNull();
    expect(bad((c) => { c.plans[1]!.annualPriceXof = 30001; })).toBeNull();
    expect(bad((c) => { c.plans[2]!.photoLimit = 0; })).toBeNull();
    expect(bad((c) => { c.plans[2]!.videoLimit = 11; })).toBeNull();
    expect(bad((c) => { c.plans[2]!.productLimit = -1; })).toBeNull();
    expect(bad((c) => { c.gracePeriodDays = 31; })).toBeNull();
    expect(bad((c) => { c.extraStorePriceXof = -1; })).toBeNull();
    expect(bad((c) => { c.plans[1]!.name = "Autre"; })).toBeNull();
    expect(bad((c) => { c.plans.pop(); })).toBeNull();
    expect(parseCommercialConfig(null)).toBeNull();
  });
});

describe("readStoredCommercialConfig", () => {
  it("relit une configuration valide telle quelle", () => {
    const config = clone();
    config.plans[2]!.productLimit = 90;
    expect(readStoredCommercialConfig(config)).toEqual(config);
  });
  it("une ancienne configuration (sans vidéos) garde grâce et boutique supplémentaire, reprend les formules par défaut", () => {
    const legacy = {
      plans: DEFAULT_COMMERCIAL_CONFIG.plans.map((plan) => ({ code: plan.code, name: plan.name, monthlyPriceXof: 1, annualPriceXof: 0, productLimit: plan.productLimit, photoLimit: plan.photoLimit, active: true })),
      extraStorePriceXof: 7000,
      gracePeriodDays: 14,
    };
    const read = readStoredCommercialConfig(legacy);
    expect(read.gracePeriodDays).toBe(14);
    expect(read.extraStorePriceXof).toBe(7000);
    expect(read.plans).toEqual(DEFAULT_COMMERCIAL_CONFIG.plans);
  });
  it("une configuration illisible retombe sur les valeurs par défaut", () => {
    expect(readStoredCommercialConfig({ plans: "x" })).toEqual(DEFAULT_COMMERCIAL_CONFIG);
    expect(readStoredCommercialConfig(undefined)).toEqual(DEFAULT_COMMERCIAL_CONFIG);
  });
});
