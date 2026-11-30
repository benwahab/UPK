import { describe, expect, it } from "vitest";
import { fuzzyScore, isFuzzyMatch } from "./normalize";

describe("mots courts facultatifs", () => {
  it("accepte « es » à la place de « des » quand le reste correspond", () => {
    expect(isFuzzyMatch("Cité es Arts", "Cité des Arts")).toBe(true);
  });

  it("ne laisse pas une requête de deux lettres correspondre à tout", () => {
    expect(isFuzzyMatch("de", "Pharmacie Centrale")).toBe(false);
  });
});

describe("score des fautes", () => {
  it("une faute sur un long mot reste mieux classée qu'un mot sans rapport", () => {
    const exact = fuzzyScore("baobb", "Baobab");
    const unrelated = fuzzyScore("baobb", "Pharmacie Centrale");
    expect(exact).toBeGreaterThan(unrelated);
  });

  it("donne un score plus élevé à une seule faute qu'à deux fautes", () => {
    const oneError = fuzzyScore("Ascofar", "Ascofare");
    const twoErrors = fuzzyScore("Ascfar", "Ascofare");
    expect(oneError).toBeGreaterThan(twoErrors);
  });
});
