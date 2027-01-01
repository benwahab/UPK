import { describe, expect, it } from "vitest";
import { categoryFamily } from "./repositories";

describe("categoryFamily", () => {
  it("inclut hôpitaux, cliniques et laboratoires dans une recherche santé", () => {
    expect(categoryFamily("sante")).toEqual(expect.arrayContaining(["sante", "hopital", "clinique", "maternite", "laboratoire-analyses"]));
  });

  it("inclut les gares routières et stations de taxi dans le transport", () => {
    expect(categoryFamily("transport")).toEqual(expect.arrayContaining(["transport", "gare-routiere", "station-taxi"]));
  });

  it("laisse intacte une catégorie sans équivalent", () => {
    expect(categoryFamily("pharmacie")).toEqual(["pharmacie"]);
  });
});
