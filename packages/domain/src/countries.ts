import { z } from "zod";

export type CountryWave = 1 | 2 | 3;
export type CountryStatus = "published" | "prepared" | "planned";
export type AfricanCountry = {
  code: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  phonePrefix: string;
  wave: CountryWave;
  status: CountryStatus;
};

/** Catalogue géographique actuellement activé dans UPK : Niger uniquement. */
export const AFRICAN_COUNTRIES: readonly AfricanCountry[] = [
  { code: "NE", nameFr: "Niger", nameEn: "Niger", nameAr: "النيجر", phonePrefix: "227", wave: 1, status: "published" },
];
export const AFRICAN_COUNTRY_CODES = ["NE"] as const;
export const africanCountryCodeSchema = z.enum(AFRICAN_COUNTRY_CODES);
export type AfricanCountryCode = z.infer<typeof africanCountryCodeSchema>;
export const ENABLED_COUNTRY_CODES = ["NE"] as const;
export type EnabledCountryCode = (typeof ENABLED_COUNTRY_CODES)[number];
export const enabledCountryCodeSchema = z.enum(ENABLED_COUNTRY_CODES);
export const COUNTRY_BY_CODE: Record<string, AfricanCountry> = Object.fromEntries(
  AFRICAN_COUNTRIES.map((country) => [country.code, country]),
);
export const PHONE_PREFIX_BY_COUNTRY: Record<string, string> = Object.fromEntries(
  AFRICAN_COUNTRIES.map((country) => [country.code, country.phonePrefix]),
);
export function countryName(code: string, locale: "fr" | "en" | "ar"): string | undefined {
  const country = COUNTRY_BY_CODE[code.toUpperCase()];
  if (!country) return undefined;
  if (locale === "en") return country.nameEn;
  if (locale === "ar") return country.nameAr;
  return country.nameFr;
}
