import type { PlaceSummary } from "@upk/domain";
import type { Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { createPositionDot, createUpkMap, type UpkMap } from "../lib/upk-basemap";

const NIAMEY: [number, number] = [2.1254, 13.5116]; // [lng, lat]
type PlaceMapProps = { places: PlaceSummary[]; locale: string; label: string; className?: string; followCurrentPosition?: boolean; passive?: boolean; currentPosition?: { lat: number; lng: number }; controlsBottomClass?: string };

/** Zoom d'ouverture de la carte « Ma position » : assez près pour lire les noms des lieux. */
const POSITION_ZOOM = 16.5;

const RECENTER_LABEL: Record<string, string> = { fr: "Ma position", en: "My location", ar: "موقعي" };

export default function PlaceMap({ places, locale, label, className, followCurrentPosition = false, passive = false, currentPosition, controlsBottomClass = "bottom-4" }: PlaceMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<UpkMap | null>(null);
  const [ready, setReady] = useState(false);
  const placeMarkers = useRef<Marker[]>([]);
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
    placeMarkers.current = places.map((place) => {
      const popup = new upk.maplibre.Popup({ offset: 24, maxWidth: "290px", className: "upk-map-popup" }).setHTML(popupHtml(place, locale));
      return new upk.maplibre.Marker().setLngLat([place.longitude, place.latitude]).setPopup(popup).addTo(upk.map);
    });
    if (!hasFittedBounds.current && places.length > 0) {
      const bounds = new upk.maplibre.LngLatBounds();
      places.forEach((place) => bounds.extend([place.longitude, place.latitude]));
      upk.map.fitBounds(bounds, { padding: 60, animate: false, maxZoom: 17 });
      hasFittedBounds.current = true;
    }
  }, [ready, places, locale]);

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
          className={`absolute end-3 z-10 flex h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-[#1677ff] shadow-lg ${controlsBottomClass}`}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <circle cx="12" cy="12" r="3.2" fill="currentColor" />
            <circle cx="12" cy="12" r="7.5" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
          {RECENTER_LABEL[locale] ?? RECENTER_LABEL.fr}
        </button>
      )}
    </div>
  );
}

const POPUP_TEXT = {
  fr: { details: "Voir la fiche", directions: "Itinéraire", verified: "Vérifié", unverified: "À vérifier", reliable: "Source fiable", away: "à vol d’oiseau" },
  en: { details: "View details", directions: "Directions", verified: "Verified", unverified: "To be verified", reliable: "Reliable source", away: "straight-line" },
  ar: { details: "عرض الصفحة", directions: "الاتجاهات", verified: "موثّق", unverified: "بحاجة إلى التحقق", reliable: "مصدر موثوق", away: "خط مستقيم" },
} as const;

function popupDistance(meters: number): string {
  return meters < 1000 ? Math.round(meters) + " m" : (meters / 1000).toFixed(1) + " km";
}

/** Bulle de la carte : même style que les cartes de résultats (toutes les valeurs sont échappées). */
function popupHtml(place: PlaceSummary, locale: string): string {
  const text = POPUP_TEXT[locale === "en" || locale === "ar" ? locale : "fr"];
  const href = "/" + locale + "/places/" + encodeURIComponent(place.id);
  const where = place.quartier ?? place.ville ?? place.region;
  const verification = place.statutVerification === "verifie" ? "verified" : place.statutVerification === "source_fiable" ? "reliable" : "unverified";
  const arrow = '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  return (
    '<div class="upk-map-card">' +
    '<a class="upk-map-title" href="' + href + '">' + escapeHtml(place.nom) + '</a>' +
    '<div class="upk-map-meta"><span class="upk-map-cat">' + escapeHtml(place.categorieNom) + '</span>' +
    (where ? '<span class="upk-map-where">' + escapeHtml(where) + '</span>' : '') + '</div>' +
    '<div class="upk-map-pills"><span class="upk-map-pill upk-map-pill-' + verification + '">' + text[verification] + '</span>' +
    (place.distanceM !== null ? '<span class="upk-map-pill upk-map-pill-distance">' + popupDistance(place.distanceM) + ' · ' + text.away + '</span>' : '') + '</div>' +
    '<div class="upk-map-actions"><a class="upk-map-go" href="' + href + '#itineraire">' + text.directions + '</a>' +
    '<a class="upk-map-more" href="' + href + '">' + text.details + arrow + '</a></div>' +
    '</div>'
  );
}

function escapeHtml(value: string): string {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, (char) => entities[char] ?? char);
}
