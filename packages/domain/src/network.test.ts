import { describe, expect, it } from "vitest";
import { backoffDelayMs, classifyNetwork, shouldHoldHeavyMedia } from "./network";

describe("classifyNetwork", () => {
  it("hors connexion dès que le navigateur le signale", () => {
    expect(classifyNetwork({ online: false, effectiveType: "4g" })).toBe("offline");
  });
  it("connexion rapide sans signal contraire", () => {
    expect(classifyNetwork({ online: true, effectiveType: "4g", downlinkMbps: 10, rttMs: 60 })).toBe("fast");
    expect(classifyNetwork({ online: true })).toBe("fast");
  });
  it("2G, économiseur de données ou débit très bas : faible", () => {
    expect(classifyNetwork({ online: true, effectiveType: "2g" })).toBe("weak");
    expect(classifyNetwork({ online: true, effectiveType: "4g", saveData: true })).toBe("weak");
    expect(classifyNetwork({ online: true, downlinkMbps: 0.2 })).toBe("weak");
    expect(classifyNetwork({ online: true, rttMs: 2000 })).toBe("weak");
  });
  it("3G ou débit moyen : moyenne", () => {
    expect(classifyNetwork({ online: true, effectiveType: "3g" })).toBe("medium");
    expect(classifyNetwork({ online: true, downlinkMbps: 1 })).toBe("medium");
  });
  it("les mesures réelles l'emportent sur une déclaration optimiste", () => {
    expect(classifyNetwork({ online: true, effectiveType: "4g", observedTtfbMs: 4000 })).toBe("weak");
    expect(classifyNetwork({ online: true, effectiveType: "4g", recentFailures: 3, recentRequests: 5 })).toBe("weak");
    expect(classifyNetwork({ online: true, effectiveType: "4g", observedTtfbMs: 1200 })).toBe("medium");
  });
  it("ignore le taux d'échec tant que l'échantillon est trop petit", () => {
    expect(classifyNetwork({ online: true, effectiveType: "4g", recentFailures: 2, recentRequests: 2 })).toBe("fast");
  });
});

describe("shouldHoldHeavyMedia", () => {
  it("retient les médias lourds seulement sur réseau faible ou coupé", () => {
    expect(shouldHoldHeavyMedia("fast")).toBe(false);
    expect(shouldHoldHeavyMedia("medium")).toBe(false);
    expect(shouldHoldHeavyMedia("weak")).toBe(true);
    expect(shouldHoldHeavyMedia("offline")).toBe(true);
  });
});

describe("backoffDelayMs", () => {
  it("double l'attente à chaque tentative, plafonnée à 8 s", () => {
    const mid = () => 0.5;
    expect(backoffDelayMs(0, mid)).toBe(800);
    expect(backoffDelayMs(1, mid)).toBe(1600);
    expect(backoffDelayMs(2, mid)).toBe(3200);
    expect(backoffDelayMs(10, mid)).toBe(8000);
  });

  it("garde l'aléa dans ±25 %", () => {
    expect(backoffDelayMs(0, () => 0)).toBe(600);
    expect(backoffDelayMs(0, () => 1)).toBe(1000);
  });
});
