import { describe, expect, it } from "vitest";
import {
  editDistance,
  firstLetterVariants,
  fuzzyScore,
  isFuzzyMatch,
  normalizeArabic,
  normalizeLatin,
  normalizePhone,
  normalizeSearch,
  phoneticKey,
  searchVariants,
} from "./normalize";

describe("normalizeLatin", () => {
  it("supprime les accents et la casse", () => {
    expect(normalizeLatin("École  Privée")).toBe("ecole privee");
  });
  it("gère les apostrophes", () => {
    expect(normalizeLatin("Chez l'Ambassadeur")).toBe("chez l ambassadeur");
  });
});

describe("normalizeArabic", () => {
  it("supprime les harakat", () => {
    expect(normalizeArabic("مَدْرَسَة")).toBe("مدرسه");
  });
  it("unifie alef et ya", () => {
    expect(normalizeArabic("أحمد")).toBe("احمد");
    expect(normalizeArabic("مصطفى")).toBe("مصطفي");
  });
});

describe("normalizeSearch", () => {
  it("choisit la normalisation selon le script", () => {
    expect(normalizeSearch("Pharmacie")).toBe("pharmacie");
    expect(normalizeSearch("صيدلية")).toBe("صيدليه");
  });
});

describe("normalizePhone", () => {
  it("normalise un numéro nigérien à 8 chiffres", () => {
    expect(normalizePhone("20 73 34 12")).toBe("+22720733412");
  });
  it("accepte le préfixe international", () => {
    expect(normalizePhone("+227 20 73 34 12")).toBe("+22720733412");
  });
  it("normalise selon le pays du lieu", () => {
    expect(normalizePhone("70 00 00 00", "226")).toBe("+22670000000");
    expect(normalizePhone("+223 70 00 00 00")).toBe("+22370000000");
  });
  it("rejette un numéro invalide", () => {
    expect(normalizePhone("123")).toBeNull();
  });
});

describe("isFuzzyMatch", () => {
  it("retrouve un lieu avec une faute et un nom incomplet", () => {
    expect(isFuzzyMatch("marcher alb", "Marché Albarka")).toBe(true);
  });

  it("accepte une inversion de lettres et une transcription phonétique", () => {
    expect(editDistance("pharamcie", "pharmacie")).toBe(1);
    expect(isFuzzyMatch("pharamcie", "Pharmacie du Plateau")).toBe(true);
    expect(isFuzzyMatch("farmacie", "Pharmacie du Plateau")).toBe(true);
    expect(phoneticKey("pharmacie")).toBe(phoneticKey("farmacie"));
  });

  it("ne confond pas deux noms sans rapport", () => {
    expect(isFuzzyMatch("hotel", "Pharmacie du Plateau")).toBe(false);
  });

  it("classe les correspondances exactes avant les approximations", () => {
    expect(fuzzyScore("pharmacie", "Pharmacie")).toBeGreaterThan(
      fuzzyScore("pharmacie", "Pharmacie du Plateau"),
    );
    expect(fuzzyScore("pharmacie", "Pharmacie du Plateau")).toBeGreaterThan(
      fuzzyScore("farmacie", "Pharmacie du Plateau"),
    );
  });

  it("génère des variantes pour les premières lettres mal transcrites", () => {
    expect(searchVariants("farmacie")).toContain("pharmacie");
    expect(searchVariants("karmacie")).toContain("carmacie");
    expect(firstLetterVariants("xoulangerie")).toContain("boul");
  });
});
