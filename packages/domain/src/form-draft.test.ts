import { describe, expect, it } from "vitest";
import { parseDraft, serializeDraft } from "./form-draft";

describe("brouillons de formulaire", () => {
  it("sérialise sans les champs vides et relit les champs attendus", () => {
    const raw = serializeDraft({ nom: "Pharmacie du Fleuve", quartier: "", telephone: "90 00 00 00" });
    expect(parseDraft(raw, ["nom", "quartier", "telephone"])).toEqual({
      nom: "Pharmacie du Fleuve",
      telephone: "90 00 00 00",
    });
  });

  it("ignore les champs non prévus (jeton, fichiers)", () => {
    const raw = JSON.stringify({ nom: "A", turnstileToken: "secret" });
    expect(parseDraft(raw, ["nom"])).toEqual({ nom: "A" });
  });

  it("renvoie null pour un contenu absent, vide ou illisible", () => {
    expect(parseDraft(null, ["nom"])).toBeNull();
    expect(parseDraft("{}", ["nom"])).toBeNull();
    expect(parseDraft("pas du json", ["nom"])).toBeNull();
    expect(parseDraft("[1,2]", ["nom"])).toBeNull();
  });

  it("limite la longueur d'un champ", () => {
    const raw = serializeDraft({ description: "x".repeat(5_000) });
    expect(parseDraft(raw, ["description"])?.description).toHaveLength(2_000);
  });
});
