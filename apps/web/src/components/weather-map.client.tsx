import type { Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import type { WeatherMapCity } from "./weather-map-types";
import { createUpkMap, type UpkMap } from "../lib/upk-basemap";

type Props = { cities: WeatherMapCity[]; selected: string; onSelect: (city: string) => void; label: string };

/** Carte du Niger (même fond et mêmes contrôles que les autres cartes) avec la température de chaque grande ville. */
export default function WeatherMap({ cities, selected, onSelect, label }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<UpkMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const fitted = useRef(false);
  const [ready, setReady] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let cancelled = false;
    void createUpkMap(element, { center: [8.1, 16.2], zoom: 4.3 }, () => cancelled).then((upk) => {
      if (!upk || cancelled) { upk?.map.remove(); return; }
      mapRef.current = upk;
      setReady(true);
    });
    return () => {
      cancelled = true;
      markers.current.forEach((marker) => marker.remove());
      markers.current = [];
      mapRef.current?.map.remove();
      mapRef.current = null;
      fitted.current = false;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const upk = mapRef.current;
    if (!ready || !upk) return;
    markers.current.forEach((marker) => marker.remove());
    markers.current = cities.map((city) => {
      const active = city.city === selected;
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", `${city.label} : ${Math.round(city.temperatureC)}°C, ${city.condition}`);
      button.setAttribute("aria-pressed", String(active));
      button.style.cssText = [
        "display:flex", "align-items:center", "gap:4px", "padding:3px 8px", "border-radius:999px", "cursor:pointer",
        "font:600 12px sans-serif", "white-space:nowrap", "touch-action:manipulation",
        active ? "background:#1d4ed8;color:#fff;border:2px solid #fff" : "background:#fff;color:#111827;border:1px solid #cbd5e1",
        "box-shadow:0 1px 4px rgba(0,0,0,.35)",
      ].join(";");
      const symbol = document.createElement("span");
      symbol.textContent = city.symbol;
      symbol.setAttribute("aria-hidden", "true");
      const text = document.createElement("span");
      text.textContent = `${city.label} ${Math.round(city.temperatureC)}°`;
      button.appendChild(symbol);
      button.appendChild(text);
      button.addEventListener("click", (event) => { event.stopPropagation(); onSelectRef.current(city.city); });
      return new upk.maplibre.Marker({ element: button }).setLngLat([city.longitude, city.latitude]).addTo(upk.map);
    });
    if (!fitted.current && cities.length > 0) {
      fitted.current = true;
      const bounds = new upk.maplibre.LngLatBounds();
      cities.forEach((city) => bounds.extend([city.longitude, city.latitude]));
      upk.map.fitBounds(bounds, { padding: 48, duration: 0, maxZoom: 6 });
    }
  }, [ready, cities, selected]);

  return <div ref={container} role="region" aria-label={label} className="h-60 w-full overflow-hidden rounded-xl border border-[var(--upk-border)] bg-[var(--upk-muted)]" />;
}
