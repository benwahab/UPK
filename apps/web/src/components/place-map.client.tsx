import { createPlacePin } from "../lib/map-pin";
import type { PlaceSummary } from "@upk/domain";
import type { Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { createPositionDot, createUpkMap, type UpkMap } from "../lib/upk-basemap";
import { popupHtml } from "../lib/map-popup";

const NIAMEY: [number, number] = [2.1254, 13.5116]; // [lng, lat]
type PlaceMapProps = { places: PlaceSummary[]; locale: string; label: string; className?: string; followCurrentPosition?: boolean; passive?: boolean; currentPosition?: { lat: number; lng: number }; controlsBottomClass?: string; selectedId?: string | null; onPlaceSelect?: (place: PlaceSummary) => void; /** Chaque incrément recadre la carte sur les lieux affichés (nouvelle recherche sur la carte). */ focusKey?: number };

/** Zoom d'ouverture de la carte « Ma position » : assez près pour lire les noms des lieux. */
const POSITION_ZOOM = 16.5;

const RECENTER_LABEL: Record<string, string> = { fr: "Ma position", en: "My location", ar: "موقعي" };

export default function PlaceMap({ places, locale, label, className, followCurrentPosition = false, passive = false, currentPosition, controlsBottomClass = "bottom-4", selectedId = null, onPlaceSelect, focusKey = 0 }: PlaceMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<UpkMap | null>(null);
  const [ready, setReady] = useState(false);
  const placeMarkers = useRef<Marker[]>([]);
  const markerById = useRef(new Map<string, Marker>());
  const onPlaceSelectRef = useRef(onPlaceSelect);
  onPlaceSelectRef.current = onPlaceSelect;
  const hasFittedBounds = useRef(false);
  const hasZoomedToPosition = useRef(false);
  const currentMarker = useRef<Marker | null>(null);
  // La carte suit la position tant que la personne ne la déplace pas elle-même.
  const followingRef = useRef(true);
  const lastPosition = useRef<[number, number] | null>(null);
  const [showRecenter, setShowRecenter] = useState(false);

  function showPosition(lat: number, lng: number) {
    const upk = mapRef.current;
    if (!upk) return;
    lastPosition.current = [lng, lat];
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
      // Un geste de la personne (glisser, pincer) libère la carte : plus de recentrage automatique.
      upk.map.on("movestart", (event) => {
        if (event.originalEvent && followingRef.current) {
          followingRef.current = false;
          setShowRecenter(true);
        }
      });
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
      followingRef.current = true;
      lastPosition.current = null;
      setShowRecenter(false);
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
        upk.map.jumpTo({ center, zoom: POSITION_ZOOM });
      } else if (followingRef.current) upk.map.easeTo({ center, duration: 500 });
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
          if (followingRef.current) upk.map.easeTo({ center: [position.coords.longitude, position.coords.latitude], duration: 500 });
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
    markerById.current.clear();
    placeMarkers.current = places.map((place) => {
      const popup = new upk.maplibre.Popup({ offset: [0, -38], maxWidth: "290px", className: "upk-map-popup", focusAfterOpen: false }).setHTML(popupHtml(place, locale));
      const pin = createPlacePin(place);
      pin.addEventListener("click", () => onPlaceSelectRef.current?.(place));
      const marker = new upk.maplibre.Marker({ element: pin, anchor: "bottom" }).setLngLat([place.longitude, place.latitude]).setPopup(popup).addTo(upk.map);
      markerById.current.set(place.id, marker);
      return marker;
    });
    if (!hasFittedBounds.current && places.length > 0 && focusKey === 0) {
      const bounds = new upk.maplibre.LngLatBounds();
      places.forEach((place) => bounds.extend([place.longitude, place.latitude]));
      upk.map.fitBounds(bounds, { padding: 60, animate: false, maxZoom: 17 });
      hasFittedBounds.current = true;
    }
  }, [ready, places, locale]);

  // Lieu choisi : épingle animée et fiche ouverte ; les autres épingles restent visibles.
  useEffect(() => {
    if (!ready) return;
    markerById.current.forEach((marker, id) => {
      const selected = id === selectedId;
      marker.getElement().classList.toggle("upk-pin-selected", selected);
      const popup = marker.getPopup();
      if (selected && popup && !popup.isOpen()) marker.togglePopup();
      if (!selected && popup?.isOpen()) popup.remove();
    });
  }, [ready, places, selectedId]);

  // Nouvelle recherche sur la carte : la carte se déplace vers le ou les lieux trouvés.
  useEffect(() => {
    const upk = mapRef.current;
    if (!ready || !upk || focusKey === 0 || places.length === 0) return;
    // La carte ne doit plus revenir toute seule sur la position tant que la personne regarde le résultat.
    followingRef.current = false;
    setShowRecenter(true);
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 0 : 1100;
    const target = places.find((place) => place.id === selectedId) ?? places[0]!;
    if (places.length === 1) {
      upk.map.flyTo({ center: [target.longitude, target.latitude], zoom: POSITION_ZOOM, duration, essential: false });
      return;
    }
    const bounds = new upk.maplibre.LngLatBounds();
    places.forEach((place) => bounds.extend([place.longitude, place.latitude]));
    upk.map.fitBounds(bounds, { padding: { top: 130, bottom: 260, left: 50, right: 50 }, maxZoom: 16.5, duration });
  }, [ready, focusKey]);

  function recenter() {
    const upk = mapRef.current;
    const position = lastPosition.current;
    if (!upk || !position) return;
    followingRef.current = true;
    setShowRecenter(false);
    upk.map.easeTo({ center: position, zoom: Math.max(upk.map.getZoom(), POSITION_ZOOM), duration: 600 });
  }

  return (
    <div className={`relative ${className ?? ""}`}>
      <div ref={container} className="h-full w-full" role="region" aria-label={label} />
      {followCurrentPosition && showRecenter && (
        <button
          type="button"
          onClick={recenter}
          data-testid="map-recenter"
          className={`absolute start-1/2 z-10 flex h-14 -translate-x-1/2 items-center gap-2.5 rounded-full bg-white px-7 text-base font-bold text-[#0b0b0c] shadow-xl ${controlsBottomClass}`}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#d50032" strokeWidth="2.2" strokeLinecap="round">
            <circle cx="12" cy="12" r="3.2" fill="#d50032" />
            <circle cx="12" cy="12" r="7.5" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
          {RECENTER_LABEL[locale] ?? RECENTER_LABEL.fr}
        </button>
      )}
    </div>
  );
}

