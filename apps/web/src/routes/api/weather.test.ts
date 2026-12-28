import assert from "node:assert/strict";
import test from "node:test";
/// <reference types="node" />
import { handleWeatherGet, handleWeatherOverview } from "./weather-handler.ts";

const cities = [
  ["niamey", 13.5116, 2.1254],
  ["maradi", 13.5, 7.1],
  ["zinder", 13.8, 8.99],
  ["agadez", 16.97, 7.99],
  ["tahoua", 14.89, 5.26],
  ["dosso", 13.05, 3.2],
  ["diffa", 13.32, 12.61],
  ["tillaberi", 14.21, 1.45],
] as const;

const weatherPayload = {
  current: {
    time: "2026-12-18T12:00",
    temperature_2m: 20,
    relative_humidity_2m: 35,
    apparent_temperature: 21,
    is_day: 1,
    precipitation: 0,
    weather_code: 0,
    wind_speed_10m: 12,
  },
  daily: {
    time: ["2026-12-18", "2026-12-19", "2026-12-20"],
    temperature_2m_max: [30, 31, 32],
    temperature_2m_min: [18, 19, 20],
    precipitation_probability_max: [0, 10, 20],
    weather_code: [0, 1, 2],
  },
};

function request(city = "niamey", lang = "fr") {
  return new Request(`https://upk.test/api/weather?city=${city}&lang=${lang}`);
}

function mockFetch(payload: unknown, capture?: (url: URL) => void): typeof fetch {
  return (async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = input instanceof URL ? input : new URL(String(input));
    capture?.(url);
    assert.equal(new Headers(init?.headers).get("accept"), "application/json");
    return Response.json(payload);
  }) as typeof fetch;
}

for (const [city, latitude, longitude] of cities) {
  test(`supports ${city} with its configured Niger coordinates`, async () => {
    let requestedUrl: URL | undefined;
    const response = await handleWeatherGet(request(city), mockFetch(weatherPayload, (url) => { requestedUrl = url; }));
    assert.equal(response.status, 200);
    assert.equal(requestedUrl?.searchParams.get("latitude"), String(latitude));
    assert.equal(requestedUrl?.searchParams.get("longitude"), String(longitude));
    assert.equal((await response.json() as { city: string }).city, city);
  });
}

test("returns the exact model temperature and three forecast days", async () => {
  const response = await handleWeatherGet(request(), mockFetch(weatherPayload));
  const body = await response.json() as typeof weatherPayload & {
    current: { temperatureC: number; condition: string };
    forecast: unknown[];
    source: string;
  };
  assert.equal(body.current.temperatureC, 20);
  assert.equal(body.current.condition, "Ciel dégagé");
  assert.equal(body.forecast.length, 3);
  assert.equal(body.source, "Open-Meteo");
  assert.match(response.headers.get("cache-control") ?? "", /s-maxage=600/);
});

test("translates weather conditions into French, English and Arabic", async () => {
  const expected = [
    ["fr", "Ciel dégagé"],
    ["en", "Clear sky"],
    ["ar", "سماء صافية"],
  ] as const;
  for (const [language, label] of expected) {
    const response = await handleWeatherGet(request("niamey", language), mockFetch(weatherPayload));
    const body = await response.json() as { current: { condition: string } };
    assert.equal(body.current.condition, label);
  }
});

test("falls back to French for an unsupported language", async () => {
  const response = await handleWeatherGet(request("niamey", "de"), mockFetch(weatherPayload));
  const body = await response.json() as { current: { condition: string } };
  assert.equal(body.current.condition, "Ciel dégagé");
});

test("rejects an unsupported city without calling Open-Meteo", async () => {
  let called = false;
  const response = await handleWeatherGet(request("unknown"), (async () => {
    called = true;
    return Response.json({});
  }) as typeof fetch);
  assert.equal(response.status, 400);
  assert.equal(called, false);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("returns 502 for an incomplete provider payload", async () => {
  const response = await handleWeatherGet(request(), mockFetch({ current: { temperature_2m: 20 } }));
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { message: "Réponse météo incomplète." });
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("returns 502 when Open-Meteo responds with an HTTP error", async () => {
  const response = await handleWeatherGet(request(), (async () => new Response(null, { status: 503 })) as typeof fetch);
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { message: "Le fournisseur météo est momentanément indisponible." });
});

test("returns 502 when the provider request throws", async () => {
  const response = await handleWeatherGet(request(), (async () => { throw new Error("network failure"); }) as typeof fetch);
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { message: "Impossible de récupérer les données météo." });
});

test("requests three days in Niamey time with km/h wind units", async () => {
  let requestedUrl: URL | undefined;
  await handleWeatherGet(request(), mockFetch(weatherPayload, (url) => { requestedUrl = url; }));
  assert.equal(requestedUrl?.searchParams.get("forecast_days"), "3");
  assert.equal(requestedUrl?.searchParams.get("timezone"), "Africa/Niamey");
  assert.equal(requestedUrl?.searchParams.get("wind_speed_unit"), "kmh");
});

test("returns wind direction, pressure, visibility and the next hours when available", async () => {
  const payload = {
    ...weatherPayload,
    current: { ...weatherPayload.current, wind_direction_10m: 45, pressure_msl: 1011.4, visibility: 24000 },
    hourly: {
      time: ["2026-12-18T11:00", "2026-12-18T12:00", "2026-12-18T13:00"],
      temperature_2m: [19, 20, 22], precipitation_probability: [0, 5, 10], weather_code: [0, 0, 2],
    },
  };
  const body = await (await handleWeatherGet(request(), mockFetch(payload))).json() as {
    current: { windDirectionDeg: number; pressureHpa: number; visibilityKm: number; code: number };
    hourly: { time: string; temperatureC: number }[];
  };
  assert.equal(body.current.windDirectionDeg, 45);
  assert.equal(body.current.pressureHpa, 1011.4);
  assert.equal(body.current.visibilityKm, 24);
  assert.equal(body.current.code, 0);
  assert.deepEqual(body.hourly.map((hour) => hour.time), ["2026-12-18T12:00", "2026-12-18T13:00"]);
});

test("never invents missing wind, pressure, visibility or hourly values", async () => {
  const body = await (await handleWeatherGet(request(), mockFetch(weatherPayload))).json() as {
    current: { windDirectionDeg: number | null; pressureHpa: number | null; visibilityKm: number | null }; hourly: unknown[];
  };
  assert.equal(body.current.windDirectionDeg, null);
  assert.equal(body.current.pressureHpa, null);
  assert.equal(body.current.visibilityKm, null);
  assert.deepEqual(body.hourly, []);
});

test("overview returns the eight cities from a single Open-Meteo request", async () => {
  let calls = 0;
  const payload = cities.map(([, latitude], index) => ({ latitude, current: { temperature_2m: 20 + index, is_day: 1, weather_code: 0 } }));
  const response = await handleWeatherOverview(new Request("https://upk.test/api/weather-overview?lang=en"), (async (input: URL | RequestInfo) => {
    calls += 1;
    assert.equal(new URL(String(input)).searchParams.get("latitude")?.split(",").length, 8);
    return Response.json(payload);
  }) as typeof fetch);
  const body = await response.json() as { cities: { city: string; temperatureC: number; condition: string }[] };
  assert.equal(calls, 1);
  assert.equal(body.cities.length, 8);
  assert.equal(body.cities[0]!.city, "niamey");
  assert.equal(body.cities[7]!.temperatureC, 27);
  assert.equal(body.cities[0]!.condition, "Clear sky");
});

test("overview skips a city without data instead of inventing it", async () => {
  const payload = cities.map((_city, index) => (index === 3 ? {} : { current: { temperature_2m: 30, is_day: 0, weather_code: 3 } }));
  const response = await handleWeatherOverview(new Request("https://upk.test/api/weather-overview"), (async () => Response.json(payload)) as typeof fetch);
  const body = await response.json() as { cities: { city: string }[] };
  assert.equal(body.cities.length, 7);
  assert.ok(!body.cities.some((c) => c.city === "agadez"));
});
