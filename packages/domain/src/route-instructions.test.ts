import { describe, expect, it } from "vitest";
import { buildRouteInstruction } from "./route-instructions";

describe("buildRouteInstruction", () => {
  it("couvre les trois langues pour un virage nommé", () => {
    expect(buildRouteInstruction("fr", { type: 1, name: "Avenue de l'Aéroport" })).toBe("Tournez à droite sur Avenue de l'Aéroport");
    expect(buildRouteInstruction("en", { type: 1, name: "Airport Road" })).toBe("Turn right onto Airport Road");
    expect(buildRouteInstruction("ar", { type: 1, name: "شارع المطار" })).toBe("انعطف يمينًا إلى شارع المطار");
  });

  it("n'ajoute pas de rue quand le nom est absent ou vaut un tiret", () => {
    expect(buildRouteInstruction("en", { type: 0, name: "-" })).toBe("Turn left");
    expect(buildRouteInstruction("fr", { type: 0 })).toBe("Tournez à gauche");
  });

  it("gère arrivée, rond-point et sortie numérotée", () => {
    expect(buildRouteInstruction("ar", { type: 10 })).toBe("لقد وصلت إلى وجهتك");
    expect(buildRouteInstruction("en", { type: 7 })).toBe("Enter the roundabout");
    expect(buildRouteInstruction("fr", { type: 8, exitNumber: 2, name: "Boulevard Mali Béro" })).toBe("Prenez la sortie 2 du rond-point sur Boulevard Mali Béro");
    expect(buildRouteInstruction("ar", { type: 8, exitNumber: 3 })).toBe("اخرج من الدوار عبر المخرج 3");
  });

  it("ne renvoie jamais un texte vide, même avec un code inconnu", () => {
    for (const locale of ["fr", "en", "ar"] as const) {
      expect(buildRouteInstruction(locale, { type: 99 }).length).toBeGreaterThan(0);
      expect(buildRouteInstruction(locale, {}).length).toBeGreaterThan(0);
    }
  });
});
