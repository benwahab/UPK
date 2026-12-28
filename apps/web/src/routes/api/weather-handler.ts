export const CITIES: Record<string, { latitude: number; longitude: number }> = {
  niamey: { latitude: 13.5116, longitude: 2.1254 },
  maradi: { latitude: 13.5, longitude: 7.1 },
  zinder: { latitude: 13.8, longitude: 8.99 },
  agadez: { latitude: 16.97, longitude: 7.99 },
  tahoua: { latitude: 14.89, longitude: 5.26 },
  dosso: { latitude: 13.05, longitude: 3.2 },
  diffa: { latitude: 13.32, longitude: 12.61 },
  tillaberi: { latitude: 14.21, longitude: 1.45 },
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": status === 200 ? "public, max-age=300, s-maxage=600, stale-while-revalidate=900" : "no-store" } });

const CONDITIONS: Record<number, Record<"fr" | "en" | "ar", string>> = {
  0: { fr: "Ciel dégagé", en: "Clear sky", ar: "سماء صافية" },
  1: { fr: "Principalement dégagé", en: "Mainly clear", ar: "صافٍ غالبًا" },
  2: { fr: "Partiellement nuageux", en: "Partly cloudy", ar: "غائم جزئيًا" },
  3: { fr: "Couvert", en: "Overcast", ar: "غائم" },
  45: { fr: "Brouillard", en: "Fog", ar: "ضباب" },
  48: { fr: "Brouillard givrant", en: "Depositing rime fog", ar: "ضباب متجمد" },
  51: { fr: "Bruine légère", en: "Light drizzle", ar: "رذاذ خفيف" },
  53: { fr: "Bruine modérée", en: "Moderate drizzle", ar: "رذاذ متوسط" },
  55: { fr: "Bruine dense", en: "Dense drizzle", ar: "رذاذ كثيف" },
  56: { fr: "Bruine verglaçante légère", en: "Light freezing drizzle", ar: "رذاذ متجمد خفيف" },
  57: { fr: "Bruine verglaçante dense", en: "Dense freezing drizzle", ar: "رذاذ متجمد كثيف" },
  61: { fr: "Pluie faible", en: "Slight rain", ar: "مطر خفيف" },
  63: { fr: "Pluie modérée", en: "Moderate rain", ar: "مطر متوسط" },
  65: { fr: "Forte pluie", en: "Heavy rain", ar: "مطر غزير" },
  66: { fr: "Pluie verglaçante légère", en: "Light freezing rain", ar: "مطر متجمد خفيف" },
  67: { fr: "Forte pluie verglaçante", en: "Heavy freezing rain", ar: "مطر متجمد غزير" },
  71: { fr: "Faible chute de neige", en: "Slight snowfall", ar: "تساقط ثلوج خفيف" },
  73: { fr: "Chute de neige modérée", en: "Moderate snowfall", ar: "تساقط ثلوج متوسط" },
  75: { fr: "Forte chute de neige", en: "Heavy snowfall", ar: "تساقط ثلوج كثيف" },
  77: { fr: "Grains de neige", en: "Snow grains", ar: "حبيبات ثلجية" },
  80: { fr: "Averses faibles", en: "Slight rain showers", ar: "زخات مطر خفيفة" },
  81: { fr: "Averses modérées", en: "Moderate rain showers", ar: "زخات مطر متوسطة" },
  82: { fr: "Fortes averses", en: "Violent rain showers", ar: "زخات مطر غزيرة" },
  85: { fr: "Faibles averses de neige", en: "Slight snow showers", ar: "زخات ثلج خفيفة" },
  86: { fr: "Fortes averses de neige", en: "Heavy snow showers", ar: "زخات ثلج كثيفة" },
  95: { fr: "Orage", en: "Thunderstorm", ar: "عاصفة رعدية" },
  96: { fr: "Orage avec grêle légère", en: "Thunderstorm with slight hail", ar: "عاصفة مع برد خفيف" },
  99: { fr: "Orage avec forte grêle", en: "Thunderstorm with heavy hail", ar: "عاصفة مع برد كثيف" },
};

type Language = "fr" | "en" | "ar";
const conditionLabel = (code: number, language: Language) =>
  CONDITIONS[code]?.[language] ?? ({ fr: "Conditions variables", en: "Variable conditions", ar: "أحوال متغيرة" }[language]);

type OpenMeteoPayload = {
  current?: {
    time?: string; temperature_2m?: number; relative_humidity_2m?: number;
    apparent_temperature?: number; is_day?: number; precipitation?: number;
    weather_code?: number; wind_speed_10m?: number; wind_direction_10m?: number;
    pressure_msl?: number; visibility?: number;
  };
  hourly?: {
    time?: string[]; temperature_2m?: number[]; precipitation_probability?: number[]; weather_code?: number[];
  };
  daily?: {
    time?: string[]; temperature_2m_max?: number[]; temperature_2m_min?: number[];
    precipitation_probability_max?: number[]; weather_code?: number[];
  };
};

/** Les 12 prochaines heures à partir de l'heure courante (heure du Niger, comme demandé à Open-Meteo). */
function nextHours(hourly: OpenMeteoPayload["hourly"], currentTime: string | undefined, language: Language) {
  const times = hourly?.time;
  if (!times?.length || !currentTime) return [];
  const from = currentTime.slice(0, 13);
  const out: { time: string; temperatureC: number; rainChance: number; code: number; condition: string }[] = [];
  for (let index = 0; index < times.length && out.length < 12; index += 1) {
    const time = times[index]!;
    const temperature = hourly?.temperature_2m?.[index];
    if (time.slice(0, 13) < from || typeof temperature !== "number") continue;
    const code = hourly?.weather_code?.[index] ?? -1;
    out.push({ time, temperatureC: temperature, rainChance: hourly?.precipitation_probability?.[index] ?? 0, code, condition: conditionLabel(code, language) });
  }
  return out;
}

export async function handleWeatherGet(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const city = (params.get("city") ?? "niamey").toLowerCase();
  const coordinates = CITIES[city];
  const requestedLanguage = params.get("lang") ?? "fr";
  const language: Language = ["fr", "en", "ar"].includes(requestedLanguage) ? requestedLanguage as Language : "fr";
  if (!coordinates) return json({ message: "Ville non prise en charge." }, 400);

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(coordinates.latitude));
  url.searchParams.set("longitude", String(coordinates.longitude));
  url.searchParams.set("current", "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl,visibility");
  url.searchParams.set("hourly", "temperature_2m,precipitation_probability,weather_code");
  url.searchParams.set("daily", "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code");
  url.searchParams.set("forecast_days", "3");
  url.searchParams.set("timezone", "Africa/Niamey");
  url.searchParams.set("wind_speed_unit", "kmh");

  try {
    const response = await fetcher(url, { headers: { accept: "application/json" } });
    if (!response.ok) {
      console.error("Open-Meteo returned HTTP " + response.status);
      return json({ message: "Le fournisseur météo est momentanément indisponible." }, 502);
    }
    const payload = await response.json() as OpenMeteoPayload;
    const current = payload.current;
    const daily = payload.daily;
    if (!current || !daily?.time?.length || typeof current.temperature_2m !== "number") {
      return json({ message: "Réponse météo incomplète." }, 502);
    }

    return json({
      city,
      country: "Niger",
      localTime: current.time ?? "",
      updatedAt: current.time ?? "",
      current: {
        temperatureC: current.temperature_2m,
        feelsLikeC: current.apparent_temperature ?? current.temperature_2m,
        humidity: current.relative_humidity_2m ?? 0,
        windKph: current.wind_speed_10m ?? 0,
        precipitationMm: current.precipitation ?? 0,
        condition: conditionLabel(current.weather_code ?? -1, language),
        code: current.weather_code ?? -1,
        isDay: current.is_day === 1,
        // Mesures facultatives : `null` si le fournisseur ne les donne pas (jamais de valeur inventée).
        windDirectionDeg: typeof current.wind_direction_10m === "number" ? current.wind_direction_10m : null,
        pressureHpa: typeof current.pressure_msl === "number" ? current.pressure_msl : null,
        visibilityKm: typeof current.visibility === "number" ? Math.round(current.visibility / 100) / 10 : null,
      },
      hourly: nextHours(payload.hourly, current.time, language),
      forecast: daily.time.map((date, index) => ({
        date,
        minC: daily.temperature_2m_min?.[index] ?? 0,
        maxC: daily.temperature_2m_max?.[index] ?? 0,
        rainChance: daily.precipitation_probability_max?.[index] ?? 0,
        condition: conditionLabel(daily.weather_code?.[index] ?? -1, language),
      })),
      source: "Open-Meteo",
      attribution: "Weather data by Open-Meteo (CC BY 4.0)",
    });
  } catch (error) {
    console.error("UPK Open-Meteo request failed.", error);
    return json({ message: "Impossible de récupérer les données météo." }, 502);
  }
}

/** Météo actuelle des huit villes en une seule requête, pour la carte du Niger. */
export async function handleWeatherOverview(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  const requestedLanguage = new URL(request.url).searchParams.get("lang") ?? "fr";
  const language: Language = ["fr", "en", "ar"].includes(requestedLanguage) ? requestedLanguage as Language : "fr";
  const ids = Object.keys(CITIES);
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", ids.map((id) => CITIES[id]!.latitude).join(","));
  url.searchParams.set("longitude", ids.map((id) => CITIES[id]!.longitude).join(","));
  url.searchParams.set("current", "temperature_2m,is_day,weather_code");
  url.searchParams.set("timezone", "Africa/Niamey");
  try {
    const response = await fetcher(url, { headers: { accept: "application/json" } });
    if (!response.ok) return json({ message: "Le fournisseur météo est momentanément indisponible." }, 502);
    const payload = await response.json() as OpenMeteoPayload | OpenMeteoPayload[];
    const list = Array.isArray(payload) ? payload : [payload];
    const cities = ids.flatMap((id, index) => {
      const current = list[index]?.current;
      if (!current || typeof current.temperature_2m !== "number") return [];
      const code = current.weather_code ?? -1;
      return [{
        city: id, latitude: CITIES[id]!.latitude, longitude: CITIES[id]!.longitude,
        temperatureC: current.temperature_2m, isDay: current.is_day === 1, code, condition: conditionLabel(code, language),
      }];
    });
    if (cities.length === 0) return json({ message: "Réponse météo incomplète." }, 502);
    return json({ cities, source: "Open-Meteo", attribution: "Weather data by Open-Meteo (CC BY 4.0)" });
  } catch (error) {
    console.error("UPK Open-Meteo overview failed.", error);
    return json({ message: "Impossible de récupérer les données météo." }, 502);
  }
}
