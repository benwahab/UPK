import { describe, expect, it } from "vitest";
import { parseAssistantQuery } from "./assistant";

function search(raw: string) {
  const intent = parseAssistantQuery(raw);
  if (intent.kind !== "search") throw new Error(`${raw} → ${intent.kind}`);
  return intent;
}

describe("assistant : besoins exprimés sans catégorie", () => {
  it.each([
    ["j'ai faim", "restaurant"],
    ["I am hungry", "restaurant"],
    ["أنا جائع", "restaurant"],
    ["j'ai mal à la tête", "pharmacie"],
    ["I have a headache", "pharmacie"],
    ["عندي صداع", "pharmacie"],
    ["je suis malade", "sante"],
    ["ma voiture est en panne", "garage"],
    ["my car broke down", "garage"],
    ["سيارتي معطلة", "garage"],
    ["je n'ai plus d'essence", "station-service"],
    ["je veux dormir", "hotel"],
    ["أريد مكان للنوم", "hotel"],
    ["je veux retirer de l'argent", "distributeur"],
  ])("%s → %s", (raw, slug) => {
    expect(search(raw).categorySlug).toBe(slug);
  });

  it("garde la recherche de pain comme boulangerie", () => {
    const intent = search("je veux acheter du pain");
    expect(intent.categorySlug).toBe("commerce");
    expect(intent.query).toBe("boulangerie");
  });

  it("retient la proximité dans un besoin", () => {
    expect(search("j'ai faim pas loin de moi").proximity).toBe(true);
  });
});

describe("assistant : formulations imparfaites", () => {
  it("retire « je veux » en arabe : plus de mot parasite dans la requête", () => {
    const intent = search("أريد صيدلية");
    expect(intent.categorySlug).toBe("pharmacie");
    expect(intent.query).toBeNull();
  });

  it("comprend « proche » comme proximité", () => {
    const intent = search("hôpital proche");
    expect(intent.categorySlug).toBe("sante");
    expect(intent.proximity).toBe(true);
    expect(intent.query).toBeNull();
  });

  it("reconnaît une demande d'aide", () => {
    for (const raw of ["aide moi", "help me", "ساعدني", "aidez-moi s'il vous plaît"]) {
      expect(parseAssistantQuery(raw).kind).toBe("help");
    }
  });

  it("garde les fautes de frappe sur les catégories", () => {
    expect(search("pharmcie pres de moi").categorySlug).toBe("pharmacie");
    expect(search("farmacie").categorySlug).toBe("pharmacie");
  });

  it("ne transforme pas un nom de lieu en besoin", () => {
    expect(search("Chambre de commerce").categorySlug).not.toBe("hotel");
  });
});
