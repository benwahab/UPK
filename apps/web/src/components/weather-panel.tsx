import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { createPortal } from "react-dom";
import { cardinalLabel, skyGradient, windBlowsToward, type Locale } from "@upk/domain";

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
    <svg viewBox="-50 -50 100 100" className="h-28 w-28 shrink-0" role="img" aria-label={`${Math.round(speedKph)} km/h${fromDeg === null ? "" : ` · ${cardinalLabel(fromDeg, lang)}`}`}>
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

function HourlyCurve({ hours, title }: { hours: WeatherPayload["hourly"]; title: string }) {
  const temps = hours.map((h) => h.temperatureC);
  const min = Math.min(...temps), max = Math.max(...temps);
  const step = 64, width = step * hours.length, height = 70;
  const y = (t: number) => 12 + (max === min ? 0.5 : (max - t) / (max - min)) * (height - 24);
  const points = hours.map((h, i) => `${i * step + step / 2},${y(h.temperatureC)}`).join(" ");
  return (
    <div className="mt-6 rounded-3xl bg-white/15 p-4 backdrop-blur">
      <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{title}</p>
      <div className="mt-2 overflow-x-auto pb-1">
        <div style={{ width }}>
          <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
            <polyline points={points} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            {hours.map((h, i) => <circle key={h.time} cx={i * step + step / 2} cy={y(h.temperatureC)} r="3.5" fill="#fff" />)}
          </svg>
          <ul className="flex">
            {hours.map((h) => (
              <li key={h.time} style={{ width: step }} className="shrink-0 text-center">
                <p className="text-sm font-semibold tabular-nums">{Math.round(h.temperatureC)}°</p>
                <span aria-hidden="true" className="block text-xl">{weatherSymbol(h.condition)}</span>
                <p className="text-[11px] opacity-85">{hourLabel(h.time)}</p>
                <p className="text-[10px] opacity-80">☔ {h.rainChance}%</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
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
  const CLOSE = locale === "en" ? "Close weather" : locale === "ar" ? "إغلاق الطقس" : "Fermer la météo";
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
      {open && createPortal(<div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
        <section aria-labelledby="upk-weather-title" role="dialog" aria-modal="true"
          className="relative z-[101] h-[100dvh] w-full max-w-md overflow-hidden text-white shadow-2xl sm:h-[min(52rem,calc(100dvh-2rem))] sm:rounded-[2rem]"
          style={{ background: data ? skyGradient(data.current.code, data.current.isDay) : "linear-gradient(180deg,#f59e0b,#ea580c)" }}>
          <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md" style={{ background: "linear-gradient(180deg,rgba(0,0,0,.28),rgba(0,0,0,0))" }}>
            <div className="relative min-w-0">
              <label className="sr-only" htmlFor="upk-weather-city">{copy.title}</label>
              <select id="upk-weather-city" value={city} onChange={(event) => setCity(event.target.value as WeatherCity)}
                className="h-11 max-w-44 appearance-none rounded-full border border-white/40 bg-white/20 ps-4 pe-9 text-sm font-semibold text-white backdrop-blur [&>option]:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                {CITIES.map((item) => <option key={item.id} value={item.id}>{item.label[locale]}</option>)}
              </select>
              <span aria-hidden="true" className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-xs">▾</span>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label={CLOSE} title={CLOSE}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-xl font-bold text-black shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
              <span aria-hidden="true">✕</span>
            </button>
          </div>
          <div className="h-full overflow-y-auto overscroll-contain px-4 pb-8 pt-[calc(max(0.75rem,env(safe-area-inset-top))+4.5rem)]">
            <h2 id="upk-weather-title" className="sr-only">{copy.title} — {selectedCity?.label[locale]}</h2>
            {weather.isLoading ? (
              <p className="py-10 text-center text-sm" role="status">{copy.loading}</p>
            ) : weather.isError || !data ? (
              <p className="py-10 text-center text-sm" role="status">{copy.unavailable}</p>
            ) : (
              <>
                <div className="text-center">
                  <p className="text-sm font-semibold opacity-90">{selectedCity?.label[locale]}</p>
                  <p className="mt-1 text-[8rem] font-extralight leading-none tabular-nums" style={{ textShadow: "0 4px 24px rgba(0,0,0,.2)" }}>{Math.round(data.current.temperatureC)}°</p>
                  <p className="mt-2 text-lg font-semibold"><span aria-hidden="true">{weatherSymbol(data.current.condition)}</span> {data.current.condition}</p>
                  <p className="mt-1 text-sm opacity-90">
                    {copy.feels} {Math.round(data.current.feelsLikeC)}°
                    {data.forecast[0] && <> · {copy.minMax} {Math.round(data.forecast[0].minC)}° / {Math.round(data.forecast[0].maxC)}°</>}
                  </p>
                </div>
                {data.hourly.length > 0 && <HourlyCurve hours={data.hourly} title={copy.hourly} />}
                <div className="mt-4 flex items-center gap-4 rounded-3xl bg-white/15 p-4 backdrop-blur">
                  <WindCompass speedKph={data.current.windKph} fromDeg={data.current.windDirectionDeg} lang={locale === "en" ? "en" : "fr"} />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{copy.wind}</p>
                    <p className="text-2xl font-semibold tabular-nums">{Math.round(data.current.windKph)} km/h</p>
                    {data.current.windDirectionDeg !== null && <p className="text-sm opacity-90">{copy.windFrom} {cardinalLabel(data.current.windDirectionDeg, locale === "en" ? "en" : "fr")}</p>}
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3">
                  {([
                    [copy.humidity, `${data.current.humidity}%`],
                    [copy.rain, `${data.current.precipitationMm} mm`],
                    [copy.pressure, data.current.pressureHpa === null ? copy.unknown : `${Math.round(data.current.pressureHpa)} hPa`],
                    [copy.visibility, data.current.visibilityKm === null ? copy.unknown : `${data.current.visibilityKm} km`],
                  ] as const).map(([label, value]) => (
                    <div key={label} className="rounded-3xl bg-white/15 p-4 backdrop-blur"><dt className="text-xs font-semibold uppercase tracking-wide opacity-80">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd></div>
                  ))}
                </dl>
                <div className="mt-4 overflow-hidden rounded-3xl bg-white/15 backdrop-blur">
                  <p className="px-4 pt-3 text-xs font-semibold uppercase tracking-wide opacity-80">{copy.forecast}</p>
                  <ul>
                    {data.forecast.slice(0, 3).map((day, index) => (
                      <li key={day.date} className="flex items-center gap-3 border-t border-white/15 px-4 py-3 first:border-t-0">
                        <span className="w-20 shrink-0 text-sm font-semibold">{index === 0 ? copy.today : dateLabel(day.date, locale)}</span>
                        <span aria-hidden="true" className="text-2xl">{weatherSymbol(day.condition)}</span>
                        <span className="min-w-0 flex-1 truncate text-sm opacity-90">{day.condition} · ☔ {day.rainChance}%</span>
                        <span className="text-sm font-semibold tabular-nums">{Math.round(day.maxC)}° / {Math.round(day.minC)}°</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="mt-4 text-[11px] opacity-80">{copy.updated} : {data.updatedAt} · {copy.modeled}</p>
              </>
            )}
            <p className="mt-2 text-[11px] opacity-80"><a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">{copy.source}</a></p>
          </div>
        </section>
      </div>, document.body)}
    </>
  );
}
