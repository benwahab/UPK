import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

const CITIES: Record<string, string> = {
  niamey: "Niamey,Niger",
  maradi: "Maradi,Niger",
  zinder: "Zinder,Niger",
  agadez: "Agadez,Niger",
  tahoua: "Tahoua,Niger",
  dosso: "Dosso,Niger",
  diffa: "Diffa,Niger",
  tillaberi: "Tillaberi,Niger",
};

type WeatherEnv = typeof env & { WEATHERAPI_KEY?: string };
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": status === 200 ? "public, max-age=300, s-maxage=600, stale-while-revalidate=900" : "no-store" } });

export const Route = createFileRoute("/api/weather")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const city = (params.get("city") ?? "niamey").toLowerCase();
        const location = CITIES[city];
        const requestedLanguage = params.get("lang") ?? "fr";
        const language = ["fr", "en", "ar"].includes(requestedLanguage) ? requestedLanguage : "fr";
        if (!location) return json({ message: "Ville non prise en charge." }, 400);

        const apiKey = (env as WeatherEnv).WEATHERAPI_KEY;
        if (!apiKey) return json({ message: "Le service météo n'est pas encore configuré." }, 503);

        const url = new URL("https://api.weatherapi.com/v1/forecast.json");
        url.searchParams.set("key", apiKey);
        url.searchParams.set("q", location);
        url.searchParams.set("days", "3");
        url.searchParams.set("aqi", "no");
        url.searchParams.set("alerts", "yes");
        url.searchParams.set("lang", language);

        try {
          const response = await fetch(url, { headers: { accept: "application/json" } });
          if (!response.ok) {
            console.error("UPK weather provider returned HTTP " + response.status);
            return json({ message: "Le fournisseur météo est momentanément indisponible." }, 502);
          }
          const payload = await response.json() as {
            location?: { name?: string; country?: string; localtime?: string };
            current?: { last_updated?: string; temp_c?: number; feelslike_c?: number; humidity?: number; wind_kph?: number; precip_mm?: number; is_day?: number; condition?: { text?: string; icon?: string } };
            forecast?: { forecastday?: Array<{ date?: string; day?: { mintemp_c?: number; maxtemp_c?: number; daily_chance_of_rain?: number; condition?: { text?: string; icon?: string } } }> };
            alerts?: { alert?: Array<{ headline?: string; severity?: string; desc?: string; expires?: string }> };
          };
          if (!payload.current || !payload.location) return json({ message: "Réponse météo incomplète." }, 502);

          return json({
            city: payload.location.name ?? location,
            country: payload.location.country ?? "Niger",
            localTime: payload.location.localtime ?? "",
            updatedAt: payload.current.last_updated ?? "",
            current: {
              temperatureC: payload.current.temp_c ?? 0,
              feelsLikeC: payload.current.feelslike_c ?? 0,
              humidity: payload.current.humidity ?? 0,
              windKph: payload.current.wind_kph ?? 0,
              precipitationMm: payload.current.precip_mm ?? 0,
              condition: payload.current.condition?.text ?? "",
              isDay: payload.current.is_day === 1,
            },
            forecast: (payload.forecast?.forecastday ?? []).map((day) => ({
              date: day.date ?? "",
              minC: day.day?.mintemp_c ?? 0,
              maxC: day.day?.maxtemp_c ?? 0,
              rainChance: day.day?.daily_chance_of_rain ?? 0,
              condition: day.day?.condition?.text ?? "",
            })),
            alerts: (payload.alerts?.alert ?? []).map((alert) => ({
              headline: alert.headline ?? "",
              severity: alert.severity ?? "",
              description: alert.desc ?? "",
              expires: alert.expires ?? "",
            })),
            source: "WeatherAPI.com",
          });
        } catch (error) {
          console.error("UPK weather request failed.", error);
          return json({ message: "Impossible de récupérer les données météo." }, 502);
        }
      },
    },
  },
});
