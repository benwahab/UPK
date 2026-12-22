import { describe, expect, it } from "vitest";
import {
  AFRICAN_COUNTRIES,
  ENABLED_COUNTRY_CODES,
  africanCountryCodeSchema,
  enabledCountryCodeSchema,
  countryName,
  PHONE_PREFIX_BY_COUNTRY,
} from "./countries";
import { contributionInputSchema } from "./contribution";

describe("UPK country scope", () => {
  it("exposes Niger as the only country in the active catalogue", () => {
    expect(AFRICAN_COUNTRIES.map((country) => country.code)).toEqual(["NE"]);
    expect(ENABLED_COUNTRY_CODES).toEqual(["NE"]);
    expect(countryName("NE", "fr")).toBe("Niger");
    expect(PHONE_PREFIX_BY_COUNTRY).toEqual({ NE: "227" });
  });
  it("rejects non-Niger country codes in country schemas", () => {
    expect(africanCountryCodeSchema.safeParse("NE").success).toBe(true);
    expect(enabledCountryCodeSchema.safeParse("NE").success).toBe(true);
    for (const code of ["XX", "ZZ"]) {
      expect(africanCountryCodeSchema.safeParse(code).success).toBe(false);
      expect(enabledCountryCodeSchema.safeParse(code).success).toBe(false);
    }
  });
  it("rejects a contribution assigned to another country", () => {
    const base = { nom: "Lieu test", categorySlug: "pharmacie", countryCode: "NE", latitude: 13.5, longitude: 2.1, gpsPrecisionM: 10 };
    expect(contributionInputSchema.safeParse(base).success).toBe(true);
    expect(contributionInputSchema.safeParse({ ...base, countryCode: "XX" }).success).toBe(false);
  });
});
