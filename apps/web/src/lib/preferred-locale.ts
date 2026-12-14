import { createIsomorphicFn } from "@tanstack/react-start";
import { parseLocaleCookie, type Locale } from "@upk/domain";

/** Langue choisie lors d'une visite précédente (cookie), ou le français par défaut. */
export const getPreferredLocale = createIsomorphicFn()
  .server(async (): Promise<Locale> => {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    return parseLocaleCookie(getRequestHeader("cookie")) ?? "fr";
  })
  .client((): Locale => parseLocaleCookie(document.cookie) ?? "fr");
