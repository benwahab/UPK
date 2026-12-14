import type { Locale } from "./place";

/** Cookie qui garde la langue choisie par la personne (lu aussi côté serveur pour la page racine). */
export const LOCALE_COOKIE = "upk_locale";
const ONE_YEAR_S = 60 * 60 * 24 * 365;

const LOCALES: readonly string[] = ["fr", "en", "ar"];

/** Langue mémorisée dans un en-tête / chaîne `Cookie`, ou `null` si absente ou invalide. */
export function parseLocaleCookie(cookieHeader: string | null | undefined): Locale | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === LOCALE_COOKIE) {
      const value = rest.join("=").trim();
      return LOCALES.includes(value) ? (value as Locale) : null;
    }
  }
  return null;
}

/** Valeur à écrire dans `document.cookie` : un an, tout le site, jamais envoyée à un autre site. */
export function localeCookieString(locale: Locale): string {
  return `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${ONE_YEAR_S}; SameSite=Lax`;
}
