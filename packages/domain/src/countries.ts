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

/**
 * Catalogue des 54 pays africains membres des Nations unies.
 *
 * `published` : pays avec des lieux publiés.
 * `prepared` : référentiel administratif prêt, import POI à venir.
 * `planned` : pays cible, aucune donnée chargée.
 *
 * Un pays ne doit passer à `published` qu'après application des règles de
 * `docs/MISSION_AFRIQUE.md` : limites officielles, provenance, contrôle qualité.
 */
export const AFRICAN_COUNTRIES: readonly AfricanCountry[] = [
  { code: "DZ", nameFr: "Algérie", nameEn: "Algeria", nameAr: "الجزائر", phonePrefix: "213", wave: 3, status: "planned" },
  { code: "AO", nameFr: "Angola", nameEn: "Angola", nameAr: "أنغولا", phonePrefix: "244", wave: 3, status: "planned" },
  { code: "BJ", nameFr: "Bénin", nameEn: "Benin", nameAr: "بنين", phonePrefix: "229", wave: 1, status: "published" },
  { code: "BW", nameFr: "Botswana", nameEn: "Botswana", nameAr: "بوتسوانا", phonePrefix: "267", wave: 3, status: "planned" },
  { code: "BF", nameFr: "Burkina Faso", nameEn: "Burkina Faso", nameAr: "بوركينا فاسو", phonePrefix: "226", wave: 1, status: "published" },
  { code: "BI", nameFr: "Burundi", nameEn: "Burundi", nameAr: "بوروندي", phonePrefix: "257", wave: 3, status: "planned" },
  { code: "CV", nameFr: "Cap-Vert", nameEn: "Cabo Verde", nameAr: "الرأس الأخضر", phonePrefix: "238", wave: 2, status: "planned" },
  { code: "CM", nameFr: "Cameroun", nameEn: "Cameroon", nameAr: "الكاميرون", phonePrefix: "237", wave: 3, status: "planned" },
  { code: "CF", nameFr: "République centrafricaine", nameEn: "Central African Republic", nameAr: "جمهورية أفريقيا الوسطى", phonePrefix: "236", wave: 3, status: "planned" },
  { code: "TD", nameFr: "Tchad", nameEn: "Chad", nameAr: "تشاد", phonePrefix: "235", wave: 3, status: "planned" },
  { code: "KM", nameFr: "Comores", nameEn: "Comoros", nameAr: "جزر القمر", phonePrefix: "269", wave: 3, status: "planned" },
  { code: "CG", nameFr: "Congo", nameEn: "Congo", nameAr: "الكونغو", phonePrefix: "242", wave: 3, status: "planned" },
  { code: "CD", nameFr: "République démocratique du Congo", nameEn: "Democratic Republic of the Congo", nameAr: "جمهورية الكونغو الديمقراطية", phonePrefix: "243", wave: 3, status: "planned" },
  { code: "CI", nameFr: "Côte d'Ivoire", nameEn: "Côte d'Ivoire", nameAr: "كوت ديفوار", phonePrefix: "225", wave: 2, status: "planned" },
  { code: "DJ", nameFr: "Djibouti", nameEn: "Djibouti", nameAr: "جيبوتي", phonePrefix: "253", wave: 3, status: "planned" },
  { code: "EG", nameFr: "Égypte", nameEn: "Egypt", nameAr: "مصر", phonePrefix: "20", wave: 3, status: "planned" },
  { code: "GQ", nameFr: "Guinée équatoriale", nameEn: "Equatorial Guinea", nameAr: "غينيا الاستوائية", phonePrefix: "240", wave: 3, status: "planned" },
  { code: "ER", nameFr: "Érythrée", nameEn: "Eritrea", nameAr: "إريتريا", phonePrefix: "291", wave: 3, status: "planned" },
  { code: "SZ", nameFr: "Eswatini", nameEn: "Eswatini", nameAr: "إسواتيني", phonePrefix: "268", wave: 3, status: "planned" },
  { code: "ET", nameFr: "Éthiopie", nameEn: "Ethiopia", nameAr: "إثيوبيا", phonePrefix: "251", wave: 3, status: "planned" },
  { code: "GA", nameFr: "Gabon", nameEn: "Gabon", nameAr: "الغابون", phonePrefix: "241", wave: 3, status: "planned" },
  { code: "GM", nameFr: "Gambie", nameEn: "Gambia", nameAr: "غامبيا", phonePrefix: "220", wave: 2, status: "planned" },
  { code: "GH", nameFr: "Ghana", nameEn: "Ghana", nameAr: "غانا", phonePrefix: "233", wave: 2, status: "planned" },
  { code: "GN", nameFr: "Guinée", nameEn: "Guinea", nameAr: "غينيا", phonePrefix: "224", wave: 2, status: "planned" },
  { code: "GW", nameFr: "Guinée-Bissau", nameEn: "Guinea-Bissau", nameAr: "غينيا بيساو", phonePrefix: "245", wave: 2, status: "planned" },
  { code: "KE", nameFr: "Kenya", nameEn: "Kenya", nameAr: "كينيا", phonePrefix: "254", wave: 3, status: "planned" },
  { code: "LS", nameFr: "Lesotho", nameEn: "Lesotho", nameAr: "ليسوتو", phonePrefix: "266", wave: 3, status: "planned" },
  { code: "LR", nameFr: "Liberia", nameEn: "Liberia", nameAr: "ليبيريا", phonePrefix: "231", wave: 2, status: "planned" },
  { code: "LY", nameFr: "Libye", nameEn: "Libya", nameAr: "ليبيا", phonePrefix: "218", wave: 3, status: "planned" },
  { code: "MG", nameFr: "Madagascar", nameEn: "Madagascar", nameAr: "مدغشقر", phonePrefix: "261", wave: 3, status: "planned" },
  { code: "MW", nameFr: "Malawi", nameEn: "Malawi", nameAr: "مالاوي", phonePrefix: "265", wave: 3, status: "planned" },
  { code: "ML", nameFr: "Mali", nameEn: "Mali", nameAr: "مالي", phonePrefix: "223", wave: 1, status: "published" },
  { code: "MR", nameFr: "Mauritanie", nameEn: "Mauritania", nameAr: "موريتانيا", phonePrefix: "222", wave: 2, status: "planned" },
  { code: "MU", nameFr: "Maurice", nameEn: "Mauritius", nameAr: "موريشيوس", phonePrefix: "230", wave: 3, status: "planned" },
  { code: "MA", nameFr: "Maroc", nameEn: "Morocco", nameAr: "المغرب", phonePrefix: "212", wave: 3, status: "planned" },
  { code: "MZ", nameFr: "Mozambique", nameEn: "Mozambique", nameAr: "موزمبيق", phonePrefix: "258", wave: 3, status: "planned" },
  { code: "NA", nameFr: "Namibie", nameEn: "Namibia", nameAr: "ناميبيا", phonePrefix: "264", wave: 3, status: "planned" },
  { code: "NE", nameFr: "Niger", nameEn: "Niger", nameAr: "النيجر", phonePrefix: "227", wave: 1, status: "published" },
  { code: "NG", nameFr: "Nigeria", nameEn: "Nigeria", nameAr: "نيجيريا", phonePrefix: "234", wave: 3, status: "planned" },
  { code: "RW", nameFr: "Rwanda", nameEn: "Rwanda", nameAr: "رواندا", phonePrefix: "250", wave: 3, status: "planned" },
  { code: "ST", nameFr: "Sao Tomé-et-Principe", nameEn: "São Tomé and Príncipe", nameAr: "ساو تومي وبرينسيبي", phonePrefix: "239", wave: 3, status: "planned" },
  { code: "SN", nameFr: "Sénégal", nameEn: "Senegal", nameAr: "السنغال", phonePrefix: "221", wave: 2, status: "planned" },
  { code: "SC", nameFr: "Seychelles", nameEn: "Seychelles", nameAr: "سيشل", phonePrefix: "248", wave: 3, status: "planned" },
  { code: "SL", nameFr: "Sierra Leone", nameEn: "Sierra Leone", nameAr: "سيراليون", phonePrefix: "232", wave: 2, status: "planned" },
  { code: "SO", nameFr: "Somalie", nameEn: "Somalia", nameAr: "الصومال", phonePrefix: "252", wave: 3, status: "planned" },
  { code: "ZA", nameFr: "Afrique du Sud", nameEn: "South Africa", nameAr: "جنوب أفريقيا", phonePrefix: "27", wave: 3, status: "planned" },
  { code: "SS", nameFr: "Soudan du Sud", nameEn: "South Sudan", nameAr: "جنوب السودان", phonePrefix: "211", wave: 3, status: "planned" },
  { code: "SD", nameFr: "Soudan", nameEn: "Sudan", nameAr: "السودان", phonePrefix: "249", wave: 3, status: "planned" },
  { code: "TZ", nameFr: "Tanzanie", nameEn: "Tanzania", nameAr: "تنزانيا", phonePrefix: "255", wave: 3, status: "planned" },
  { code: "TG", nameFr: "Togo", nameEn: "Togo", nameAr: "توغو", phonePrefix: "228", wave: 2, status: "planned" },
  { code: "TN", nameFr: "Tunisie", nameEn: "Tunisia", nameAr: "تونس", phonePrefix: "216", wave: 3, status: "planned" },
  { code: "UG", nameFr: "Ouganda", nameEn: "Uganda", nameAr: "أوغندا", phonePrefix: "256", wave: 3, status: "planned" },
  { code: "ZM", nameFr: "Zambie", nameEn: "Zambia", nameAr: "زامبيا", phonePrefix: "260", wave: 3, status: "planned" },
  { code: "ZW", nameFr: "Zimbabwe", nameEn: "Zimbabwe", nameAr: "زيمبابوي", phonePrefix: "263", wave: 3, status: "planned" },
];

export const AFRICAN_COUNTRY_CODES = AFRICAN_COUNTRIES.map((country) => country.code) as [
  string,
  ...string[],
];

export const africanCountryCodeSchema = z.enum(AFRICAN_COUNTRY_CODES);
export type AfricanCountryCode = z.infer<typeof africanCountryCodeSchema>;

export const ENABLED_COUNTRY_CODES = ["NE", "ML", "BF", "BJ"] as const;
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
