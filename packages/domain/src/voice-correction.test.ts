import { describe, expect, it } from "vitest";
import { chooseSpeechAlternative, correctSpokenWords } from "./assistant";

describe("correction des mots reconnus par la voix", () => {
  it("corrige un mot proche d'un mot connu", () => {
    expect(correctSpokenWords("farmacie")).toBe("pharmacie");
  });

  it("ne modifie pas une phrase déjà juste", () => {
    expect(correctSpokenWords("pharmacie près de moi")).toBe("pharmacie près de moi");
  });

  it("ne transforme pas un nom propre inconnu", () => {
    expect(correctSpokenWords("hôtel Univers")).toBe("hôtel Univers");
  });

  it("préserve la ponctuation autour des mots", () => {
    expect(correctSpokenWords("Trouve une farmacie près de moi.")).toBe(
      "Trouve une pharmacie près de moi.",
    );
  });

  it("garde la meilleure alternative après correction", () => {
    expect(
      chooseSpeechAlternative([
        { transcript: "farmacie près de moi", confidence: 0.6 },
        { transcript: "ferme acie pré de moi", confidence: 0.6 },
      ]),
    ).toBe("pharmacie près de moi");
  });
});
