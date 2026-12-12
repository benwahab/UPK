import type { PlaceSummary } from "@upk/domain";
import type { Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { createPositionDot, createUpkMap, type UpkMap } from "../lib/upk-basemap";

const NIAMEY: [number, number] = [2.1254, 13.5116]; // [lng, lat]
type PlaceMapProps = { places: PlaceSummary[]; locale: string; label: string; className?: string; followCurrentPosition?: boolean; passive?: boolean; currentPosition?: { lat: number; lng: number } };

export default function PlaceMap({ places, locale, label, className, followCurrentPosition = false, passive = false, currentPosition }: PlaceMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<UpkMap | null>(null);
  const [ready, setReady] = useState(false);
  const placeMarkers = useRef<Marker[]>([]);
  const hasFittedBounds = useRef(false);
  const hasZoomedToPosition = useRef(false);
  const currentMarker = useRef<Marker | null>(null);

  function showPosition(lat: number, lng: number) {
    const upk = mapRef.current;
    if (!upk) return;
    if (currentMarker.current) currentMarker.current.setLngLat([lng, lat]);
    else currentMarker.current = new upk.maplibre.Marker({ element: createPositionDot() }).setLngLat([lng, lat]).addTo(upk.map);
  }

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let cancelled = false;
    void createUpkMap(element, { center: NIAMEY, zoom: 12 }, () => cancelled).then((upk) => {
      if (!upk || cancelled) {
        upk?.map.remove();
        return;
      }
      mapRef.current = upk;
      setReady(true);
    });
    return () => {
      cancelled = true;
      placeMarkers.current.forEach((marker) => marker.remove());
      placeMarkers.current = [];
      mapRef.current?.map.remove();
      mapRef.current = null;
      currentMarker.current = null;
      hasFittedBounds.current = false;
      hasZoomedToPosition.current = false;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const upk = mapRef.current;
    if (!upk || !currentPosition) return;
    showPosition(currentPosition.lat, currentPosition.lng);
    if (followCurrentPosition) {
      const center: [number, number] = [currentPosition.lng, currentPosition.lat];
      // Carte « Ma position » (sans lieux) : zoom sur l'endroit exact.
      if (places.length === 0 && !hasZoomedToPosition.current) {
        hasZoomedToPosition.current = true;
        upk.map.jumpTo({ center, zoom: 17 });
      } else upk.map.easeTo({ center, duration: 500 });
    }
  }, [ready, currentPosition?.lat, currentPosition?.lng, followCurrentPosition]);

  useEffect(() => {
    // `passive` : la position affichée vient d'ailleurs (lien partagé), pas du GPS de l'appareil.
    if (!ready || !followCurrentPosition || passive || typeof navigator === "undefined") return;
    const geolocation = navigator.geolocation;
    // Certains navigateurs de test ou environnements intégrés exposent une
    // API Geolocation partielle : la carte doit rester utilisable sans watchPosition.
    if (
      !geolocation ||
      typeof geolocation.watchPosition !== "function" ||
      typeof geolocation.clearWatch !== "function"
    ) return;

    let watchId: number | null = null;
    try {
      watchId = geolocation.watchPosition(
        (position) => {
          const upk = mapRef.current;
          if (!upk) return;
          showPosition(position.coords.latitude, position.coords.longitude);
          upk.map.easeTo({ center: [position.coords.longitude, position.coords.latitude], duration: 500 });
        },
        () => { /* Le GPS peut être temporairement indisponible ; la carte reste utilisable. */ },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
      );
    } catch {
      // Une API présente mais indisponible ne doit pas faire planter la page.
      return;
    }

    return () => {
      if (watchId !== null) geolocation.clearWatch(watchId);
    };
  }, [ready, followCurrentPosition, passive]);

  useEffect(() => {
    const upk = mapRef.current;
    if (!ready || !upk) return;
    placeMarkers.current.forEach((marker) => marker.remove());
    placeMarkers.current = places.map((place) => {
      const popup = new upk.maplibre.Popup({ offset: 24 }).setHTML(
        '<a href="/' + locale + '/places/' + encodeURIComponent(place.id) + '">' + escapeHtml(place.nom) + '</a>',
      );
      return new upk.maplibre.Marker().setLngLat([place.longitude, place.latitude]).setPopup(popup).addTo(upk.map);
    });
    if (!hasFittedBounds.current && places.length > 0) {
      const bounds = new upk.maplibre.LngLatBounds();
      places.forEach((place) => bounds.extend([place.longitude, place.latitude]));
      upk.map.fitBounds(bounds, { padding: 60, animate: false, maxZoom: 17 });
      hasFittedBounds.current = true;
    }
  }, [ready, places, locale]);

  return <div ref={container} className={className} role="region" aria-label={label} />;
}

function escapeHtml(value: string): string {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, (char) => entities[char] ?? char);
}
