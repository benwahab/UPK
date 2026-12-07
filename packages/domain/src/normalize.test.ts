import { describe, expect, it } from "vitest";
import {
  editDistance,
  firstLetterVariants,
  fuzzyScore,
  normalizeProductQuery,
  searchStem,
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
  it("normalise selon le script utilisé", () => {
    expect(normalizeSearch("Pharmacie")).toBe("pharmacie");
    expect(normalizeSearch("صيدلية")).toBe("صيدليه");
  });
  it("normalise séparément les segments arabes et latins d'une requête mixte", () => {
    expect(normalizeSearch("ÉCOLE مدرسة")).toBe("ecole مدرسه");
    expect(normalizeSearch("صيدلية PHARMACIE")).toBe("صيدليه pharmacie");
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
  it("choisit le premier numéro valide d'une liste", () => {
    expect(normalizePhone("+226 25 40 77 88; +226 25 40 77 99", "226")).toBe(
      "+22625407788",
    );
    expect(normalizePhone("(+223) 20715349-75149447", "223")).toBe("+22320715349");
    expect(normalizePhone("+226 72 56 16 70 +226 67 08 96 28", "226")).toBe(
      "+22672561670",
    );
  });
  it("conserve un numéro international étranger", () => {
    expect(normalizePhone("+213 660 438 081", "223")).toBe("+213660438081");
    expect(normalizePhone("00233 30 222 4445", "226")).toBe("+233302224445");
  });
  it("convertit un préfixe international précédé de zéro", () => {
    expect(normalizePhone("022625380146", "226")).toBe("+22625380146");
  });
  it("rejette un numéro invalide", () => {
    expect(normalizePhone("123")).toBeNull();
    expect(normalizePhone("(+223)2220000", "223")).toBeNull();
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

describe("normalizeProductQuery", () => {
  it("colle le dosage à son unité", () => {
    expect(normalizeProductQuery("Amoxicilline 300 mg")).toBe("amoxicilline 300mg");
    expect(normalizeProductQuery("amoxicilline 300mg")).toBe("amoxicilline 300mg");
    expect(normalizeProductQuery("sirop 125 ml enfant")).toBe("sirop 125ml enfant");
  });
  it("ne touche pas aux autres nombres", () => {
    expect(normalizeProductQuery("garage 24 heures")).toBe("garage 24 heures");
  });
});

describe("searchStem", () => {
  it("rapproche spécialité et métier", () => {
    expect(searchStem("cardiologue")).toBe("cardiolog");
    expect(searchStem("Cardiologie")).toBe("cardiolog");
    expect(searchStem("pédiatre")).toBe("pediatr");
    expect(searchStem("pédiatrie")).toBe("pediatr");
  });
  it("garde les mots courts intacts", () => {
    expect(searchStem("dent")).toBe("dent");
    expect(searchStem("pneu")).toBe("pneu");
  });
});
