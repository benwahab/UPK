import { useQuery } from "@tanstack/react-query";
import { ClientOnly } from "@tanstack/react-router";
import { Suspense, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { cardinalLabel, skyGradient, windBlowsToward, type Locale } from "@upk/domain";
import type { WeatherMapCity } from "./weather-map-types";
import { lazyWithRetry } from "../lib/lazy-retry";

const loadWeatherMap = () => lazyWithRetry(() => import("./weather-map.client"));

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
    code: number;
    isDay: boolean;
    windDirectionDeg: number | null;
    pressureHpa: number | null;
    visibilityKm: number | null;
  };
  hourly: Array<{ time: string; temperatureC: number; rainChance: number; code: number; condition: string }>;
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
  map: string; hourly: string; pressure: string; visibility: string; minMax: string; windFrom: string; unknown: string;
}> = {
  fr: {
    title: "Météo au Niger", subtitle: "Conditions actuelles et prévisions",
    feels: "Ressenti", humidity: "Humidité", wind: "Vent", rain: "Précipitations",
    forecast: "Prochains jours", today: "Aujourd’hui", updated: "Actualisé",
    loading: "Chargement de la météo…", unavailable: "La météo est momentanément indisponible.",
    source: "Données météo : Open-Meteo", modeled: "Prévisions issues de modèles météorologiques ; ce ne sont pas toujours des mesures de station.",
    map: "Carte météo du Niger", hourly: "Prochaines heures", pressure: "Pression", visibility: "Visibilité", minMax: "Min / Max", windFrom: "Vent du", unknown: "—",
  },
  en: {
    title: "Weather in Niger", subtitle: "Current conditions and forecast",
    feels: "Feels like", humidity: "Humidity", wind: "Wind", rain: "Precipitation",
    forecast: "Coming days", today: "Today", updated: "Updated",
    loading: "Loading weather…", unavailable: "Weather is temporarily unavailable.",
    source: "Weather data: Open-Meteo", modeled: "Forecast model data; not always direct weather-station observations.",
    map: "Niger weather map", hourly: "Next hours", pressure: "Pressure", visibility: "Visibility", minMax: "Min / Max", windFrom: "Wind from", unknown: "—",
  },
  ar: {
    title: "الطقس في النيجر", subtitle: "الأحوال الحالية والتوقعات",
    feels: "المحسوسة", humidity: "الرطوبة", wind: "الرياح", rain: "الأمطار",
    forecast: "الأيام القادمة", today: "اليوم", updated: "آخر تحديث",
    loading: "جارٍ تحميل الطقس…", unavailable: "الطقس غير متاح مؤقتًا.",
    source: "بيانات الطقس: Open-Meteo", modeled: "بيانات توقعات من النماذج؛ وليست دائمًا قياسات مباشرة من المحطات.",
    map: "خريطة طقس النيجر", hourly: "الساعات القادمة", pressure: "الضغط", visibility: "الرؤية", minMax: "الصغرى / العظمى", windFrom: "رياح من", unknown: "—",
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

function WindCompass({ speedKph, fromDeg, lang }: { speedKph: number; fromDeg: number | null; lang: "fr" | "en" }) {
  const labels = lang === "en" ? ["N", "E", "S", "W"] : ["N", "E", "S", "O"];
  return (
    <svg viewBox="-50 -50 100 100" className="h-24 w-24 shrink-0" role="img" aria-label={`${Math.round(speedKph)} km/h${fromDeg === null ? "" : ` · ${cardinalLabel(fromDeg, lang)}`}`}>
      <circle r="44" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.7)" strokeWidth="2" />
      {[[0, -35], [35, 0], [0, 35], [-35, 0]].map(([x, y], index) => (
        <text key={labels[index]} x={x} y={y! + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">{labels[index]}</text>
      ))}
      {fromDeg !== null && <g transform={`rotate(${windBlowsToward(fromDeg)})`}><path d="M0 -26 L7 -10 L0 -14 L-7 -10 Z" fill="#fca5a5" stroke="#fff" strokeWidth="1" /></g>}
      <text y="-1" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff">{Math.round(speedKph)}</text>
      <text y="12" textAnchor="middle" fontSize="8" fill="#fff">km/h</text>
    </svg>
  );
}

const hourLabel = (value: string) => `${value.slice(11, 13)} h`;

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
  const WeatherMap = useMemo(loadWeatherMap, []);
  const overview = useQuery({
    queryKey: ["niger-weather-overview", locale],
    queryFn: async () => {
      const response = await fetch("/api/weather-overview?lang=" + encodeURIComponent(locale));
      if (!response.ok) throw new Error("Weather unavailable");
      return response.json() as Promise<{ cities: Array<{ city: WeatherCity; latitude: number; longitude: number; temperatureC: number; condition: string }> }>;
    },
    staleTime: 10 * 60 * 1000,
    refetchInterval: 15 * 60 * 1000,
    retry: 1,
    enabled: open,
  });
  const mapCities = useMemo<WeatherMapCity[]>(() => (overview.data?.cities ?? []).map((item) => ({
    city: item.city, label: CITIES.find((c) => c.id === item.city)?.label[locale] ?? item.city,
    latitude: item.latitude, longitude: item.longitude, temperatureC: item.temperatureC,
    symbol: weatherSymbol(item.condition), condition: item.condition,
  })), [overview.data, locale]);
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
        <section aria-labelledby="upk-weather-title" role="dialog" aria-modal="true" className="relative z-[101] block max-h-[calc(100dvh-1rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)] p-4 text-[var(--upk-fg)] shadow-2xl">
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
      {mapCities.length > 0 && (
        <div className="mt-3">
          <ClientOnly fallback={<div className="h-60 rounded-xl bg-[var(--upk-muted)]" />}>
            <Suspense fallback={<div className="h-60 rounded-xl bg-[var(--upk-muted)]" role="status" aria-label={copy.loading} />}>
              <WeatherMap cities={mapCities} selected={city} onSelect={(id) => setCity(id as WeatherCity)} label={copy.map} />
            </Suspense>
          </ClientOnly>
        </div>
      )}
      {weather.isLoading ? (
        <p className="py-5 text-sm text-[var(--upk-muted-fg)]" role="status">{copy.loading}</p>
      ) : weather.isError || !data ? (
        <p className="py-5 text-sm text-[var(--upk-muted-fg)]" role="status">{copy.unavailable}</p>
      ) : (
        <>
          <div className="mt-4 overflow-hidden rounded-2xl text-white" style={{ background: skyGradient(data.current.code, data.current.isDay) }}>
            <div className="flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold opacity-90">{selectedCity?.label[locale]}</p>
                <p className="mt-1 text-6xl font-light leading-none tabular-nums">{Math.round(data.current.temperatureC)}°C</p>
                <p className="mt-2 text-sm font-medium"><span aria-hidden="true">{weatherSymbol(data.current.condition)}</span> {data.current.condition}</p>
                <p className="text-xs opacity-85">{copy.feels} {Math.round(data.current.feelsLikeC)}°C</p>
              </div>
              <div className="flex flex-col items-center text-center">
                <WindCompass speedKph={data.current.windKph} fromDeg={data.current.windDirectionDeg} lang={locale === "en" ? "en" : "fr"} />
                {data.current.windDirectionDeg !== null && <p className="mt-1 text-[11px] opacity-90">{copy.windFrom} {cardinalLabel(data.current.windDirectionDeg, locale === "en" ? "en" : "fr")}</p>}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-px bg-white/20 text-center text-sm sm:grid-cols-5">
              {([
                [copy.minMax, data.forecast[0] ? `${Math.round(data.forecast[0].minC)}° / ${Math.round(data.forecast[0].maxC)}°` : copy.unknown],
                [copy.humidity, `${data.current.humidity}%`],
                [copy.rain, `${data.current.precipitationMm} mm`],
                [copy.pressure, data.current.pressureHpa === null ? copy.unknown : `${Math.round(data.current.pressureHpa)} hPa`],
                [copy.visibility, data.current.visibilityKm === null ? copy.unknown : `${data.current.visibilityKm} km`],
              ] as const).map(([label, value]) => (
                <div key={label} className="bg-black/15 p-2.5"><dt className="text-[11px] opacity-85">{label}</dt><dd className="mt-0.5 font-semibold tabular-nums">{value}</dd></div>
              ))}
            </dl>
          </div>
          {data.hourly.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold">{copy.hourly}</p>
              <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
                {data.hourly.map((hour) => (
                  <li key={hour.time} className="min-w-16 shrink-0 rounded-xl border border-[var(--upk-border)] p-2 text-center">
                    <p className="text-[11px] text-[var(--upk-muted-fg)]">{hourLabel(hour.time)}</p>
                    <span aria-hidden="true" className="block text-xl">{weatherSymbol(hour.condition)}</span>
                    <p className="text-sm font-semibold tabular-nums">{Math.round(hour.temperatureC)}°</p>
                    <p className="text-[10px] text-[var(--upk-muted-fg)]">☔ {hour.rainChance}%</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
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
