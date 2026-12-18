import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { createPortal } from "react-dom";
import type { Locale } from "@upk/domain";

type WeatherCity = "niamey" | "maradi" | "zinder" | "agadez" | "tahoua" | "dosso" | "diffa" | "tillaberi";
type WeatherPayload = {
  city: string;
  country: string;
  localTime: string;
  updatedAt: string;
  current: {
    temperatureC: number;
    feelsLikeC: number;
    humidity: number;
    windKph: number;
    precipitationMm: number;
    condition: string;
      isDay: boolean;
  };
  forecast: Array<{ date: string; minC: number; maxC: number; rainChance: number; condition: string }>;
  source: "Open-Meteo";
  attribution: string;
};

const CITIES: { id: WeatherCity; label: Record<Locale, string> }[] = [
  { id: "niamey", label: { fr: "Niamey", en: "Niamey", ar: "نيامي" } },
  { id: "maradi", label: { fr: "Maradi", en: "Maradi", ar: "مرادي" } },
  { id: "zinder", label: { fr: "Zinder", en: "Zinder", ar: "زيندر" } },
  { id: "agadez", label: { fr: "Agadez", en: "Agadez", ar: "أغاديز" } },
  { id: "tahoua", label: { fr: "Tahoua", en: "Tahoua", ar: "طاوَة" } },
  { id: "dosso", label: { fr: "Dosso", en: "Dosso", ar: "دوسو" } },
  { id: "diffa", label: { fr: "Diffa", en: "Diffa", ar: "ديفا" } },
  { id: "tillaberi", label: { fr: "Tillabéri", en: "Tillaberi", ar: "تيلابيري" } },
];

const COPY: Record<Locale, {
  title: string; subtitle: string; feels: string; humidity: string; wind: string;
  rain: string; forecast: string; today: string; updated: string; loading: string;
  unavailable: string; source: string; modeled: string;
}> = {
  fr: {
    title: "Météo au Niger", subtitle: "Conditions actuelles et prévisions",
    feels: "Ressenti", humidity: "Humidité", wind: "Vent", rain: "Précipitations",
    forecast: "Prochains jours", today: "Aujourd’hui", updated: "Actualisé",
    loading: "Chargement de la météo…", unavailable: "La météo est momentanément indisponible.",
    source: "Données météo : Open-Meteo", modeled: "Prévisions issues de modèles météorologiques ; ce ne sont pas toujours des mesures de station.",
  },
  en: {
    title: "Weather in Niger", subtitle: "Current conditions and forecast",
    feels: "Feels like", humidity: "Humidity", wind: "Wind", rain: "Precipitation",
    forecast: "Coming days", today: "Today", updated: "Updated",
    loading: "Loading weather…", unavailable: "Weather is temporarily unavailable.",
    source: "Weather data: Open-Meteo", modeled: "Forecast model data; not always direct weather-station observations.",
  },
  ar: {
    title: "الطقس في النيجر", subtitle: "الأحوال الحالية والتوقعات",
    feels: "المحسوسة", humidity: "الرطوبة", wind: "الرياح", rain: "الأمطار",
    forecast: "الأيام القادمة", today: "اليوم", updated: "آخر تحديث",
    loading: "جارٍ تحميل الطقس…", unavailable: "الطقس غير متاح مؤقتًا.",
    source: "بيانات الطقس: Open-Meteo", modeled: "بيانات توقعات من النماذج؛ وليست دائمًا قياسات مباشرة من المحطات.",
  },
};

function weatherSymbol(condition: string) {
  const value = condition.toLocaleLowerCase();
  if (value.includes("orage") || value.includes("thunder") || value.includes("عاصفة")) return "⛈️";
  if (value.includes("pluie") || value.includes("rain") || value.includes("bruine") || value.includes("drizzle") || value.includes("مطر")) return "🌧️";
  if (value.includes("neige") || value.includes("snow")) return "🌨️";
  if (value.includes("brouillard") || value.includes("brume") || value.includes("fog") || value.includes("mist") || value.includes("ضباب")) return "🌫️";
  if (value.includes("nuage") || value.includes("cloud") || value.includes("couvert") || value.includes("overcast") || value.includes("غائم")) return "☁️";
  if (value.includes("soleil") || value.includes("sun") || value.includes("clear") || value.includes("dégagé") || value.includes("مشمس")) return "☀️";
  return "🌤️";
}

function dateLabel(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : locale === "en" ? "en-GB" : "fr-FR", {
    weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Niamey",
  }).format(new Date(value + "T12:00:00+01:00"));
}

export function WeatherPanel({ locale, placement = "floating" }: { locale: Locale; placement?: "floating" | "toolbar" }) {
  const [city, setCity] = useState<WeatherCity>("niamey");
  const [open, setOpen] = useState(false);
  const copy = COPY[locale];
  const toolbarLabel = locale === "en" ? "Weather" : locale === "ar" ? "الطقس" : "Météo";
  const weather = useQuery({
    queryKey: ["niger-weather", city, locale],
    queryFn: async () => {
      const response = await fetch("/api/weather?city=" + encodeURIComponent(city) + "&lang=" + encodeURIComponent(locale));
      if (!response.ok) throw new Error("Weather unavailable");
      return response.json() as Promise<WeatherPayload>;
    },
    staleTime: 10 * 60 * 1000,
    refetchInterval: 15 * 60 * 1000,
    retry: 1,
    enabled: open,
  });
  const data = weather.data;
  const selectedCity = CITIES.find((item) => item.id === city);
  return (
    <>
      <div className={placement === "toolbar" ? "shrink-0" : "fixed bottom-24 end-4 z-40"}>
        <button type="button" onClick={() => setOpen(true)} aria-label={copy.title} title={copy.title}
          className={placement === "toolbar"
            ? "flex h-8 shrink-0 items-center justify-center gap-1 rounded-full border border-[var(--upk-border)] px-2 text-[9px] font-semibold whitespace-nowrap text-[var(--upk-fg)] transition-colors hover:bg-[var(--upk-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--upk-primary)]"
            : "flex h-12 items-center gap-2 rounded-full border border-[var(--upk-border)] bg-[var(--upk-card)] px-4 text-sm font-semibold text-[var(--upk-fg)] shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--upk-primary)]"}>
          <span aria-hidden="true">☀️</span>
          {placement === "floating" ? <span>{copy.title}</span> : <span>{toolbarLabel}</span>}
        </button>
      </div>
      {open && createPortal(<div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/45 p-2 sm:items-center sm:p-3" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
        <section aria-labelledby="upk-weather-title" role="dialog" aria-modal="true" className="relative z-[101] block max-h-[calc(100dvh-1rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 text-[var(--upk-fg)] shadow-2xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--upk-primary-text)]">{copy.title}</p>
          <h2 id="upk-weather-title" className="mt-1 text-sm text-[var(--upk-muted-fg)]">{copy.subtitle}</h2>
        </div>
        <label className="sr-only" htmlFor="upk-weather-city">{copy.title}</label>
        <select id="upk-weather-city" value={city} onChange={(event) => setCity(event.target.value as WeatherCity)}
          className="max-w-40 rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] px-3 py-2 text-sm">
          {CITIES.map((item) => <option key={item.id} value={item.id}>{item.label[locale]}</option>)}
        </select>
      </div>
      {weather.isLoading ? (
        <p className="py-5 text-sm text-[var(--upk-muted-fg)]" role="status">{copy.loading}</p>
      ) : weather.isError || !data ? (
        <p className="py-5 text-sm text-[var(--upk-muted-fg)]" role="status">{copy.unavailable}</p>
      ) : (
        <>
          <div className="mt-4 flex items-center gap-4">
            <span aria-hidden="true" className="text-5xl">{weatherSymbol(data.current.condition)}</span>
            <div>
              <p className="text-4xl font-semibold tracking-tight tabular-nums">{Math.round(data.current.temperatureC)}°C</p>
              <p className="mt-1 text-sm font-medium">{data.current.condition}</p>
              <p className="text-xs text-[var(--upk-muted-fg)]">{selectedCity?.label[locale]} · {copy.feels} {Math.round(data.current.feelsLikeC)}°C</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[var(--upk-muted)] p-2.5"><p className="text-xs text-[var(--upk-muted-fg)]">{copy.humidity}</p><p className="mt-1 text-sm font-semibold tabular-nums">{data.current.humidity}%</p></div>
            <div className="rounded-xl bg-[var(--upk-muted)] p-2.5"><p className="text-xs text-[var(--upk-muted-fg)]">{copy.wind}</p><p className="mt-1 text-sm font-semibold tabular-nums">{Math.round(data.current.windKph)} km/h</p></div>
            <div className="rounded-xl bg-[var(--upk-muted)] p-2.5"><p className="text-xs text-[var(--upk-muted-fg)]">{copy.rain}</p><p className="mt-1 text-sm font-semibold tabular-nums">{data.current.precipitationMm} mm</p></div>
          </div>
          <div className="mt-4">
            <p className="text-xs font-semibold">{copy.forecast}</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {data.forecast.slice(0, 3).map((day, index) => (
                <div key={day.date} className="rounded-xl border border-[var(--upk-border)] p-2 text-center">
                  <p className="text-xs text-[var(--upk-muted-fg)]">{index === 0 ? copy.today : dateLabel(day.date, locale)}</p>
                  <span aria-hidden="true" className="my-1 block text-2xl">{weatherSymbol(day.condition)}</span>
                  <p className="text-xs font-medium">{day.condition}</p>
                  <p className="mt-1 text-sm font-semibold tabular-nums">{Math.round(day.maxC)}° / {Math.round(day.minC)}°</p>
                  <p className="mt-1 text-[10px] text-[var(--upk-muted-fg)]">☔ {day.rainChance}%</p>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-3 text-[10px] text-[var(--upk-muted-fg)]">{copy.updated} : {data.updatedAt} · {copy.modeled}</p>
        </>
      )}
      <p className="mt-2 text-[10px] text-[var(--upk-muted-fg)]"><a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">{copy.source}</a></p>
          <button type="button" onClick={() => setOpen(false)} className="mt-4 h-10 w-full rounded-full border border-[var(--upk-border)] text-sm font-semibold">{locale === "en" ? "Close" : locale === "ar" ? "إغلاق" : "Fermer"}</button>
        </section>
      </div>, document.body)}
    </>
  );
}
