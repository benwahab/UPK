import { createFileRoute, redirect } from "@tanstack/react-router";
import { getPreferredLocale } from "../lib/preferred-locale";

export const Route = createFileRoute("/")({
  // Ouvre la langue choisie lors d'une visite précédente (français si aucun choix).
  beforeLoad: async () => {
    let locale: "fr" | "en" | "ar" = "fr";
    try {
      locale = await getPreferredLocale();
    } catch {
      // Lecture impossible : français par défaut.
    }
    throw redirect({ to: "/$locale", params: { locale } });
  },
});
