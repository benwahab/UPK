import type { PlaceSummary } from "@upk/domain";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import { useEffect, useRef } from "react";
import { addUpkBasemap } from "../lib/upk-basemap";

L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x, iconUrl: markerIcon, shadowUrl: markerShadow });
const NIAMEY: [number, number] = [13.5116, 2.1254];
type PlaceMapProps = { places: PlaceSummary[]; locale: string; label: string; className?: string; followCurrentPosition?: boolean; passive?: boolean; currentPosition?: { lat: number; lng: number } };

export default function PlaceMap({ places, locale, label, className, followCurrentPosition = false, passive = false, currentPosition }: PlaceMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const hasFittedBounds = useRef(false);
  const hasZoomedToPosition = useRef(false);
  const currentMarker = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const map = L.map(element, { scrollWheelZoom: false }).setView(NIAMEY, 12);
    let cancelled = false;
    void addUpkBasemap(L, map, () => cancelled);
    const markers = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersRef.current = markers;
    return () => {
      cancelled = true;
      markers.clearLayers();
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
      currentMarker.current = null;
      hasFittedBounds.current = false;
      hasZoomedToPosition.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !currentPosition) return;
    const point: L.LatLngExpression = [currentPosition.lat, currentPosition.lng];
    if (currentMarker.current) currentMarker.current.setLatLng(point);
    else currentMarker.current = L.circleMarker(point, { radius: 9, color: "#ffffff", weight: 3, fillColor: "#1677ff", fillOpacity: 1 }).addTo(map);
    if (followCurrentPosition) {
      // Carte « Ma position » (sans lieux) : zoom sur l'endroit exact.
      if (places.length === 0 && !hasZoomedToPosition.current) {
        hasZoomedToPosition.current = true;
        map.setView(point, 17, { animate: false });
      } else map.panTo(point, { animate: true, duration: 0.5 });
    }
  }, [currentPosition?.lat, currentPosition?.lng, followCurrentPosition]);

  useEffect(() => {
    // `passive` : la position affichée vient d'ailleurs (lien partagé), pas du GPS de l'appareil.
    if (!followCurrentPosition || passive || typeof navigator === "undefined") return;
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
          const map = mapRef.current;
          if (!map) return;
          const point: L.LatLngExpression = [position.coords.latitude, position.coords.longitude];
          if (currentMarker.current) currentMarker.current.setLatLng(point);
          else currentMarker.current = L.circleMarker(point, { radius: 9, color: "#ffffff", weight: 3, fillColor: "#1677ff", fillOpacity: 1 }).addTo(map);
          map.panTo(point, { animate: true, duration: 0.5 });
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
  }, [followCurrentPosition, passive]);

  useEffect(() => {
    const map = mapRef.current;
    const markerLayer = markersRef.current;
    if (!map || !markerLayer) return;
    markerLayer.clearLayers();
    const markers = places.map((place) => {
      const marker = L.marker([place.latitude, place.longitude]);
      marker.bindPopup(
        '<a href="/' + locale + '/places/' + encodeURIComponent(place.id) + '">' + escapeHtml(place.nom) + '</a>',
      );
      marker.addTo(markerLayer);
      return marker;
    });
    if (!hasFittedBounds.current && markers.length > 0) {
      map.fitBounds(L.featureGroup(markers).getBounds().pad(0.2));
      hasFittedBounds.current = true;
    }
  }, [places, locale]);

  return <div ref={container} className={className} role="region" aria-label={label} />;
}

function escapeHtml(value: string): string {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
  return value.replace(/[&<>"']/g, (char) => entities[char] ?? char);
}
