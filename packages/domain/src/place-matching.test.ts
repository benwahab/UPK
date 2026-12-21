import { describe, expect, it } from "vitest";
import { classifyCandidate, isUsableName, nameSimilarity, phoneKey, type MatchPlace } from "./place-matching";

const base: MatchPlace = {
  id: "p1",
  name: "Pharmacie Rond-Point Liberté",
  family: "pharmacie",
  lat: 13.5116,
  lng: 2.1098,
  phone: "+227 96 00 11 22",
  sourceKeys: ["osm:node/1"],
};

describe("isUsableName", () => {
  it("refuse les noms vides ou génériques", () => {
    expect(isUsableName("")).toBe(false);
    expect(isUsableName("Site patrimonial sans nom")).toBe(false);
    expect(isUsableName("Pharmacie Niyya")).toBe(true);
  });
});

describe("phoneKey", () => {
  it("ignore l'indicatif et les séparateurs", () => {
    expect(phoneKey("+227 96 00 11 22")).toBe("96001122");
    expect(phoneKey("0096001122")).toBe("96001122");
    expect(phoneKey(null)).toBe("");
  });
});

describe("nameSimilarity", () => {
  it("tolère accents, casse et translittération", () => {
    expect(nameSimilarity("Pharmacie Liberté", "pharmacie liberte")).toBe(1);
    expect(nameSimilarity("Hôpital Lamordé", "Hopital Lamorde")).toBe(1);
  });
  it("sépare deux lieux différents", () => {
    expect(nameSimilarity("Pharmacie Niyya", "Pharmacie Kollo")).toBeLessThan(0.6);
  });
  it("garde l'arabe comparable", () => {
    expect(nameSimilarity("مسجد النور", "مسجد النور")).toBe(1);
  });
});

describe("classifyCandidate", () => {
  it("rejette un candidat sans nom utilisable", () => {
    const d = classifyCandidate({ ...base, id: "c", name: "Site patrimonial sans nom" }, [base]);
    expect(d.tier).toBe("rejected");
  });
  it("reconnaît une identité source identique, même loin", () => {
    const d = classifyCandidate({ ...base, id: "c", name: "Autre", lat: 14, sourceKeys: ["osm:node/1"] }, [base]);
    expect(d).toMatchObject({ tier: "duplicate", matchId: "p1" });
  });
  it("détecte un doublon certain et propose un enrichissement sans écraser", () => {
    const d = classifyCandidate(
      { ...base, id: "c", name: "pharmacie rond point liberte", phone: null, hours: "24/7", sourceKeys: ["overture:x"], lat: 13.5117 },
      [base],
    );
    expect(d.tier).toBe("duplicate");
    expect(d.enrichment).toEqual(["hours"]);
  });
  it("met en contrôle un nom proche mais pas identique", () => {
    const d = classifyCandidate(
      { ...base, id: "c", name: "Pharmacie Liberté", sourceKeys: ["overture:y"], phone: null },
      [base],
    );
    expect(d.tier).toBe("review");
  });
  it("traite comme nouveau un lieu éloigné ou d'une autre famille", () => {
    expect(classifyCandidate({ ...base, id: "c", sourceKeys: [], lat: 13.6 }, [base]).tier).toBe("new");
    expect(classifyCandidate({ ...base, id: "c", sourceKeys: [], family: "banque" }, [base]).tier).toBe("new");
  });
  it("n'invente pas de doublon entre deux pharmacies voisines différentes", () => {
    const d = classifyCandidate(
      { ...base, id: "c", name: "Pharmacie Niyya", sourceKeys: [], phone: null, lat: 13.5118 },
      [base],
    );
    expect(d.tier).toBe("new");
  });
});
