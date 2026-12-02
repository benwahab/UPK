import { describe, expect, it } from "vitest";
import { searchInputSchema, suggestInputSchema } from "./place";

describe("public search GPS requirement", () => {
  it("rejects a search without the user's GPS position", () => {
    expect(searchInputSchema.safeParse({ q: "pharmacie", allCountries: true }).success).toBe(false);
  });

  it("accepts a search with GPS coordinates and the four-country scope", () => {
    expect(
      searchInputSchema.safeParse({
        q: "pharmacie",
        allCountries: true,
        lat: 13.5,
        lng: 2.1,
      }).success,
    ).toBe(true);
  });

  it("rejects suggestions without GPS coordinates", () => {
    expect(suggestInputSchema.safeParse({ q: "phar", allCountries: true }).success).toBe(false);
  });

  it("accepts suggestions with GPS coordinates and the four-country scope", () => {
    expect(
      suggestInputSchema.safeParse({
        q: "phar",
        allCountries: true,
        lat: 13.5,
        lng: 2.1,
      }).success,
    ).toBe(true);
  });
});
